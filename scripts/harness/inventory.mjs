#!/usr/bin/env node
/**
 * SAMPRAAN repository context engine.
 *
 * Derives an architecture inventory from the source of truth (router tree,
 * Drizzle schema, migration journal, test files, contracts, env template)
 * instead of a hand-maintained list that drifts. Run with:
 *
 *   pnpm run harness:inventory
 *
 * Outputs:
 *   docs/architecture/generated-inventory.md   (human readable)
 *   docs/architecture/generated-inventory.json (machine readable)
 *
 * Read-only: it never writes to source, database or chain.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const read = file => fs.readFileSync(path.join(ROOT, file), "utf8");
const exists = file => fs.existsSync(path.join(ROOT, file));

function walk(dir, filter, acc = []) {
  if (!exists(dir)) return acc;
  for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = path.posix.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (["node_modules", "dist", ".git", ".tmp"].includes(entry.name)) continue;
      walk(rel, filter, acc);
    } else if (filter(rel)) {
      acc.push(rel);
    }
  }
  return acc;
}

/** First-level keys of `router({ … })` starting at `fromIndex`. */
function routerKeys(source, fromIndex) {
  const open = source.indexOf("{", fromIndex);
  if (open < 0) return [];
  let depth = 0;
  const keys = [];
  let segment = "";
  for (let i = open; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === "{") depth += 1;
    if (ch === "}") {
      depth -= 1;
      if (depth === 0) break;
    }
    if (depth === 1) {
      if (ch === "," ) { segment = ""; continue; }
      if (!segment) {
        const match = /^\s*([A-Za-z_]\w*)\s*:/.exec(source.slice(i, i + 80));
        if (match) { keys.push(match[1]); segment = match[1]; }
      }
    }
    if (depth === 1 && (ch === "\n" || ch === "{")) segment = "";
  }
  return [...new Set(keys)];
}

// ---------------------------------------------------------------- routers --
const routersSource = read("server/routers.ts");
const appRouterAt = routersSource.indexOf("export const appRouter");
const mounts = appRouterAt >= 0 ? routerKeys(routersSource, appRouterAt) : [];

const serverFiles = walk("server", f => f.endsWith(".ts"));
const procedureFiles = serverFiles.filter(f => f.includes(".router.") || f === "server/routers.ts");

const PROCEDURE = /\b([A-Za-z_]\w*)\s*:\s*(publicProcedure|protectedProcedure|adminProcedure|managerProcedure|authedProcedure)\b/g;
const proceduresByName = {};
let procedureTotal = 0;
for (const file of serverFiles) {
  const src = read(file);
  let m;
  while ((m = PROCEDURE.exec(src))) {
    procedureTotal += 1;
    proceduresByName[m[2]] = (proceduresByName[m[2]] ?? 0) + 1;
  }
}

// ----------------------------------------------------------------- schema --
const schema = read("drizzle/schema.ts");
const tables = [...schema.matchAll(/mysqlTable\(\s*["'`]([\w]+)["'`]/g)].map(m => m[1]);
const uniqueTables = [...new Set(tables)].sort();

const journalPath = "drizzle/meta/_journal.json";
const journal = exists(journalPath) ? JSON.parse(read(journalPath)) : { entries: [] };
const migrations = (journal.entries ?? []).map(e => e.tag);
const migrationFiles = walk("drizzle", f => /\.sql$/.test(f));

// ------------------------------------------------------------------ tests --
const testFiles = walk("server", f => /\.test\.ts$/.test(f)).concat(
  walk("client", f => /\.test\.tsx?$/.test(f)),
);
let testCases = 0;
for (const file of testFiles) {
  const src = read(file);
  const matches = src.match(/\b(it|test)(\.each\([^)]*\))?\s*\(/g);
  testCases += matches ? matches.length : 0;
}

// ------------------------------------------------------------- frontend ----
const pages = walk("client/src/pages", f => /\.tsx$/.test(f));
const components = walk("client/src/components", f => /\.tsx$/.test(f));
const hooks = walk("client/src/hooks", f => /\.tsx?$/.test(f));

// ------------------------------------------------------------ contracts ----
const contracts = walk("contracts", f => f.endsWith(".sol"));

// ------------------------------------------------------------------- env ---
const envKeys = exists(".env.example")
  ? read(".env.example").split(/\r?\n/).filter(l => /^[A-Z][A-Z0-9_]*=/.test(l)).map(l => l.split("=")[0])
  : [];

// ---------------------------------------------------------------- outputs --
const data = {
  generatedAt: new Date().toISOString(),
  appRouterMounts: mounts,
  procedureTotal,
  proceduresByName,
  tables: uniqueTables,
  tableCount: uniqueTables.length,
  migrationCount: migrations.length,
  migrationTags: migrations,
  migrationSqlFiles: migrationFiles.length,
  testFileCount: testFiles.length,
  testCaseCount: testCases,
  pages,
  components,
  hooks,
  contracts,
  envKeys,
};

fs.mkdirSync(path.join(ROOT, "docs/architecture"), { recursive: true });
fs.writeFileSync(
  path.join(ROOT, "docs/architecture/generated-inventory.json"),
  `${JSON.stringify(data, null, 2)}\n`,
);

const md = [
  "# Generated repository inventory",
  "",
  `_Generated ${data.generatedAt} by \`pnpm run harness:inventory\`. Do not edit by hand — the source of truth is the code._`,
  "",
  "## Router modules mounted on `appRouter`",
  "",
  mounts.length ? mounts.map(m => `- \`${m}\``).join("\n") : "_none detected_",
  "",
  "## Procedure surface",
  "",
  `- **${procedureTotal}** procedures across ${serverFiles.length} server files (${procedureFiles.length} router files).`,
  `- Guard distribution: ${Object.entries(data.proceduresByName).map(([k, v]) => `${k}=${v}`).join(", ") || "n/a"}.`,
  "",
  "## Database",
  "",
  `- **${data.tableCount}** tables in \`drizzle/schema.ts\`.`,
  `- **${data.migrationCount}** journaled migrations (${data.migrationSqlFiles} SQL files).`,
  "",
  uniqueTables.map(t => `- \`${t}\``).join("\n"),
  "",
  "## Verification assets",
  "",
  `- ${data.testFileCount} test files, ~${data.testCaseCount} declared cases.`,
  "",
  "## Frontend surface",
  "",
  `- Pages: ${pages.map(p => `\`${p.split("/").pop()}\``).join(", ")}`,
  `- Components: ${components.length} (${components.filter(c => !c.includes("/ui/")).length} product, ${components.filter(c => c.includes("/ui/")).length} primitives)`,
  `- Hooks: ${hooks.map(h => `\`${h.split("/").pop()}\``).join(", ")}`,
  "",
  "## Smart contracts",
  "",
  contracts.length ? contracts.map(c => `- \`${c}\``).join("\n") : "_none_",
  "",
  "## Environment contract",
  "",
  envKeys.map(k => `- \`${k}\``).join("\n"),
  "",
].join("\n");

fs.writeFileSync(path.join(ROOT, "docs/architecture/generated-inventory.md"), md);

console.log(
  `inventory: ${mounts.length} routers, ${procedureTotal} procedures, ${data.tableCount} tables, ` +
    `${data.migrationCount} migrations, ${testFiles.length} test files (~${testCases} cases), ${contracts.length} contracts`,
);
