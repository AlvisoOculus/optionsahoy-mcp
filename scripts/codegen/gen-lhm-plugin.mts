// AlphaLatitude Inc. © 2026
//
// Generates lhm.plugin.json, a plugin manifest for MCP directories. Its tools,
// resources and prompts are exactly what /mcp lists (functions/_lib/mcp-lists.ts),
// and its description, homepage and tags are package.json's. Its version is
// stamped with the other discovery files (npm run gen:wellknown), and its
// identity fields (name, identifier, author, endpoint) are written by hand.
// It was kept by hand until #293, with only its prompts checked, and by then
// every tool in it had drifted. The drift guard is
// tests/agent-docs-consistency.test.ts.
//
//   npm run gen:lhm      # write lhm.plugin.json
//   npm run verify:lhm   # --check: exit 1 if it is stale
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { PROMPTS_LIST, RESOURCES_LIST, TOOLS_LIST } from '../../functions/_lib/mcp-lists';

const PATH = 'lhm.plugin.json';

/** The manifest `current` should be. Spreading it keeps its key order. */
export function buildLhmPlugin(current: Record<string, unknown>): Record<string, unknown> {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as { description: string; homepage: string; keywords: string[] };
  return {
    ...current,
    description: pkg.description,
    homepage: pkg.homepage,
    tags: pkg.keywords,
    prompts: PROMPTS_LIST,
    resources: RESOURCES_LIST,
    tools: TOOLS_LIST,
  };
}

function main() {
  const text = readFileSync(PATH, 'utf8');
  const json = JSON.stringify(buildLhmPlugin(JSON.parse(text)), null, 2) + '\n';
  if (!process.argv.includes('--check')) {
    writeFileSync(PATH, json);
    console.log(`wrote: ${PATH}`);
  } else if (text !== json) {
    console.error(`STALE: ${PATH} (run npm run gen:lhm)`);
    process.exit(1);
  } else {
    console.log(`ok: ${PATH}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
