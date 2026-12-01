/**
 * Compliance evidence packs.
 *
 * A real workflow over the existing M1 API: choose categories, preview the
 * collected evidence, create a pack, re-verify its hash, and export JSON or
 * Markdown. Every call goes through the server procedure, which resolves the
 * organization from the authenticated identity; this page never invents scope.
 *
 * The page is role-aware for clarity only — the backend independently refuses
 * a USER session, and the UI renders that refusal instead of hiding it.
 */
import { useMemo, useState } from "react";
import {
  AlertTriangle, ArrowRight, Check, FileJson, FileText, Fingerprint,
  PackageCheck, Plus, RefreshCw, ShieldCheck, X,
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { useAssets, useIdentities } from "@/hooks/useSampraanData";
import {
  advisoryHeading, countsSummary, dayToIso, exportFilename, formatIso, gapSummary,
  verificationLabel, verificationTone,
  type ComplianceTone, type EvidenceCategory, type EvidencePack, type EvidencePackSummary,
} from "@/lib/compliance";

const TONE_CLASS: Record<ComplianceTone, string> = { mint: "mint", amber: "amber", red: "red", muted: "muted" };

const ALL_CATEGORIES: EvidenceCategory[] = [
  "ASSET_REGISTRATION",
  "ASSET_VERSION",
  "PROVENANCE",
  "CUSTODY",
  "APPROVAL",
  "ACCESS_DECISION",
  "AUDIT_EVENT",
  "BLOCKCHAIN_REFERENCE",
  "INTEGRITY_VERIFICATION",
];

function Status({ children, tone = "mint", title }: { children: React.ReactNode; tone?: ComplianceTone; title?: string }) {
  return <span className={`status ${TONE_CLASS[tone]}`} title={title}><i />{children}</span>;
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return <div className="eyebrow">{children}</div>;
}

function Action({
  children, kind = "outline", onClick, disabled, title,
}: {
  children: React.ReactNode; kind?: "outline" | "solid" | "text"; onClick?: () => void; disabled?: boolean; title?: string;
}) {
  return (
    <button type="button" className={`action ${kind}`} onClick={onClick} disabled={disabled} title={title} aria-busy={disabled || undefined}>
      {children}
    </button>
  );
}

function downloadText(filename: string, content: string, contentType: string) {
  const blob = new Blob([content], { type: contentType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/** Pack detail: verification, exports and the full item inventory. */
function PackDetail({ packId, onClose }: { packId: string; onClose: () => void }) {
  const utils = trpc.useUtils();
  const { data: pack, isLoading, error } = trpc.compliance.get.useQuery({ packId }, { retry: false });
  const [verification, setVerification] = useState<
    { valid: boolean; storedHash: string; recomputedHash: string; verifiedAt: string; itemCount: number } | null
  >(null);
  const [verifying, setVerifying] = useState(false);
  const exportMutation = trpc.compliance.export.useMutation();

  const runVerify = async () => {
    setVerifying(true);
    try {
      const result = await utils.compliance.verify.fetch({ packId });
      setVerification(result);
      toast[result.valid ? "success" : "error"](result.valid ? "Pack hash matches" : "Pack hash does not match", {
        description: result.valid
          ? "The stored evidence set is unchanged since generation."
          : "The stored pack was altered after generation. Do not rely on it as evidence.",
      });
    } catch (cause) {
      toast.error("Verification failed", { description: cause instanceof Error ? cause.message : "Unexpected error" });
    } finally {
      setVerifying(false);
    }
  };

  const runExport = async (format: "json" | "markdown") => {
    try {
      const exported = await exportMutation.mutateAsync({ packId, format });
      downloadText(exportFilename(packId, format), exported.content, exported.contentType);
      void utils.compliance.list.invalidate();
      void utils.compliance.get.invalidate({ packId });
      toast.success(`${format === "json" ? "JSON" : "Markdown"} export downloaded`, {
        description: `Content hash ${exported.contentHash.slice(0, 16)}… · export is recorded in the audit trail.`,
      });
    } catch (cause) {
      toast.error("Export refused", { description: cause instanceof Error ? cause.message : "Unexpected error" });
    }
  };

  if (isLoading) {
    return <section className="ev-card"><p className="ev-muted">Loading pack…</p></section>;
  }
  if (error || !pack) {
    return (
      <section className="ev-card" role="alert">
        <p className="ev-muted">Pack unavailable ({error instanceof Error ? error.message : "not found"}).</p>
        <Action onClick={onClose}>Close</Action>
      </section>
    );
  }

  return (
    <section className="ev-card" aria-label="Evidence pack detail">
      <header className="ev-card-head">
        <div>
          <Eyebrow>EVIDENCE PACK / {pack.organization}</Eyebrow>
          <h2><PackageCheck size={16} /> {pack.packId}</h2>
          <p className="ev-muted">
            Generated {formatIso(pack.generatedAt)} · requested by <code>{pack.requestedBy.actorReference}</code>
            {pack.exportedAt ? ` · last exported ${formatIso(pack.exportedAt)} (${pack.exportCount}×)` : " · never exported"}
          </p>
        </div>
        <button type="button" className="ev-close" onClick={onClose} aria-label="Close pack detail"><X size={15} /></button>
      </header>

      <div className="ev-hash">
        <div><span>INTEGRITY HASH (SHA-256)</span><code title={pack.integrityHash}>{pack.integrityHash}</code></div>
        <div className="ev-hash-actions">
          <Action onClick={() => void runVerify()} disabled={verifying} title="Recompute the hash from the stored evidence set">
            <RefreshCw size={13} /> {verifying ? "VERIFYING…" : "Verify integrity"}
          </Action>
          <Action onClick={() => void runExport("json")} disabled={exportMutation.isPending} title="Download the machine-readable artifact">
            <FileJson size={13} /> JSON
          </Action>
          <Action onClick={() => void runExport("markdown")} disabled={exportMutation.isPending} title="Download the human-readable report">
            <FileText size={13} /> Markdown
          </Action>
        </div>
      </div>

      {verification && (
        <div className={`ev-verify ${verification.valid ? "ok" : "bad"}`} role="status">
          {verification.valid ? <Check size={15} /> : <AlertTriangle size={15} />}
          <div>
            <b>{verification.valid ? "INTEGRITY VERIFIED" : "TAMPER DETECTED"}</b>
            <small>
              stored <code>{verification.storedHash.slice(0, 20)}…</code> · recomputed{" "}
              <code>{verification.recomputedHash.slice(0, 20)}…</code> · {verification.itemCount} item(s) ·{" "}
              {formatIso(verification.verifiedAt)}
            </small>
            <small>
              This check covers the pack's own evidence set. It does not re-query the ledger and does not verify individual
              transactions.
            </small>
          </div>
        </div>
      )}

      <div className="ev-counts">
        <div><span>ITEMS</span><b>{pack.contents.counts.items}</b></div>
        <div><span>ANCHORED</span><b>{pack.contents.counts.anchored}</b></div>
        <div><span>RECORDED</span><b>{pack.contents.counts.recorded}</b></div>
        <div><span>ASSETS</span><b>{pack.contents.counts.assets}</b></div>
        <div><span>GAPS</span><b>{pack.contents.counts.unavailableCategories}</b></div>
      </div>

      {pack.contents.unavailable.length > 0 && (
        <div className="ev-gaps" role="status">
          <Eyebrow>UNAVAILABLE EVIDENCE ({pack.contents.unavailable.length})</Eyebrow>
          <ul>
            {pack.contents.unavailable.map(gap => (
              <li key={gap.category}><b>{gap.category.replaceAll("_", " ")}</b> — {gap.reason}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="ev-table-wrap">
        <table className="sampraan-table">
          <thead>
            <tr><th>EVIDENCE ID</th><th>CATEGORY</th><th>STATUS</th><th>OCCURRED</th><th>SOURCE REFERENCE</th><th>TX / BLOCK</th></tr>
          </thead>
          <tbody>
            {pack.contents.items.map(item => (
              <tr key={item.evidenceId}>
                <td title={item.evidenceId}><code>{item.evidenceId}</code></td>
                <td>{item.category.replaceAll("_", " ")}</td>
                <td>
                  <Status tone={verificationTone(item.verification.status)} title={item.verification.note}>
                    {verificationLabel(item.verification.status)}
                  </Status>
                </td>
                <td>{formatIso(item.occurredAt)}</td>
                <td title={item.source.reference}><code>{item.source.reference}</code></td>
                <td>{item.transactionHash ? `${item.transactionHash.slice(0, 12)}… / #${item.blockNumber ?? "—"}` : "—"}</td>
              </tr>
            ))}
            {pack.contents.items.length === 0 && (
              <tr><td colSpan={6}>No evidence items were collected for this scope. The gaps above explain why.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <details className="ev-statements">
        <summary>Evidence statements ({pack.contents.items.length})</summary>
        <ul>
          {pack.contents.items.map(item => (
            <li key={`${item.evidenceId}-statement`}>
              <b>{verificationLabel(item.verification.status)}</b> · {item.statement}
            </li>
          ))}
        </ul>
      </details>

      <div className="ev-advisory">
        <Eyebrow>{advisoryHeading(pack.advisory)}</Eyebrow>
        <p>{pack.advisory.text}</p>
        <small>
          provider <code>{pack.advisory.providerId}</code> · model <code>{pack.advisory.model}</code> · grounding{" "}
          <code>{pack.advisory.grounding}</code> · {pack.advisory.degraded ? "degraded" : "model-backed"} · {pack.advisory.latencyMs}ms
        </small>
        <small>This narrative is advisory. It is excluded from the integrity hash and is never compliance evidence.</small>
      </div>

      <details className="ev-limitations">
        <summary>Declared limitations ({pack.contents.limitations.length})</summary>
        <ul>{pack.contents.limitations.map(limit => <li key={limit}>{limit}</li>)}</ul>
      </details>
    </section>
  );
}

function PackRow({ pack, active, onOpen }: { pack: EvidencePackSummary; active: boolean; onOpen: () => void }) {
  return (
    <button type="button" className={`ev-row ${active ? "active" : ""}`} onClick={onOpen} title={`Open ${pack.packId}`}>
      <span className="ev-row-main">
        <b>{pack.packId}</b>
        <small>{formatIso(pack.generatedAt)} · {pack.categories.length} categor{pack.categories.length === 1 ? "y" : "ies"}</small>
      </span>
      <span className="ev-row-counts">{countsSummary(pack.counts)}</span>
      <span className="ev-row-hash"><code title={pack.integrityHash}>{pack.integrityHash.slice(0, 12)}…</code></span>
      <Status tone={pack.exportCount > 0 ? "mint" : "muted"}>{pack.exportCount > 0 ? `EXPORTED ${pack.exportCount}×` : "NOT EXPORTED"}</Status>
    </button>
  );
}

export function CompliancePage() {
  const { user } = useAuth();
  const { data: identities } = useIdentities();
  const { data: assets } = useAssets();
  const utils = trpc.useUtils();

  const me = user ? identities?.find(identity => identity.linkedUserId === user.id) : undefined;
  const roles = user?.role === "admin" ? ["ADMIN"] : (me?.roles ?? []);
  const canAccess = roles.includes("ADMIN") || roles.includes("AUDITOR");
  const organization = me?.organization ?? "your organization";

  const [selectedCategories, setSelectedCategories] = useState<EvidenceCategory[]>(ALL_CATEGORIES);
  const [assetRowId, setAssetRowId] = useState("");
  const [fromDay, setFromDay] = useState("");
  const [toDay, setToDay] = useState("");
  const [preview, setPreview] = useState<EvidencePack | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [selectedPack, setSelectedPack] = useState<string | null>(null);

  const categoriesQuery = trpc.compliance.categories.useQuery(undefined, { enabled: canAccess, retry: false });
  const packsQuery = trpc.compliance.list.useQuery({ limit: 50 }, { enabled: canAccess, retry: false });
  const createMutation = trpc.compliance.create.useMutation();

  const labels = useMemo(() => {
    const map = new Map<string, string>();
    for (const category of categoriesQuery.data ?? []) map.set(category.id, category.label);
    return map;
  }, [categoriesQuery.data]);

  const scope = useMemo(() => {
    const from = dayToIso(fromDay, "start");
    const to = dayToIso(toDay, "end");
    return {
      categories: selectedCategories,
      ...(assetRowId ? { assetRowIds: [assetRowId] } : {}),
      ...(from ? { from } : {}),
      ...(to ? { to } : {}),
    };
  }, [selectedCategories, assetRowId, fromDay, toDay]);

  const scopeProblem = useMemo(() => {
    if (selectedCategories.length === 0) return "Select at least one evidence category.";
    if (fromDay && toDay && fromDay > toDay) return "The start date is after the end date.";
    return null;
  }, [selectedCategories.length, fromDay, toDay]);

  const toggleCategory = (category: EvidenceCategory) => {
    setSelectedCategories(current =>
      current.includes(category) ? current.filter(item => item !== category) : [...current, category],
    );
    setPreview(null);
  };

  const runPreview = async () => {
    if (scopeProblem) return;
    setPreviewing(true);
    try {
      const result = await utils.compliance.preview.fetch(scope);
      setPreview({
        packId: "(preview)",
        organization: result.organization,
        generatedAt: new Date().toISOString(),
        requestedBy: { identityId: "", actorReference: "(preview)" },
        integrityHash: result.integrityHash,
        contents: result.contents,
        advisory: result.advisory,
        exportedAt: null,
        exportCount: 0,
      });
    } catch (cause) {
      setPreview(null);
      toast.error("Preview refused", { description: cause instanceof Error ? cause.message : "Unexpected error" });
    } finally {
      setPreviewing(false);
    }
  };

  const createPack = async () => {
    if (scopeProblem) return;
    try {
      const pack = await createMutation.mutateAsync(scope);
      setSelectedPack(pack.packId);
      setPreview(null);
      void utils.compliance.list.invalidate();
      toast.success("Evidence pack created", {
        description: `${pack.packId} · ${countsSummary(pack.contents.counts)}. Creation is recorded in the audit trail.`,
      });
    } catch (cause) {
      toast.error("Pack creation refused", { description: cause instanceof Error ? cause.message : "Unexpected error" });
    }
  };

  return (
    <div className="special-page ev-page">
      <div className="special-heading">
        <div>
          <Eyebrow>GOVERNANCE / COMPLIANCE EVIDENCE</Eyebrow>
          <h1>Compliance evidence packs</h1>
          <p>
            Assemble a read-only, hash-sealed record of what SAMPRAAN already holds for {organization}. Every pack is
            organization-scoped and independently re-verifiable after export.
          </p>
        </div>
        <Status tone={canAccess ? "mint" : "amber"}>{canAccess ? "AUDITOR / ADMIN SCOPE" : "ROLE REQUIRED"}</Status>
      </div>

      <div className="ev-disclaimer" role="note">
        <AlertTriangle size={16} />
        <span>
          <b>No compliance certification is implied.</b> A pack documents recorded evidence and its own integrity. Items marked
          RECORDED are application records; items marked ANCHORED carry a stored chain receipt that is not re-verified against
          the ledger when the pack is generated.
        </span>
      </div>

      {!canAccess && (
        <section className="ev-card ev-denied" role="alert">
          <ShieldCheck size={22} />
          <div>
            <h2>Evidence packs require the ADMIN or AUDITOR role</h2>
            <p className="ev-muted">
              Your current identity roles are {roles.length ? roles.join(", ") : "not assigned"}. The server refuses every
              evidence procedure for this session — the page shows the refusal rather than hiding the feature. Ask an
              administrator to assign the role from Identity management.
            </p>
            {!user && <p className="ev-muted">Sign in to load your organization scope.</p>}
          </div>
        </section>
      )}

      {canAccess && (
        <div className="ev-layout">
          <div className="ev-col">
            <section className="ev-card">
              <header className="ev-card-head">
                <div>
                  <Eyebrow>STEP 1 / SCOPE</Eyebrow>
                  <h2>Choose what to evidence</h2>
                </div>
              </header>

              <div className="ev-categories" role="group" aria-label="Evidence categories">
                {ALL_CATEGORIES.map(category => {
                  const active = selectedCategories.includes(category);
                  return (
                    <button
                      type="button"
                      key={category}
                      className={`ev-chip ${active ? "on" : ""}`}
                      aria-pressed={active}
                      onClick={() => toggleCategory(category)}
                      title={labels.get(category) ?? category}
                    >
                      {active ? "✓ " : ""}{labels.get(category) ?? category.replaceAll("_", " ").toLowerCase()}
                    </button>
                  );
                })}
              </div>

              <div className="ev-fields">
                <label className="sampraan-field">
                  <span className="sampraan-label">ASSET SCOPE</span>
                  <select className="sampraan-select" value={assetRowId} onChange={event => { setAssetRowId(event.target.value); setPreview(null); }}>
                    <option value="">All {organization} assets ({(assets ?? []).length})</option>
                    {(assets ?? []).map(asset => (
                      <option key={asset.id} value={asset.id}>{asset.assetId} · {asset.name}</option>
                    ))}
                  </select>
                </label>
                <label className="sampraan-field">
                  <span className="sampraan-label">FROM (OPTIONAL)</span>
                  <input type="date" className="sampraan-input" value={fromDay} onChange={event => { setFromDay(event.target.value); setPreview(null); }} />
                </label>
                <label className="sampraan-field">
                  <span className="sampraan-label">TO (OPTIONAL)</span>
                  <input type="date" className="sampraan-input" value={toDay} onChange={event => { setToDay(event.target.value); setPreview(null); }} />
                </label>
              </div>

              {scopeProblem && <p className="sampraan-field-error" role="alert">{scopeProblem}</p>}

              <div className="ev-actions">
                <Action onClick={() => void runPreview()} disabled={previewing || !!scopeProblem} title="Collect and hash without persisting">
                  <Fingerprint size={13} /> {previewing ? "COLLECTING…" : "Preview evidence"}
                </Action>
                <Action kind="solid" onClick={() => void createPack()} disabled={createMutation.isPending || !!scopeProblem} title="Persist a sealed evidence pack">
                  <Plus size={13} /> {createMutation.isPending ? "SEALING PACK…" : "Create pack"}
                </Action>
              </div>
              <p className="ev-muted">
                Preview never calls a model and never writes an audit row. Creation stores the pack, seals it with a sha256 hash
                and records the action.
              </p>
            </section>

            {preview && (
              <section className="ev-card" aria-label="Evidence preview">
                <header className="ev-card-head">
                  <div>
                    <Eyebrow>STEP 2 / PREVIEW — NOT YET STORED</Eyebrow>
                    <h2>What the pack would contain</h2>
                  </div>
                  <Status tone="amber">PREVIEW</Status>
                </header>
                <div className="ev-counts">
                  <div><span>ITEMS</span><b>{preview.contents.counts.items}</b></div>
                  <div><span>ANCHORED</span><b>{preview.contents.counts.anchored}</b></div>
                  <div><span>RECORDED</span><b>{preview.contents.counts.recorded}</b></div>
                  <div><span>ASSETS</span><b>{preview.contents.counts.assets}</b></div>
                  <div><span>GAPS</span><b>{preview.contents.counts.unavailableCategories}</b></div>
                </div>
                <div className="ev-hash">
                  <div><span>WOULD-BE INTEGRITY HASH</span><code>{preview.integrityHash}</code></div>
                </div>
                <p className="ev-muted">{gapSummary(preview.contents)}</p>
                {preview.contents.unavailable.length > 0 && (
                  <ul className="ev-gap-list">
                    {preview.contents.unavailable.map(gap => (
                      <li key={gap.category}><b>{gap.category.replaceAll("_", " ")}</b> — {gap.reason}</li>
                    ))}
                  </ul>
                )}
                <div className="ev-advisory">
                  <Eyebrow>{advisoryHeading(preview.advisory)}</Eyebrow>
                  <p>{preview.advisory.text}</p>
                  <small>Preview uses the deterministic narrative; a model is only consulted when a pack is created.</small>
                </div>
                <Action kind="solid" onClick={() => void createPack()} disabled={createMutation.isPending}>
                  <ArrowRight size={13} /> Create this pack
                </Action>
              </section>
            )}
          </div>

          <div className="ev-col">
            <section className="ev-card">
              <header className="ev-card-head">
                <div>
                  <Eyebrow>PACK REGISTRY / {organization}</Eyebrow>
                  <h2>Generated packs</h2>
                </div>
                <Action onClick={() => void utils.compliance.list.invalidate()} disabled={packsQuery.isFetching} title="Refresh the pack list">
                  <RefreshCw size={13} /> Refresh
                </Action>
              </header>

              {packsQuery.isLoading && <p className="ev-muted">Loading packs…</p>}
              {packsQuery.error && (
                <p className="ev-muted" role="alert">
                  Pack registry unavailable ({packsQuery.error.message}).
                </p>
              )}
              {!packsQuery.isLoading && !packsQuery.error && (packsQuery.data ?? []).length === 0 && (
                <div className="ev-empty">
                  <PackageCheck size={20} />
                  <b>No evidence packs yet</b>
                  <small>Select categories and create the first pack. Nothing is generated automatically.</small>
                </div>
              )}

              <div className="ev-rows">
                {(packsQuery.data ?? []).map(pack => (
                  <PackRow
                    key={pack.packId}
                    pack={pack}
                    active={selectedPack === pack.packId}
                    onOpen={() => setSelectedPack(pack.packId)}
                  />
                ))}
              </div>
            </section>

            {selectedPack && <PackDetail packId={selectedPack} onClose={() => setSelectedPack(null)} />}
          </div>
        </div>
      )}
    </div>
  );
}

export default CompliancePage;
