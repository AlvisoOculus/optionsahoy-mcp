// AlphaLatitude Inc. © 2026
//
// What /mcp (functions/mcp.ts) answers to tools/list, resources/list and
// prompts/list. They live here rather than in mcp.ts so that lhm.plugin.json,
// a manifest for MCP directories, is generated from the same objects
// (scripts/codegen/gen-lhm-plugin.mts). The stdio transport projects its own
// lists, without the ChatGPT widget (src/stdio-server.ts).

import { TOOLS } from './mcp-tools';
import { RESOURCES } from './mcp-resources';
import { PROMPTS } from './mcp-prompts';
import { SCENARIO_WIDGET_RESOURCE } from './mcp-widget';

// Precomputed projections for the list endpoints. These fire on every MCP
// client connect; doing the .map() once at module load avoids reallocating
// on each request.
export const TOOLS_LIST = TOOLS.map((t) => ({
  name: t.name,
  description: t.description,
  inputSchema: t.inputSchema,
  outputSchema: t.outputSchema,
  annotations: t.annotations,
  // ChatGPT's widget pointer. Spec-ignored by every other client, and absent
  // from the published toolspec.json (see buildToolSpec).
  ...(t._meta ? { _meta: t._meta } : {}),
}));
// The ui:// widget template is listed alongside the markdown documents:
// ChatGPT's detection looks for a tool's openai/outputTemplate AND the
// corresponding ui:// resource, so hiding it (the first cut of this) makes
// the widget silently undiscoverable. The cost to other clients is one
// clearly-labelled extra entry they will never read.
export const RESOURCES_LIST = [...RESOURCES, SCENARIO_WIDGET_RESOURCE].map((r) => ({
  uri: r.uri,
  name: r.name,
  description: r.description,
  mimeType: r.mimeType,
}));
export const PROMPTS_LIST = PROMPTS.map((p) => ({
  name: p.name,
  description: p.description,
  arguments: p.arguments,
}));
