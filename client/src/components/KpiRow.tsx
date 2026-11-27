/**
 * Dashboard KPI cards.
 *
 * Every number is read from an existing query. When a query is still loading
 * the card shows a placeholder instead of a zero, and nothing is estimated.
 */
import { Boxes, Fingerprint, ScrollText, ShieldAlert } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useAssets, useAuditEvents, useObservatory } from "@/hooks/useSampraanData";

type Kpi = { label: string; value: string; note: string; icon: LucideIcon; target: string };

export function KpiRow({ onNavigate }: { onNavigate?: (page: string) => void }) {
  const { data: obs, isLoading: obsLoading } = useObservatory();
  const { data: assets, isLoading: assetsLoading } = useAssets();
  const { data: events, isLoading: eventsLoading } = useAuditEvents();

  const since = Date.now() - 24 * 60 * 60 * 1000;
  const recentEvents = (events ?? []).filter(event => {
    const stamp = event.timestamp ? new Date(event.timestamp).getTime() : Number.NaN;
    return Number.isFinite(stamp) ? stamp >= since : false;
  }).length;
  const activeAssets = (assets ?? []).filter(asset => asset.status === "ACTIVE").length;
  const openSignals = obs?.openAlertCount ?? 0;

  const cards: Kpi[] = [
    {
      label: "Assets",
      value: obsLoading ? "…" : String(obs?.assetCount ?? 0),
      note: assetsLoading ? "loading registry" : `${activeAssets} active · ${(assets?.length ?? 0) - activeAssets} under review`,
      icon: Boxes,
      target: "Assets",
    },
    {
      label: "Identities",
      value: obsLoading ? "…" : String(obs?.identityCount ?? 0),
      note: "registered DID operators",
      icon: Fingerprint,
      target: "Identity",
    },
    {
      label: "Evidence · 24h",
      value: eventsLoading ? "…" : String(recentEvents),
      note: `${obs?.auditEventCount ?? 0} recorded in total`,
      icon: ScrollText,
      target: "Audit Evidence",
    },
    {
      label: "Open signals",
      value: obsLoading ? "…" : String(openSignals),
      note: openSignals ? "rule-based · needs review" : "nothing raised",
      icon: ShieldAlert,
      target: "Alerts",
    },
  ];

  return (
    <div className="kpi-row">
      {cards.map(card => (
        <button type="button" key={card.label} className="kpi-card" onClick={() => onNavigate?.(card.target)} title={`Open ${card.target}`}>
          <span className="kpi-top">
            <span className="kpi-label">{card.label}</span>
            <span className="kpi-icon"><card.icon size={15} /></span>
          </span>
          <strong className="kpi-value">{card.value}</strong>
          <small className="kpi-note">{card.note}</small>
        </button>
      ))}
    </div>
  );
}

export default KpiRow;
