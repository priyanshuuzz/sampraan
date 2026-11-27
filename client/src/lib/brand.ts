/**
 * SAMPRAAN branding configuration.
 *
 * The platform ships with neutral, organization-independent branding. A
 * deployment can override the display layer WITHOUT touching components by
 * setting `window.__SAMPRAAN_BRAND__` before the bundle loads (for example a
 * small inline script served with the deployment, or a later tenant settings
 * screen that writes it). Nothing here is trusted for authorization — this is
 * presentation only.
 *
 * Deliberately NOT included: organisation logos, external partner marks or
 * any institutional identity. The default must stay usable by any
 * organisation (startup, manufacturer, university, enterprise).
 */
export type BrandConfig = {
  /** Full product name shown in the wordmark. */
  productName: string;
  /** One-line product meaning (used under the wordmark / in the footer). */
  tagline: string;
  /** Workspace label shown in the authenticated shell. */
  workspaceLabel: string;
  /** Two brand hues (hex) used for the mark gradient. */
  markFrom: string;
  markTo: string;
};

export const DEFAULT_BRAND: BrandConfig = {
  productName: "SAMPRAAN",
  tagline: "Secure Asset Management, Provenance and Identity Network",
  workspaceLabel: "Main workspace",
  markFrom: "#4F46E5",
  markTo: "#0D9488",
};

type BrandOverride = Partial<BrandConfig> & {
  /** Optional wordmark image (data URI or absolute URL). */
  logoUrl?: string | null;
};

function readOverride(): BrandOverride {
  if (typeof window === "undefined") return {};
  const injected = (window as unknown as { __SAMPRAAN_BRAND__?: BrandOverride }).__SAMPRAAN_BRAND__;
  return injected && typeof injected === "object" ? injected : {};
}

/**
 * Resolve the effective branding. Called once at module load; the override is
 * merged over the neutral defaults so a partial configuration is always valid.
 */
export function resolveBrand(): BrandConfig {
  const override = readOverride();
  return {
    productName: override.productName?.trim() || DEFAULT_BRAND.productName,
    tagline: override.tagline?.trim() || DEFAULT_BRAND.tagline,
    workspaceLabel: override.workspaceLabel?.trim() || DEFAULT_BRAND.workspaceLabel,
    markFrom: override.markFrom || DEFAULT_BRAND.markFrom,
    markTo: override.markTo || DEFAULT_BRAND.markTo,
  };
}

export const BRAND = resolveBrand();

/** Optional wordmark image override (rendered instead of the abstract mark). */
export const BRAND_LOGO_URL = readOverride().logoUrl ?? null;
