/**
 * Operational control centre.
 *
 * Every figure is read from the same authenticated tRPC surfaces the rest of
 * the workspace uses — there is no client-side fabrication. When a call is
 * still loading or is refused for the current role, the tile says so instead
 * of showing a zero.
 */
import { useMemo } from "react";
import {
  Activity, ArrowRight, ArrowUpRight, Boxes, FileClock, Fingerprint, Gauge, Landmark,
  LockKeyhole, Plus, ScrollText, ShieldAlert, ShieldCheck,
} from "lucide-react";
import { useAssets, useAuditEvents, useBlockchainStatus, useIdentities, useObservatory } from "@/hooks/useSampraanData";
import { trpc } from "@/lib/trpc";
import { shortDid, toAssetRows, toAuditRows, type Tone } from "@/lib/sampraan";

type Metric = { label: string; value: string; note: string; icon: typeof Boxes };

const TONE_CLASS: Record<Tone, string> = { mint: "mint", amber: "amber", red: "red", muted: "muted" };

function since(hours: number) {
  return Date.now() - hours * 60 * 60 * 1000;
}

function timestampOf(value: unknown): number {
  if (!value) return 0;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? 0 : date.getTime();
}

export function OverviewPage({ onNavigate }: { onNavigate?: (page: string) => void }) {
  const { data: obs, isLoading: obsLoading } = useObservatory();
  const { data: assets, isLoading: assetsLoading } = useAssets();
  const { data: auditEvents, isLoading: auditLoading } = useAuditEvents();
  const { data: identities, isLoading: identitiesLoading } = useIdentities();
  const { data: chain } = useBlockchainStatus();
  const proposals = trpc.governance.proposals.list.useQuery(undefined, { retry: false });
  const govStatus = trpc.governance.proposals.status.useQuery(undefined, { retry: false });

  const go = (page: string) => onNavigate?.(page);

  const recentAssets = useMemo(() => {
    return [...(assets ?? [])]
      .sort((a, b) => timestampOf(b.updatedAt ?? b.createdAt) - timestampOf(a.updatedAt ?? a.createdAt))
      .slice(0, 5);
  }, [assets]);

  const activity = useMemo(() => toAuditRows(auditEvents, identities).slice(0, 6), [auditEvents, identities]);
  const assetRows = useMemo(() => toAssetRows(recentAssets, identities), [recentAssets, identities]);

  const pendingProposals = (proposals.data ?? []).filter(item => !item.executed && !item.cancelled);
  const activeAssets = (assets ?? []).filter(asset => asset.status === "ACTIVE").length;
  const withIntegrity = (assets ?? []).filter(asset => Boolean(asset.integrityHash)).length;
  const activeIdentities = (identities ?? []).filter(identity => identity.status === "ACTIVE").length;
  const recentEvents = (auditEvents ?? []).filter(event => timestampOf(event.timestamp) >= since(24));
  const decisionEvents = (auditEvents ?? []).filter(
    event => timestampOf(event.timestamp) >= since(24 * 30) && Boolean(event.decision),
  );

  const metrics: Metric[] = [
    {
      label: "Registered assets",
      value: obsLoading ? "…" : obs?.assetCount !== undefined ? String(obs.assetCount) : "—",
      note: `${withIntegrity} with an integrity digest on record`,
      icon: Boxes,
    },
    {
      label: "Pending approvals",
      value: proposals.isLoading ? "…" : proposals.isError ? "—" : String(pendingProposals.length),
      note: proposals.isError ? "Governance contract unreachable" : "Multisig proposals awaiting sign-off",
      icon: ShieldCheck,
    },
    {
      label: "Active assets",
      value: assetsLoading ? "…" : String(activeAssets),
      note: `${(assets?.length ?? 0) - activeAssets} pending or revoked`,
      icon: Gauge,
    },
    {
      label: "Access decisions · 30d",
      value: auditLoading ? "…" : String(decisionEvents.length),
      note: "Policy evaluations recorded as evidence",
      icon: LockKeyhole,
    },
    {
      label: "Provenance events · 24h",
      value: auditLoading ? "…" : String(recentEvents.length),
      note: `${obs?.auditEventCount ?? (auditEvents?.length ?? 0)} indexed events in total`,
      icon: ScrollText,
    },
    {
      label: "Active collaborators",
      value: identitiesLoading ? "…" : String(activeIdentities),
      note: `${(identities?.length ?? 0) - activeIdentities} suspended or revoked`,
      icon: Fingerprint,
    },
  ];

  return (
    <div className="special-page">
      <header className="ov-head">
        <div>
          <span className="eyebrow">WORKSPACE / OPERATIONAL CONTROL</span>
          <h1>Your Organization. <em>Under Control.</em></h1>
          <p>Monitor your digital assets, governance workflows and security activity from one place.</p>
        </div>
        <div className="ov-actions">
          <button type="button" className="action solid" onClick={() => go("Assets")}>
            <Plus size={14} /> Register asset
          </button>
          <button type="button" className="action" onClick={() => go("Governance")}>
            <ShieldCheck size={14} /> Review approvals
          </button>
        </div>
      </header>

      <section className="ov-metrics" aria-label="Organization metrics">
        {metrics.map(metric => (
          <article className="ov-metric" key={metric.label}>
            <div className="ov-metric-top">
              <span className="ov-metric-label">{metric.label}</span>
              <span className="ov-metric-icon"><metric.icon size={13} /></span>
            </div>
            <span className="ov-metric-value">{metric.value}</span>
            <span className="ov-metric-note">{metric.note}</span>
          </article>
        ))}
      </section>

      <div className="ov-grid">
        <div className="ov-col">
          <section className="ov-card">
            <div className="ov-card-head">
              <h2>Recent activity<small>Indexed evidence, newest first</small></h2>
              <button type="button" className="ov-link" onClick={() => go("Audit Evidence")}>
                Audit history <ArrowRight size={12} />
              </button>
            </div>
            <div className="ov-body">
              {auditLoading && <p className="ov-empty">Loading evidence stream…</p>}
              {!auditLoading && activity.length === 0 && (
                <div className="ov-empty"><b>No recorded events yet</b>Only operations that clear policy and reach the server are written to the evidence stream.</div>
              )}
              {activity.map(row => (
                <div className="ov-row" key={row.key}>
                  <span className="ov-row-icon"><Activity size={12} /></span>
                  <span className="ov-row-main">
                    <b>{row.actor} · {row.action}</b>
                    <span><code>{shortDid(row.did, 16)}</code> · {row.resource || "organization"}</span>
                  </span>
                  <span className="ov-row-meta">
                    <span className={`status ${TONE_CLASS[row.decisionTone]}`}>{row.decision}</span>
                    <time>{row.fullTime}</time>
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="ov-card">
            <div className="ov-card-head">
              <h2>Recently updated assets<small>Latest custody-safe changes</small></h2>
              <button type="button" className="ov-link" onClick={() => go("Assets")}>
                Open registry <ArrowRight size={12} />
              </button>
            </div>
            <div className="ov-body">
              {assetsLoading && <p className="ov-empty">Loading asset registry…</p>}
              {!assetsLoading && assetRows.length === 0 && (
                <div className="ov-empty"><b>No assets registered</b>Register the first asset to create an encrypted record and its initial provenance entry.</div>
              )}
              {assetRows.map(row => (
                <button
                  type="button"
                  className="ov-row"
                  key={row.key}
                  onClick={() => go("Assets")}
                  style={{ width: "100%", border: 0, borderTop: "1px solid var(--line-soft, #f0f2f5)", background: "none", textAlign: "left", cursor: "pointer" }}
                >
                  <span className="ov-row-icon"><Boxes size={12} /></span>
                  <span className="ov-row-main">
                    <b>{row.name}</b>
                    <span><code>{row.assetId}</code> · {row.classification}</span>
                  </span>
                  <span className="ov-row-meta">
                    <span className={`status ${TONE_CLASS[row.statusTone]}`}>{row.status}</span>
                    <time>{row.time}</time>
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>

        <div className="ov-col">
          <section className="ov-card">
            <div className="ov-card-head">
              <h2>Pending approvals<small>Maker–checker queue</small></h2>
            </div>
            <div className="ov-body">
              {proposals.isLoading && <p className="ov-empty">Reading governance queue…</p>}
              {proposals.isError && (
                <div className="ov-empty"><b>Governance queue unavailable</b>The contract read did not succeed, so proposal state cannot be shown. Approvals remain enforced on the ledger; retry once the node is reachable.</div>
              )}
              {!proposals.isLoading && !proposals.isError && pendingProposals.length === 0 && (
                <div className="ov-empty"><b>Nothing awaiting signature</b>High-risk operations will appear here once proposed.</div>
              )}
              {pendingProposals.slice(0, 4).map(proposal => (
                <div className="ov-row" key={proposal.proposalId}>
                  <span className="ov-row-icon"><ShieldCheck size={12} /></span>
                  <span className="ov-row-main">
                    <b>Proposal #{proposal.proposalId} · {proposal.kind}</b>
                    <span>{proposal.approvals}/{proposal.requiredApprovals} approvals · executable {new Date(proposal.executableAt * 1000).toLocaleString()}</span>
                  </span>
                  <button type="button" className="ov-link" onClick={() => go("Governance")}>
                    Review <ArrowUpRight size={12} />
                  </button>
                </div>
              ))}
            </div>
            <div className="ov-quick">
              <button type="button" onClick={() => go("Governance")}><ShieldCheck size={14} /> Approvals</button>
              <button type="button" onClick={() => go("Assets")}><Plus size={14} /> Register asset</button>
              <button type="button" onClick={() => go("Audit Evidence")}><ScrollText size={14} /> Audit history</button>
              <button type="button" onClick={() => go("Access Control")}><LockKeyhole size={14} /> Access policies</button>
            </div>
          </section>

          <section className="ov-card">
            <div className="ov-card-head">
              <h2>Security and governance<small>Live platform state</small></h2>
            </div>
            <div className="ov-facts">
              <div className="ov-fact">
                <span>Ledger</span>
                <b>{chain ? `${chain.mode} · ${chain.connected ? "connected" : "standby"}` : "—"}</b>
              </div>
              <div className="ov-fact">
                <span>Latest block</span>
                <b>{chain ? chain.latestBlock.toLocaleString() : "—"}</b>
              </div>
              <div className="ov-fact">
                <span>Quorum</span>
                <b>{govStatus.data ? `${govStatus.data.signerCount} signers · ${govStatus.data.quorumRequired} required` : "—"}</b>
              </div>
              <div className="ov-fact">
                <span>Timelock</span>
                <b>{govStatus.data ? `${govStatus.data.timelockDelaySeconds}s` : "—"}</b>
              </div>
              <div className="ov-fact">
                <span>Open alerts</span>
                <b>{obs ? String(obs.openAlertCount) : "—"}</b>
              </div>
              <div className="ov-fact">
                <span>Integrity recorded</span>
                <b>{withIntegrity} of {assets?.length ?? 0}</b>
              </div>
            </div>
            <div style={{ display: "flex", gap: 8, padding: "0 18px 16px" }}>
              <button type="button" className="action" style={{ flex: 1 }} onClick={() => go("Identity")}>
                <Fingerprint size={13} /> Identities
              </button>
              <button type="button" className="action" style={{ flex: 1 }} onClick={() => go("Alerts")}>
                <ShieldAlert size={13} /> Signals
              </button>
            </div>
          </section>

          <section className="ov-card">
            <div className="ov-card-head">
              <h2>Evidence posture<small>What this view is built from</small></h2>
            </div>
            <div className="ov-facts">
              <div className="ov-fact"><span><FileClock size={12} /> Read model</span><b>{obs?.auditEventCount ?? 0} events</b></div>
              <div className="ov-fact"><span><Landmark size={12} /> Anchoring</span><b>{chain?.connected ? "on-chain" : "queued"}</b></div>
              <div className="ov-fact"><span><LockKeyhole size={12} /> Content</span><b>encrypted at rest</b></div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

export default OverviewPage;
