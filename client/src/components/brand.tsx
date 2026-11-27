/**
 * Shared brand primitives for the redesigned shell.
 *
 * The mark is deliberately abstract (a small trust graph: three identity nodes
 * around a provenance core) so it reads as a product symbol rather than an
 * institutional emblem. Colour comes from the design system (.brand-mark).
 */
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/contexts/ThemeContext";
import { BRAND } from "@/lib/brand";

export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <span
      className="brand-mark"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 3.2 19 7.1v7.8l-7 3.9-7-3.9V7.1z" opacity=".55" />
        <circle cx="12" cy="12" r="2.15" fill="currentColor" stroke="none" />
        <path d="M12 3.2v6.65M19 14.9l-4.9-2.6M5 14.9l4.9-2.6" />
      </svg>
    </span>
  );
}

export function BrandLockup({ subtitle = "Asset trust platform" }: { subtitle?: string }) {
  return (
    <span className="brand-lockup">
      <BrandMark />
      <span>
        <b>{BRAND.productName}</b>
        <small>{subtitle}</small>
      </span>
    </span>
  );
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { theme, toggleTheme } = useTheme();
  const label = `Switch to ${theme === "dark" ? "light" : "dark"} mode`;
  return (
    <button type="button" className={`theme-toggle ${compact ? "compact" : ""}`} onClick={toggleTheme} aria-label={label} title={label}>
      {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
      {!compact && <span>{theme === "dark" ? "Light" : "Dark"}</span>}
    </button>
  );
}
