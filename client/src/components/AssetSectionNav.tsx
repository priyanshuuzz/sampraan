/**
 * Asset detail section navigation.
 *
 * The asset workspace is a single page with three real sections (record,
 * encrypted content/access, public research). This control moves the operator
 * between them and deep-links from the sidebar ("Asset Intelligence").
 */
import { useEffect, useState } from "react";

const SECTIONS = [
  { id: "asset-overview", label: "Overview" },
  { id: "asset-content", label: "Versions & access" },
  { id: "asset-intelligence", label: "Asset Intelligence" },
];

export function AssetSectionNav({ initial, showIntelligence = true }: { initial?: string; showIntelligence?: boolean }) {
  const [active, setActive] = useState(SECTIONS[0].id);
  const sections = SECTIONS.filter(section => showIntelligence || section.id !== "asset-intelligence");

  useEffect(() => {
    if (initial !== "intelligence") return;
    const target = document.getElementById("asset-intelligence");
    if (!target) return;
    setActive("asset-intelligence");
    const timer = window.setTimeout(() => target.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
    return () => window.clearTimeout(timer);
  }, [initial]);

  const go = (id: string) => {
    setActive(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="asset-tabs" role="tablist" aria-label="Asset detail sections">
      {sections.map(section => (
        <button
          type="button"
          key={section.id}
          role="tab"
          aria-selected={active === section.id}
          className={`asset-tab ${active === section.id ? "active" : ""}`}
          onClick={() => go(section.id)}
        >
          {section.label}
        </button>
      ))}
    </div>
  );
}

export default AssetSectionNav;
