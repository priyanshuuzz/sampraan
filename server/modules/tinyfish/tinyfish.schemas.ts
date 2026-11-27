/**
 * Zod schemas for TinyFish API responses.
 *
 * The upstream payload is UNTRUSTED input: every field is validated and
 * bounded before SAMPRAAN stores or renders any of it. Unknown fields are
 * dropped by design so a provider-side schema change cannot inject data into
 * the read model, and every string is length-capped so an adversarial page
 * cannot force an unbounded row.
 *
 * Field names follow the official references exactly:
 *  Search response: { query, results[], total_results, page }
 *    results[]: position, site_name, title, snippet, url, date, publisher,
 *               authors, venue, year, cited_by_count, pdf_url
 *  Fetch response:  { results[], errors[] }
 *    results[]: url, final_url, title, description, language, author,
 *               published_date, text, latency_ms, format
 *    errors[]:  url, error, status
 */
import { z } from "zod";

export const tinyFishSearchResultItem = z.object({
  position: z.number().int().optional(),
  site_name: z.string().max(255).optional(),
  title: z.string().max(500).optional().nullable(),
  snippet: z.string().max(4_000).optional().nullable(),
  url: z.string().min(1).max(2_048),
  date: z.string().max(64).optional().nullable(),
  publisher: z.string().max(255).optional().nullable(),
  authors: z.array(z.string().max(200)).max(20).optional(),
  venue: z.string().max(255).optional().nullable(),
  year: z.number().int().optional().nullable(),
  cited_by_count: z.number().int().optional().nullable(),
  pdf_url: z.string().max(2_048).optional().nullable(),
});

export const tinyFishSearchResponse = z.object({
  query: z.string().max(2_000).optional(),
  results: z.array(tinyFishSearchResultItem).max(100).default([]),
  total_results: z.number().int().optional(),
  page: z.number().int().optional(),
});

export const tinyFishFetchResultItem = z.object({
  url: z.string().min(1).max(4_096),
  final_url: z.string().max(4_096).optional(),
  title: z.string().max(1_000).optional().nullable(),
  description: z.string().max(4_000).optional().nullable(),
  language: z.string().max(32).optional().nullable(),
  author: z.string().max(300).optional().nullable(),
  published_date: z.string().max(64).optional().nullable(),
  // `markdown`/`html` yield a string; `json` yields an object tree.
  text: z.union([z.string(), z.record(z.string(), z.unknown()), z.null()]).optional(),
  format: z.string().max(20).optional(),
  latency_ms: z.number().nullable().optional(),
});

export const tinyFishFetchErrorItem = z.object({
  url: z.string().min(1).max(4_096),
  error: z.string().max(80),
  status: z.number().int().optional(),
});

export const tinyFishFetchResponse = z.object({
  results: z.array(tinyFishFetchResultItem).max(20).default([]),
  errors: z.array(tinyFishFetchErrorItem).max(20).default([]),
});

/** Provider error envelope: { error: { code, message, details } }. */
export const tinyFishErrorEnvelope = z.object({
  error: z
    .object({
      code: z.string().max(80).optional(),
      message: z.string().max(2_000).optional(),
      details: z.record(z.string(), z.unknown()).optional(),
    })
    .optional(),
  message: z.string().max(2_000).optional(),
});

export type TinyFishSearchResultItem = z.infer<typeof tinyFishSearchResultItem>;
export type TinyFishFetchResultItem = z.infer<typeof tinyFishFetchResultItem>;
export type TinyFishFetchErrorItem = z.infer<typeof tinyFishFetchErrorItem>;
