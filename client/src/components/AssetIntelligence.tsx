/**
 * SAMPRAAN Asset Intelligence — public research panel (powered by TinyFish).
 *
 * Product rules implemented here (the backend is the authority, this is UX):
 *  - Research is requested from the ASSET page, never from a separate dashboard.
 *  - The privacy notice is always shown: only public metadata categories leave
 *    the platform, never asset content, keys, DIDs or internal URLs.
 *  - A brief is a DRAFT until an authorized reviewer approves it; the requester
 *    is never offered the approve control (and the server would refuse anyway).
 *  - Nothing here fabricates progress or results: an unconfigured deployment,
 *    an empty history, a failed run and a pending run each render honestly.
 *  - Visual language follows the existing workspace (evidence-block,
 *    decision-proof, sampraan-table, action buttons) — no new design system.
 */
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, BookOpen, CheckCircle2, ExternalLink, FileSearch, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
import { trpc } from "@/lib/trpc";

const STAGE_LABELS: Record<string, string> = {
  VALIDATING_PERMISSIONS: "Validating permissions",
  PREPARING_PUBLIC_METADATA: "Preparing public metadata",
  SEARCHING_PUBLIC_SOURCES: "Searching public sources",
  FETCHING_SELECTED_PAGES: "Fetching selected pages",
  PREPARING_RESEARCH_BRIEF: "Preparing research brief",
  READY_FOR_REVIEW: "Ready for review",
  FAILED: "Failed",
};

const SHAREABLE_LABELS: Record<string, string> = {
  assetCategory: "Asset category",
  assetTitle: "Asset title (only if you opt in)",
  keywords: "Public keywords",
  researchQuestion: "Research question",
  industry: "Industry",
  geography: "Geography",
};

type Tone = "mint" | "amber" | "red" | "muted";

const statusTone = (status: string): Tone =>
  status === "APPROVED" ? "mint" : status === "DRAFT_READY" ? "amber" : status === "FAILED" || status === "REJECTED" ? "red" : "muted";

const formatWhen = (value: string | Date | null | undefined) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
};

const short = (value: string | null | undefined, head = 12, tail = 6) =>
  value && value.length > head + tail ? `${value.slice(0, head)}…${value.slice(-tail)}` : value ?? "—";

export function AssetIntelligence({
  assetId,
  assetKey,
  classification,
  actorIdentityId,
  identityNameById,
}: {
  assetId: string;
  assetKey: string;
  classification: string;
  actorIdentityId: string | null;
  identityNameById: Record<string, string>;
}) {
  const utils = trpc.useUtils();
  const [question, setQuestion] = useState("");
  const [keywords, setKeywords] = useState("");
  const [industry, setIndustry] = useState("");
  const [includeTitle, setIncludeTitle] = useState(false);
  const [selectedRequestId, setSelectedRequestId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState("");
  const [decisionNote, setDecisionNote] = useState("");

  const capabilities = trpc.research.capabilities.useQuery(undefined, { retry: false });
  const history = trpc.research.history.useQuery({ assetId, limit: 20 }, { retry: false });
  const requests = history.data?.requests ?? [];
  const activeRequestId = selectedRequestId ?? requests[0]?.id ?? null;

  const statusQuery = trpc.research.status.useQuery(
    { requestId: activeRequestId ?? "" },
    {
      enabled: Boolean(activeRequestId),
      retry: false,
      refetchInterval: query =>
        query.state.data?.status === "PENDING" || query.state.data?.status === "PROCESSING" ? 2500 : false,
    }
  );
  const resultQuery = trpc.research.result.useQuery(
    { requestId: activeRequestId ?? "" },
    { enabled: Boolean(activeRequestId), retry: false }
  );

  const refresh = (requestId?: string) => {
    void utils.research.history.invalidate({ assetId });
    if (requestId) {
      void utils.research.status.invalidate({ requestId });
      void utils.research.result.invalidate({ requestId });
    }
  };

  const start = trpc.research.start.useMutation({
    onSuccess: data => {
      setSelectedRequestId(data.request.id);
      setEditing(false);
      refresh(data.request.id);
      toast.success("Research draft ready", {
        description: `${data.sources.length} public source(s) retrieved. The brief is a DRAFT until a reviewer approves it.`,
      });
    },
    onError: error => toast.error("Research could not start", { description: error.message }),
  });

  const editDraft = trpc.research.editDraft.useMutation({
    onSuccess: () => {
      setEditing(false);
      refresh(activeRequestId ?? undefined);
      toast.success("Draft revision saved", { description: "A new immutable revision was created." });
    },
    onError: error => toast.error("Edit rejected", { description: error.message }),
  });

  const approve = trpc.research.approve.useMutation({
    onSuccess: data => {
      refresh(activeRequestId ?? undefined);
      toast.success("Brief approved", {
        description: data.anchor?.outcome === "ANCHORED" ? "Approved and anchored on-chain (hash only)." : "Approved. Chain anchoring is unavailable, see audit evidence.",
      });
    },
    onError: error => toast.error("Approval rejected", { description: error.message }),
  });

  const reject = trpc.research.reject.useMutation({
    onSuccess: () => {
      refresh(activeRequestId ?? undefined);
      toast.success("Brief rejected");
    },
    onError: error => toast.error("Rejection failed", { description: error.message }),
  });

  const result = resultQuery.data;
  const currentBrief = useMemo(() => {
    const briefs = result?.briefs ?? [];
    return briefs.find(brief => brief.status === "DRAFT") ?? briefs[0] ?? null;
  }, [result]);
  const isRequester = !!currentBrief && !!actorIdentityId && result?.request.requestedByIdentityId === actorIdentityId;
  const unverified = (currentBrief?.content ?? "").includes("NO INDEPENDENT CORROBORATION");
  const classifiedForResearch = classification === "PUBLIC" || classification === "CONTROLLED";
  const configured = capabilities.data?.configured ?? false;

  const submitResearch = () => {
    const trimmed = question.trim();
    if (trimmed.length < 12) {
      toast.error("Describe the research question", { description: "At least 12 characters, e.g. which public standard applies." });
      return;
    }
    start.mutate({
      assetId,
      question: trimmed,
      keywords: keywords
        .split(",")
        .map(value => value.trim())
        .filter(value => value.length >= 2)
        .slice(0, 8),
      industry: industry.trim() || undefined,
      includeTitle,
    });
  };

  return (
    <div className="evidence-block" id="asset-intelligence" style={{ marginTop: 18 }}>
      <h4>
        ASSET INTELLIGENCE — PUBLIC RESEARCH (TINYFISH){" "}
        <span className={`status ${configured ? "mint" : "amber"}`}>{configured ? "PROVIDER READY" : "NOT CONFIGURED"}</span>
      </h4>
      <p className="panel-note">
        Research PUBLIC technical information about <code>{assetKey}</code> — standards, supplier and component references, industry documentation. The
        result is a source-linked DRAFT that must be reviewed by an authorized person before it can be associated with this asset. Public research never
        changes access rights, custody, approvals or any on-chain record.
      </p>

      {/* Privacy boundary */}
      <div className="evidence-block" style={{ marginTop: 12 }}>
        <h4>WHAT MAY LEAVE SAMPRAAN</h4>
        <p className="panel-note">
          Only explicitly approved public metadata is sent to the research provider:{" "}
          {(capabilities.data?.shareableFields ?? ["assetCategory", "researchQuestion", "keywords"]).map(field => SHAREABLE_LABELS[field] ?? field).join(", ")}.
          Never sent: asset files, CAD/engineering documents, source code, encryption keys or data keys, DID private keys, session tokens, RBAC/ABAC
          policies, internal URLs or private storage locations. The provider cannot approve anything, sign transactions or grant access.
        </p>
        <p className="panel-note">
          Generator: deterministic extraction from public pages (no language model is configured on this deployment), so every finding is a verbatim
          excerpt with its source, not a synthesis.
        </p>
      </div>

      {!classifiedForResearch && (
        <p className="panel-note" role="alert">
          <AlertTriangle size={12} /> This asset is classified <b>{classification}</b>. External public research is restricted to PUBLIC and CONTROLLED
          assets, so the backend will refuse a research request.
        </p>
      )}

      {!configured && !capabilities.isLoading && (
        <p className="panel-note" role="alert">
          <AlertTriangle size={12} /> Asset Intelligence is not configured on this deployment (the server-side research credential is unset). The
          workflow below is visible but cannot run — no request will be simulated.
        </p>
      )}

      {/* A. Research action */}
      <div className="sampraan-field" style={{ marginTop: 12 }}>
        <label className="sampraan-label" htmlFor="ai-question">
          RESEARCH QUESTION (PUBLIC INFORMATION ONLY)
        </label>
        <input
          id="ai-question"
          className="sampraan-input"
          value={question}
          maxLength={300}
          onChange={event => setQuestion(event.target.value)}
          placeholder="Which public IEC standards apply to industrial motor controller design?"
          disabled={start.isPending}
        />
      </div>
      <div className="form-grid-2">
        <div className="sampraan-field">
          <label className="sampraan-label" htmlFor="ai-keywords">
            PUBLIC KEYWORDS (COMMA SEPARATED, OPTIONAL)
          </label>
          <input
            id="ai-keywords"
            className="sampraan-input"
            value={keywords}
            onChange={event => setKeywords(event.target.value)}
            placeholder="IEC 61800, variable frequency drive"
            disabled={start.isPending}
          />
        </div>
        <div className="sampraan-field">
          <label className="sampraan-label" htmlFor="ai-industry">
            INDUSTRY / CONTEXT (OPTIONAL)
          </label>
          <input
            id="ai-industry"
            className="sampraan-input"
            value={industry}
            maxLength={80}
            onChange={event => setIndustry(event.target.value)}
            placeholder="Industrial automation"
            disabled={start.isPending}
          />
        </div>
      </div>
      <label className="panel-note" style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <input type="checkbox" checked={includeTitle} onChange={event => setIncludeTitle(event.target.checked)} disabled={start.isPending} />
        Include the asset&apos;s display title in the public metadata (off by default).
      </label>
      <div className="identity-actions" style={{ marginTop: 10 }}>
        <button
          type="button"
          className="action solid"
          onClick={submitResearch}
          disabled={start.isPending || !configured || !classifiedForResearch || question.trim().length < 12}
          title={
            !configured
              ? "The research provider is not configured on this deployment"
              : !classifiedForResearch
                ? "Only PUBLIC and CONTROLLED assets may be researched externally"
                : "Search public sources and draft a reviewable brief"
          }
        >
          <FileSearch size={14} /> {start.isPending ? "RESEARCHING…" : "Research This Asset"}
        </button>
        {history.isFetching && <span className="panel-note">Refreshing history…</span>}
      </div>

      {/* B. Progress */}
      {statusQuery.data && (
        <div className="evidence-block" style={{ marginTop: 14 }}>
          <h4>
            RESEARCH PROGRESS · {statusQuery.data.status.replaceAll("_", " ")}
          </h4>
          <div className="decision-proof">
            <div>
              <span>REQUEST</span>
              <code>{short(statusQuery.data.id)}</code>
            </div>
            <div>
              <span>STAGE</span>
              <code>{STAGE_LABELS[statusQuery.data.stage] ?? statusQuery.data.stage}</code>
            </div>
            <div>
              <span>SOURCES</span>
              <code>{statusQuery.data.fetchedSourceCount}</code>
            </div>
            <div>
              <span>SHARED</span>
              <code>{((statusQuery.data.sharedFields ?? []) as string[]).join(", ") || "—"}</code>
            </div>
          </div>
          <ul className="permission-list" style={{ marginTop: 10 }}>
            {(capabilities.data?.stages ?? []).map(stage => {
              const timeline = (statusQuery.data?.stageTimeline ?? []) as { stage: string; at: string }[];
              const reached = timeline.some(entry => entry.stage === stage);
              return (
                <li key={stage} className={reached ? "can" : "cannot"}>
                  <span className="glyph">{reached ? "✓" : "·"}</span>
                  {STAGE_LABELS[stage] ?? stage}
                </li>
              );
            })}
            {statusQuery.data.status === "FAILED" && statusQuery.data.failureReason && (
              <li className="cannot">
                <span className="glyph">✕</span>
                {statusQuery.data.failureReason}
              </li>
            )}
          </ul>
        </div>
      )}

      {/* C. Results */}
      {result && (
        <div className="evidence-block" style={{ marginTop: 14 }}>
          <h4>RESEARCH RESULTS</h4>
          {!result.briefs.length && !result.sources.length && (
            <p className="panel-note">
              {statusQuery.data?.status === "FAILED"
                ? "This run failed before a brief could be produced. No draft was created."
                : "No brief or sources have been recorded for this request yet."}
            </p>
          )}

          {!!result.sources.length && (
            <div className="sampraan-table-wrap" style={{ marginTop: 8, maxHeight: 280, overflow: "auto" }}>
              <table className="sampraan-table">
                <thead>
                  <tr>
                    <th>REF</th>
                    <th>TITLE</th>
                    <th>DOMAIN</th>
                    <th>RETRIEVED</th>
                    <th>SHA-256</th>
                    <th>OPEN</th>
                  </tr>
                </thead>
                <tbody>
                  {result.sources.map(source => (
                    <tr key={source.id}>
                      <td>
                        <b>{source.label}</b>
                      </td>
                      <td className="truncate" style={{ maxWidth: 220 }} title={source.title ?? undefined}>
                        {source.title ?? "(untitled)"}
                      </td>
                      <td>
                        <code>{source.domain}</code>
                      </td>
                      <td>{formatWhen(source.retrievedAt)}</td>
                      <td>
                        <code title={source.contentHash}>{short(source.contentHash)}</code>
                      </td>
                      <td>
                        <a href={source.url} target="_blank" rel="noreferrer noopener" title="Open the public source">
                          <ExternalLink size={13} />
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {currentBrief && (
            <>
              <div className="decision-proof" style={{ marginTop: 12 }}>
                <div>
                  <span>BRIEF</span>
                  <code>
                    rev {currentBrief.revision} · {currentBrief.status}
                  </code>
                </div>
                <div>
                  <span>GENERATOR</span>
                  <code>{currentBrief.generator}</code>
                </div>
                <div>
                  <span>HASH</span>
                  <code title={currentBrief.briefHash}>{short(currentBrief.briefHash)}</code>
                </div>
                <div>
                  <span>REVIEWER</span>
                  <code>
                    {currentBrief.reviewerIdentityId ? identityNameById[currentBrief.reviewerIdentityId] ?? "—" : "PENDING HUMAN REVIEW"}
                  </code>
                </div>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 10, alignItems: "center" }}>
                <span className={`status ${statusTone(currentBrief.status)}`}>{currentBrief.status.replaceAll("_", " ")}</span>
                {unverified && (
                  <span className="status red" title="The sources do not independently corroborate each other">
                    <AlertTriangle size={11} /> UNVERIFIED — NO INDEPENDENT CORROBORATION
                  </span>
                )}
                {currentBrief.onChainTxHash && <span className="status mint">ON-CHAIN {short(currentBrief.onChainTxHash)}</span>}
              </div>

              {editing ? (
                <div className="sampraan-field" style={{ marginTop: 10 }}>
                  <label className="sampraan-label" htmlFor="ai-draft">
                    DRAFT CONTENT (CREATES A NEW REVISION — THE PREVIOUS ONE IS PRESERVED)
                  </label>
                  <textarea
                    id="ai-draft"
                    className="sampraan-input"
                    rows={12}
                    value={draftText}
                    onChange={event => setDraftText(event.target.value)}
                    spellCheck={false}
                  />
                  <div className="identity-actions" style={{ marginTop: 8 }}>
                    <button
                      type="button"
                      className="action solid"
                      disabled={editDraft.isPending || draftText.trim().length < 20}
                      onClick={() => editDraft.mutate({ briefId: currentBrief.id, content: draftText })}
                    >
                      {editDraft.isPending ? "SAVING…" : "Save Revision"}
                    </button>
                    <button type="button" className="action text" onClick={() => setEditing(false)} disabled={editDraft.isPending}>
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <pre
                  style={{
                    marginTop: 10,
                    padding: 14,
                    overflow: "auto",
                    maxHeight: 420,
                    borderRadius: 8,
                    background: "var(--surface-2, rgba(127,127,127,.08))",
                    fontSize: 12,
                    lineHeight: 1.55,
                    whiteSpace: "pre-wrap",
                    wordBreak: "break-word",
                    fontFamily: "var(--mono, monospace)",
                  }}
                >
                  {currentBrief.content}
                </pre>
              )}

              {/* D. Review workflow */}
              <div className="identity-actions" style={{ marginTop: 10, flexWrap: "wrap" }}>
                {currentBrief.status === "DRAFT" && (
                  <button
                    type="button"
                    className="action"
                    disabled={editDraft.isPending}
                    onClick={() => {
                      setDraftText(currentBrief.content);
                      setEditing(true);
                    }}
                  >
                    <BookOpen size={14} /> Edit Draft
                  </button>
                )}
                {currentBrief.status === "DRAFT" && !isRequester && (
                  <>
                    <input
                      className="sampraan-input"
                      style={{ maxWidth: 260 }}
                      value={decisionNote}
                      onChange={event => setDecisionNote(event.target.value)}
                      placeholder="Review note (optional)"
                      maxLength={300}
                      aria-label="Review note"
                    />
                    <button
                      type="button"
                      className="action solid"
                      disabled={approve.isPending}
                      onClick={() => approve.mutate({ briefId: currentBrief.id, note: decisionNote.trim() || undefined })}
                    >
                      <ShieldCheck size={14} /> {approve.isPending ? "APPROVING…" : "Approve Brief"}
                    </button>
                    <button
                      type="button"
                      className="action"
                      disabled={reject.isPending || decisionNote.trim().length < 3}
                      title="A rejection reason of at least 3 characters is required"
                      onClick={() => reject.mutate({ briefId: currentBrief.id, reason: decisionNote.trim() })}
                    >
                      <XCircle size={14} /> {reject.isPending ? "REJECTING…" : "Reject"}
                    </button>
                  </>
                )}
                {currentBrief.status === "DRAFT" && isRequester && (
                  <span className="panel-note">
                    Separation of duties: the requester can edit the draft but cannot approve it. A different authorized reviewer must sign off.
                  </span>
                )}
                {currentBrief.status === "APPROVED" && (
                  <span className="panel-note">
                    <CheckCircle2 size={12} /> Approved by {identityNameById[currentBrief.reviewerIdentityId ?? ""] ?? "a reviewer"} on{" "}
                    {formatWhen(currentBrief.reviewedAt)}. Only the brief hash enters the governance-recording workflow.
                  </span>
                )}
              </div>

              {result.briefs.length > 1 && (
                <div className="sampraan-table-wrap" style={{ marginTop: 12, maxHeight: 220, overflow: "auto" }}>
                  <table className="sampraan-table">
                    <thead>
                      <tr>
                        <th>REVISION</th>
                        <th>STATUS</th>
                        <th>GENERATOR</th>
                        <th>HASH</th>
                        <th>CREATED</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.briefs.map(brief => (
                        <tr key={brief.id} className={brief.id === currentBrief.id ? "active" : ""}>
                          <td>rev {brief.revision}</td>
                          <td>
                            <span className={`status ${statusTone(brief.status)}`}>{brief.status}</span>
                          </td>
                          <td>
                            <code>{brief.generator}</code>
                          </td>
                          <td>
                            <code title={brief.briefHash}>{short(brief.briefHash)}</code>
                          </td>
                          <td>{formatWhen(brief.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* E. History */}
      <div className="sampraan-table-wrap" style={{ marginTop: 14, maxHeight: 300, overflow: "auto" }}>
        <table className="sampraan-table">
          <thead>
            <tr>
              <th>INITIATED BY</th>
              <th>QUESTION</th>
              <th>VERSION</th>
              <th>STATUS</th>
              <th>BRIEF</th>
              <th>REVIEWER</th>
              <th>WHEN</th>
            </tr>
          </thead>
          <tbody>
            {requests.map(request => (
              <tr
                key={request.id}
                className={request.id === activeRequestId ? "active" : ""}
                role="button"
                tabIndex={0}
                onClick={() => {
                  setSelectedRequestId(request.id);
                  setEditing(false);
                }}
                onKeyDown={event => {
                  if (event.key === "Enter") setSelectedRequestId(request.id);
                }}
                style={{ cursor: "pointer" }}
              >
                <td className="truncate" style={{ maxWidth: 150 }}>
                  {identityNameById[request.requestedByIdentityId] ?? "—"}
                </td>
                <td className="truncate" style={{ maxWidth: 260 }} title={request.question}>
                  {request.question}
                </td>
                <td>{request.assetVersionId ? short(request.assetVersionId) : "registry"}</td>
                <td>
                  <span className={`status ${statusTone(request.status)}`}>{request.status.replaceAll("_", " ")}</span>
                </td>
                <td>
                  {request.brief ? (
                    <code title={request.brief.briefHash}>
                      rev {request.brief.revision} · {request.brief.status}
                    </code>
                  ) : (
                    "—"
                  )}
                </td>
                <td className="truncate" style={{ maxWidth: 140 }}>
                  {request.brief?.reviewerIdentityId ? identityNameById[request.brief.reviewerIdentityId] ?? "—" : "—"}
                </td>
                <td>{formatWhen(request.createdAt)}</td>
              </tr>
            ))}
            {!requests.length && (
              <tr>
                <td colSpan={7}>
                  {history.isLoading ? "Loading research history…" : "No research runs for this asset yet — start one above."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {!!history.error && (
        <p className="panel-note" role="alert">
          Research history is unavailable ({history.error.message}). The backend decides who may read research for this asset.
        </p>
      )}
      <p className="panel-note" style={{ marginTop: 8 }}>
        <RefreshCw size={11} /> Every stage, source retrieval, edit and decision is written to the audit trail with the acting identity. TinyFish supplies
        public content only — SAMPRAAN makes every access and approval decision.
      </p>
    </div>
  );
}
