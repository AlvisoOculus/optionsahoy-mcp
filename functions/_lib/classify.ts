// AlphaLatitude Inc. © 2026
//
// Shared client classification. Single source of truth used by BOTH the admin
// dashboard (functions/admin/mcp-stats.ts, for display) and the 7-day example
// capture (functions/_lib/stats.ts, to keep infrastructure noise out of the
// samples table). Keep the patterns here only — duplicating them would let the
// two surfaces drift.
//
// Heuristic, NOT proof. The signal is client_name: the MCP handshake
// clientInfo.name for mcp: calls, the literal 'poe' for Poe, or the raw
// (spoofable) User-Agent for rest: calls - except on a sessionless
// tools/call, which carries no handshake (clientInfo is read only on
// initialize), so functions/mcp.ts passes the User-Agent there too.

export type ClientKind = 'human' | 'agent' | 'smoke' | 'tool' | 'crawler' | 'unknown';

// Display order on the dashboard: most-valuable (a real person, then an
// automated agent) first.
export const KIND_RANK: Record<ClientKind, number> = {
  human: 0, agent: 1, unknown: 2, tool: 3, smoke: 4, crawler: 5,
};

export function classifyClient(
  clientName: string | null | undefined,
  surface: string,
): { kind: ClientKind; label: string } {
  const c = (clientName ?? '').trim().toLowerCase();
  // Our own synthetic monitors: anything named optionsahoy-* (REST smoke,
  // conformance, deeplink-live, link-survival) plus the two oa-* scripts
  // (e2e-live, the Poe live test). Anchored at the start, since the smoke UA
  // is 'OptionsAhoy-smoke/1.0 (...)'. Before 2026-09-24 only smoke + e2e
  // matched, so conformance and deeplink-live (~140 tools/call a week)
  // counted as real traffic.
  if (/^optionsahoy-|^oa-(e2e-live|live-test)\b/.test(c)) return { kind: 'smoke', label: 'smoke test' };
  // A person typed into the Poe consumer bot.
  if (surface === 'poe' || c === 'poe') return { kind: 'human', label: 'human (Poe)' };
  // Web crawlers / training bots / security scanners, plus the swarm of MCP
  // directory probes and registry crawlers that constantly re-introspect any
  // listed server (probe/scan/registry/inspect/discover/verify/audit/scoring).
  // Checked before the interactive list so 'claudebot' (Anthropic's crawler) is
  // not confused with 'Claude-User' (a real person driving Claude). Scanners
  // that name themselves after their research TOPIC rather than a scanner verb
  // (prod case: 'mcp-rugpull-research', a periodic tools/list differ) must be
  // matched here explicitly, or the \bmcp- agent catch-all below adopts them.
  // The catalog/validator/monitor terms come from a 2026-08-06 audit of the
  // 30-day realClients list: ~20% of "real" connects were mcp-* robots
  // (prsm-mcp-graph, agentage-mcp-catalog-health, mcp-uptime, mcp-scraper,
  // kimi-mcp-validator, ...). Deliberately ABSENT: bare 'graph' (LangGraph),
  // bare 'index' (llama-index), bare 'health'/'test'/'client'.
  // 2026-10-01 audit of the same list: ~38% of 30-day "real connects" were
  // monitors and research crawlers (mcp-server.io-healthcheck 294, mcp-watch 95,
  // mcp-checker, mcp-observatory, measure-mcp-schema, *-mcp-index,
  // *-mcp-health, mcp-*-research/census/inventory/fingerprint...), plus A2A
  // spam (ziwei-*, AgentScout, hultra-link "sondes"). Health and index stay
  // anchored ('-health', 'mcp-index') for the reason above.
  if (/\b(bot|crawler|spider)\b|gptbot|oai-searchbot|claudebot|google-extended|googlebot|bingbot|applebot|slurp|duckduckbot|yandex|baiduspider|semrush|ahrefs|mj12|dotbot|petalbot|nuclei|zgrab|masscan|censys|shodan|nmap|sqlmap|probe|prober|scan|registr|inspect|introspect|discover|verif|audit|scoring|rug-?pull|catalog|uptime|indexer|scraper|validat|survey|spec-check|vouch|trust-index|detector|\bguard\b|prsm|prism|collector|outreach|marketing|healthcheck|-health\b|liveness|\bwatch\b|checker|observatory|measure|mcp-index|schema|archive|directory|research|census|inventory|fingerprint|latency|study|ecosystem|drift|assessment|\bscout|radar|sonde|ziwei/.test(c))
    return { kind: 'crawler', label: 'crawler/scanner' };
  // Interactive AI clients: a real person is in the loop (chat UI, IDE,
  // desktop app). 'Claude-User' is the name Claude.ai sends for a
  // user-initiated tool call, so it counts as a human, not an automated agent.
  // Names that are also pieces of ordinary words match only as whole words:
  // until 2027-01-02 'zed' matched "authorized" and "minimized", and 'roo'
  // matched "proof" and "rooms", so scanners and bots were counted as people.
  // Products that go by more than one name here:
  // - github/autopilot is the GitHub Copilot desktop app since its 1.5.0
  //   (2026-11-23). Until then the same installs connected as copilot-cli.
  // - github/cli is what VS Code's source calls Copilot CLI. No client has
  //   sent it here yet; it is listed so a rename cannot drop the CLI too.
  // - 'visual ?studio' is the IDE, and VS Code when it sends its full name.
  // - Anthropic/ClaudeAI is Claude.ai's handshake.
  // 'clozed code' (Android) and 'qoder' are coding agents that a person drives.
  if (/claude-user|claude\.ai|anthropic\/claudeai|claude-desktop|claude-code|chatgpt-user|chatgpt|\b(?:cline|continue|cursor|roo(?:code)?|tome|zed)\b|clozed code|qoder|windsurf|librechat|witsy|cherry|chatwise|5ire|highlight|copilot|github\/(?:autopilot|cli)\b|vscode|visual ?studio|jetbrains/.test(c))
    return { kind: 'human', label: 'human (AI assistant)' };
  // Programmatic AI agent frameworks / SDKs: an automated caller that may have
  // no person watching the loop.
  if (/langchain|langgraph|llama-?index|crewai|fast-?agent|anthropic|openai|\bmcp-|autogpt|agno|smolagents|pydantic-ai|vercel-ai/.test(c))
    return { kind: 'agent', label: 'AI agent' };
  // Generic programmatic HTTP clients: a dev test or an unknown integration.
  if (c === '') return { kind: 'tool', label: 'no UA (script)' };
  if (/curl|wget|python-requests|python-httpx|httpx|aiohttp|node-fetch|undici|axios|okhttp|go-http-client|java\/|apache-httpclient|libwww|postmanruntime|insomnia|restsharp|guzzle|httpie/.test(c))
    return { kind: 'tool', label: 'script/tool' };
  // A raw browser UA hitting the JSON API directly: real browsers don't, so
  // this is a manual test (Postman-as-browser) or a script with a copied UA.
  if (/mozilla\/|chrome\/|safari\/|firefox\/|webkit/.test(c))
    return { kind: 'tool', label: 'browser/manual' };
  return { kind: 'unknown', label: 'unknown' };
}

// "Real" for ADOPTION counting: a person in an AI client, or a programmatic
// agent framework. Deliberately and strictly NARROWER than !isInfraClient():
// that one only drops smoke + crawlers and still admits 'tool' (bare scripts,
// SDK user-agents like python-httpx) and 'unknown'. The two are not
// complements, and the gap is meaningful - an SDK integration is worth
// showing a free-tool link to (so it passes the injection gate) without
// counting as a named client connect in the funnel's adoption figure.
export function isRealClient(clientName: string | null | undefined, surface: string): boolean {
  const kind = classifyClient(clientName, surface).kind;
  return kind === 'human' || kind === 'agent';
}

// Infrastructure = automated noise we never want polluting the 7-day example
// capture or the "real engagement" counts: our own smoke suite plus registry
// crawlers and security scanners.
// The surface classifyClient expects for a logged endpoint.
export function surfaceOf(endpoint: string): string {
  if (endpoint.startsWith('rest:')) return 'rest';
  if (endpoint === 'a2a') return 'a2a';
  return 'mcp';
}

export function isInfraClient(clientName: string | null | undefined, surface: string): boolean {
  const kind = classifyClient(clientName, surface).kind;
  return kind === 'smoke' || kind === 'crawler';
}

// Our monitors whose job is to check what a real caller is SERVED: the
// free-tool link, the scenario deep link, and whether those links resolve.
// They are infrastructure for counting, but must be served exactly what a user
// is, or they test a response nobody gets. (2026-09-25: classifying them as
// smoke withheld the link and failed Live conformance on the next deploy.)
const USER_VIEW_MONITOR = /^optionsahoy-(conformance|deeplink-live|link-survival)\//;

// Who gets a clean, unmarketed response (no next-steps block): crawlers,
// scanners and our smoke monitors, except the user-view monitors above.
export function isUnmarketedClient(clientName: string | null | undefined, surface: string): boolean {
  if (USER_VIEW_MONITOR.test((clientName ?? '').trim().toLowerCase())) return false;
  return isInfraClient(clientName, surface);
}

// The client name logged on a tools/call that ChatGPT sent. ChatGPT and Codex
// share one user-agent and handshake name (openai-mcp/1.0.0, Codex appending
// "(Codex)"), and the agent rule above files both under 'agent', so a ChatGPT
// user's call was indistinguishable from an automated Codex harness. ChatGPT
// (the Apps SDK host) attaches client hints under `_meta` keys namespaced
// "openai/" (openai/locale, openai/userAgent, openai/userLocation,
// openai/subject), which Codex and the Responses API are not documented to
// send. Confirmed against live ChatGPT calls on 2026-12-20. Only the presence of
// a key is read, never a value, so nothing about the user is stored. Matches the
// 'chatgpt' term in the person-in-the-loop rule.
export const CHATGPT_CLIENT = 'chatgpt';

export function isChatGptToolCall(params: unknown): boolean {
  const meta = (params as { _meta?: unknown } | null)?._meta;
  return !!meta && typeof meta === 'object' && Object.keys(meta).some((k) => k.startsWith('openai/'));
}
