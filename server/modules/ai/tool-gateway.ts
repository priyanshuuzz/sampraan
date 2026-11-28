/**
 * Agent Tool Execution Gateway.
 *
 * Every capability an agent may use is declared here with its permission,
 * risk, timeout and approval requirement. There is deliberately no shell, file
 * system, raw SQL, arbitrary HTTP or blockchain-signing tool: an agent can ask
 * to read evidence, and nothing else.
 *
 * Callers pass an authenticated Actor. The gateway — not the model, not the
 * prompt — decides whether the call is authorized.
 */
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { createAuditEvent } from "../../db";
import type { Actor } from "../authorization/actor.service";
import { buildAssetProvenance } from "../provenance/provenance.service";

export type ToolRisk = "LOW" | "MEDIUM" | "HIGH";

export interface AgentToolContext {
  actor: Actor;
}

export interface AgentToolDefinition {
  id: string;
  purpose: string;
  requiredPermission: string;
  riskLevel: ToolRisk;
  timeoutMs: number;
  /** When true the gateway refuses unless a human approval token is supplied. */
  requiresHumanApproval: boolean;
  /** Rejects unknown/extra fields before any work happens. */
  inputSchema: z.ZodTypeAny;
  execute: (input: Record<string, unknown>, context: AgentToolContext) => Promise<unknown>;
}

const provenanceTool: AgentToolDefinition = {
  id: "assets.provenance.read",
  purpose: "Read the indexed, evidence-linked history of one asset (read-only).",
  requiredPermission: "asset:read",
  riskLevel: "LOW",
  timeoutMs: 5_000,
  requiresHumanApproval: false,
  inputSchema: z.object({ assetRowId: z.string().uuid() }).strict(),
  async execute(input) {
    const provenance = await buildAssetProvenance({ assetRowId: String(input.assetRowId) });
    if (!provenance) throw new TRPCError({ code: "NOT_FOUND", message: "Asset not found" });
    return provenance;
  },
};

/** The complete agent surface. Adding a tool is a reviewed, explicit change. */
export const AGENT_TOOLS: readonly AgentToolDefinition[] = [provenanceTool];

export function listAgentTools(): { id: string; purpose: string; requiredPermission: string; riskLevel: ToolRisk; requiresHumanApproval: boolean; timeoutMs: number }[] {
  return AGENT_TOOLS.map(tool => ({
    id: tool.id,
    purpose: tool.purpose,
    requiredPermission: tool.requiredPermission,
    riskLevel: tool.riskLevel,
    requiresHumanApproval: tool.requiresHumanApproval,
    timeoutMs: tool.timeoutMs,
  }));
}

export interface InvokeToolInput {
  actor: Actor;
  toolId: string;
  input: Record<string, unknown>;
  /** Required only for tools flagged requiresHumanApproval (none today). */
  approvalToken?: string;
  /** Test seam; defaults to the production registry. */
  registry?: readonly AgentToolDefinition[];
}

async function audit(
  actor: Actor,
  toolId: string,
  decision: "ALLOW" | "DENY",
  reason: string,
  metadata: Record<string, unknown> = {},
): Promise<void> {
  await createAuditEvent({
    actorIdentityId: actor.id,
    action: "AI_TOOL_INVOKED",
    resourceType: "AI_TOOL",
    resourceId: toolId,
    decision,
    reason,
    metadata: { source: "ai-tool-gateway", toolId, ...metadata },
  }).catch(() => undefined);
}

export async function invokeAgentTool(invocation: InvokeToolInput): Promise<unknown> {
  const registry = invocation.registry ?? AGENT_TOOLS;
  const tool = registry.find(candidate => candidate.id === invocation.toolId);

  if (!tool) {
    await audit(invocation.actor, invocation.toolId, "DENY", "Unknown agent tool requested");
    throw new TRPCError({ code: "NOT_FOUND", message: "Unknown agent tool" });
  }

  if (!invocation.actor.permissions.includes(tool.requiredPermission)) {
    await audit(invocation.actor, tool.id, "DENY", `Missing permission ${tool.requiredPermission}`, {
      riskLevel: tool.riskLevel,
    });
    throw new TRPCError({ code: "FORBIDDEN", message: `Agent tool ${tool.id} requires ${tool.requiredPermission}` });
  }

  if (tool.requiresHumanApproval && !invocation.approvalToken) {
    await audit(invocation.actor, tool.id, "DENY", "Human approval missing", { riskLevel: tool.riskLevel });
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: `Agent tool ${tool.id} requires explicit human approval`,
    });
  }

  const parsed = tool.inputSchema.safeParse(invocation.input);
  if (!parsed.success) {
    await audit(invocation.actor, tool.id, "DENY", "Invalid tool input", { riskLevel: tool.riskLevel });
    throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid input for agent tool" });
  }

  const started = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("TOOL_TIMEOUT")), tool.timeoutMs);
    });
    const result = await Promise.race([
      tool.execute(parsed.data as Record<string, unknown>, { actor: invocation.actor }),
      timeout,
    ]);
    await audit(invocation.actor, tool.id, "ALLOW", "Agent tool completed", {
      riskLevel: tool.riskLevel,
      latencyMs: Date.now() - started,
    });
    return result;
  } catch (error) {
    const timedOut = error instanceof Error && error.message === "TOOL_TIMEOUT";
    await audit(invocation.actor, tool.id, "DENY", timedOut ? "Agent tool timed out" : "Agent tool failed", {
      riskLevel: tool.riskLevel,
      latencyMs: Date.now() - started,
    });
    if (timedOut) {
      throw new TRPCError({ code: "PRECONDITION_FAILED", message: `Agent tool ${tool.id} timed out` });
    }
    throw error;
  } finally {
    if (timer) clearTimeout(timer);
  }
}
