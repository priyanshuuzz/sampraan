/**
 * Authenticated application shell.
 *
 * Navigation is grouped, every target is an existing workspace surface, and
 * nothing here enforces authorization: the server re-checks every call. The
 * shell only reflects session state (identity, role, ledger reachability) and
 * gives an operator one consistent frame for every screen.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  Bell, Boxes, ChevronsLeft, ChevronsRight, Copy, FileCheck2, Fingerprint, Gauge, Landmark,
  LockKeyhole, LogOut, Menu, PackageCheck, ScrollText, Settings2, ShieldAlert, ShieldCheck, Sparkles, UserCog, X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useAuth } from "@/_core/hooks/useAuth";
import { useBlockchainStatus, useIdentities, useObservatory } from "@/hooks/useSampraanData";
import { shortDid } from "@/lib/sampraan";
import { BRAND } from "@/lib/brand";
import { BrandMark, ThemeToggle } from "@/components/brand";
import { toast } from "sonner";

export type NavTarget = { key: string; intent?: string };

type NavItem = { label: string; icon: LucideIcon; key: string; intent?: string; hint: string };
type NavGroup = { label: string; items: NavItem[] };

const NAV: NavGroup[] = [
  {
    label: "Workspace",
    items: [
      { label: "Overview", icon: Gauge, key: "Overview", hint: "Control centre" },
      { label: "Assets", icon: Boxes, key: "Assets", hint: "Registry and detail" },
    ],
  },
  {
    label: "Governance",
    items: [
      { label: "Approvals", icon: ShieldCheck, key: "Governance", hint: "Maker–checker queues" },
      { label: "Evidence Packs", icon: PackageCheck, key: "Compliance", hint: "Sealed compliance evidence" },
      { label: "Audit History", icon: FileCheck2, key: "Audit Evidence", hint: "Evidence stream" },
    ],
  },
  {
    label: "Security",
    items: [
      { label: "Identity Management", icon: Fingerprint, key: "Identity", hint: "DIDs and key status" },
      { label: "Access Policies", icon: LockKeyhole, key: "Access Control", hint: "RBAC and ABAC" },
      { label: "Alerts", icon: ShieldAlert, key: "Alerts", hint: "Signals and investigation" },
      { label: "Administration", icon: UserCog, key: "Administration", hint: "Roles and matrix" },
    ],
  },
  {
    label: "Intelligence",
    items: [
      { label: "Asset Intelligence", icon: Sparkles, key: "Assets", intent: "intelligence", hint: "Public research briefs" },
    ],
  },
  {
    label: "Configuration",
    items: [
      { label: "Organization Settings", icon: Settings2, key: "Settings", hint: "Network and session" },
    ],
  },
];

const PAGE_TITLES: Record<string, { title: string; crumb: string }> = {
  Overview: { title: "Overview", crumb: "Workspace" },
  Assets: { title: "Assets", crumb: "Workspace" },
  "Access Control": { title: "Access policies", crumb: "Security" },
  Governance: { title: "Approvals", crumb: "Governance" },
  Compliance: { title: "Evidence packs", crumb: "Governance" },
  "Audit Evidence": { title: "Audit history", crumb: "Governance" },
  Administration: { title: "Administration", crumb: "Security" },
  Identity: { title: "Identity management", crumb: "Security" },
  Intelligence: { title: "Security signals", crumb: "Security" },
  Alerts: { title: "Alerts", crumb: "Security" },
  Settings: { title: "Organization settings", crumb: "Configuration" },
};

export function AppShell({ page, intent, onNavigate, children }: { page: string; intent?: string; onNavigate: (target: NavTarget) => void; children: ReactNode }) {
  const { user, logout } = useAuth();
  const { data: identities } = useIdentities();
  const { data: obs } = useObservatory();
  const { data: chain } = useBlockchainStatus();
  const [collapsed, setCollapsed] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("sampraan.sidebar") === "collapsed";
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const me = user ? identities?.find(item => item.linkedUserId === user.id) : undefined;
  const role = user ? (user.role === "admin" ? "ADMIN" : (me?.roles?.[0] ?? "USER")) : "USER";
  const org = me?.organization ?? "Your organization";
  const openAlerts = obs?.openAlertCount ?? 0;
  const chainLive = chain?.connected ?? false;

  useEffect(() => {
    window.localStorage.setItem("sampraan.sidebar", collapsed ? "collapsed" : "expanded");
  }, [collapsed]);

  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const meta = intent === "intelligence"
    ? { title: "Asset intelligence", crumb: "Intelligence" }
    : PAGE_TITLES[page] ?? { title: page, crumb: "Workspace" };
  const initials = useMemo(() => {
    const source = (me?.displayName ?? user?.name ?? user?.email ?? "S").trim();
    return source.split(/\s+/).slice(0, 2).map(part => part[0]?.toUpperCase() ?? "").join("") || "S";
  }, [me?.displayName, user?.email, user?.name]);

  const nav = (target: NavTarget) => {
    onNavigate(target);
    setMobileOpen(false);
    setMenuOpen(false);
  };
  const isActive = (item: NavItem) => item.key === page && (item.intent ?? undefined) === (intent ?? undefined);
  const copyDid = () => {
    if (!me?.did) return;
    void navigator.clipboard?.writeText(me.did).then(() => toast.success("DID copied"));
  };

  const sidebar = (
    <>
      <div className="shell-side-brand">
        <BrandMark size={28} />
        {!collapsed && (
          <span className="shell-side-wordmark">
            <b>{BRAND.productName}</b>
            <small>Asset trust platform</small>
          </span>
        )}
        <button
          type="button"
          className="shell-collapse"
          onClick={() => setCollapsed(value => !value)}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
        </button>
        <button type="button" className="shell-close-mobile" onClick={() => setMobileOpen(false)} aria-label="Close navigation">
          <X size={16} />
        </button>
      </div>

      <button
        type="button"
        className="shell-workspace"
        onClick={() => nav({ key: "Settings" })}
        title={`${org} · organization settings`}
      >
        <span className="shell-workspace-avatar">{org.slice(0, 2).toUpperCase()}</span>
        {!collapsed && (
          <span className="shell-workspace-copy">
            <b>{org}</b>
            <small>{BRAND.workspaceLabel}</small>
          </span>
        )}
      </button>

      <nav className="shell-nav" aria-label="Workspace navigation">
        {NAV.map(group => (
          <div className="shell-nav-group" key={group.label}>
            {!collapsed && <span className="shell-nav-label">{group.label}</span>}
            {group.items.map(item => (
              <button
                type="button"
                key={`${group.label}-${item.label}`}
                className={`shell-link ${isActive(item) ? "active" : ""}`}
                onClick={() => nav({ key: item.key, intent: item.intent })}
                title={collapsed ? item.label : undefined}
                aria-current={isActive(item) ? "page" : undefined}
              >
                <item.icon size={16} />
                {!collapsed && <span>{item.label}</span>}
                {!collapsed && item.key === "Alerts" && openAlerts > 0 && <i className="shell-link-count">{openAlerts}</i>}
              </button>
            ))}
          </div>
        ))}
      </nav>

      <div className="shell-side-foot">
        <div
          className={`shell-chain ${chainLive ? "live" : "idle"}`}
          title={chain ? `${chain.network} · ${chain.mode} · chain ${chain.chainId}` : "Contacting the ledger"}
        >
          <i aria-hidden="true" />
          {!collapsed && (
            <span>
              <b>{chainLive ? "Ledger live" : "Ledger standby"}</b>
              <small>{chain ? `${chain.mode} · block ${chain.latestBlock.toLocaleString()}` : "—"}</small>
            </span>
          )}
        </div>
        {!collapsed && <p className="shell-version">Session secured · evidence on</p>}
      </div>
    </>
  );

  return (
    <div className={`shell ${collapsed ? "collapsed" : ""}`}>
      <aside className="shell-sidebar">{sidebar}</aside>
      {mobileOpen && <div className="shell-scrim" onClick={() => setMobileOpen(false)} aria-hidden="true" />}
      <aside className={`shell-sidebar mobile ${mobileOpen ? "open" : ""}`}>{sidebar}</aside>

      <div className="shell-main">
        <header className="shell-topbar">
          <button
            type="button"
            className="shell-burger"
            onClick={() => {
              setCollapsed(false);
              setMobileOpen(true);
            }}
            aria-label="Open navigation"
            aria-expanded={mobileOpen}
          >
            <Menu size={18} />
          </button>
          <div className="shell-crumbs" aria-label="Breadcrumb">
            <span>{meta.crumb}</span>
            <i aria-hidden="true">/</i>
            <b>{meta.title}</b>
          </div>
          <div className="shell-top-actions">
            <button
              type="button"
              className="shell-bell"
              onClick={() => nav({ key: "Alerts" })}
              aria-label={openAlerts ? `${openAlerts} open alerts` : "Alerts"}
              title={openAlerts ? `${openAlerts} open alert${openAlerts === 1 ? "" : "s"}` : "No open alerts"}
            >
              <Bell size={17} />
              {openAlerts > 0 && <i className="shell-bell-dot" />}
            </button>
            <ThemeToggle compact />
            <div className="shell-account" ref={menuRef}>
              <button
                type="button"
                className="shell-account-btn"
                onClick={() => setMenuOpen(value => !value)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
              >
                <span className="shell-avatar">{initials}</span>
                <span className="shell-account-copy">
                  <b>{me?.displayName ?? user?.name ?? user?.email ?? "Operator"}</b>
                  <small>{role}</small>
                </span>
              </button>
              {menuOpen && (
                <div className="shell-menu" role="menu">
                  <div className="shell-menu-head">
                    <b>{me?.displayName ?? user?.email ?? "Operator"}</b>
                    <small>{org}</small>
                  </div>
                  <div className="shell-menu-row">
                    <span>Role</span>
                    <code>{role}</code>
                  </div>
                  <div className="shell-menu-row">
                    <span>DID</span>
                    <code title={me?.did}>{me?.did ? shortDid(me.did, 14) : "not linked"}</code>
                  </div>
                  <button type="button" role="menuitem" className="shell-menu-action" onClick={copyDid} disabled={!me?.did}>
                    <Copy size={14} /> Copy DID
                  </button>
                  <button type="button" role="menuitem" className="shell-menu-action" onClick={() => nav({ key: "Identity" })}>
                    <Fingerprint size={14} /> Identity and keys
                  </button>
                  <button type="button" role="menuitem" className="shell-menu-action" onClick={() => nav({ key: "Settings" })}>
                    <Settings2 size={14} /> Session settings
                  </button>
                  <button type="button" role="menuitem" className="shell-menu-action danger" onClick={() => void logout()}>
                    <LogOut size={14} /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="shell-content" id="workspace-main">
          {children}
        </main>
        <footer className="shell-foot">
          <span>
            <Landmark size={12} /> {BRAND.productName} · organization-independent asset trust platform
          </span>
          <span>
            <ScrollText size={12} /> Every protected action is recorded as evidence
          </span>
        </footer>
      </div>
    </div>
  );
}

export default AppShell;
