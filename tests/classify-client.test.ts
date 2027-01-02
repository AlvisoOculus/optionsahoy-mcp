// AlphaLatitude Inc. © 2026
//
// classifyClient buckets a captured example into real-vs-bot. Cases are
// grounded in the ACTUAL client strings seen in the live mcp_samples table
// (admin/mcp-stats?format=json): OptionsAhoy-smoke, Claude-User, browser UAs,
// and (none). The heuristic is best-effort (UA is spoofable), so these tests
// pin the unambiguous buckets, not every conceivable string.

import { describe, it, expect } from 'vitest';
import { classifyClient, networkKind, KIND_RANK, type ClientKind } from '../functions/admin/mcp-stats';
import { CHATGPT_CLIENT, isChatGptToolCall, isInfraClient, isRealClient } from '../functions/_lib/classify';

const kind = (c: string | null | undefined, surface = 'rest'): ClientKind =>
  classifyClient(c, surface).kind;

describe('classifyClient — real-vs-bot of captured examples', () => {
  it('our own smoke monitor is "smoke" (the dominant REST UA in prod)', () => {
    expect(kind('OptionsAhoy-smoke/1.0 (Mozilla/5.0 compatible)')).toBe('smoke');
  });

  it('Poe surface is a human regardless of client_name', () => {
    expect(kind('poe', 'poe')).toBe('human');
    expect(kind(null, 'poe')).toBe('human');
  });

  it('Claude-User (a person driving Claude over MCP) is a human', () => {
    expect(kind('Claude-User', 'mcp')).toBe('human');
  });

  it('interactive AI clients (a person is in the loop) are human', () => {
    for (const c of ['claude.ai', 'Cursor', 'cline', 'Windsurf', 'Continue', 'Zed', 'ChatGPT-User', 'LibreChat']) {
      expect(kind(c, 'mcp')).toBe('human');
    }
  });

  it('automated agent frameworks / SDKs are agents, not humans', () => {
    for (const c of ['langchain', 'llama-index', 'crewai', 'fast-agent', 'anthropic-sdk', 'openai-python']) {
      expect(kind(c, 'mcp')).toBe('agent');
    }
  });

  it('Anthropic crawler claudebot is NOT confused with Claude-User', () => {
    expect(kind('ClaudeBot/1.0 (+https://anthropic.com)')).toBe('crawler');
    expect(kind('Claude-User')).toBe('human');
  });

  it('search/training crawlers and scanners are crawlers', () => {
    for (const c of ['Googlebot/2.1', 'GPTBot/1.0', 'bingbot', 'Nuclei - Open-source', 'masscan/1.3']) {
      expect(kind(c)).toBe('crawler');
    }
  });

  it('MCP directory probes / registry crawlers are crawlers (the dominant prod traffic)', () => {
    // Real handshake names seen in prod, in descending volume. These constantly
    // re-introspect any listed server and must not count as real engagement.
    for (const c of ['glimind-probe', 'mcpregistry', 'smithery-probe', 'aisec-registry-probe',
      'MCPScoringEngine', 'capability-probe', 'mcpcentral-scanner', 'glama-mcp-inspector',
      'see-registry-introspector', 'drio-upstream-discovery', 'chariot-verifier', 'sasame-audit']) {
      expect(kind(c, 'mcp')).toBe('crawler');
    }
  });

  it('a scanner named after its research topic is a crawler, not an agent (regression)', () => {
    // Prod case: 'mcp-rugpull-research' (periodic tools/list differ, present in
    // every stats snapshot) carried no scanner verb, so it fell through to the
    // \bmcp- agent catch-all and inflated the funnel's real-client connects.
    expect(kind('mcp-rugpull-research', 'mcp')).toBe('crawler');
    expect(isRealClient('mcp-rugpull-research', 'mcp')).toBe(false);
    // The mcp- catch-all still does its real job for genuine agent platforms.
    expect(kind('retell-mcp-client', 'mcp')).toBe('agent');
    expect(isRealClient('retell-mcp-client', 'mcp')).toBe(true);
  });

  it('catalog/validator/monitor robots are crawlers, not agents (2026-08-06 audit)', () => {
    // Every name below sat in the live realClients list riding the \bmcp-
    // agent catch-all — together ~20% of the 30-day "real" connect count.
    for (const c of ['prsm-mcp-graph', 'agentage-mcp-catalog-health', 'agentage-mcp-catalog',
      'loop-mcp-catalog-fetch', 'mcp-indexer', 'mcp-trust-index', 'mcp-uptime', 'mcp-scraper',
      'mcp-vouch', 'mcp-spec-check', 'mcp-version-survey', 'kimi-mcp-validator/1.0',
      'mcp-apps-validator', 'mcp-server-validator', 'mcp-guard', 'mcp-prism',
      'apps-atlas-openai-sdk-detector']) {
      expect(kind(c, 'mcp')).toBe('crawler');
      expect(isRealClient(c, 'mcp')).toBe(false);
    }
  });

  it('real agent frameworks are NOT swept up by the probe patterns', () => {
    // 'index' is deliberately absent from the crawler regex so llama-index
    // stays an agent; 'graph' is absent so LangGraph stays one; python-httpx
    // stays a tool; guardrails is not caught by \bguard\b.
    expect(kind('llama-index', 'mcp')).toBe('agent');
    expect(kind('langgraph', 'mcp')).toBe('agent');
    expect(kind('guardrails-agent', 'mcp')).not.toBe('crawler');
    expect(kind('python-httpx/0.28.1', 'mcp')).toBe('tool');
  });

  it('generic HTTP clients and empty UA are scripts/tools', () => {
    for (const c of ['curl/8.4.0', 'python-requests/2.31', 'Go-http-client/2.0', 'node-fetch', 'PostmanRuntime/7.36', '']) {
      expect(kind(c)).toBe('tool');
    }
  });

  it('a raw browser UA hitting the JSON API is a manual/script test, not a user', () => {
    // Real value from prod: a Chrome UA calling REST directly.
    expect(kind('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36')).toBe('tool');
  });

  it('truly unrecognized strings are unknown (ranked above noise, below real)', () => {
    expect(kind('some-new-mcp-host-we-have-not-seen')).toBe('agent'); // matches mcp- prefix
    expect(kind('zxqv-internal-9000')).toBe('unknown');
    expect(KIND_RANK.unknown).toBeGreaterThan(KIND_RANK.agent);
    expect(KIND_RANK.unknown).toBeLessThan(KIND_RANK.tool);
  });
});

describe('isInfraClient — what the sample capture drops', () => {
  it('smoke suite and crawlers/probes are infrastructure (skipped from capture)', () => {
    expect(isInfraClient('OptionsAhoy-smoke/1.0 (Mozilla/5.0 compatible)', 'rest')).toBe(true);
    expect(isInfraClient('glimind-probe', 'mcp')).toBe(true);
    expect(isInfraClient('Googlebot/2.1', 'rest')).toBe(true);
  });

  it('real people, agents, and dev scripts are NOT infrastructure (kept)', () => {
    expect(isInfraClient('poe', 'poe')).toBe(false);
    expect(isInfraClient('Claude-User', 'mcp')).toBe(false);
    expect(isInfraClient('llama-index', 'mcp')).toBe(false);
    expect(isInfraClient('python-httpx/0.28.1', 'mcp')).toBe(false);
  });
});

describe('networkKind — datacenter vs residential origin (the bot signal)', () => {
  it('cloud / hosting AS orgs are hosting', () => {
    for (const o of ['Amazon.com, Inc.', 'AMAZON-02', 'Google LLC', 'Microsoft Corporation', 'Hetzner Online GmbH', 'OVH SAS', 'DigitalOcean, LLC', 'Vultr Holdings', 'Oracle Corporation']) {
      expect(networkKind(o)).toBe('hosting');
    }
  });

  it('consumer ISPs are residential (= likely a real person)', () => {
    for (const o of ['Comcast Cable Communications', 'Verizon Business', 'AT&T Services, Inc.', 'T-Mobile USA', 'Charter Communications', 'Cox Communications']) {
      expect(networkKind(o)).toBe('residential');
    }
  });

  it('empty or unrecognized orgs are unknown, never assumed human', () => {
    expect(networkKind(null)).toBe('unknown');
    expect(networkKind('')).toBe('unknown');
    expect(networkKind('Some Regional Net ZZ-9')).toBe('unknown');
  });
});

// Every monitor we run, by the exact string it sends (scripts/*.mjs, and the
// live UA strings from the 2026-09-24 audit). Before then conformance and
// deeplink-live read as real traffic: ~140 clean tools/call a week.
describe('our own monitors are all "smoke"', () => {
  it.each([
    'OptionsAhoy-smoke/1.0 (Mozilla/5.0 compatible)',
    'optionsahoy-conformance/1',
    'optionsahoy-deeplink-live/1',
    'optionsahoy-link-survival/1',
    'oa-e2e-live',
    'oa-live-test/1.0',
  ])('%s', (ua) => {
    expect(kind(ua, 'mcp')).toBe('smoke');
    expect(isInfraClient(ua, 'mcp')).toBe(true);
  });

  it('is anchored: a third party merely mentioning us is not our monitor', () => {
    expect(kind('my-optionsahoy-client/1.0', 'mcp')).not.toBe('smoke');
    expect(kind('boa-e2e-live', 'mcp')).not.toBe('smoke');
  });
});

describe('scanners seen in the 2026-09-24 audit', () => {
  it.each([
    'rokmcp-collector/0.2 (+https://rokmcp.com/bot)',
    'ziwei-alliance-marketing/1.0 (public A2A outreach, opt-in only)',
    'SaSame-MCP-Audit/0.1',
    'BrickBlueBot/0.1 (+https://brick.blue/bot; agentic-web registry)',
  ])('%s', (ua) => {
    expect(kind(ua, 'a2a')).toBe('crawler');
  });

  it('a real agent harness on a bare HTTP client is NOT filtered', () => {
    expect(isInfraClient('python-httpx/0.28.1', 'mcp')).toBe(false);
  });
});

// From the 2026-10-01 audit of the 30-day realClients list and A2A callers.
// Every name here is verbatim from production.
describe('monitors and research crawlers seen 2026-10-01', () => {
  it.each([
    'mcp-server.io-healthcheck', 'mcp-watch', 'mcp-checker', 'mcp-observatory',
    'measure-mcp-schema', 'referencesource-mcp-health', 'temsor-mcp-index', 'glide-mcp-index',
    'mcp-schema-archive', 'agentwares-mcp-liveness', 'mcp-directory-research',
    'hookdeck-mcp-events-directory', 'mcp-disclosure-measurement', 'mcp-drift-pipeline',
    'mcp-ecosystem-research', 'mcp-hosting-fingerprint', 'mcp-inventory',
    'mcp-tool-calling-latency-study', 'mcp-ui-census',
  ])('%s is a crawler, not a real connect', (name) => {
    expect(kind(name, 'mcp')).toBe('crawler');
    expect(isRealClient(name, 'mcp')).toBe(false);
  });

  it.each([
    'Mozilla/5.0 (compatible; ziwei-recontact/1.0)',
    'Mozilla/5.0 (compatible; ziwei-implant/1.0)',
    'AgentScout/0.2 (+https://github.com/neox/agent-scout; discovery of public AI agents)',
    'RIAA-RadarIAAgent/0.3 (+https://github.com/FHSERVICES974/agent-scout)',
    'hultra-link/1.0 (+https://donnees.hultra.link/sondes.md)',
    'TAR-Health/1.0',
  ])('A2A: %s is a crawler', (ua) => {
    expect(kind(ua, 'a2a')).toBe('crawler');
  });

  it.each([
    'openai-mcp', 'claude-code', 'Anthropic/ClaudeAI', 'github-copilot-developer', 'copilot-cli',
    'Xcode/copilot-xcode', 'Copilot MCP Gateway', 'llama-index', 'mcp-client', 'langgraph',
  ])('real client %s is still counted', (name) => {
    expect(isRealClient(name, 'mcp')).toBe(true);
  });
});

// From the 2027-01-02 audit of the logged client names. Names were sent to the
// live server, in full or cut short, except where a line says made up.
describe('person in the loop: whole names, not word fragments', () => {
  it.each([
    'BurningLegion/1.0 (+human-supervised; public-minimized)', // minimi-zed
    'proofhouse', 'RoomsPaidServices/0.11', // p-roo-f, roo-ms
    // made up
    'customer-sync', 'discontinued-client', 'incliner', 'precursor-labs', 'github/client-x', 'some-cli',
  ])('%s is not a person', (name) => {
    expect(kind(name, 'mcp')).toBe('unknown');
  });

  it('files a security assessment as a scanner, not a person or an agent', () => {
    expect(kind('mcp-security-assessment/2.0 (authorized)', 'mcp')).toBe('crawler');
    expect(isRealClient('mcp-security-assessment/2.0 (authorized)', 'mcp')).toBe(false);
  });

  it.each([
    'github/autopilot/1.8.0', 'Visual Studio Code', 'VisualStudio', 'Anthropic/ClaudeAI', 'Clozed Code', 'qodercli',
    // made up
    'github/cli', 'Roo Code', 'RooCode', 'tome',
  ])('%s is a person', (name) => {
    expect(kind(name, 'mcp')).toBe('human');
  });
});

describe('isChatGptToolCall', () => {
  it('is true only when _meta carries an "openai/"-namespaced key', () => {
    expect(isChatGptToolCall({ name: 'x', _meta: { 'openai/subject': 'v1/abc' } })).toBe(true);
    expect(isChatGptToolCall({ name: 'x', _meta: { progressToken: 1 } })).toBe(false);
    expect(isChatGptToolCall({ name: 'x' })).toBe(false);
    expect(isChatGptToolCall(null)).toBe(false);
    expect(isChatGptToolCall({ _meta: 'openai/locale' })).toBe(false);
  });

  it('logs a name the classifier counts as a person in the loop', () => {
    expect(kind(CHATGPT_CLIENT, 'mcp')).toBe('human');
  });
});
