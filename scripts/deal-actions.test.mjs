import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";

import {
  buildDealReadPath,
  buildDealSearchPath,
  verifyDealSearchResult,
  informationReadFilter,
  verifyInformationReadResult,
  compactDealWriteResult,
  compactDealSearchResult,
  compactDealReadResult,
  dealReadWindow,
  verifyBriefReadResult,
  resolveArtifactContentFile,
  mimeTypeForFile,
  ensureIdempotencyKey,
  prepareDealCommand,
  validateCommandOrigin,
  validateHumanSubjectiveView,
} from "../lib/deal-actions.mjs";

test("accepts a human subjective view only when it names the user and quotes them verbatim", () => {
  const origin = { kind: "user", originalUserUtterance: "Save this:  I think the founder has\nstrong product taste." };
  const valid = {
    operation: "information.put",
    dealId: "d",
    type: "human_subjective_view.people",
    value: {
      speaker: "Ada",
      rawText: "I think the founder has strong product taste.",
      summary: "Ada reads the founder as having strong product taste.",
    },
    origin,
  };
  assert.doesNotThrow(() => prepareDealCommand("write", valid));
  assert.throws(() => prepareDealCommand("write", { ...valid, value: { ...valid.value, speaker: undefined } }), /value\.speaker/);
  assert.throws(() => prepareDealCommand("write", { ...valid, value: { ...valid.value, rawText: undefined } }), /value\.rawText/);
  assert.throws(
    () => prepareDealCommand("write", { ...valid, value: { ...valid.value, rawText: "Founder has great taste." } }),
    /verbatim/,
  );
  assert.throws(() => prepareDealCommand("write", { ...valid, value: { ...valid.value, summary: undefined } }), /value\.summary/);
  assert.throws(
    () => prepareDealCommand("write", { ...valid, value: { ...valid.value, summary: " I think the founder has strong  product taste. " } }),
    /not repeat/,
  );
  assert.throws(() => prepareDealCommand("write", { ...valid, origin: { kind: "agent" } }), /originate from a user/);
  assert.throws(() => prepareDealCommand("write", { ...valid, type: "human_subjective_view" }), /exactly/);
  assert.throws(() => prepareDealCommand("write", { ...valid, type: "Human_Subjective_View.People" }), /exactly/);
});

test("refuses retired human view aliases and names the replacement", () => {
  for (const type of ["human_view", "human_view.people", "partner_view", "human_opinion", "Human_Statement"]) {
    assert.throws(
      () => validateHumanSubjectiveView({ type, value: {} }, { kind: "agent" }),
      /human_subjective_view\.people or human_subjective_view\.business/,
    );
  }
  assert.doesNotThrow(() => validateHumanSubjectiveView({ type: "founder_claim", value: { content: "x" } }, { kind: "agent" }));
});

test("applies the human subjective view rule to initial Information on create", () => {
  const origin = { kind: "user", originalUserUtterance: "The team feels strong." };
  const base = { companyName: "Example Co", origin };
  assert.throws(
    () => prepareDealCommand("create", {
      ...base,
      information: [{ type: "human_subjective_view.business", value: { speaker: "Ada", rawText: "The team is strong.", summary: "Ada: strong team." } }],
    }),
    /verbatim/,
  );
  assert.doesNotThrow(() => prepareDealCommand("create", {
    ...base,
    information: [{ type: "human_subjective_view.people", value: { speaker: "Ada", rawText: "The team feels strong.", summary: "Ada: strong team." } }],
  }));
});

test("builds progressive Deal read and search paths", () => {
  assert.equal(buildDealSearchPath("Acme AI", { state: "active", limit: 5 }), "/api/occam/deals?q=Acme+AI&state=active&limit=5");
  assert.equal(buildDealReadPath("deal/id", "overview"), "/api/occam/deals/deal%2Fid?expand=artifacts");
  assert.equal(buildDealReadPath("deal-id", "brief"), "/api/occam/deals/deal-id?view=brief");
  assert.equal(buildDealReadPath("deal-id", "history", undefined, { limit: 40, before: 900 }), "/api/occam/deals/deal-id?expand=feed&limit=40&before=900");
  assert.throws(() => buildDealReadPath("deal-id", "brief", { q: "ARR" }), /already indexes every Information record/);
  assert.equal(buildDealReadPath("deal-id", "all"), "/api/occam/deals/deal-id?expand=information,artifacts,chat,feed");
});

test("encodes composable sector search and rejects missing filter values", () => {
  const url = new URL(buildDealSearchPath("humanoid", { sector: "机器人 & AI", state: "archived", limit: 3 }), "http://localhost");
  assert.equal(url.searchParams.get("q"), "humanoid");
  assert.equal(url.searchParams.get("sector"), "机器人 & AI");
  assert.equal(url.searchParams.get("state"), "archived");
  assert.equal(url.searchParams.get("limit"), "3");
  assert.equal(buildDealSearchPath("", { sector: " robotics " }), "/api/occam/deals?sector=robotics");
  for (const sector of [true, "", "   ", "x".repeat(201)]) {
    assert.throws(() => buildDealSearchPath("", { sector }), /--sector requires/);
  }
});

test("never accepts an unfiltered response from a server without sector support", () => {
  const old = { deals: [{ companyName: "Unfiltered Example" }] };
  assert.equal(verifyDealSearchResult(old), old, "old-server compatibility without new filters");
  assert.throws(() => verifyDealSearchResult(old, { sector: "robotics" }), /Core did not confirm/);
  assert.throws(() => verifyDealSearchResult({ search: { filters: { sector: "other" } } }, { sector: "robotics" }), /Core did not confirm/);
  const current = { deals: [], search: { filters: { sector: "robotics" } } };
  assert.equal(verifyDealSearchResult(current, { sector: " robotics " }), current);
});

test("derives a stable idempotency key independent of object key order", () => {
  const first = ensureIdempotencyKey({ operation: "page.patch", dealId: "d", patch: { b: 2, a: 1 } });
  const second = ensureIdempotencyKey({ patch: { a: 1, b: 2 }, dealId: "d", operation: "page.patch" });
  assert.equal(first.idempotencyKey, second.idempotencyKey);
  assert.match(first.idempotencyKey, /^cli:[0-9a-f]{40}$/);
});

test("requires exact user provenance before any mutation", () => {
  assert.throws(
    () => validateCommandOrigin({ origin: { kind: "user" } }),
    /originalUserUtterance or origin\.originatingChatRecordId/,
  );
  assert.doesNotThrow(() => validateCommandOrigin({
    origin: { kind: "user", originalUserUtterance: "Please save this exactly." },
  }));
});

test("keeps create and write as a closed operation set", () => {
  const create = prepareDealCommand("create", {
    companyName: "Example Co",
    origin: { kind: "agent" },
  });
  assert.equal(create.operation, "deal.create");
  assert.throws(
    () => prepareDealCommand("write", { operation: "event.append", origin: { kind: "agent" } }),
    /write JSON operation must be/,
  );
});

test("rejects half-localized Page content before it reaches Core", () => {
  const base = {
    operation: "page.patch",
    dealId: "11111111-1111-4111-8111-111111111111",
    origin: { kind: "agent" },
  };
  assert.doesNotThrow(() => prepareDealCommand("write", {
    ...base,
    patch: { description: { en: "Field service workflow", zh: "现场服务工作流" } },
  }));
  assert.throws(
    () => prepareDealCommand("write", {
      ...base,
      patch: { description: { zh: "只有中文" } },
    }),
    /non-empty en and zh/,
  );
});

test("leaves private Page field semantics to Core while rejecting broken localized pairs", () => {
  const base = {
    operation: "page.patch",
    dealId: "11111111-1111-4111-8111-111111111111",
    origin: { kind: "agent" },
  };
  assert.doesNotThrow(() => prepareDealCommand("write", {
    ...base,
    patch: {
      businessRead: {
        experience: { testedBy: "Gavin", judgmentChanged: "untested" },
      },
    },
  }));
  assert.doesNotThrow(() => prepareDealCommand("write", {
    ...base,
    patch: {
      description: { en: "Field workflow", zh: "现场工作流" },
      stage: "Seed",
      website: "https://example.test",
      foundersJson: [{ name: "Maya Chen", role: { en: "Founder", zh: "创始人" } }],
      manualTags: ["seed", "workflow"],
    },
  }));
});

test("compacts page.patch success into a revision receipt plus targeted read-back", () => {
  const command = {
    operation: "page.patch",
    dealId: "11111111-1111-4111-8111-111111111111",
    patch: { description: { en: "Field workflow", zh: "现场工作流" }, businessRead: {} },
  };
  const response = {
    ok: true,
    workflow_guidance: "Server-provided test workflow guidance.",
    result: {
      idempotent: false,
      page: {
        id: command.dealId,
        revision: 7,
        updatedAt: "2026-08-31T20:00:00.000Z",
        page: { notes: "a very large Page body" },
      },
    },
  };
  assert.deepEqual(compactDealWriteResult(command, response), {
    ok: true,
    workflow_guidance: "Server-provided test workflow guidance.",
    result: {
      idempotent: false,
      page: {
        id: command.dealId,
        revision: 7,
        updatedAt: "2026-08-31T20:00:00.000Z",
      },
      verify: {
        dealId: command.dealId,
        fields: ["description", "businessRead"],
        command: `llama deal read ${command.dealId}`,
      },
    },
  });
});

test("builds targeted Information reads and validates their inputs", () => {
  const id = "11111111-2222-4333-8444-555555555555";
  const filter = informationReadFilter({ ids: `${id.toUpperCase()},${id}`, types: "founder_claim, team", q: " ARR " });
  assert.deepEqual(filter, { ids: [id], types: ["founder_claim", "team"], q: "ARR" });
  const url = new URL(buildDealReadPath("deal-1", "overview", filter), "http://localhost");
  assert.equal(url.searchParams.get("information_id"), id);
  assert.equal(url.searchParams.get("information_type"), "founder_claim,team");
  assert.equal(url.searchParams.get("information_q"), "ARR");
  assert.equal(url.searchParams.get("expand"), null);
  assert.equal(informationReadFilter({}), undefined);
  assert.equal(buildDealReadPath("deal-1", "memory"), "/api/occam/deals/deal-1?expand=information");
  assert.throws(() => informationReadFilter({ ids: "not-a-uuid" }), /UUIDs/);
  assert.throws(() => informationReadFilter({ q: "a" }), /2-200/);
  assert.throws(() => informationReadFilter({ q: true }), /requires text/);
  assert.throws(() => informationReadFilter({ ids: Array.from({ length: 51 }, () => randomUUID()) }), /at most 50/);
});

test("never accepts an unfiltered Information read from an older Core", () => {
  const filter = { q: "ARR" };
  const old = { page: {}, information: [{ id: "x" }] };
  assert.equal(verifyInformationReadResult(old, undefined), old);
  assert.throws(() => verifyInformationReadResult(old, filter), /Core did not confirm/);
  assert.throws(() => verifyInformationReadResult({ informationFilter: { q: "other" } }, filter), /Core did not confirm/);
  const current = { information: [], informationFilter: { q: "ARR", matched: 0, returned: 0 } };
  assert.equal(verifyInformationReadResult(current, filter), current);
});

test("filters search by pipeline status and requires Core to confirm it", () => {
  const url = new URL(buildDealSearchPath("", { status: "Invested, Diligence", limit: 200 }), "http://localhost");
  assert.equal(url.searchParams.get("status"), "Invested,Diligence");
  assert.equal(url.searchParams.get("limit"), "200");
  assert.throws(() => buildDealSearchPath("", { status: true }), /--status requires/);
  assert.throws(() => buildDealSearchPath("", { status: " , " }), /--status requires/);
  const old = { deals: [{ companyName: "Unfiltered Example" }], search: { filters: { sector: null } } };
  assert.throws(() => verifyDealSearchResult(old, { status: "Invested" }), /did not confirm the requested status filter/);
  const current = { deals: [], search: { filters: { status: ["Invested"] } } };
  assert.equal(verifyDealSearchResult(current, { status: ["Invested"] }), current);
});

test("search returns one compact row per Deal and keeps the search envelope", () => {
  const full = {
    workflow_guidance: "guidance",
    search: { query: "acme", has_more: false, returned: 2 },
    deals: [
      {
        id: "a",
        companyName: "Acme",
        pipelineStatus: "First Meeting",
        stage: "",
        ownerName: "Ada",
        website: "https://acme.example",
        driveFolderUrl: "https://drive.example/folder",
        createdAt: "2026-11-20 10:00:00+00",
        lastActivityAt: "2026-11-24 10:00:00+00",
        facets: { sector: { en: "Developer Tools", zh: "开发者工具" }, manualTags: ["x"] },
        summary: {
          description: { en: `Acme builds ${"tooling ".repeat(60)}`, zh: "中文" },
          roundSize: { amount: "1000000", note: { en: "long", zh: "长" } },
        },
        searchMatch: { queryFields: ["companyName"], sectorFields: [] },
      },
      { id: "b", companyName: "Beta", summary: { description: "plain text" }, investmentDate: "2026-10-09", facets: { sector: { zh: "仅中文" } } },
    ],
  };
  const compact = compactDealSearchResult(full);
  assert.equal(compact.workflow_guidance, "guidance");
  assert.equal(compact.search.view, "compact");
  assert.match(compact.search.viewHint, /--full/);
  assert.equal(compact.search.has_more, false);
  const [a, b] = compact.deals;
  assert.deepEqual(Object.keys(a).sort(), ["companyName", "createdAt", "description", "id", "lastActivityAt", "ownerName", "pipelineStatus", "searchMatch", "sector", "stage", "website"].sort());
  assert.equal(a.sector, "Developer Tools");
  assert.equal(a.stage, null);
  assert.equal(a.createdAt, "2026-11-20");
  assert.ok(a.description.length <= 200 && a.description.endsWith("…"));
  assert.equal(b.description, "plain text");
  assert.equal(b.sector, "仅中文");
  assert.equal(b.investmentDate, "2026-10-09");
  assert.doesNotMatch(JSON.stringify(compact.deals), /drive\.example|roundSize|manualTags|开发者工具/);
  assert.match(compactDealSearchResult(full, { fullHint: "full: true" }).search.viewHint, /full: true/);
  assert.equal(compactDealSearchResult({ error: "x" }).error, "x");
});

test("overview replaces the raw artifact expansion with a file index", () => {
  const result = {
    page: { id: "d", page: { description: "x" } },
    artifacts: [{ artifact_id: "f1", artifactId: "f1", version: 2, title: "Notes.html", kind: "memo", mime_type: "text/html", mimeType: "text/html", created_at: "2026-11-21T10:00:00Z", metadata: { big: "x".repeat(500) } }],
    artifactsWindow: { total: 30, returned: 1 },
  };
  const cli = compactDealReadResult(result, { dealId: "d", detail: "overview" });
  assert.equal(cli.artifacts, undefined);
  assert.deepEqual(cli.page, result.page);
  assert.deepEqual(cli.files, [{ artifactId: "f1", version: 2, title: "Notes.html", kind: "memo", mimeType: "text/html", createdAt: "2026-11-21", readWith: "llama deal read d --artifact f1" }]);
  assert.deepEqual(cli.filesWindow, { total: 30, returned: 1 });
  const mcp = compactDealReadResult(result, { dealId: "d", detail: "overview", surface: "mcp" });
  assert.match(mcp.files[0].readWith, /read_deal .*artifactId: "f1"/);
  const files = { artifacts: result.artifacts };
  assert.equal(compactDealReadResult(files, { dealId: "d", detail: "files" }), files);
});

test("filtered Information reads return a Page header and snippet-sized text matches", () => {
  const page = { id: "d", pipelineStatus: "Diligence", revision: 7, updatedAt: "t", page: { companyName: "Acme", whatTheyDo: "x".repeat(5000) } };
  const big = { content: "y".repeat(4000) };
  const result = {
    page,
    information: [
      { id: "r1", value: big, match: { snippets: ["…ARR…"] } },
      { id: "r2", value: { claim: "short ARR claim" }, match: { snippets: ["…ARR…"] } },
      { id: "r3", value: { omitted: true, chars: 9000 }, match: { snippets: ["…ARR…"] } },
    ],
    informationFilter: { q: "ARR" },
  };
  const q = compactDealReadResult(result, { dealId: "d", filter: { q: "ARR" } });
  assert.deepEqual({ ...q.page, omitted: undefined }, { id: "d", companyName: "Acme", pipelineStatus: "Diligence", revision: 7, updatedAt: "t", omitted: undefined });
  assert.match(q.page.omitted, /Full Live Page/);
  assert.deepEqual(q.information[0].value, { omitted: true, chars: JSON.stringify(big).length, readWith: "llama deal read d --information-id r1" });
  assert.deepEqual(q.information[1].value, { claim: "short ARR claim" });
  assert.deepEqual(q.information[2].value, { omitted: true, chars: 9000 });
  const byType = compactDealReadResult(result, { dealId: "d", filter: { types: ["founder_claim"] } });
  assert.equal(byType.information[0].value, big, "type reads keep values Core returned");
  const byId = compactDealReadResult(result, { dealId: "d", filter: { ids: ["r1"], q: "ARR" } });
  assert.equal(byId.information[0].value, big, "id reads always keep full values");
  assert.equal(byId.page.revision, 7);
});

test("detail reads window rows; brief requires Core to confirm the view", () => {
  assert.deepEqual(dealReadWindow({ limit: "30000" }), { limit: 200 });
  assert.deepEqual(dealReadWindow({ limit: 40, before: "12" }), { limit: 40, before: 12 });
  assert.deepEqual(dealReadWindow({}), {});
  assert.throws(() => dealReadWindow({ limit: "0" }), /positive integer/);
  assert.throws(() => dealReadWindow({ limit: true }), /positive integer/);
  assert.throws(() => dealReadWindow({ before: "x" }), /event_seq/);
  const brief = { view: "brief", brief: "text" };
  assert.equal(verifyBriefReadResult(brief), brief);
  assert.throws(() => verifyBriefReadResult({ page: {} }), /requires a newer Llama Command server/);
});

test("artifact.put contentFile becomes contentBase64 with inferred type and title", async () => {
  const read = async () => Buffer.from("<h1>Memo</h1>");
  const base = { operation: "artifact.put", dealId: "d", kind: "memo", origin: { kind: "agent" } };
  const resolved = await resolveArtifactContentFile({ ...base, contentFile: "/tmp/reports/Acme memo.html" }, read);
  assert.equal(resolved.contentFile, undefined);
  assert.equal(resolved.mimeType, "text/html");
  assert.equal(resolved.title, "Acme memo.html");
  assert.equal(Buffer.from(resolved.contentBase64, "base64").toString(), "<h1>Memo</h1>");
  const explicit = await resolveArtifactContentFile({ ...base, contentFile: "notes.bin", mimeType: "text/plain", title: "Notes" }, read);
  assert.equal(explicit.mimeType, "text/plain");
  assert.equal(explicit.title, "Notes");
  await assert.rejects(resolveArtifactContentFile({ ...base, contentFile: "x.html", contentBase64: "AA==" }, read), /not both/);
  await assert.rejects(resolveArtifactContentFile({ ...base, contentFile: "x.unknown" }, read), /Cannot infer mimeType/);
  const untouched = { ...base, contentBase64: "AA==" };
  assert.equal(await resolveArtifactContentFile(untouched, read), untouched);
  assert.equal(mimeTypeForFile("deck.PDF"), "application/pdf");
  assert.equal(mimeTypeForFile("C:\\files\\notes.md"), "text/markdown");
});
