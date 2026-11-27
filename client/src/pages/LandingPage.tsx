/**
 * SAMPRAAN — public product site.
 *
 * Product-first composition: a restrained compact header, a centered editorial
 * hero, and realistic application previews for each capability. The hero and
 * the lifecycle section are interactive demonstrations of the real request
 * path; every preview is explicitly labelled as illustrative — no live
 * transactions or statistics are invented anywhere on this page.
 */
import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent, ReactNode } from "react";
import {
  ArrowRight,
  Boxes,
  Check,
  ChevronDown,
  ChevronRight,
  CircleDot,
  FileCheck2,
  FileLock2,
  Fingerprint,
  GitBranch,
  Globe2,
  KeyRound,
  Layers3,
  Link2,
  LockKeyhole,
  Menu,
  Pause,
  Play,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { BRAND } from "@/lib/brand";
import { BrandMark, ThemeToggle } from "@/components/brand";

/* ------------------------------------------------------------------ nav -- */

type MenuItem = { label: string; href: string; detail: string };
const MENUS: { label: string; href?: string; items?: MenuItem[] }[] = [
  {
    label: "Platform",
    items: [
      { label: "Digital asset management", href: "#assets", detail: "One registry, one lifecycle, every version." },
      { label: "Identity and access", href: "#identity", detail: "DID identity with RBAC and contextual ABAC." },
      { label: "Provenance", href: "#provenance", detail: "Verifiable evidence for every action." },
      { label: "Encrypted storage", href: "#storage", detail: "Encrypted off-chain content, on-chain digests." },
      { label: "Asset intelligence", href: "#intelligence", detail: "Public research, human-approved briefs." },
    ],
  },
  {
    label: "Solutions",
    items: [
      { label: "Engineering and R&D", href: "#assets", detail: "Firmware, design data and test records under one policy." },
      { label: "Manufacturing", href: "#identity", detail: "Supplier access that is scoped, named and expiring." },
      { label: "Research institutions", href: "#provenance", detail: "Long-lived projects with defensible version history." },
      { label: "External partners", href: "#identity", detail: "Reviewer access without giving up custody." },
    ],
  },
  { label: "Security", href: "#security" },
  {
    label: "Resources",
    items: [
      { label: "Architecture", href: "#architecture", detail: "Identity, policy, application, off-chain and on-chain." },
      { label: "Platform capabilities", href: "#capabilities", detail: "The eight capabilities behind the product." },
      { label: "Storage model", href: "#storage", detail: "Why content never touches the ledger." },
      { label: "Research workflow", href: "#intelligence", detail: "Draft, review and approval before trust." },
    ],
  },
];

const MOBILE_LINKS = [
  { label: "Platform", href: "#assets" },
  { label: "Identity and access", href: "#identity" },
  { label: "Provenance", href: "#provenance" },
  { label: "Encrypted storage", href: "#storage" },
  { label: "Security", href: "#security" },
  { label: "Architecture", href: "#architecture" },
];

function NavMenu({ active }: { active: string }) {
  const [open, setOpen] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement | null>(null);
  const isCurrent = (href?: string) => Boolean(href && href === `#${active}`);

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(null);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <nav className="nav" aria-label="Primary" ref={ref}>
      {MENUS.map(menu => {
        if (!menu.items) {
          return (
            <a
              key={menu.label}
              className={`nav-link ${isCurrent(menu.href) ? "is-active" : ""}`}
              href={menu.href}
              aria-current={isCurrent(menu.href) ? "location" : undefined}
            >
              {menu.label}
            </a>
          );
        }
        const isOpen = open === menu.label;
        const isActive = menu.items.some(item => isCurrent(item.href));
        return (
          <div className="nav-item" key={menu.label}>
            <button
              type="button"
              className={`nav-link ${isActive ? "is-active" : ""}`}
              aria-expanded={isOpen}
              aria-haspopup="true"
              onClick={() => setOpen(current => (current === menu.label ? null : menu.label))}
            >
              {menu.label}
              <ChevronDown size={13} aria-hidden="true" />
            </button>
            {isOpen && (
              <div className="nav-menu">
                {menu.items.map(item => (
                  <a key={item.label} href={item.href} onClick={() => setOpen(null)}>
                    <b>{item.label}</b>
                    <span>{item.detail}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}

/* ------------------------------------------------------- app chrome mock -- */

const FRAME_NAV: { group: string; items: { label: string; icon: typeof Boxes }[] }[] = [
  {
    group: "Workspace",
    items: [
      { label: "Overview", icon: Layers3 },
      { label: "Assets", icon: Boxes },
      { label: "Identity", icon: Fingerprint },
      { label: "Access policy", icon: LockKeyhole },
    ],
  },
  {
    group: "Governance",
    items: [
      { label: "Approvals", icon: ShieldCheck },
      { label: "Provenance", icon: Link2 },
      { label: "Audit history", icon: FileCheck2 },
    ],
  },
];

function Frame({
  path,
  crumb,
  active = "Assets",
  children,
  caption = "Product preview · illustrative data — not a live workspace.",
}: {
  path: string;
  crumb: string;
  active?: string;
  children: ReactNode;
  caption?: string;
}) {
  return (
    <figure className="frame-figure">
      <div className="frame">
        <div className="frame-chrome">
          <span className="frame-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="frame-url">{path}</span>
          <span className="frame-brand" aria-hidden="true">
            {BRAND.productName}
          </span>
        </div>
        <div className="frame-body">
          <aside className="frame-side" aria-hidden="true">
            <div className="frame-side-brand">
              <BrandMark size={18} />
              <b>{BRAND.productName}</b>
            </div>
            {FRAME_NAV.map(group => (
              <div className="frame-nav-group" key={group.group}>
                <span className="frame-nav-label">{group.group}</span>
                {group.items.map(item => (
                  <span className={item.label === active ? "frame-nav-item on" : "frame-nav-item"} key={item.label}>
                    <item.icon size={12} /> {item.label}
                  </span>
                ))}
              </div>
            ))}
          </aside>
          <div className="frame-main">
            <div className="frame-top">
              <div className="frame-crumb">
                Workspace <ChevronRight size={11} /> <b>{crumb}</b>
              </div>
              <span className="frame-user">
                <i>RM</i> Manager
              </span>
            </div>
            {children}
          </div>
        </div>
      </div>
      <figcaption className="frame-caption">{caption}</figcaption>
    </figure>
  );
}

function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "ok" | "warn" | "blue" }) {
  return <span className={`pv-badge ${tone}`}>{children}</span>;
}

/* ----------------------------------------------------- hero: request trace -- */

/**
 * One governed request, five stages. The visitor can step through it by hand;
 * left alone it advances once and stops. Motion is opt-out, values are
 * explicitly illustrative and the sequence mirrors the real server path
 * (identity → policy → storage → integrity → provenance).
 */
const TRACE: {
  label: string;
  service: string;
  title: string;
  detail: string;
  steps: string[];
  evidence: [string, string][];
  result: string;
  tone: "ok" | "blue";
}[] = [
  {
    label: "Identity",
    service: "did-auth",
    title: "Identity verification",
    detail: "The operator proves control of a registered DID before anything else is considered.",
    steps: [
      "Purpose- and audience-bound challenge issued",
      "Signature verified against the DID document",
      "Nonce spent on first use — replay refused",
    ],
    evidence: [
      ["Subject", "R. Menon"],
      ["DID", "did:sampraan:…7d3"],
      ["Key status", "active · rotated 12 Mar"],
      ["Challenge", "8f2c…41ab"],
      ["Session", "step-up · 4 min"],
    ],
    result: "Verified",
    tone: "ok",
  },
  {
    label: "Policy",
    service: "policy-engine",
    title: "Access policy evaluation",
    detail: "Role permission and request context are joined, then a decision is written with its reason.",
    steps: [
      "Role permission resolved for asset:transfer",
      "Classification and custody context matched",
      "Decision persisted with the rule that produced it",
    ],
    evidence: [
      ["RBAC", "asset:transfer · MANAGER"],
      ["ABAC", "Controlled · custodian match"],
      ["Risk", "elevated · step-up held"],
      ["Decision", "ALLOW"],
      ["Reference", "dec-4417"],
    ],
    result: "ALLOW",
    tone: "blue",
  },
  {
    label: "Retrieval",
    service: "storage",
    title: "Encrypted asset retrieval",
    detail: "Only after an ALLOW does the platform fetch ciphertext and unwrap the version key.",
    steps: [
      "Single-use grant issued to this request",
      "Ciphertext fetched from the Kubo node",
      "Data key unwrapped in memory, never persisted",
    ],
    evidence: [
      ["Asset", "AST-2026-0142 v4.2"],
      ["Object", "ipfs · bafy…k2m9"],
      ["Cipher", "AES-256-GCM"],
      ["Grant", "single use · 60 s"],
      ["Bytes on ledger", "0"],
    ],
    result: "Fetched",
    tone: "ok",
  },
  {
    label: "Integrity",
    service: "verifier",
    title: "Integrity verification",
    detail: "The decrypted content is hashed again and compared with the committed digest.",
    steps: [
      "Plaintext re-hashed after decryption",
      "Digest compared to the on-chain commitment",
      "A mismatch would refuse the read and raise an alert",
    ],
    evidence: [
      ["Digest", "sha256 9f2c…41ab"],
      ["Committed", "token #142 · chain 4224"],
      ["Recompute", "match"],
      ["Elapsed", "118 ms"],
      ["Result", "content untouched"],
    ],
    result: "Match",
    tone: "ok",
  },
  {
    label: "Provenance",
    service: "registry",
    title: "Provenance recording",
    detail: "The access event is anchored to the ledger so the trail survives the session.",
    steps: [
      "Access event appended to the asset trail",
      "Digest anchored through the registry contract",
      "Evidence available in audit history",
    ],
    evidence: [
      ["Event", "access.granted"],
      ["Actor", "did:sampraan:…7d3"],
      ["Transaction", "0x8f21…a4d0"],
      ["Consensus", "QBFT · immediate finality"],
      ["Trail", "5 events · 1 asset"],
    ],
    result: "Anchored",
    tone: "ok",
  },
];

function HeroDemo() {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false);
  }, []);

  // Advance once through the trace, then stop: no perpetual motion.
  useEffect(() => {
    if (!playing) return;
    if (index >= TRACE.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setIndex(value => Math.min(value + 1, TRACE.length - 1)), 2800);
    return () => window.clearTimeout(timer);
  }, [playing, index]);

  const step = TRACE[index];

  const select = (next: number) => {
    setPlaying(false);
    setIndex(next);
  };

  const onStepKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const last = TRACE.length - 1;
    let next = index;
    if (event.key === "ArrowRight") next = index === last ? 0 : index + 1;
    else if (event.key === "ArrowLeft") next = index === 0 ? last : index - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else return;
    event.preventDefault();
    select(next);
    document.getElementById(`hp-tab-${next}`)?.focus();
  };

  return (
    <Frame path="sampraan.app/workspace/assets/AST-2026-0142" crumb="Assets" caption="Interactive request trace · illustrative values.">
      <div className="pv-head">
        <div>
          <h3>Request trace</h3>
          <p>Transfer custody · AST-2026-0142</p>
        </div>
        <div className="pv-head-actions">
          <Badge tone="blue">Preview</Badge>
          <button type="button" className="hp-play" onClick={() => setPlaying(value => !value)} aria-pressed={playing}>
            {playing ? <Pause size={11} aria-hidden="true" /> : <Play size={11} aria-hidden="true" />}
            {playing ? "Pause" : "Play"}
          </button>
        </div>
      </div>

      <div className="hp-steps" role="tablist" aria-label="Request stages" onKeyDown={onStepKey}>
        {TRACE.map((item, i) => (
          <button
            key={item.label}
            type="button"
            role="tab"
            id={`hp-tab-${i}`}
            aria-controls="hp-panel"
            aria-selected={i === index}
            tabIndex={i === index ? 0 : -1}
            className={`hp-step ${i === index ? "on" : ""} ${i < index ? "done" : ""}`}
            onClick={() => select(i)}
          >
            <span className="hp-step-n" aria-hidden="true">
              {i < index ? <Check size={10} /> : String(i + 1).padStart(2, "0")}
            </span>
            <span className="hp-step-label">{item.label}</span>
          </button>
        ))}
      </div>
      <div className="hp-progress" aria-hidden="true">
        <i style={{ width: `${((index + 1) / TRACE.length) * 100}%` }} />
      </div>

      <div className="hp-stage" key={index} id="hp-panel" role="tabpanel" aria-labelledby={`hp-tab-${index}`} tabIndex={0}>
        <div className="hp-stage-main">
          <span className="hp-kicker">{step.service}</span>
          <h4>{step.title}</h4>
          <p>{step.detail}</p>
          <ul className="hp-checks">
            {step.steps.map(line => (
              <li key={line}>
                <Check size={12} aria-hidden="true" /> {line}
              </li>
            ))}
          </ul>
        </div>
        <div className="hp-stage-side">
          <span className="hp-side-label">Evidence at this step</span>
          <dl>
            {step.evidence.map(([term, value]) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <span className={`pv-badge ${step.tone}`}>{step.result}</span>
        </div>
      </div>

      <div className="hp-trace">
        <span className="hp-trace-label">
          <Link2 size={12} aria-hidden="true" /> Request trace
        </span>
        <code>req-4417 · AST-2026-0142</code>
        <span className="hp-trace-meta">
          {String(index + 1).padStart(2, "0")} / {String(TRACE.length).padStart(2, "0")} · step-up session
        </span>
      </div>
      <p className="pv-footnote">Illustrative request trace — a product preview, not live chain activity.</p>
    </Frame>
  );
}

function AssetLifecyclePreview() {
  return (
    <Frame path="sampraan.app/workspace/assets/versions" crumb="Assets" caption="Product preview · illustrative data.">
      <div className="pv-head">
        <div>
          <h3>Version history</h3>
          <p>Flight-control firmware bundle · 9 versions</p>
        </div>
        <div className="pv-head-actions">
          <span className="pv-ghost">Compare</span>
          <span className="pv-solid">Add version</span>
        </div>
      </div>
      <div className="pv-table pv-table-version">
        <div className="pv-tr pv-th">
          <span>Version</span>
          <span>Submitted by</span>
          <span>Classification</span>
          <span>Custodian</span>
          <span>Integrity</span>
        </div>
        {[
          ["v4.2", "R. Menon", "Controlled", "Operations", "sha256 9f2c", "Approved", "ok"],
          ["v4.1", "R. Menon", "Controlled", "Operations", "sha256 71a0", "Superseded", "neutral"],
          ["v4.0", "A. Iyer", "Restricted", "Design ops", "sha256 4c8d", "Superseded", "neutral"],
          ["v3.6", "S. Rao", "Restricted", "Design ops", "sha256 2ba7", "Approved", "ok"],
        ].map(row => (
          <div className="pv-tr" key={row[0]}>
            <span>
              <b>{row[0]}</b>
              <small className={row[6] === "ok" ? "ok" : undefined}>{row[5]}</small>
            </span>
            <span>{row[1]}</span>
            <span>{row[2]}</span>
            <span>{row[3]}</span>
            <span className="mono">{row[4]}</span>
          </div>
        ))}
      </div>
      <div className="pv-strip">
        <span>
          <LockKeyhole size={12} /> Each version keeps its own data key, CID and digest
        </span>
        <span className="mono">9 versions · 9 objects</span>
      </div>
    </Frame>
  );
}

/* ------------------------------------------------- interactive lifecycle -- */

const STAGES = [
  {
    label: "Created",
    record: "asset.created",
    what: "An operator registers the asset with a name, classification and owner. Content is encrypted and stored before the record is committed, so an asset never exists without its digest.",
    who: "Asset owner registers. The server resolves classification; the browser cannot assert it.",
    evidence: "Registration event, owner DID, resolved classification, first digest and IPFS reference.",
    capability: "Digital asset management",
  },
  {
    label: "Versioned",
    record: "asset.version.added",
    what: "A new revision is uploaded as its own version. It receives a fresh data key, its own CID and its own digest, and the previous revision is retained unchanged.",
    who: "Contributor uploads. The custodian team holds the version key for the asset.",
    evidence: "Version number, uploader DID, per-version key reference, new digest, timestamps.",
    capability: "Version governance",
  },
  {
    label: "Reviewed",
    record: "version.reviewed",
    what: "A named reviewer inspects content and integrity. The platform refuses a review by the same identity that submitted the version.",
    who: "Reviewer, a different identity from the submitter, with the reviewer role on that classification.",
    evidence: "Review decision, reviewer DID, recomputed digest, comment and the policy context in force.",
    capability: "Maker–checker approval",
  },
  {
    label: "Approved",
    record: "version.approved",
    what: "Approval records the decision together with the role and contextual facts that allowed it, so the outcome can be re-read later without guessing.",
    who: "Approver with authority over the classification; the policy engine writes the decision.",
    evidence: "Decision reference, role match, ABAC context, approver signature, ledger transaction.",
    capability: "RBAC and contextual ABAC",
  },
  {
    label: "Shared",
    record: "access.granted",
    what: "Access is granted to a named identity or role, scoped to a purpose and time window. Custody can move in the same workflow, under quorum where the policy requires it.",
    who: "Custodian grants. Recipient identity is verified before any key is released.",
    evidence: "Grant scope, expiry, recipient DID, decision reference, custody transfer event.",
    capability: "Custody management",
  },
  {
    label: "Verified",
    record: "integrity.verified",
    what: "Any identity with authority can recompute the digest and compare it to the commitment on the ledger. Verification never requires reading the content.",
    who: "An authorized verifier, or the audit process, against the permissioned Besu network.",
    evidence: "Recomputed digest, on-chain commitment, match result, verification timestamp.",
    capability: "Blockchain provenance",
  },
];

function LifecycleDemo() {
  const [active, setActive] = useState(0);
  const stage = STAGES[active];

  const select = (next: number) => {
    setActive(next);
    document.getElementById(`lc-tab-${next}`)?.focus();
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const last = STAGES.length - 1;
    let next = active;
    if (event.key === "ArrowRight") next = active === last ? 0 : active + 1;
    else if (event.key === "ArrowLeft") next = active === 0 ? last : active - 1;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = last;
    else return;
    event.preventDefault();
    select(next);
  };

  return (
    <div className="lc">
      <div className="lc-head">
        <span className="lc-eyebrow">Lifecycle</span>
        <h3>One asset, six governed states.</h3>
        <p>Select a stage to see what happens, who acts, what evidence is written and which capability enforces it.</p>
      </div>

      <div className="lc-rail" role="tablist" aria-label="Asset lifecycle stages" onKeyDown={onKeyDown}>
        {STAGES.map((item, i) => (
          <button
            key={item.label}
            type="button"
            role="tab"
            id={`lc-tab-${i}`}
            aria-controls="lc-panel"
            aria-selected={i === active}
            tabIndex={i === active ? 0 : -1}
            className={`lc-node ${i === active ? "on" : ""} ${i < active ? "past" : ""}`}
            onClick={() => setActive(i)}
          >
            <span className="lc-dot" aria-hidden="true">
              {i < active ? <Check size={10} /> : String(i + 1)}
            </span>
            <span className="lc-word">{item.label}</span>
          </button>
        ))}
      </div>

      <div className="lc-panel" key={stage.label} id="lc-panel" role="tabpanel" aria-labelledby={`lc-tab-${active}`}>
        <div className="lc-what">
          <span className="lc-kicker">
            Stage {String(active + 1).padStart(2, "0")} · {stage.record}
          </span>
          <h4>{stage.label}</h4>
          <p>{stage.what}</p>
        </div>
        <dl className="lc-facts">
          <div>
            <dt>Who is involved</dt>
            <dd>{stage.who}</dd>
          </div>
          <div>
            <dt>Evidence recorded</dt>
            <dd>{stage.evidence}</dd>
          </div>
          <div>
            <dt>Capability</dt>
            <dd>{stage.capability}</dd>
          </div>
        </dl>
      </div>
      <p className="lc-note">Illustrative lifecycle. Every stage maps to behaviour implemented in this codebase.</p>
    </div>
  );
}

function AccessPreview() {
  return (
    <Frame path="sampraan.app/workspace/access" crumb="Access policy" active="Access policy" caption="Product preview · illustrative data.">
      <div className="pv-head">
        <div>
          <h3>Access decision</h3>
          <p>Transfer custody · AST-2026-0142</p>
        </div>
        <Badge tone="blue">Policy evaluated</Badge>
      </div>
      <div className="pv-access">
        <div className="pv-identity">
          <span className="pv-identity-label">Requesting identity</span>
          <div className="pv-identity-row">
            <span className="pv-avatar">RM</span>
            <div>
              <b>R. Menon</b>
              <code>did:sampraan:operator-7d3</code>
            </div>
            <Badge tone="ok">Authenticated</Badge>
          </div>
          <div className="pv-roles">
            <span>MANAGER</span>
            <span>CUSTODIAN</span>
          </div>
          <dl className="pv-mini">
            <div>
              <dt>Key status</dt>
              <dd>Active · rotated 12 Mar</dd>
            </div>
            <div>
              <dt>Session</dt>
              <dd>Step-up verified</dd>
            </div>
          </dl>
        </div>
        <div className="pv-decision">
          <div className="pv-decision-head">
            <Badge tone="ok">ALLOW</Badge>
            <code>dec-4417</code>
          </div>
          <p className="pv-decision-why">Role permission matched, classification permits transfer, recipient identity active on-chain.</p>
          <ol className="pv-timeline">
            <li>
              <i className="ok" />
              <div>
                <b>DID challenge verified</b>
                <span>Purpose-bound signature · single use</span>
              </div>
              <time>14:11</time>
            </li>
            <li>
              <i className="ok" />
              <div>
                <b>RBAC matched</b>
                <span>asset:transfer · MANAGER</span>
              </div>
              <time>14:11</time>
            </li>
            <li>
              <i className="ok" />
              <div>
                <b>ABAC context passed</b>
                <span>Classification Controlled · custodian match</span>
              </div>
              <time>14:12</time>
            </li>
            <li>
              <i className="blue" />
              <div>
                <b>Contract re-verification</b>
                <span>Roles and identity status checked on-chain</span>
              </div>
              <time>14:12</time>
            </li>
          </ol>
        </div>
      </div>
    </Frame>
  );
}

function ProvenancePreview() {
  return (
    <Frame path="sampraan.app/workspace/provenance" crumb="Provenance" active="Provenance" caption="Product preview · illustrative evidence trail.">
      <div className="pv-head">
        <div>
          <h3>Provenance</h3>
          <p>AST-2026-0142 · complete activity trail</p>
        </div>
        <Badge tone="ok">Chain verified</Badge>
      </div>
      <ol className="pv-prov">
        {[
          ["Asset created", "Registered by A. Iyer · classification set server-side", "12 Mar 09:14", "0x8f21…a4d0", "ok"],
          ["Version submitted", "v4.2 uploaded by R. Menon · encrypted before storage", "12 Mar 11:02", "0x2c7b…91fe", "ok"],
          ["Reviewer approved", "M. Das · integrity digest re-computed and matched", "12 Mar 13:26", "0x71aa…3c58", "ok"],
          ["Access event", "Read granted to reviewer role · policy ALLOW", "12 Mar 14:12", "—", "blue"],
          ["Custody transferred", "Design ops → Operations team · maker–checker approved", "12 Mar 16:40", "0x5d09…7b21", "ok"],
        ].map(([title, detail, when, tx, tone]) => (
          <li key={title}>
            <i className={tone} />
            <div>
              <b>{title}</b>
              <span>{detail}</span>
            </div>
            <div className="pv-prov-meta">
              <time>{when}</time>
              <code>{tx}</code>
            </div>
          </li>
        ))}
      </ol>
      <div className="pv-strip">
        <span>
          <Link2 size={12} /> Application events and on-chain events are reconciled into one trail
        </span>
        <span className="mono">5 events · 1 asset</span>
      </div>
    </Frame>
  );
}

function StorageDiagram() {
  const steps = [
    { n: "01", title: "Encrypt", detail: "AES-256-GCM with a fresh per-version data key.", code: "ciphertext" },
    { n: "02", title: "Store off-chain", detail: "Ciphertext written to the operator's IPFS / Kubo node.", code: "cid: bafy…" },
    { n: "03", title: "Commit the digest", detail: "Only the SHA-256 digest and metadata reach Besu.", code: "sha256: 9f2c…" },
    { n: "04", title: "Verify on demand", detail: "Fetch, decrypt, re-hash and compare before serving.", code: "match ✓" },
  ];
  return (
    <div className="storage">
      <div className="storage-flow">
        {steps.map((step, index) => (
          <div className="storage-step" key={step.n}>
            <span className="storage-n">{step.n}</span>
            <h3>{step.title}</h3>
            <p>{step.detail}</p>
            <code>{step.code}</code>
            {index < steps.length - 1 && <ChevronRight className="storage-arrow" size={16} aria-hidden="true" />}
          </div>
        ))}
      </div>
      <div className="storage-split">
        <div className="storage-panel">
          <span className="storage-panel-title">
            <FileLock2 size={14} /> Off-chain
          </span>
          <dl>
            <div>
              <dt>Encryption</dt>
              <dd>AES-256-GCM · per-object data key</dd>
            </div>
            <div>
              <dt>Object store</dt>
              <dd className="mono">IPFS / Kubo · operator-owned node</dd>
            </div>
            <div>
              <dt>Content reference</dt>
              <dd className="mono">CID · bafy…k2m9</dd>
            </div>
          </dl>
        </div>
        <div className="storage-panel">
          <span className="storage-panel-title">
            <Link2 size={14} /> On-chain
          </span>
          <dl>
            <div>
              <dt>Network</dt>
              <dd>Permissioned Hyperledger Besu</dd>
            </div>
            <div>
              <dt>Commitment</dt>
              <dd className="mono">SHA-256 digest · metadata only</dd>
            </div>
            <div>
              <dt>Contains content</dt>
              <dd>No — never file bytes</dd>
            </div>
          </dl>
        </div>
      </div>
      <p className="storage-note">
        <ShieldCheck size={14} /> Confidential content is never written to the ledger. A CID or digest alone grants no access — authorization is
        evaluated before any blob is fetched or decrypted.
      </p>
    </div>
  );
}

function IntelligencePreview() {
  return (
    <Frame path="sampraan.app/workspace/assets/intelligence" crumb="Assets" caption="Product preview · TinyFish research requires a server-side API key.">
      <div className="pv-head">
        <div>
          <h3>Asset intelligence</h3>
          <p>AST-2026-0142 · public research brief</p>
        </div>
        <Badge tone="warn">Awaiting approval</Badge>
      </div>
      <div className="pv-intel">
        <div className="pv-intel-col">
          <span className="pv-detail-title">Research request</span>
          <p className="pv-intel-request">Which IEC standards apply to this motor controller design?</p>
          <span className="pv-detail-title">Public sources retrieved</span>
          <ul className="pv-sources">
            <li>
              <Globe2 size={12} />
              <span>iec.ch · standards catalogue</span>
              <code>2 excerpts</code>
            </li>
            <li>
              <Globe2 size={12} />
              <span>Public technical note · motor drives</span>
              <code>1 excerpt</code>
            </li>
            <li>
              <Globe2 size={12} />
              <span>University repository · thermal limits</span>
              <code>1 excerpt</code>
            </li>
          </ul>
          <p className="pv-note">Only PUBLIC / CONTROLLED metadata leaves the platform. Content, keys and policies never do.</p>
        </div>
        <div className="pv-intel-col">
          <span className="pv-detail-title">Draft brief</span>
          <div className="pv-brief">
            <p>
              Extractive draft with source-linked excerpts. Each claim carries a citation; unverified statements are flagged rather than
              synthesised.
            </p>
            <span className="pv-flag">UNVERIFIED · 1 statement</span>
          </div>
          <div className="pv-approve">
            <span>
              <Users size={13} /> Reviewer must be a different identity
            </span>
            <span className="pv-ghost">Request changes</span>
            <span className="pv-solid">Approve brief</span>
          </div>
          <p className="pv-note">TinyFish can never grant access, move custody or approve its own output.</p>
        </div>
      </div>
    </Frame>
  );
}

/* -------------------------------------------------------------- sections -- */

const FEATURES: {
  icon: typeof Boxes;
  title: string;
  detail: string;
  signals: string[];
  surface: string;
}[] = [
  {
    icon: Fingerprint,
    title: "Decentralized identity",
    detail: "Every operator, reviewer and custodian resolves to a registered DID with a lifecycle state.",
    signals: [
      "DID documents resolve current key status and rotation history",
      "Challenges are purpose-, audience- and nonce-bound",
      "Revocation takes effect on the operator's next request",
    ],
    surface: "did:sampraan · challenge · key status",
  },
  {
    icon: ShieldCheck,
    title: "RBAC and contextual ABAC",
    detail: "Role permissions plus classification, custody and session context, evaluated server-side.",
    signals: [
      "The role check runs before any content is fetched",
      "Classification, custody and session context join the decision",
      "A refusal is stored with the rule that produced it",
    ],
    surface: "asset:transfer · classification · custody · risk",
  },
  {
    icon: LockKeyhole,
    title: "Encrypted storage",
    detail: "Each version carries its own data key. Content stays encrypted off-chain; only digests are committed.",
    signals: [
      "AES-256-GCM with a fresh key for every version",
      "Ciphertext lives in the operator's own Kubo node",
      "No file bytes, keys or CIDs are written to the ledger",
    ],
    surface: "aes-256-gcm · kubo cid · sha-256 digest",
  },
  {
    icon: GitBranch,
    title: "Version governance",
    detail: "Independent revisions keep their uploader, hash and approval state instead of overwriting history.",
    signals: [
      "Revisions are additive — nothing is overwritten",
      "Each version retains its digest, key and approver",
      "Any two versions can be compared against each other",
    ],
    surface: "version · digest · approver · superseded",
  },
  {
    icon: Link2,
    title: "Blockchain provenance",
    detail: "Registration, review, access and custody events anchored to a permissioned ledger.",
    signals: [
      "Events anchor through the registry contract on Besu",
      "QBFT gives immediate finality — no reorganisations",
      "Application and chain events reconcile into one trail",
    ],
    surface: "besu · qbft · registry · event log",
  },
  {
    icon: Boxes,
    title: "Custody management",
    detail: "Transfers run through maker–checker approval, with quorum and timelock where required.",
    signals: [
      "The requester and the approver cannot be the same identity",
      "Quorum and timelock apply to high-risk transfers",
      "The recipient's DID is verified before keys move",
    ],
    surface: "maker–checker · quorum · timelock",
  },
  {
    icon: ScrollText,
    title: "Audit history",
    detail: "Decisions and refusals recorded with the reason and the policy that produced them.",
    signals: [
      "Every protected action leaves an evidence record",
      "Filter by actor, asset, outcome or policy reference",
      "Exports keep their on-chain transaction references",
    ],
    surface: "decision · reason · actor · transaction",
  },
  {
    icon: Sparkles,
    title: "External research intelligence",
    detail: "Public-source research becomes a draft brief a named reviewer must approve.",
    signals: [
      "TinyFish retrieves public sources only, with citations",
      "Drafts stay extractive; unverified claims are flagged",
      "A named human reviewer approves before the brief is used",
    ],
    surface: "tinyfish · public sources · human review",
  },
];

const SECURITY = [
  { icon: Layers3, title: "Permissioned network", detail: "Hyperledger Besu, membership-controlled. No public chain, no token economics." },
  { icon: CircleDot, title: "QBFT consensus", detail: "Validator-set consensus with immediate finality — no reorganisations to reason about." },
  { icon: KeyRound, title: "DID authentication", detail: "Purpose- and audience-bound challenges, single-use nonces, key rotation and revocation." },
  { icon: ShieldCheck, title: "RBAC / ABAC enforcement", detail: "Server-side decisions, re-verified independently by the smart contracts." },
  { icon: FileLock2, title: "Encrypted off-chain content", detail: "Ciphertext in the operator's Kubo node; only digests are committed on-chain." },
  { icon: Users, title: "Governed approvals", detail: "Maker–checker separation, multisig quorum and a timelock before high-risk execution." },
];

export function LandingPage({ enter }: { enter: () => void }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState("");
  const [openFeature, setOpenFeature] = useState(-1);
  const siteRef = useRef<HTMLDivElement | null>(null);

  // Progressive text reveal: section headers and demonstration blocks fade and
  // rise once as they enter the viewport. Content is rendered visible by
  // default, so a failed observer or reduced-motion never hides copy.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const targets = Array.from(document.querySelectorAll<HTMLElement>(".site .sec-head, .site .reveal"));
    if (!targets.length || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      entries => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("is-visible");
          observer.unobserve(entry.target);
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    targets.forEach(target => {
      target.classList.add("is-hidden");
      observer.observe(target);
    });
    return () => observer.disconnect();
  }, []);

  // Sticky-header state and scroll position, both driven by one rAF-throttled
  // scroll listener so the header never repaints more than once per frame.
  useEffect(() => {
    const sections = Array.from(document.querySelectorAll<HTMLElement>(".site main section[id]"));
    let frame = 0;
    const measure = () => {
      frame = 0;
      setScrolled(window.scrollY > 8);
      let current = "";
      sections.forEach(section => {
        if (section.getBoundingClientRect().top <= 120) current = section.id;
      });
      setActiveSection(current);
    };
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  // In-page anchors scroll smoothly, respect reduced motion, keep the URL
  // honest and never trap the visitor inside an open mobile menu.
  useEffect(() => {
    const root = siteRef.current;
    if (!root) return;
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
      const anchor = (event.target as HTMLElement | null)?.closest?.("a[href^='#']") as HTMLAnchorElement | null;
      if (!anchor) return;
      const id = (anchor.getAttribute("href") ?? "").slice(1);
      if (!id) return;
      const target = document.getElementById(id);
      if (!target) return;
      event.preventDefault();
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.history.replaceState(null, "", `#${id}`);
      setMobileOpen(false);
      // Closing the mobile menu removes its height from the flow. Scroll on the
      // next frame so the measured target is the settled one.
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const destination = document.getElementById(id);
          if (id === "top") window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
          else destination?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
        });
      });
    };
    root.addEventListener("click", onClick);
    return () => root.removeEventListener("click", onClick);
  }, []);

  return (
    <div className="site" ref={siteRef}>
      <a className="skip-link" href="#main">
        Skip to content
      </a>

      <header className={`hdr ${scrolled ? "is-scrolled" : ""}`}>
        <div className="wrap hdr-inner">
          <a className="brand" href="#top" aria-label={`${BRAND.productName} home`}>
            <BrandMark size={24} />
            <b>{BRAND.productName}</b>
          </a>
          <NavMenu active={activeSection} />
          <div className="hdr-actions">
            <ThemeToggle compact />
            <button type="button" className="btn quiet" onClick={enter}>
              Sign in
            </button>
            <button type="button" className="btn dark" onClick={enter}>
              Get started
            </button>
            <button
              type="button"
              className="hdr-burger"
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileOpen}
              aria-controls="mobile-navigation"
              onClick={() => setMobileOpen(value => !value)}
            >
              {mobileOpen ? <X size={18} /> : <Menu size={18} />}
            </button>
          </div>
        </div>
        {mobileOpen && (
          <div className="mnav" id="mobile-navigation" role="dialog" aria-label="Navigation">
            {MOBILE_LINKS.map(link => (
              <a key={link.href} href={link.href} onClick={() => setMobileOpen(false)}>
                {link.label}
                <ChevronRight size={14} />
              </a>
            ))}
            <div className="mnav-actions">
              <button type="button" className="btn outline" onClick={() => { setMobileOpen(false); enter(); }}>
                Sign in
              </button>
              <button type="button" className="btn dark" onClick={() => { setMobileOpen(false); enter(); }}>
                Get started
              </button>
            </div>
          </div>
        )}
      </header>

      <main id="main">
        <span id="top" />

        {/* -------------------------------------------------------- hero -- */}
        <section className="hero">
          <div className="wrap hero-inner">
            <span className="eyebrow">
              <i /> Organizational security platform
            </span>
            <h1>
              Make Your Organization
              <br />
              <em>More Secure.</em>
            </h1>
            <p className="hero-sub">
              SAMPRAAN unifies decentralized identity, intelligent access control, encrypted asset management and blockchain‑backed
              provenance{"\u00A0— "}helping organizations protect valuable digital assets and collaborate with confidence.
            </p>
            <div className="hero-cta">
              <button type="button" className="btn dark lg" onClick={enter}>
                Explore platform <ArrowRight size={15} />
              </button>
              <a className="btn outline lg" href="#architecture">
                View architecture
              </a>
            </div>
            <ul className="hero-meta">
              <li>
                <Fingerprint size={13} /> DID-based identity
              </li>
              <li>
                <LockKeyhole size={13} /> AES-256-GCM content
              </li>
              <li>
                <Link2 size={13} /> Besu / QBFT provenance
              </li>
              <li>
                <CircleDot size={13} /> No public chain
              </li>
            </ul>
            <div className="hero-demo">
              <HeroDemo />
            </div>
          </div>
        </section>

        {/* ------------------------------------------- A — asset mgmt -- */}
        <section className="sec" id="assets">
          <div className="wrap">
            <div className="sec-head">
              <span className="eyebrow">
                <i /> Digital asset management
              </span>
              <h2>
                Everything your assets need.
                <br className="brk" /> <em>One trusted lifecycle.</em>
              </h2>
              <p>
                Manage versions, ownership, approvals and integrity through a connected asset management experience — nothing overwritten, every
                revision explained.
              </p>
            </div>
            <div className="split reveal">
              <div className="split-copy">
                <ul className="checks">
                  <li>
                    <Check size={14} /> Version history is additive — each revision keeps its own digest, key and approver.
                  </li>
                  <li>
                    <Check size={14} /> Classification is resolved server-side, never asserted by the browser.
                  </li>
                  <li>
                    <Check size={14} /> Custody is explicit: who holds the asset, since when, and on what authority.
                  </li>
                  <li>
                    <Check size={14} /> Integrity can be re-computed and compared on demand.
                  </li>
                </ul>
              </div>
              <div className="split-demo">
                <AssetLifecyclePreview />
              </div>
            </div>
            <div className="reveal">
              <LifecycleDemo />
            </div>
          </div>
        </section>

        {/* ------------------------------------- B — identity and access -- */}
        <section className="sec soft" id="identity">
          <div className="wrap">
            <div className="sec-head">
              <span className="eyebrow">
                <i /> Identity and access
              </span>
              <h2>
                Know who. Control what.
                <br className="brk" /> <em>Verify why.</em>
              </h2>
              <p>
                Build trusted interactions with verified identities and policy-driven access decisions. Authentication establishes the operator;
                authorization answers the request.
              </p>
            </div>
            <div className="split reverse reveal">
              <div className="split-demo">
                <AccessPreview />
              </div>
              <div className="split-copy">
                <ul className="checks">
                  <li>
                    <Check size={14} /> DID identity with key rotation, revocation and replay-protected challenges.
                  </li>
                  <li>
                    <Check size={14} /> RBAC resolves the role; contextual ABAC joins the asset and request state.
                  </li>
                  <li>
                    <Check size={14} /> High-risk actions require a single-use step-up signature.
                  </li>
                  <li>
                    <Check size={14} /> The smart contract re-verifies roles and identity status on-chain.
                  </li>
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* --------------------------------------------- C — provenance -- */}
        <section className="sec" id="provenance">
          <div className="wrap">
            <div className="sec-head">
              <span className="eyebrow">
                <i /> Provenance and verification
              </span>
              <h2>
                Don't just track assets.
                <br className="brk" /> <em>Know their story.</em>
              </h2>
              <p>
                Maintain verifiable records of important changes, approvals, access and custody events — with a clear history for every asset.
              </p>
            </div>
            <div className="reveal">
              <ProvenancePreview />
            </div>
          </div>
        </section>

        {/* ------------------------------------------------ D — storage -- */}
        <section className="sec soft" id="storage">
          <div className="wrap">
            <div className="sec-head">
              <span className="eyebrow">
                <i /> Encrypted storage
              </span>
              <h2>
                Your digital assets deserve
                <br className="brk" /> <em>stronger protection.</em>
              </h2>
              <p>
                Keep confidential content encrypted off-chain while preserving verifiable evidence of asset integrity. The ledger holds commitments,
                not documents.
              </p>
            </div>
            <div className="reveal">
              <StorageDiagram />
            </div>
          </div>
        </section>

        {/* -------------------------------------------- E — intelligence -- */}
        <section className="sec" id="intelligence">
          <div className="wrap">
            <div className="sec-head">
              <span className="eyebrow">
                <i /> Asset intelligence
              </span>
              <h2>
                Better research. Better context.
                <br className="brk" /> <em>Better decisions.</em>
              </h2>
              <p>
                Bring relevant public technical research into your asset workflows through source-linked intelligence and human review — public
                sources only, approved by a named reviewer.
              </p>
            </div>
            <div className="reveal">
              <IntelligencePreview />
            </div>
          </div>
        </section>

        {/* ------------------------------------------------ capabilities -- */}
        <section className="sec soft" id="capabilities">
          <div className="wrap">
            <div className="sec-head">
              <span className="eyebrow">
                <i /> What the platform enforces
              </span>
              <h2>
                Make security part of
                <br className="brk" /> <em>everything you build.</em>
              </h2>
              <p>Eight capabilities, each one inspectable. Open a card to see how it behaves under load.</p>
            </div>
            <div className="feature-grid reveal">
              {FEATURES.map((feature, index) => {
                const open = openFeature === index;
                return (
                  <article className={`feature ${open ? "is-open" : ""}`} key={feature.title}>
                    <button
                      type="button"
                      className="feature-btn"
                      aria-expanded={open}
                      aria-controls={`feature-panel-${index}`}
                      onClick={() => setOpenFeature(open ? -1 : index)}
                    >
                      <span className="feature-icon">
                        <feature.icon size={17} aria-hidden="true" />
                      </span>
                      <span className="feature-title">
                        <b>{feature.title}</b>
                        <span>{feature.detail}</span>
                      </span>
                      <ChevronDown className="feature-chev" size={16} aria-hidden="true" />
                    </button>
                    <div className="feature-panel" id={`feature-panel-${index}`} hidden={!open}>
                      <ul>
                        {feature.signals.map(signal => (
                          <li key={signal}>
                            <Check size={13} aria-hidden="true" /> {signal}
                          </li>
                        ))}
                      </ul>
                      <code>{feature.surface}</code>
                    </div>
                  </article>
                );
              })}
            </div>
            <p className="grid-note">
              Capabilities describe implemented behaviour in this codebase. No customer logos, adoption metrics or certifications are claimed.
            </p>
          </div>
        </section>

        {/* ---------------------------------------------------- security -- */}
        <section className="sec dark" id="security">
          <div className="wrap">
            <div className="sec-head">
              <span className="eyebrow">
                <i /> Enterprise security
              </span>
              <h2>
                Trust is not assumed.
                <br className="brk" /> <em>It's engineered.</em>
              </h2>
              <p>
                Connect identity, access governance, encrypted storage and permissioned blockchain provenance in one coherent security architecture.
              </p>
            </div>
            <div className="sec-grid reveal">
              {SECURITY.map(item => (
                <article className="sec-card" key={item.title}>
                  <span className="sec-icon">
                    <item.icon size={16} />
                  </span>
                  <h3>{item.title}</h3>
                  <p>{item.detail}</p>
                </article>
              ))}
            </div>
            <div className="sec-spec">
              <div>
                <span>Operation path</span>
                <ol>
                  <li>Identity</li>
                  <li>Policy</li>
                  <li>Contract</li>
                  <li>Commit</li>
                  <li>Evidence</li>
                </ol>
              </div>
              <div>
                <span>Cryptographic baseline</span>
                <p>
                  ECDSA / secp256k1 for transactions and DID signatures, with policy-driven ML-DSA-65 assurance on high-risk operations. ML-DSA does
                  not replace the chain signature scheme.
                </p>
              </div>
              <div>
                <span>What is never committed</span>
                <p>Asset content, data keys, DID private keys, credentials, session tokens, policies and private storage references.</p>
              </div>
            </div>
            <p className="sec-note">
              No third-party security audit or compliance certification is claimed. The platform is deployed on infrastructure the operator controls.
            </p>
          </div>
        </section>

        {/* ------------------------------------------------ architecture -- */}
        <section className="sec" id="architecture">
          <div className="wrap">
            <div className="sec-head">
              <span className="eyebrow">
                <i /> Platform architecture
              </span>
              <h2>
                Six layers.
                <br className="brk" /> <em>One governed request path.</em>
              </h2>
              <p>Each layer has one responsibility, and no layer trusts the one before it without verification.</p>
            </div>
            <div className="layers reveal">
              <article className="layer">
                <span className="layer-id">01</span>
                <div>
                  <h3>Identity</h3>
                  <p>DID authentication and key verification.</p>
                  <code>did registry · challenge · key status</code>
                </div>
              </article>
              <article className="layer">
                <span className="layer-id">02</span>
                <div>
                  <h3>Policy</h3>
                  <p>RBAC, ABAC and contextual authorization.</p>
                  <code>role · classification · custody · risk</code>
                </div>
              </article>
              <article className="layer">
                <span className="layer-id">03</span>
                <div>
                  <h3>Application</h3>
                  <p>Asset lifecycle, approvals and collaboration.</p>
                  <code>versions · grants · maker–checker</code>
                </div>
              </article>
              <article className="layer">
                <span className="layer-id">04</span>
                <div>
                  <h3>Off-chain</h3>
                  <p>Encryption, IPFS / Kubo and MySQL read models.</p>
                  <code>aes-256-gcm · kubo · projections</code>
                </div>
              </article>
              <article className="layer">
                <span className="layer-id">05</span>
                <div>
                  <h3>On-chain</h3>
                  <p>Besu, QBFT, asset registry, hashes and provenance events.</p>
                  <code>besu · qbft · erc-721 · digests</code>
                </div>
              </article>
              <article className="layer">
                <span className="layer-id">06</span>
                <div>
                  <h3>External</h3>
                  <p>TinyFish public research integration.</p>
                  <code>public sources · citations · human approval</code>
                </div>
              </article>
            </div>
            <div className="layers-path">
              <span>Request</span>
              <i aria-hidden="true" />
              <span>Identity</span>
              <i aria-hidden="true" />
              <span>Policy</span>
              <i aria-hidden="true" />
              <span>Contract</span>
              <i aria-hidden="true" />
              <span>Evidence</span>
            </div>
          </div>
        </section>

        {/* --------------------------------------------------------- cta -- */}
        <section className="cta">
          <div className="wrap">
            <h2>
              Build a more secure digital future.
              <br className="brk" />
              <em>Start with trust.</em>
            </h2>
            <p>
              Bring control, confidence and verifiable accountability to the way your organization manages and shares digital assets.
            </p>
            <div className="cta-actions">
              <button type="button" className="btn dark lg" onClick={enter}>
                Explore SAMPRAAN <ArrowRight size={15} />
              </button>
              <a className="btn outline lg" href="#architecture">
                Discover the platform
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="ftr">
        <div className="wrap ftr-inner">
          <div className="ftr-brand">
            <a className="brand" href="#top">
              <BrandMark size={22} />
              <b>{BRAND.productName}</b>
            </a>
            <p>Secure Digital Asset Management, Identity, Provenance and Controlled Collaboration. Make your organization more secure.</p>
            <small>SAMPRAAN · organization-independent asset trust platform</small>
          </div>
          <nav className="ftr-col" aria-label="Platform">
            <h4>Platform</h4>
            <a href="#assets">Asset management</a>
            <a href="#identity">Identity and access</a>
            <a href="#provenance">Provenance</a>
            <a href="#storage">Encrypted storage</a>
            <a href="#intelligence">Asset intelligence</a>
          </nav>
          <nav className="ftr-col" aria-label="Security">
            <h4>Security</h4>
            <a href="#security">Enterprise controls</a>
            <a href="#architecture">Architecture</a>
            <a href="#capabilities">Capabilities</a>
            <a href="#provenance">Audit evidence</a>
          </nav>
          <nav className="ftr-col" aria-label="Resources">
            <h4>Resources</h4>
            <a href="#architecture">Documentation map</a>
            <a href="#capabilities">Platform reference</a>
            <a href="#storage">Storage model</a>
            <a href="#top">About SAMPRAAN</a>
          </nav>
        </div>
        <div className="wrap ftr-base">
          <span>© {new Date().getFullYear()} SAMPRAAN. All rights reserved.</span>
          <span className="ftr-legal">
            <span>Privacy</span>
            <span aria-hidden="true">·</span>
            <span>Terms</span>
            <span aria-hidden="true">·</span>
            <span>Contact</span>
          </span>
        </div>
      </footer>
    </div>
  );
}

export default LandingPage;
