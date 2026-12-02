import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import http from "node:http";
import test from "node:test";

const guidance = "Server-provided test workflow guidance.";

function runCli(baseUrl, args, stdin = "") {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["bin/llama.mjs", ...args], {
      cwd: new URL("..", import.meta.url),
      env: {
        ...process.env,
        LLAMA_API_URL: baseUrl,
        LLAMA_TOKEN: "llc_local_contract_test_token",
        NO_COLOR: "1",
      },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, stdout, stderr }));
    child.stdin.end(stdin);
  });
}

test("real CLI exposes exactly four Deal actions against the Core boundary", async (t) => {
  const seen = [];
  const server = http.createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : null;
    seen.push({ method: req.method, url: req.url, body });
    res.setHeader("content-type", "application/json");
    if (req.url === "/api/agent/client-events") {
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    if (req.url?.startsWith("/api/agent/manifest?")) {
      res.end(JSON.stringify({
        ok: true,
        briefing: "PRIVATE LIVE CONTRACT\nInformation never updates Page automatically.\nallFieldsAgentWritable=true",
        brain: { version: "test-brain" },
        live_deal_page: { version: "test-page-contract" },
        contract: { wiki_publishing: { default_content_type: "html", rules: [guidance] } },
      }));
      return;
    }
    if (
      req.url === "/api/occam/deals/commands" &&
      body?.operation === "information.put" &&
      body?.type === "invalid-contract-test"
    ) {
      res.statusCode = 400;
      res.end(JSON.stringify({
        error: "Invalid Occam command",
        code: "OCCAM_INVALID",
        issues: [
          {
            code: "unrecognized_keys",
            path: [],
            message: 'Unrecognized key: "source"',
          },
        ],
      }));
      return;
    }
    const url = new URL(req.url, "http://localhost");
    const sector = url.searchParams.get("sector");
    const informationQ = url.searchParams.get("information_q");
    const status = url.searchParams.get("status");
    res.end(JSON.stringify({
      workflow_guidance: guidance, ok: true, request: { method: req.method, url: req.url, body },
      ...(informationQ && informationQ !== "unsupported" ? {
        information: [{ id: "record", match: { snippets: ["…ARR is $1.2M…"] } }],
        informationFilter: { q: informationQ, matched: 1, returned: 1, valueInlineMaxChars: 8000 },
      } : {}),
      ...(status && status !== "unsupported" ? {
        search: { filters: { status: status.split(",") }, has_more: false, returned: 1 },
        deals: [{ id: "invested", pipelineStatus: "Invested", investmentDate: "2026-10-09" }],
      } : {}),
      ...(sector && sector !== "unsupported" ? {
        search: { filters: { sector }, has_more: true, returned: 1, guidance: "Refine before claiming an exhaustive list." },
        deals: [{ id: "candidate", searchMatch: { queryFields: ["subsector"], sectorFields: ["sector"] } }],
      } : {}),
    }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const search = await runCli(baseUrl, ["deal", "search", "Example", "--limit", "3"]);
  assert.equal(search.code, 0, search.stderr);
  assert.equal(JSON.parse(search.stdout).workflow_guidance, guidance);
  assert.equal(JSON.parse(search.stdout).request.url, "/api/occam/deals?q=Example&limit=3");

  const category = await runCli(baseUrl, ["deal", "search", "humanoid", "--sector", "Robotics", "--state", "archived", "--limit", "3"]);
  const categoryBody = JSON.parse(category.stdout);
  assert.equal(categoryBody.search.has_more, true);
  assert.deepEqual(categoryBody.deals[0].searchMatch.queryFields, ["subsector"]);
  assert.equal(category.code, 0, category.stderr);
  const categoryUrl = new URL(JSON.parse(category.stdout).request.url, baseUrl);
  assert.equal(categoryUrl.searchParams.get("sector"), "Robotics");
  assert.equal(categoryUrl.searchParams.get("q"), "humanoid");
  assert.equal(categoryUrl.searchParams.get("state"), "archived");
  assert.equal(categoryUrl.searchParams.get("limit"), "3");
  const oldServer = await runCli(baseUrl, ["deal", "search", "--sector", "unsupported"]);
  assert.notEqual(oldServer.code, 0);
  assert.match(oldServer.stderr, /Core did not confirm/);
  const invested = await runCli(baseUrl, ["deal", "search", "--status", "Invested", "--limit", "200"]);
  assert.equal(invested.code, 0, invested.stderr);
  assert.equal(new URL(JSON.parse(invested.stdout).request.url, baseUrl).searchParams.get("status"), "Invested");
  const oldStatusServer = await runCli(baseUrl, ["deal", "search", "--status", "unsupported"]);
  assert.notEqual(oldStatusServer.code, 0);
  assert.match(oldStatusServer.stderr, /did not confirm the requested status filter/);
  const targeted = await runCli(baseUrl, ["deal", "read", "deal-1", "--information-q", "ARR"]);
  assert.equal(targeted.code, 0, targeted.stderr);
  const targetedBody = JSON.parse(targeted.stdout);
  assert.equal(new URL(targetedBody.request.url, baseUrl).searchParams.get("information_q"), "ARR");
  assert.deepEqual(targetedBody.information[0].match.snippets, ["…ARR is $1.2M…"]);
  const oldInformationServer = await runCli(baseUrl, ["deal", "read", "deal-1", "--information-q", "unsupported"]);
  assert.notEqual(oldInformationServer.code, 0);
  assert.match(oldInformationServer.stderr, /Core did not confirm the requested Information filter/);
  const mixed = await runCli(baseUrl, ["deal", "read", "deal-1", "--artifact", "11111111-2222-4333-8444-555555555555", "--information-q", "ARR"]);
  assert.notEqual(mixed.code, 0);
  assert.match(mixed.stderr, /not both/);
  const invalidSector = await runCli(baseUrl, ["deal", "search", "--sector"]);
  assert.notEqual(invalidSector.code, 0);
  assert.match(invalidSector.stderr, /--sector requires/);

  const bootstrap = await runCli(baseUrl, ["agent", "bootstrap"]);
  assert.equal(bootstrap.code, 0, bootstrap.stderr);
  assert.match(bootstrap.stdout, /PRIVATE LIVE CONTRACT/);
  assert.match(bootstrap.stdout, /Information never updates Page automatically/);
  assert.match(bootstrap.stdout, /allFieldsAgentWritable=true/);

  const bootstrapJson = await runCli(baseUrl, ["agent", "bootstrap", "--json"]);
  assert.equal(bootstrapJson.code, 0, bootstrapJson.stderr);
  const structuredBootstrap = JSON.parse(bootstrapJson.stdout);
  assert.equal(structuredBootstrap.briefing, undefined);
  assert.equal(structuredBootstrap.brain.version, "test-brain");
  assert.equal(structuredBootstrap.live_deal_page.version, "test-page-contract");
  assert.deepEqual(structuredBootstrap.contract.wiki_publishing, {
    default_content_type: "html", rules: [guidance],
  });

  const read = await runCli(baseUrl, ["deal", "read", "deal-1", "--detail", "memory"]);
  assert.equal(read.code, 0, read.stderr);
  assert.equal(JSON.parse(read.stdout).workflow_guidance, guidance);
  assert.equal(JSON.parse(read.stdout).request.url, "/api/occam/deals/deal-1?expand=information");

  const createInput = JSON.stringify({
    companyName: "Example Co",
    origin: { kind: "user", originalUserUtterance: "Please create Example Co." },
  });
  const create = await runCli(baseUrl, ["deal", "create", "--json", "-"], createInput);
  assert.equal(create.code, 0, create.stderr);
  assert.equal(JSON.parse(create.stdout).workflow_guidance, guidance);
  const createBody = JSON.parse(create.stdout).request.body;
  assert.equal(createBody.operation, "deal.create");
  assert.match(createBody.idempotencyKey, /^cli:[0-9a-f]{40}$/);

  const writeInput = JSON.stringify({
    operation: "input.submit",
    dealId: "deal-1",
    content: "The exact input.",
    origin: { kind: "user", originalUserUtterance: "The exact input." },
  });
  const write = await runCli(baseUrl, ["deal", "write", "--json", "-"], writeInput);
  assert.equal(write.code, 0, write.stderr);
  assert.equal(JSON.parse(write.stdout).workflow_guidance, guidance);
  const writeBody = JSON.parse(write.stdout).request.body;
  assert.equal(writeBody.operation, "input.submit");
  assert.equal(writeBody.origin.originalUserUtterance, "The exact input.");
  assert.ok(seen.some((entry) => entry.method === "POST" && entry.url === "/api/occam/deals/commands"));

  const invalidWriteInput = JSON.stringify({
    operation: "information.put",
    dealId: "11111111-1111-4111-8111-111111111111",
    type: "invalid-contract-test",
    value: { content: "A claim." },
    source: { kind: "transcript" },
    origin: { kind: "agent" },
  });
  const invalidWrite = await runCli(
    baseUrl,
    ["deal", "write", "--json", "-"],
    invalidWriteInput,
  );
  assert.equal(invalidWrite.code, 1);
  assert.match(invalidWrite.stderr, /Error\[OCCAM_INVALID\]: Invalid Occam command/);
  assert.match(invalidWrite.stderr, /\$: Unrecognized key: "source"/);

  const requestsBeforeInvalidChecks = seen.length;
  const retiredBrief = await runCli(baseUrl, ["brief", "add-text", "deal-1"]);
  assert.equal(retiredBrief.code, 1);
  assert.match(retiredBrief.stderr, /`llama brief` was retired in CLI 2\.0/);
  assert.match(
    retiredBrief.stderr,
    /Use: llama deal write --json  \(operation: page\.patch\)/,
  );
  assert.match(retiredBrief.stderr, /Contract: llama agent bootstrap/);
  for (const args of [
    ["deal", "unsupported", "deal-1"],
    ["unsupported", "command"],
  ]) {
    const invalid = await runCli(baseUrl, args);
    assert.equal(invalid.code, 1, `${args.join(" ")} unexpectedly succeeded`);
    assert.match(invalid.stderr, /Unknown/);
  }
  assert.equal(seen.length, requestsBeforeInvalidChecks, "invalid commands must fail before HTTP");

  const positionalCreate = await runCli(baseUrl, ["deal", "create", "Legacy Co"]);
  assert.equal(positionalCreate.code, 1);
  assert.match(positionalCreate.stderr, /--json <file\|-> is required/);
  assert.equal(seen.length, requestsBeforeInvalidChecks, "invalid create must fail before HTTP");
});

test("real CLI keeps Deal reads small and tells the agent which files exist", async (t) => {
  const { mkdtemp, writeFile } = await import("node:fs/promises");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const seen = [];
  const dealId = "11111111-1111-4111-8111-111111111111";
  const server = http.createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = raw ? JSON.parse(raw) : null;
    seen.push({ method: req.method, url: req.url, body });
    res.setHeader("content-type", "application/json");
    const url = new URL(req.url, "http://localhost");
    if (req.url === "/api/agent/client-events") return res.end(JSON.stringify({ ok: true }));
    if (url.pathname === "/api/occam/deals") {
      return res.end(JSON.stringify({
        workflow_guidance: guidance,
        search: { query: url.searchParams.get("q"), has_more: false, returned: 1 },
        deals: [{
          id: dealId, companyName: "Acme", pipelineStatus: "Sourced", driveFolderUrl: "https://drive.example/x",
          facets: { sector: { en: "Developer Tools", zh: "开发者工具" } },
          summary: { description: { en: "Acme builds tools.", zh: "中文" }, roundSize: { amount: "1" } },
          createdAt: "2026-11-20 10:00:00+00", lastActivityAt: "2026-11-24 10:00:00+00",
        }],
      }));
    }
    if (url.pathname === `/api/occam/deals/${dealId}`) {
      if (url.searchParams.get("view") === "brief") {
        return res.end(JSON.stringify({ view: "brief", page: { id: dealId }, brief: "Deal Information: 1 active record", files: [], workflow_guidance: guidance }));
      }
      return res.end(JSON.stringify({
        workflow_guidance: guidance,
        page: { id: dealId, revision: 3, page: { companyName: "Acme", whatTheyDo: "x".repeat(3000) } },
        ...(url.searchParams.get("expand")?.includes("artifacts") ? {
          artifacts: [{ artifactId: "22222222-2222-4222-8222-222222222222", version: 1, title: "Call notes.html", kind: "memo", mimeType: "text/html", created_at: "2026-11-21T00:00:00Z" }],
        } : {}),
        ...(url.searchParams.get("information_q") ? {
          information: [{ id: "33333333-3333-4333-8333-333333333333", value: { content: "z".repeat(3000) }, match: { snippets: ["…ARR…"] } }],
          informationFilter: { q: url.searchParams.get("information_q"), matched: 1, returned: 1 },
        } : {}),
      }));
    }
    if (url.pathname === "/api/occam/deals/commands") {
      return res.end(JSON.stringify({ ok: true, workflow_guidance: guidance, request: { body } }));
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ error: "not found" }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const lastDeal = () => [...seen].reverse().find((entry) => entry.url.startsWith("/api/occam/deals"));

  const compact = await runCli(baseUrl, ["deal", "search", "acme"]);
  assert.equal(compact.code, 0, compact.stderr);
  const compactBody = JSON.parse(compact.stdout);
  assert.equal(compactBody.search.view, "compact");
  assert.equal(compactBody.workflow_guidance, guidance);
  assert.deepEqual(
    { name: compactBody.deals[0].companyName, sector: compactBody.deals[0].sector, created: compactBody.deals[0].createdAt },
    { name: "Acme", sector: "Developer Tools", created: "2026-11-20" },
  );
  assert.equal(compactBody.deals[0].driveFolderUrl, undefined);

  const full = await runCli(baseUrl, ["deal", "search", "--full", "acme"]);
  assert.equal(full.code, 0, full.stderr);
  const fullBody = JSON.parse(full.stdout);
  assert.equal(fullBody.search.query, "acme", "a word after --full stays in the query");
  assert.equal(fullBody.deals[0].driveFolderUrl, "https://drive.example/x");

  const overview = await runCli(baseUrl, ["deal", "read", dealId]);
  assert.equal(overview.code, 0, overview.stderr);
  const overviewBody = JSON.parse(overview.stdout);
  assert.equal(overviewBody.artifacts, undefined);
  assert.equal(overviewBody.files[0].title, "Call notes.html");
  assert.equal(overviewBody.files[0].readWith, `llama deal read ${dealId} --artifact 22222222-2222-4222-8222-222222222222`);
  assert.equal(overviewBody.page.page.whatTheyDo.length, 3000, "overview keeps the full Page");

  const brief = await runCli(baseUrl, ["deal", "read", dealId, "--detail", "brief"]);
  assert.equal(brief.code, 0, brief.stderr);
  assert.equal(JSON.parse(brief.stdout).brief, "Deal Information: 1 active record");
  assert.equal(new URL(lastDeal().url, baseUrl).searchParams.get("view"), "brief");

  const targeted = await runCli(baseUrl, ["deal", "read", dealId, "--information-q", "ARR"]);
  assert.equal(targeted.code, 0, targeted.stderr);
  const targetedBody = JSON.parse(targeted.stdout);
  assert.equal(targetedBody.page.page, undefined);
  assert.equal(targetedBody.page.companyName, "Acme");
  assert.equal(targetedBody.information[0].value.omitted, true);
  assert.deepEqual(targetedBody.information[0].match.snippets, ["…ARR…"]);

  const history = await runCli(baseUrl, ["deal", "read", dealId, "--detail", "history", "--limit", "30000", "--before", "90"]);
  assert.equal(history.code, 0, history.stderr);
  const historyUrl = new URL(lastDeal().url, baseUrl);
  assert.equal(historyUrl.searchParams.get("limit"), "200");
  assert.equal(historyUrl.searchParams.get("before"), "90");

  const before = seen.filter((entry) => entry.url.startsWith("/api/occam/deals")).length;
  const contentOption = await runCli(baseUrl, ["deal", "read", dealId, "--offset", "10"]);
  assert.notEqual(contentOption.code, 0);
  assert.match(contentOption.stderr, /--offset only apply to --artifact <artifactId> reads/);
  assert.match(contentOption.stderr, /--limit N keeps the newest N rows/);
  const unknownDetail = await runCli(baseUrl, ["deal", "read", dealId, "--detail", "everything"]);
  assert.match(unknownDetail.stderr, /Unknown detail: everything/);
  assert.equal(seen.filter((entry) => entry.url.startsWith("/api/occam/deals")).length, before, "invalid reads fail before HTTP");

  const dir = await mkdtemp(join(tmpdir(), "llama-cli-artifact-"));
  const htmlPath = join(dir, "Acme memo.html");
  await writeFile(htmlPath, "<h1>Acme</h1>");
  const write = await runCli(baseUrl, ["deal", "write", "--json", "-"], JSON.stringify({
    operation: "artifact.put", dealId, kind: "memo", contentFile: htmlPath,
    origin: { kind: "user", originalUserUtterance: "Attach this memo to Acme." },
  }));
  assert.equal(write.code, 0, write.stderr);
  const sent = lastDeal().body;
  assert.equal(sent.contentFile, undefined);
  assert.equal(sent.mimeType, "text/html");
  assert.equal(sent.title, "Acme memo.html");
  assert.equal(Buffer.from(sent.contentBase64, "base64").toString(), "<h1>Acme</h1>");
  assert.match(sent.idempotencyKey, /^cli:/);
});
