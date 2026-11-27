/**
 * Shared test fixtures for Asset Intelligence tests.
 *
 * Imported ONLY by *.test.ts files (never by production code). It implements
 * the real `ResearchStore` contract in memory so the orchestration and review
 * workflows can be exercised without MySQL, with the same status-guard
 * semantics as the SQL implementation.
 */
import { randomUUID } from "node:crypto";
import type { ResearchBrief, ResearchRequest, ResearchSource } from "../../../drizzle/schema";
import type { ResearchStore } from "./research.store";

const now = () => new Date();

export function createInMemoryResearchStore(): ResearchStore & {
  requests: Map<string, ResearchRequest>;
  sources: Map<string, ResearchSource>;
  briefs: Map<string, ResearchBrief>;
} {
  const requests = new Map<string, ResearchRequest>();
  const sources = new Map<string, ResearchSource>();
  const briefs = new Map<string, ResearchBrief>();

  return {
    requests,
    sources,
    briefs,

    async createRequest(values) {
      const row = {
        id: randomUUID(),
        createdAt: now(),
        stageTimeline: null,
        failureReason: null,
        startedAt: null,
        completedAt: null,
        ...values,
      } as unknown as ResearchRequest;
      requests.set(row.id, row);
      return row;
    },

    async updateRequest(id, patch) {
      const existing = requests.get(id);
      if (!existing) return null;
      const updated = { ...existing, ...patch } as ResearchRequest;
      requests.set(id, updated);
      return updated;
    },

    async getRequest(id) {
      return requests.get(id) ?? null;
    },

    async listRequestsForAsset(assetRowId, limit = 25) {
      return Array.from(requests.values())
        .filter(request => request.assetId === assetRowId)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, limit);
    },

    async listActiveRequestsForAsset(assetRowId) {
      const active = new Set(["PENDING", "PROCESSING", "DRAFT_READY"]);
      return Array.from(requests.values()).filter(request => request.assetId === assetRowId && active.has(request.status));
    },

    async createSources(values) {
      const created = values.map(value => {
        const row = { id: randomUUID(), createdAt: now(), ...value } as unknown as ResearchSource;
        sources.set(row.id, row);
        return row;
      });
      return created.sort((a, b) => a.position - b.position);
    },

    async listSources(requestId) {
      return Array.from(sources.values()).filter(source => source.requestId === requestId).sort((a, b) => a.position - b.position);
    },

    async getSource(sourceId) {
      return sources.get(sourceId) ?? null;
    },

    async createBrief(values) {
      const row = {
        id: randomUUID(),
        createdAt: now(),
        reviewedAt: null,
        reviewerIdentityId: null,
        reviewNote: null,
        onChainTxHash: null,
        onChainBlockNumber: null,
        supersededById: null,
        ...values,
      } as unknown as ResearchBrief;
      briefs.set(row.id, row);
      return row;
    },

    async listBriefs(requestId) {
      return Array.from(briefs.values()).filter(brief => brief.requestId === requestId).sort((a, b) => b.revision - a.revision);
    },

    async getBrief(briefId) {
      return briefs.get(briefId) ?? null;
    },

    async updateBrief(briefId, patch, expectedStatus) {
      const existing = briefs.get(briefId);
      if (!existing) return null;
      // Mirrors the SQL guard: a row no longer in `expectedStatus` is not updated.
      if (expectedStatus && existing.status !== expectedStatus) return null;
      const updated = { ...existing, ...patch } as ResearchBrief;
      briefs.set(briefId, updated);
      return updated;
    },
  };
}

export interface AuditRecord {
  actorIdentityId: string | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  decision?: "ALLOW" | "DENY" | "CHALLENGE";
  reason?: string | null;
  metadata?: Record<string, unknown>;
}

export function createAuditCollector() {
  const events: AuditRecord[] = [];
  return {
    events,
    audit: async (input: AuditRecord) => {
      events.push(input);
      return undefined;
    },
    actions: () => events.map(event => event.action),
  };
}

/** Minimal fetch Response stub. */
export function jsonResponse(body: unknown, init: { status?: number; headers?: Record<string, string> } = {}): Response {
  const status = init.status ?? 200;
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers(init.headers ?? {}),
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  } as unknown as Response;
}
