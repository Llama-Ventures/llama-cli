import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

export const DEAL_ACTIONS = Object.freeze(["search", "read", "create", "write"]);
export const DEAL_WRITE_OPERATIONS = Object.freeze([
  "input.submit",
  "information.put",
  "page.patch",
  "artifact.put",
]);

/**
 * A Llama user's own subjective judgment about the team (.people) or the deal
 * (.business). An agent may record it, but the record must name the user and
 * quote them verbatim from their own input, plus the agent's own restatement in
 * value.summary, so the type alone stays a reliable filter and every record
 * reads the same way. Core enforces the same rule; this check only fails faster.
 */
export const HUMAN_SUBJECTIVE_VIEW_TYPES = Object.freeze([
  "human_subjective_view.people",
  "human_subjective_view.business",
]);

const RETIRED_HUMAN_VIEW_TYPES = Object.freeze([
  "human_view",
  "human_statement",
  "human_opinion",
  "human_judgment",
  "partner_view",
]);

function normalizeWhitespace(text) {
  return String(text).replace(/\s+/g, " ").trim();
}

function stringField(object, key) {
  const value = object && typeof object === "object" && !Array.isArray(object) ? object[key] : undefined;
  return typeof value === "string" ? value.trim() : "";
}

export function validateHumanSubjectiveView(information, origin) {
  const type = stringField(information, "type");
  const lower = type.toLowerCase();
  if (RETIRED_HUMAN_VIEW_TYPES.includes(lower) || lower.startsWith("human_view.")) {
    throw new Error(
      `Information type "${type}" is retired: a Llama user's own judgment is human_subjective_view.people or human_subjective_view.business`,
    );
  }
  if (lower !== "human_subjective_view" && !lower.startsWith("human_subjective_view.")) {
    return information;
  }
  if (!HUMAN_SUBJECTIVE_VIEW_TYPES.includes(type)) {
    throw new Error(
      "human_subjective_view must be exactly human_subjective_view.people (team) or human_subjective_view.business (deal)",
    );
  }
  const utterance = origin?.kind === "user" ? stringField(origin, "originalUserUtterance") : "";
  if (!utterance) {
    throw new Error(
      "human_subjective_view.* must originate from a user and carry the user's words in origin.originalUserUtterance",
    );
  }
  const speaker = stringField(information.value, "speaker");
  const rawText = stringField(information.value, "rawText");
  if (!speaker) {
    throw new Error("human_subjective_view.* requires value.speaker: the Llama user whose judgment this is");
  }
  if (!rawText) {
    throw new Error("human_subjective_view.* requires value.rawText: the user's verbatim words");
  }
  if (!normalizeWhitespace(utterance).includes(normalizeWhitespace(rawText))) {
    throw new Error(
      "human_subjective_view.* value.rawText must appear verbatim inside origin.originalUserUtterance; do not paraphrase",
    );
  }
  const summary = stringField(information.value, "summary");
  if (!summary) {
    throw new Error("human_subjective_view.* requires value.summary: the agent's restatement of the user's words");
  }
  if (normalizeWhitespace(summary) === normalizeWhitespace(rawText)) {
    throw new Error("human_subjective_view.* value.summary must restate value.rawText, not repeat it");
  }
  return information;
}

function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

export function ensureIdempotencyKey(command) {
  if (typeof command?.idempotencyKey === "string" && command.idempotencyKey.trim()) {
    return command;
  }
  const digest = createHash("sha256").update(canonicalJson(command)).digest("hex").slice(0, 40);
  return { ...command, idempotencyKey: `cli:${digest}` };
}

export function validateCommandOrigin(command) {
  const origin = command?.origin;
  if (!origin || !["user", "agent", "system"].includes(origin.kind)) {
    throw new Error("Mutation JSON must include origin.kind: user, agent, or system");
  }
  if (
    origin.kind === "user" &&
    !(typeof origin.originalUserUtterance === "string" && origin.originalUserUtterance.trim()) &&
    !(typeof origin.originatingChatRecordId === "string" && origin.originatingChatRecordId.trim())
  ) {
    throw new Error(
      "User-originated mutation JSON must preserve origin.originalUserUtterance or origin.originatingChatRecordId",
    );
  }
  return command;
}

function validateLocalizedTextPairs(value, path = "page") {
  if (Array.isArray(value)) {
    value.forEach((item, index) => validateLocalizedTextPairs(item, `${path}[${index}]`));
    return;
  }
  if (!value || typeof value !== "object") return;
  const hasEnglish = Object.prototype.hasOwnProperty.call(value, "en");
  const hasChinese = Object.prototype.hasOwnProperty.call(value, "zh");
  if (hasEnglish || hasChinese) {
    if (
      Object.keys(value).some((key) => key !== "en" && key !== "zh") ||
      typeof value.en !== "string" ||
      !value.en.trim() ||
      typeof value.zh !== "string" ||
      !value.zh.trim()
    ) {
      throw new Error(
        `${path} localized text must contain only non-empty en and zh values`,
      );
    }
    return;
  }
  for (const [key, child] of Object.entries(value)) {
    validateLocalizedTextPairs(child, `${path}.${key}`);
  }
}

export async function readJsonInput(path, stdin = process.stdin) {
  if (!path || path === true) throw new Error("--json <file|-> is required");
  const text = path === "-"
    ? await new Promise((resolve, reject) => {
        let value = "";
        stdin.setEncoding("utf8");
        stdin.on("data", (chunk) => { value += chunk; });
        stdin.on("end", () => resolve(value));
        stdin.on("error", reject);
      })
    : await readFile(path, "utf8");
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`Invalid JSON from ${path}: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export function buildDealSearchPath(query, flags = {}) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  const sector = dealSearchSector(flags);
  if (sector !== undefined) params.set("sector", sector);
  const status = dealSearchStatus(flags);
  if (status !== undefined) params.set("status", status.join(","));
  if (flags.state && flags.state !== true) params.set("state", String(flags.state));
  if (flags.limit && flags.limit !== true) params.set("limit", String(flags.limit));
  return `/api/occam/deals${params.size ? `?${params}` : ""}`;
}

/** Exact pipeline statuses (Core API 5.42.0+), e.g. "Invested" or ["Invested", "Diligence"]. */
function dealSearchStatus(flags) {
  if (flags.status === undefined) return undefined;
  if (flags.status === true) throw new Error("--status requires a pipeline status, e.g. Invested");
  const values = (Array.isArray(flags.status) ? flags.status : String(flags.status).split(","))
    .map((value) => String(value).trim())
    .filter(Boolean);
  if (!values.length) throw new Error("--status requires a pipeline status, e.g. Invested");
  if (values.length > 10 || values.some((value) => value.length > 60)) {
    throw new Error("--status accepts at most 10 statuses of at most 60 characters");
  }
  return [...new Set(values)];
}

function dealSearchSector(flags) {
  if (flags.sector === undefined) return undefined;
  if (typeof flags.sector !== "string" || !flags.sector.trim() || flags.sector.trim().length > 200) {
    throw new Error("--sector requires non-empty text, at most 200 characters");
  }
  return flags.sector.trim();
}

export function verifyDealSearchResult(result, flags = {}) {
  const status = dealSearchStatus(flags);
  if (status !== undefined && JSON.stringify(result?.search?.filters?.status ?? null) !== JSON.stringify(status)) {
    throw new Error("Core did not confirm the requested status filter. Filtering by pipeline status requires Core API 5.42.0 or newer; this response was not accepted as filtered results.");
  }
  const sector = dealSearchSector(flags);
  if (sector !== undefined && result?.search?.filters?.sector !== sector) {
    throw new Error("Core did not confirm the requested sector filter. Upgrade the Llama Command server before retrying --sector; this response was not accepted as filtered results.");
  }
  return result;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function listInput(value) {
  if (value === undefined || value === null) return undefined;
  const values = (Array.isArray(value) ? value : String(value).split(","))
    .map((item) => String(item).trim())
    .filter(Boolean);
  return values.length ? [...new Set(values)] : undefined;
}

/**
 * Targeted Information read: ids (full values), exact types, and/or literal
 * text. Returns undefined when no filter was requested. Core API 5.42.0+.
 */
export function informationReadFilter({ ids, types, q } = {}) {
  const filter = {};
  const idList = listInput(ids);
  const typeList = listInput(types);
  if (idList) {
    if (idList.length > 50) throw new Error("--information-id accepts at most 50 ids");
    if (idList.some((id) => !UUID_RE.test(id))) throw new Error("--information-id must be Information record UUIDs");
    filter.ids = idList.map((id) => id.toLowerCase());
  }
  if (typeList) {
    if (typeList.length > 20) throw new Error("--information-type accepts at most 20 types");
    if (typeList.some((type) => type.length > 120)) throw new Error("--information-type values must be at most 120 characters");
    filter.types = typeList;
  }
  if (q !== undefined && q !== null) {
    if (q === true) throw new Error("--information-q requires text");
    const text = String(q).trim();
    if (text.length < 2 || text.length > 200) throw new Error("--information-q must be 2-200 characters");
    filter.q = text;
  }
  return Object.keys(filter).length ? filter : undefined;
}

/** Reject an unfiltered response from a Core that predates targeted reads. */
export function verifyInformationReadResult(result, filter) {
  if (!filter) return result;
  const applied = result?.informationFilter;
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  if (!applied || !same(applied.ids, filter.ids) || !same(applied.types, filter.types) || !same(applied.q, filter.q)) {
    throw new Error("Core did not confirm the requested Information filter. Targeted Information reads require Core API 5.42.0 or newer; this response was not accepted as filtered results. Use --detail memory on an older server.");
  }
  return result;
}

export const DEAL_READ_DETAILS = Object.freeze(["brief", "overview", "memory", "files", "conversation", "history", "all"]);
/** Core's per-expansion row window (deal-read-window READ_MAX_LIMIT). */
export const DEAL_READ_MAX_ROWS = 200;

/**
 * Row window for detail reads: `limit` keeps the newest rows of each expansion
 * (1-200, larger values are clamped) and `before` pages history back by
 * event_seq. Artifact content reads use their own limit (characters).
 */
export function dealReadWindow({ limit, before } = {}) {
  const window = {};
  if (limit !== undefined && limit !== null) {
    const n = Number(limit);
    if (limit === true || !Number.isInteger(n) || n < 1) throw new Error("--limit must be a positive integer (rows per expansion, at most 200)");
    window.limit = Math.min(n, DEAL_READ_MAX_ROWS);
  }
  if (before !== undefined && before !== null) {
    const n = Number(before);
    if (before === true || !Number.isInteger(n) || n < 0) throw new Error("--before must be an event_seq from feedWindow.nextBefore");
    window.before = n;
  }
  return window;
}

export function buildDealReadPath(dealId, detail = "overview", filter, window = {}) {
  if (!dealId || dealId.startsWith("--")) {
    throw new Error(`Usage: llama deal read <dealId> [--detail ${DEAL_READ_DETAILS.join("|")}]`);
  }
  if (detail === "brief" && filter) {
    throw new Error("--detail brief already indexes every Information record; use --information-* without --detail brief");
  }
  const expansion = {
    brief: "",
    // The overview carries a compact file index so an agent knows which
    // documents exist without a second read; filtered reads skip it.
    overview: filter ? "" : "artifacts",
    memory: "information",
    files: "artifacts",
    conversation: "chat",
    history: "feed",
    all: "information,artifacts,chat,feed",
  }[detail];
  if (expansion === undefined) throw new Error(`Unknown detail: ${detail}`);
  const params = new URLSearchParams();
  if (detail === "brief") params.set("view", "brief");
  if (expansion) params.set("expand", expansion);
  if (filter?.ids) params.set("information_id", filter.ids.join(","));
  if (filter?.types) params.set("information_type", filter.types.join(","));
  if (filter?.q !== undefined) params.set("information_q", filter.q);
  if (window.limit !== undefined) params.set("limit", String(window.limit));
  if (window.before !== undefined) params.set("before", String(window.before));
  const query = params.toString().replace(/%2C/g, ",");
  return `/api/occam/deals/${encodeURIComponent(dealId)}${query ? `?${query}` : ""}`;
}

/** Reject a full Page from a Core that does not know view=brief. */
export function verifyBriefReadResult(result) {
  if (result?.view !== "brief") {
    throw new Error("Core did not return a brief view; --detail brief requires a newer Llama Command server. Use --detail overview.");
  }
  return result;
}

function localizedText(value) {
  if (typeof value === "string") return value;
  if (value && typeof value === "object" && !Array.isArray(value)) {
    if (typeof value.en === "string" && value.en.trim()) return value.en;
    if (typeof value.zh === "string" && value.zh.trim()) return value.zh;
  }
  return null;
}

function datePart(value) {
  return typeof value === "string" && value ? value.slice(0, 10) : value ?? null;
}

function clipText(value, max) {
  if (typeof value !== "string") return value;
  const text = value.replace(/\s+/g, " ").trim();
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}

export const SEARCH_DESCRIPTION_CHARS = 200;

/**
 * One short row per Deal. A full search row repeats bilingual prose, storage
 * receipts and round notes (1-4 KB each); twenty compact rows fit in the space
 * of two full ones. --full / full:true returns Core's rows unchanged.
 */
export function compactDealSearchResult(result, { fullHint = "--full" } = {}) {
  if (!result || !Array.isArray(result.deals)) return result;
  const deals = result.deals.map((deal) => {
    const row = {
      id: deal.id,
      companyName: deal.companyName ?? null,
      pipelineStatus: deal.pipelineStatus ?? null,
      stage: deal.stage || null,
      ownerName: deal.ownerName ?? null,
      sector: localizedText(deal.facets?.sector ?? deal.sector),
      description: clipText(localizedText(deal.summary?.description ?? deal.description), SEARCH_DESCRIPTION_CHARS),
      website: deal.website || null,
      createdAt: datePart(deal.createdAt),
      lastActivityAt: datePart(deal.lastActivityAt ?? deal.updatedAt),
    };
    if (deal.investmentDate) row.investmentDate = datePart(deal.investmentDate);
    if (deal.markedInvestedAt) row.markedInvestedAt = datePart(deal.markedInvestedAt);
    if (deal.searchMatch) row.searchMatch = deal.searchMatch;
    return row;
  });
  return {
    ...result,
    deals,
    search: {
      ...(result.search ?? {}),
      view: "compact",
      viewHint: `Compact rows. Pass ${fullHint} for complete Core rows (round, valuation, tags, owners, Drive).`,
    },
  };
}

function readWith(surface, dealId, kind, id) {
  if (kind === "artifact") {
    return surface === "mcp"
      ? `read_deal { dealId: "${dealId}", artifactId: "${id}" }`
      : `llama deal read ${dealId} --artifact ${id}`;
  }
  return surface === "mcp"
    ? `read_deal { dealId: "${dealId}", informationIds: ["${id}"] }`
    : `llama deal read ${dealId} --information-id ${id}`;
}

/** File rows an agent can act on: identity, what it is, and how to read it. */
export function dealFileIndex(artifacts, dealId, surface = "cli") {
  return (Array.isArray(artifacts) ? artifacts : []).map((artifact) => {
    const artifactId = artifact.artifactId ?? artifact.artifact_id;
    return {
      artifactId,
      version: artifact.version ?? null,
      title: artifact.title ?? null,
      kind: artifact.kind ?? null,
      mimeType: artifact.mimeType ?? artifact.mime_type ?? null,
      createdAt: datePart(artifact.createdAt ?? artifact.created_at),
      readWith: readWith(surface, dealId, "artifact", artifactId),
    };
  });
}

function pageHeader(page) {
  if (!page || typeof page !== "object") return page;
  const inner = page.page && typeof page.page === "object" ? page.page : {};
  const pick = (key) => page[key] ?? inner[key] ?? null;
  return {
    id: pick("id"),
    companyName: pick("companyName"),
    pipelineStatus: pick("pipelineStatus"),
    revision: pick("revision"),
    updatedAt: pick("updatedAt"),
    omitted: "Full Live Page left out of a filtered Information read; read the Deal without --information-* for it.",
  };
}

/** A matched record whose value is larger than this is replaced by its snippets in a text read. */
export const INFORMATION_Q_VALUE_INLINE_CHARS = 1_500;

/**
 * Shape a Deal read for an agent's context:
 * - overview: replace the raw artifact expansion with a compact file index;
 * - filtered Information reads: a Page header instead of the whole Page, and in
 *   text reads, large values replaced by their snippets plus the id read.
 */
export function compactDealReadResult(result, { dealId, detail = "overview", filter, surface = "cli" } = {}) {
  if (!result || typeof result !== "object") return result;
  if (filter) {
    const out = { ...result, page: pageHeader(result.page) };
    if (filter.q !== undefined && !filter.ids && Array.isArray(result.information)) {
      out.information = result.information.map((row) => {
        const snippets = row?.match?.snippets;
        if (!Array.isArray(snippets) || !snippets.length || row.value?.omitted) return row;
        const chars = JSON.stringify(row.value ?? null).length;
        if (chars <= INFORMATION_Q_VALUE_INLINE_CHARS) return row;
        return { ...row, value: { omitted: true, chars, readWith: readWith(surface, dealId, "information", row.id) } };
      });
    }
    return out;
  }
  if (detail === "overview" && Array.isArray(result.artifacts)) {
    const { artifacts, artifactsWindow, ...rest } = result;
    return {
      ...rest,
      files: dealFileIndex(artifacts, dealId, surface),
      ...(artifactsWindow ? { filesWindow: artifactsWindow } : {}),
    };
  }
  return result;
}

const ARTIFACT_MIME_TYPES = Object.freeze({
  ".html": "text/html",
  ".htm": "text/html",
  ".md": "text/markdown",
  ".markdown": "text/markdown",
  ".txt": "text/plain",
  ".pdf": "application/pdf",
  ".json": "application/json",
  ".csv": "text/csv",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
});

export function mimeTypeForFile(path) {
  const match = /\.[^./\\]+$/.exec(String(path).toLowerCase());
  return match ? ARTIFACT_MIME_TYPES[match[0]] : undefined;
}

/**
 * CLI-only convenience for artifact.put: `contentFile` names a local file the
 * CLI reads and sends as contentBase64, inferring mimeType from the extension
 * and title from the file name when they are absent. Never used by MCP tools,
 * which must not read local files.
 */
export async function resolveArtifactContentFile(command, read = readFile) {
  if (!command || command.operation !== "artifact.put" || command.contentFile === undefined) return command;
  if (command.contentBase64 !== undefined) throw new Error("artifact.put takes contentFile or contentBase64, not both");
  if (typeof command.contentFile !== "string" || !command.contentFile.trim()) {
    throw new Error("artifact.put contentFile must be a file path");
  }
  const { contentFile, ...rest } = command;
  const bytes = await read(contentFile);
  const mimeType = rest.mimeType ?? mimeTypeForFile(contentFile);
  if (!mimeType) throw new Error(`Cannot infer mimeType for ${contentFile}; set mimeType explicitly`);
  const title = rest.title ?? String(contentFile).split(/[\\/]/).pop();
  return { ...rest, title, mimeType, contentBase64: Buffer.from(bytes).toString("base64") };
}

/**
 * page.patch previously echoed the entire Live Deal Page after every write.
 * Keep the authoritative revision receipt and tell the Agent exactly what to
 * read back, without paying another full-page context cost before verification.
 */
export function compactDealWriteResult(command, response) {
  if (command?.operation !== "page.patch" || !response?.result?.page) return response;
  const page = response.result.page;
  return {
    ...response,
    result: {
      idempotent: Boolean(response.result.idempotent),
      page: {
        id: page.id,
        revision: page.revision,
        updatedAt: page.updatedAt,
      },
      verify: {
        dealId: command.dealId,
        fields: Object.keys(command.patch ?? {}),
        command: `llama deal read ${command.dealId}`,
      },
    },
  };
}

export function prepareDealCommand(action, input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Mutation JSON must be an object");
  }
  const command = action === "create" ? { operation: "deal.create", ...input } : input;
  if (action === "create" && command.operation !== "deal.create") {
    throw new Error("create JSON must describe one deal.create intent");
  }
  if (action === "write" && !DEAL_WRITE_OPERATIONS.includes(command.operation)) {
    throw new Error(`write JSON operation must be ${DEAL_WRITE_OPERATIONS.join(", ")}`);
  }
  if (action === "create") {
    validateLocalizedTextPairs(command.page ?? {});
    const information = Array.isArray(command.information) ? command.information : [];
    for (const item of information) validateHumanSubjectiveView(item, command.origin);
  }
  if (action === "write" && command.operation === "page.patch") {
    validateLocalizedTextPairs(command.patch ?? {});
  }
  if (action === "write" && command.operation === "information.put") {
    validateHumanSubjectiveView(command, command.origin);
  }
  return ensureIdempotencyKey(validateCommandOrigin(command));
}
