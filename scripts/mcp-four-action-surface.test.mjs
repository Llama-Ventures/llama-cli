import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import test from "node:test";

function listMcpTools() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["bin/llama-mcp.mjs"], {
      cwd: new URL("..", import.meta.url),
      env: { ...process.env, NO_COLOR: "1" },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`MCP tools/list timed out: ${stderr}`));
    }, 5000);
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.stdout.on("data", (chunk) => {
      stdout += chunk;
      const lines = stdout.split("\n");
      stdout = lines.pop() || "";
      for (const line of lines) {
        if (!line.trim()) continue;
        const message = JSON.parse(line);
        if (message.id === 1) {
          child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`);
          child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} })}\n`);
        }
        if (message.id === 2) {
          clearTimeout(timer);
          child.kill();
          resolve(message.result.tools);
        }
      }
    });
    child.on("error", reject);
    child.stdin.write(`${JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "four-action-contract-test", version: "1" },
      },
    })}\n`);
  });
}

test("MCP publishes exactly four Deal tools", async () => {
  const tools = await listMcpTools();
  const names = tools.map((tool) => tool.name);
  const dealTools = names.filter((name) =>
    ["search_deals", "read_deal", "create_deal", "write_deal"].includes(name),
  );
  assert.deepEqual(dealTools, ["search_deals", "read_deal", "create_deal", "write_deal"]);
  const search = tools.find((tool) => tool.name === "search_deals");
  assert.equal(search.inputSchema.properties.sector.maxLength, 200);
  assert.equal(search.inputSchema.properties.status.maxItems, 10);
  assert.match(search.description, /status filters by exact pipeline status/);
  assert.match(search.description, /description, sector\/subsector or founder/);
  const read = tools.find((tool) => tool.name === "read_deal");
  assert.equal(read.inputSchema.properties.informationIds.maxItems, 50);
  assert.equal(read.inputSchema.properties.informationQuery.maxLength, 200);
  assert.ok(read.inputSchema.properties.informationTypes);
  assert.match(read.description, /Prefer these over detail=memory/);
  assert.match(read.description, /Start with detail=brief/);
  assert.ok(read.inputSchema.properties.detail.enum.includes("brief"));
  assert.equal(read.inputSchema.properties.before.type, "integer");
  assert.equal(search.inputSchema.properties.full.type, "boolean");
  assert.match(search.description, /full: true for complete Core rows/);
});

test("MCP publishes Deal Memory as a separate two-tool domain", async () => {
  const tools = await listMcpTools();
  const memoryTools = tools.filter((tool) =>
    ["get_deal_memory", "update_deal_memory"].includes(tool.name),
  );
  assert.deepEqual(memoryTools.map((tool) => tool.name), [
    "get_deal_memory",
    "update_deal_memory",
  ]);
  const update = memoryTools[1];
  assert.match(memoryTools[0].description, /only 404 means no Story exists/);
  assert.match(update.description, /never append an update log/);
  assert.match(update.description, /would not materially improve/);
  assert.match(update.description, /stable uuid and created/);
  assert.match(update.description, /updated must strictly advance/);
  assert.match(update.description, /including a placeholder/);
  assert.deepEqual(update.inputSchema.required.sort(), ["dealId", "markdown"]);
  assert.equal(update.inputSchema.properties.expected_version.type, "string");
  assert.equal(update.inputSchema.properties.markdown.maxLength, 1_048_576);
});

test("MCP publishes progressive Page schema reads outside the Deal action surface", async () => {
  const tools = await listMcpTools();
  const pageSchema = tools.find((tool) => tool.name === "get_live_deal_page_schema");
  assert.ok(pageSchema, "get_live_deal_page_schema must be published");
  assert.match(pageSchema.description, /no selector for the compact index/);
  assert.match(pageSchema.description, /exact fields or one section/);
  assert.equal(pageSchema.inputSchema.properties.fields.type, "array");
  assert.equal(pageSchema.inputSchema.properties.fields.maxItems, 20);
  assert.equal(pageSchema.inputSchema.properties.section.type, "string");
  assert.equal(pageSchema.inputSchema.required, undefined);
});

test("MCP write_deal exposes four operation-specific payloads", async () => {
  const tools = await listMcpTools();
  const writeDeal = tools.find((tool) => tool.name === "write_deal");
  assert.ok(writeDeal, "write_deal must be published");
  const commandSchema = writeDeal.inputSchema.properties.command;
  const choices = commandSchema.oneOf || commandSchema.anyOf;
  assert.equal(choices?.length, 4, JSON.stringify(writeDeal.inputSchema));

  const byOperation = new Map(
    choices.map((choice) => [choice.properties.operation.const, choice]),
  );
  assert.deepEqual([...byOperation.keys()].sort(), [
    "artifact.put",
    "information.put",
    "input.submit",
    "page.patch",
  ]);
  assert.equal("source" in byOperation.get("information.put").properties, false);
  assert.equal("source" in byOperation.get("input.submit").properties, true);
  assert.equal("title" in byOperation.get("input.submit").properties, false);
  assert.equal("title" in byOperation.get("artifact.put").properties, true);
  assert.equal("storageKey" in byOperation.get("artifact.put").properties, true);
});


test("MCP adds content reading inside the existing Deal and Wiki read tools", async () => {
  const tools = await listMcpTools();
  const deal = tools.find(t => t.name === "read_deal");
  const wiki = tools.find(t => t.name === "wiki_read");
  assert.equal(deal.inputSchema.properties.artifactId.type, "string");
  assert.equal(deal.inputSchema.properties.sha256.type, "string");
  assert.equal(wiki.inputSchema.properties.attachment.type, "string");
  assert.ok(!tools.some(t => t.name === "read_artifact"));
});

test("MCP preserves server guidance for all four Deal actions, including compact Page receipts", async (t) => {
  const { default: http } = await import("node:http");
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const { StdioClientTransport } = await import("@modelcontextprotocol/sdk/client/stdio.js");
  const guidance = "Server-provided test workflow guidance.";
  const dealId = "11111111-1111-4111-8111-111111111111";
  const server = http.createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    res.setHeader("content-type", "application/json");
    const sector = new URL(req.url, "http://localhost").searchParams.get("sector");
    const informationQ = new URL(req.url, "http://localhost").searchParams.get("information_q");
    res.end(JSON.stringify({
      ok: true,
      workflow_guidance: guidance,
      ...(informationQ && informationQ !== "unsupported" ? {
        information: [{ id: "record", match: { snippets: ["…ARR…"] } }],
        informationFilter: { q: informationQ, matched: 1, returned: 1 },
      } : {}),
      ...(sector && sector !== "unsupported" ? {
        search: { filters: { sector }, has_more: true },
        deals: [{ id: dealId, searchMatch: { queryFields: [], sectorFields: ["sector"] } }],
      } : {}),
      result: { page: { id: dealId, revision: 2, page: { notes: "large body" } } },
    }));
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const client = new Client({ name: "workflow-guidance-test", version: "1" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["bin/llama-mcp.mjs"],
    cwd: new URL("..", import.meta.url).pathname,
    env: {
      ...process.env,
      LLAMA_API_URL: `http://127.0.0.1:${server.address().port}`,
      LLAMA_TOKEN: "llc_local_contract_test_token",
      LLAMA_NO_TELEMETRY: "1",
    },
    stderr: "pipe",
  });
  t.after(() => client.close());
  await client.connect(transport);
  for (const [name, args] of [
    ["search_deals", { q: "Example" }],
    ["search_deals", { sector: "robotics", state: "archived", limit: 3 }],
    ["read_deal", { dealId }],
    ["read_deal", { dealId, informationQuery: "ARR" }],
    ["create_deal", { companyName: "Example", origin: { kind: "agent" } }],
    ["write_deal", { command: { operation: "page.patch", dealId, patch: { website: "https://example.test" }, origin: { kind: "agent" } } }],
  ]) {
    const result = await client.callTool({ name, arguments: args });
    assert.ok(!result.isError, JSON.stringify(result));
    const body = JSON.parse(result.content.find(block => block.type === "text").text);
    assert.equal(body.workflow_guidance, guidance, name);
    if (name === "search_deals" && args.sector) {
      assert.equal(body.search.has_more, true);
      assert.deepEqual(body.deals[0].searchMatch.sectorFields, ["sector"]);
    }
    if (name === "write_deal") {
      assert.equal(body.result.page.page, undefined, "large Page is compacted");
      assert.equal(body.result.verify.dealId, dealId);
    }
  }
  const oldInformation = await client.callTool({ name: "read_deal", arguments: { dealId, informationQuery: "unsupported" } });
  assert.equal(oldInformation.isError, true);
  assert.match(oldInformation.content.find(block => block.type === "text").text, /Core did not confirm the requested Information filter/);
  const oldServer = await client.callTool({ name: "search_deals", arguments: { sector: "unsupported" } });
  assert.equal(oldServer.isError, true);
  assert.match(oldServer.content.find(block => block.type === "text").text, /Core did not confirm/);
});

test("write_deal and wiki_save each name the other as the alternative destination", async () => {
  const tools = await listMcpTools();
  const writeDeal = tools.find((tool) => tool.name === "write_deal");
  const wikiSave = tools.find((tool) => tool.name === "wiki_save");
  assert.match(writeDeal.description, /about one company belongs here as artifact\.put/);
  assert.match(writeDeal.description, /not tied to one company belongs in wiki_save/);
  assert.match(wikiSave.description, /not tied to one company/);
  assert.match(wikiSave.description, /Deal Artifact \(write_deal artifact\.put\)/);
});

test("MCP search is compact by default and read_deal offers brief, file index and row windows", async (t) => {
  const { default: http } = await import("node:http");
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const { StdioClientTransport } = await import("@modelcontextprotocol/sdk/client/stdio.js");
  const dealId = "11111111-1111-4111-8111-111111111111";
  const urls = [];
  const server = http.createServer(async (req, res) => {
    for await (const _ of req) { /* drain */ }
    urls.push(req.url);
    res.setHeader("content-type", "application/json");
    const url = new URL(req.url, "http://localhost");
    if (url.pathname === "/api/occam/deals") {
      return res.end(JSON.stringify({
        search: { has_more: false }, workflow_guidance: "g",
        deals: [{ id: dealId, companyName: "Acme", driveFolderUrl: "https://drive.example/x", summary: { description: { en: "Tools.", zh: "工具" } } }],
      }));
    }
    if (url.searchParams.get("view") === "brief") return res.end(JSON.stringify({ view: "brief", brief: "text", files: [] }));
    res.end(JSON.stringify({
      page: { id: dealId },
      artifacts: [{ artifactId: "22222222-2222-4222-8222-222222222222", title: "Memo.html", mimeType: "text/html", version: 1 }],
    }));
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const client = new Client({ name: "compact-read-test", version: "1" });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["bin/llama-mcp.mjs"],
    cwd: new URL("..", import.meta.url).pathname,
    env: { ...process.env, LLAMA_API_URL: `http://127.0.0.1:${server.address().port}`, LLAMA_TOKEN: "llc_local_contract_test_token", LLAMA_NO_TELEMETRY: "1" },
    stderr: "pipe",
  });
  t.after(() => client.close());
  await client.connect(transport);
  const text = (result) => result.content.find(block => block.type === "text").text;
  const lastDealUrl = () => [...urls].reverse().find(url => url.startsWith("/api/occam/deals"));

  const compact = JSON.parse(text(await client.callTool({ name: "search_deals", arguments: { q: "acme" } })));
  assert.equal(compact.search.view, "compact");
  assert.match(compact.search.viewHint, /full: true/);
  assert.equal(compact.deals[0].description, "Tools.");
  assert.equal(compact.deals[0].driveFolderUrl, undefined);
  const full = JSON.parse(text(await client.callTool({ name: "search_deals", arguments: { q: "acme", full: true } })));
  assert.equal(full.deals[0].driveFolderUrl, "https://drive.example/x");

  const overview = JSON.parse(text(await client.callTool({ name: "read_deal", arguments: { dealId } })));
  assert.equal(overview.artifacts, undefined);
  assert.match(overview.files[0].readWith, /artifactId: "22222222-2222-4222-8222-222222222222"/);
  assert.match(lastDealUrl(), /expand=artifacts/);

  const brief = JSON.parse(text(await client.callTool({ name: "read_deal", arguments: { dealId, detail: "brief" } })));
  assert.equal(brief.brief, "text");

  const history = await client.callTool({ name: "read_deal", arguments: { dealId, detail: "history", limit: 30000, before: 5 } });
  assert.ok(!history.isError, text(history));
  assert.match(lastDealUrl(), /expand=feed&limit=200&before=5/);

  const misuse = await client.callTool({ name: "read_deal", arguments: { dealId, detail: "conversation", offset: 10 } });
  assert.equal(misuse.isError, true);
  assert.match(text(misuse), /offset only apply to artifactId reads/);
});
