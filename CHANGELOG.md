# Changelog

All notable changes to `@llamaventures/cli` are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/);
this project adheres to [Semantic Versioning](https://semver.org).

## [Unreleased]

## [2.15.0] - 2026-12-06

### Changed

- The `write_deal` MCP description and `llama help deal` now say how to archive,
  trash or restore a Deal: `page.patch` with `state` set to `archived`,
  `trashed` or `active`. There is no separate delete.

## [2.14.0] - 2026-12-02

### Added

- `llama deal read <dealId> --detail brief` (MCP `read_deal` detail `brief`): one
  read that indexes every Information record, shows the visible Page in one
  language and lists the Deal's files. Requires a Llama Command server that
  serves `view=brief`; an older server is rejected rather than shown as a brief.
- The default overview read now carries a `files` index (title, kind, type,
  date, version) with the exact `readWith` command for each file, so agents can
  find meeting notes, memos and transcripts without a separate files read.
- `llama deal search --full` (MCP `full: true`) returns complete Core rows.
- `--limit N` and `--before SEQ` on Deal detail reads (MCP `limit`, `before`):
  newest N rows per expansion (at most 200) and history paging.
- `artifact.put` from the CLI accepts `contentFile` instead of `contentBase64`;
  the CLI reads the file and infers `mimeType` and `title` when absent.

### Changed

- `llama deal search` and MCP `search_deals` return compact rows by default
  (name, status, stage, owner, sector, one-line description, website, dates,
  match fields).
- Filtered Information reads return a Page header instead of the whole Live
  Page. In text reads (`--information-q`), a matched value over 1,500
  characters is replaced by its snippets and a `readWith` id read.
- Content options without an artifact (`--offset`, `--version`, `--sha256`,
  `--format`, `--output`) fail with a message that names them and explains the
  row-window options, instead of "Content options require artifactId".

## [2.13.0] - 2026-11-25

### Added

- `llama wiki share <slug> --public|--private [--password <pw>|--remove-password] [--lang en|zh]`,
  `llama wiki share <slug>` (status) and `llama wiki shares` (list public pages):
  switch a Wiki page's public link for people outside Llama Ventures, with an
  optional server-checked password. MCP tool `wiki_share` does the same.
  Requires Core API 5.57.0.

## [2.12.0] - 2026-11-18

### Added

- MCP tools `list_linked_portal_files` and `copy_linked_portal_files_to_deal`:
  list the founder's submitted files in the partner portal linked to Llama
  Command, and copy the ones the user approves into the Deal as Artifacts
  (Core stores them in the Deal's Drive folder). Requires Core API 5.51.0.

## [2.11.0] - 2026-11-18

### Added

- MCP tool `handoff_deal_to_linked_portal`: create a Deal's deal in the partner
  portal linked to Llama Command (the user supplies the check and owner; the
  company name comes from the Command Deal). Writes only to the portal; the four
  Deal tools are unchanged. Requires Core API 5.50.0.

## [2.10.0] - 2026-11-18

### Added

- MCP tool `get_linked_portal_status`: read a Deal's status in the partner portal
  linked to Llama Command (read-only; Core holds the portal configuration). A
  separate read domain like Deal Memory; the four Deal tools are unchanged.

## [2.9.0] - 2026-11-13

### Changed

- `llama auth login` no longer has to be running at the moment you approve in
  the browser. The loopback listener is now a detached helper that stays open
  for 15 minutes, finishes the sign-in when you approve, and stores the
  credentials. If the command stops first (closed terminal, slow approval, an
  agent tool that kills long commands), run `llama auth login` again: it picks
  up the sign-in that is still waiting, or the approval you already gave,
  instead of leaving the browser on a dead `127.0.0.1` page.
- `llama auth status` reports a sign-in that is waiting for approval.

### Added

- `LLAMA_NO_BROWSER=1` makes `llama auth login` print the sign-in link instead
  of opening a browser.

## [2.8.0] - 2026-11-12

### Added

- Export the API-backed MCP tool catalog from `lib/mcp-api-tools.mjs`.
  `registerApiTools(server, { request, formatError, version, only })` registers
  the Deal, Deal Memory, bootstrap, Page schema, skills, preference and Wiki
  tools against an injected request function, so a remote MCP host can serve
  the same catalog as the stdio server. The module also exports
  `writeDealCommandSchema`. Tools that need local credentials or files stay in
  `llama-mcp`. No tool name, schema or behavior changed for stdio users.

### Changed

- `write_deal` and `wiki_save` descriptions each name the other as the
  alternative destination: a file or HTML about one company is a Deal
  Artifact; knowledge not tied to one company belongs in the Wiki.

## [2.7.1] - 2026-11-10

### Added

- Add `llama help wiki`, save usage guidance, and MCP publishing descriptions
  that lead agents to the current authenticated Wiki publishing contract and
  complete self-contained HTML. Existing Markdown save behavior is preserved.
- Allow MCP `wiki_save` to send `lang`, matching CLI and Core support for
  language-specific publications and updates.

## [2.7.0] - 2026-11-05

### Added

- Read Deal Information selectively with `llama deal read <dealId>
  --information-id <ids> | --information-type <types> | --information-q <text>`
  or MCP `read_deal.informationIds/informationTypes/informationQuery`, instead
  of loading all memory with `--detail memory`. Core API 5.42.0+ returns full
  values for id reads and snippets for text reads, omits values over 8,000
  characters in text/type reads, and echoes the applied filter; responses from
  an older Core that ignored the filter are rejected.
- Filter Deal search by pipeline status with `llama deal search --status
  Invested[,Diligence]` or MCP `search_deals.status`, alone or combined with a
  query, sector, state and limit, so "every invested Deal" is one bounded query
  instead of a guess. Core API 5.42.0+ echoes the applied statuses; an older
  Core is rejected.

## [2.6.0] - 2026-11-02

### Added

- Filter Deal discovery with `llama deal search --sector <text>` or MCP
  `search_deals.sector`, alone or combined with query/state/limit. Core API
  5.41.0+ searches current descriptions, sectors/subsectors and founder names
  alongside company names. Sector filtering fails visibly on an older Core.
- Return current-field match evidence and truncation guidance from Core search;
  prefer exact company names before partial names and topic hits. Agent help
  explains how to broaden a zero-match query and verify candidate categories.
- Resolve a feedback report with `llama feedback resolve <id> --note "..."`
  or MCP `feedback_resolve`. Core API 5.34.0 enforces reviewer identity, write
  permission, a required resolution note, and attributed retry-safe closure.
- Read the team feedback inbox with `llama admin feedback`, including status,
  CLI-version and coding-agent filters and explicit pagination. Core API 5.33.0
  supports reviewer access with ordinary read-scoped credentials.

### Fixed

- Feedback help and agent guidance describe reviewer permissions and CLI
  resolution without requiring global administrator scope.
- Renew rejected OAuth access credentials even when the cached expiry is still
  in the future; concurrent requests reuse one renewed credential.
- Request browser sign-in when authorization expires or is revoked, and retain
  the selected OAuth identity instead of falling back to another credential.
- Validate callback state on denial and escape browser callback error text.
- Document automatic renewal and the server's fixed 90-day authorization policy.


## [2.5.1] - 2026-09-28

### Fixed

- Align CLI help and MCP guidance with Core storage routing: HTML is hosted in Command; non-HTML source files, including transcripts and recordings, live in Drive. Verify exact versions without requiring a Drive link for HTML.

### Changed

- Clarify when to append a version to an existing artifact versus create a distinct source, preserving document identity and old links.

## [2.5.0] - 2026-09-10

### Added

- Submit user/agent UX friction with `llama feedback submit` and MCP `feedback_submit`; read your receipt and resolution with `feedback show` / `feedback_show`.
- Capture CLI/build and OS/Node versions, plus available coding-agent host identity/version with explicit provenance. Unknown versions stay absent.
- Bounded authenticated submissions, retry IDs, credential redaction and no recursive feedback telemetry. New feedback commands require Core API 5.9.0; existing commands retain compatibility.

## [2.4.0] - 2026-09-09

### Added

- Read Deal artifact text and original bytes through Core with version/hash provenance.
- Read Wiki uploads and supported page references; paginate text with a pinned source hash.
- Verify source downloads and refuse to overwrite local files.

## [2.3.0] - 2026-09-04

### Changed
- `human_subjective_view.people|business` now also requires `value.summary`,
  the agent's own restatement of the user's words, and rejects a summary that
  merely repeats `value.rawText`. Core enforces the same rule; the Deal Page
  shows both the summary and the verbatim text.

## [2.2.0] - 2026-09-04

### Added
- Define `human_subjective_view.people` and `human_subjective_view.business`
  as the only Information types for a Llama user's own judgment. CLI and MCP
  reject them locally unless `value.speaker` is set and `value.rawText`
  appears verbatim inside `origin.originalUserUtterance`; retired aliases
  (`human_view`, `human_statement`, `human_opinion`, `human_judgment`,
  `partner_view`) are refused with the replacement named. Core enforces the
  same rule server-side.

## [2.1.3] - 2026-09-03

### Added
- Add `llama page-schema list|read|section` and the matching
  `get_live_deal_page_schema` MCP tool so Agents progressively load only the
  exact Live Deal Page field contracts needed for a write.

### Changed
- Make Agent bootstrap and briefing request the compact Live Deal Page schema
  index instead of downloading and repeating the complete field contract.

## [2.1.2] - 2026-09-03

### Fixed
- Publish the minimal Deal Memory writing contract through CLI and MCP help:
  coherent whole-file rewrites, required frontmatter, read-before-write
  versioning (including placeholders), the no-material-improvement rule, and
  the distinction from structured Deal Information.

## [2.1.1] - 2026-09-03

### Changed
- `llama help deal` no longer hardcodes the Page field count; the count is
  live in `llama agent bootstrap`.
- Show `contentBase64` as the primary `artifact.put` example. Core stores the
  bytes in the Deal's Drive folder and derives `byteSize` / `sha256` itself;
  `storageKey` remains only for artifacts that already live elsewhere.

## [2.1.0] - 2026-09-03

### Added
- Add `llama memory read|write` and matching `get_deal_memory` /
  `update_deal_memory` MCP tools for one canonical Markdown Deal Story, using
  the existing Llama login through Core's authenticated sidecar adapter.

### Changed
- Make the authenticated live bootstrap mandatory before Deal work and clarify
  that it loads the server-owned two-part private Brain plus the separate Live
  Deal Page field contract. CLI remains only the tool/transport layer.
- Teach CLI and MCP Agents that Information never updates Page automatically,
  every Page content field is Agent-writable, and field authorship controls
  attribution rather than permission.
- Pin the additive Deal Memory operations to Core API 5.1.0 while preserving
  exactly four Occam Deal actions and five Occam resources.

## [2.0.3] - 2026-08-31

- Show Core validation codes and field paths instead of collapsing malformed
  Deal writes into `Invalid Occam command`.
- Publish `write_deal` as four operation-specific MCP command shapes while
  retaining one mutation tool.
- Add copyable write examples to `llama help deal` and omit the duplicate
  rendered briefing from structured bootstrap output.
- Let Core's private Page contract classify prose and enums instead of keeping
  a second, drifting public-CLI field whitelist.
- Return a compact `page.patch` revision receipt with exact read-back fields
  instead of echoing the full Live Deal Page after every write.
- Turn retired top-level commands such as `llama brief`, `fact`, `post`,
  `timeline`, `html`, `memo`, and `pipeline` into self-correcting errors that
  name the CLI 2 replacement and live contract entrypoint.

## [2.0.2] - 2026-08-31

- Correct the authenticated runtime model: Brain has exactly two private
  components, Investment Framework V3 and the Llama Command operating skill.
- Load the complete Live Deal Page field prompts beside Brain as a separate
  current CLI/MCP tool contract.
- Keep all Brain and Page prompt bytes server-owned and out of the public npm
  artifact.

## [2.0.1] - 2026-08-30

- Ship the four-action Occam Deal surface from the audited cleanup commit.
- Pin the CLI to the final 4.0.0 Core contract after removing the retired
  Secretary analysis API and cron.
- Remove legacy Deal API examples from contract-verifier fixtures so the
  package source and publish artifact contain no retired Deal action surface.
- Enforce bilingual values for newly Agent-authored Page prose while retaining
  read compatibility for historical scalar content.
- Pin the release candidate to the final local Core API 5.0 contract.

## [2.0.0] - 2026-08-30

- Replace the split Deal command surface with exactly four actions: `search`,
  `read`, `create`, and `write`.
- Make Live Deal Page, Deal Information, Artifact, Chat Record, and Deal Event
  the only Deal business resources exposed in the agent contract.
- Retire legacy Deal CLI/MCP verbs with deterministic upgrade guidance instead
  of falling back to old APIs.
- Preserve exact user wording for user-originated writes and make Event/Chat
  system-owned.
- Keep Wiki, admin audit, external pitch, authentication, preferences, and
  progressive skill discovery as separate non-Deal domains.

## [1.26.0] - 2026-08-11

### Added
- `llama wiki save <slug> --file <path>.{pdf,docx,xlsx}` uploads the document
  itself as the wiki entry, so readers open it at `/wiki/<slug>` instead of an
  article describing it. A PDF opens in the browser's own viewer; DOCX and XLSX
  are converted for reading with the original still downloadable.
- `wiki_save_file` MCP tool — the same publish from a local file path, for
  MCP-native agents, mirroring `html_upload_file`.

### Changed
- Pin the Core API consumer contract to 3.33.0. The wiki document upload calls
  an operation that does not exist on older Llama Command.

### Removed
- Retire every CLI/MCP Memo mutation path. `llama memo` and MCP now expose the
  current Memo read-only; generation runs only from Llama Command's durable
  Memo Agent. Deal enrichment no longer accepts `--memo` / `generateMemo`.

## [1.25.0] - 2026-08-05

### Added
- Add preview-first, revision-fenced `llama admin workflow remediate` for the
  two allowlisted Workflow V2 false-green intake checks in Llama Command 3.26.0.

## [1.24.0] - 2026-08-05

### Added
- Add `llama admin workflow audit --deal <uuid> | --all` for the read-only
  Workflow V2 production integrity auditor in Llama Command 3.25.0.

## [1.23.1] - 2026-08-05

### Added
- Add the canonical `llama workflow` command family and typed MCP tools for
  reading and changing Investment Workflow V2 through one versioned API.
- Add audited workflow initialization for legacy migration and formal post-IC
  execution status updates for Term Sheet, Verbal Commit, and Invested.

### Changed
- Reject direct Deal status writes and retired `stage_gates` / `stage4_gate`
  mutations so CLI and MCP cannot bypass the server state machine.

## [1.23.0] - 2026-08-05

### Added
- `llama deal fact uncontest <dealId> <factId> --reason "..."` lifts a contest
  that turned out to be wrong. Contesting a fact removes it from what the Deal
  Agent treats as current, and until now nothing could put it back — so a true
  claim contested on weak evidence stayed suppressed in every regenerated brief
  and memo. The lifted contest is kept in the fact's history server-side, not
  erased. Requires Llama Command >= 3.21.0.

### Changed
- `--help` and `AGENT_BRIEFING.md` now state that **trust and contest are
  separate axes**: `fact verify --status confirmed` does NOT lift a contest, and
  a contested fact stays excluded from synthesis whatever its trust rung. The
  server now returns a warning when a verify leaves a contest standing.
- `deal update` help says what `notes` is for — the one-line Summary headline at
  the top of the deal page (~280 chars), not a place for meeting notes. It was
  previously listed among 20 field names with no semantics, so the honest
  reading was "notes" and long text landed in a headline slot.

### Note
This release also carries the unpublished 1.22.2 fix below.

## [1.22.2] - 2026-08-04

### Fixed
- `llama claim` and `llama nominate` now require `--reason` and send it to
  Llama Command's audited Owner-label endpoint. The CLI no longer emits a
  request that Core must reject before recording the responsibility change.

## [1.22.1] - 2026-08-04

### Changed
- Refresh the transitive `ip-address` dependency from 10.2.0 to 10.4.0 and
  retain the same CLI and MCP behavior across the supported Node 18/20/22
  matrix.

## [1.22.0] - 2026-07-28

### Added
- Consume Llama Command's server-owned CLI/MCP compatibility headers on every
  shared API request. Recommended upgrades are surfaced on stderr at most once
  per day, including for non-TTY coding agents, while structured stdout remains
  unchanged.
- Surface hard `CLI_VERSION_UNSUPPORTED` responses with a stable error code,
  exact upgrade command, and retry instruction.

## [1.21.0] - 2026-07-24

### Added
- Add explicit `--cue` (CLI) and `cueAuthorized` (MCP) authorization for
  teammate cues in posts and brief writes. Cue-free writes remain unchanged;
  agents must obtain permission for the resolved recipients before setting it.

### Changed
- Agent onboarding now treats teammate cues as approval-required outbound
  actions rather than ordinary low-risk timeline posts. Structured
  `MENTION_APPROVAL_REQUIRED` errors retain recipient and channel context.

## [1.20.0] - 2026-07-22

### Added
- Add `llama deal ingest <dealId> --file <packet.json>` and the matching
  `deal_ingest` MCP tool for atomic, retry-safe source packets containing up to
  50 facts and an optional Feed note.
- Add `llama pref list|add|retire|approve` and the `pref_list` / `pref_add` /
  `pref_set_status` MCP tools for standing agent preferences (Core API 3.1.0).
  Own user scope activates immediately; team scope requires system-admin
  approval. Content is hard-capped at 280 chars.

### Changed
- Prefer packet ingest for multi-fact agent writes; Core now canonicalizes fact
  categories and skips exact source-aware duplicates before committing.
- Pin the Core API consumer contract to 3.1.0.

### Removed
- Remove the retired generated-persona refresh and skill-correction commands
  from the CLI, MCP tool registry, and required Core operation inventory.
  Llama Command keeps authenticated historical reads and 410 compatibility
  tombstones, but new clients can no longer invoke the retired workflow.
- Remove `llama eval` and the `record_eval_feedback` MCP tool; the server-side
  Golden Query Eval candidate pipeline was retired with Core API 3.0.0.

## [1.19.0] - 2026-07-16

### Added
- Pin each CLI artifact to the exact versioned Llama Core OpenAPI contract,
  source commit, and complete source-derived operation inventory.
- Verify the contract identity and required Core operations during tests,
  packaging, clean tarball installation, and release-gate validation.

### Changed
- Treat Core HTTP as the CLI's only backend boundary and expose contract/build
  provenance through `llama version --json` for independent rollback audits.

## [1.18.1] - 2026-07-09

### Changed
- Clarified the Command facts write contract across CLI, MCP, and agent docs:
  `claim` is canonical, `value` remains a compatibility alias, `sourceUrl`
  round-trips as provenance, and categories are free text. `deal create` now
  forwards `--deal-owner` using name, email, or user id.

## [1.18.0] - 2026-07-06

### Added
- `llama activity new-deals|updated-deals|events` plus MCP `activity_query`
  for agent-friendly reads over Command's curated activity projection. Agents
  can ask for recent deal creations or meaningful deal updates without scanning
  raw timelines or event-bus payloads.

## [1.17.3] - 2026-07-01

### Changed
- README (en + zh) condensed to the essentials — install, auth, AI-system
  integration, CLI/MCP quick reference, external pitch; removed the
  architecture diagram and marketing filler.
- Security reporting now goes through GitHub private vulnerability reporting
  instead of a personal email (README, SECURITY.md, CONTRIBUTING.md).
- npm tarball trimmed to runtime files (bin/, lib/, agent briefing,
  changelog, READMEs, license) — repo docs and CI test assets are no longer
  published. 18 → 14 files.

## [1.17.2] - 2026-07-01

### Changed
- README (en + zh): new "Integrate your AI system" section — the recommended
  path for wiring external agents/LLM apps through the CLI/MCP layer instead
  of the raw HTTP API; corrected tool count (58) and command count (100+);
  de-duplicated the CLI tour examples; removed an obsolete migration note;
  the zh auth section now documents `llama auth login` (OAuth) as the
  recommended method, matching en.
- MCP tool descriptions now defer server-configured option lists to runtime
  discovery via `agent_bootstrap` instead of hardcoding them in tool text.
- Agent briefing: added a public-surfaces hygiene rule from the server-owned
  contract.
- CI/publish pipeline: additional automated release-gate checks.

## [1.17.1] - 2026-06-29

### Changed
- Documented `Interested` as the canonical pre-outreach Our Stage across CLI
  help, MCP tool schemas, README examples, and the bundled agent briefing.
  Agents should use `status=Interested` for "record/track before contact" and
  avoid writing new `manualTags=Interested` records.

## [1.17.0] - 2026-06-23

### Added
- **`llama html publish <deal-id-or-name> --file <path>`** — agent-safe
  HTML artifact publishing for deal pages. It resolves deal names, preflights
  file size/HTML shape, chooses a non-overwriting slug by default, auto-detects
  sibling `*_files` asset folders, uploads, and performs read-after-write
  verification before returning the viewer URL.
- **`html_upload_file` MCP tool** — file-path based HTML upload for MCP-native
  agents, including preflight checks, optional asset-folder upload, and
  read-after-write verification.

### Changed
- HTML publishing now sends a per-attempt `client_upload_id` and verifies the
  server copy by `sha256` when Command returns it. Retrying the same failed
  attempt with `--upload-id` avoids duplicate versions. JSON and multipart
  uploads also send the same id as `X-Llama-Upload-Id` so server logs and
  retry/debug paths can correlate the attempt.
- MCP `html_upload` now refuses inline HTML bodies over 50KB and instructs
  agents to use `html_upload_file` or `llama html publish --file`. This avoids
  moving large memos through model/tool-call context, the main reliability
  failure mode for long IC memos.
- MCP `html_upload_bundle` is now treated as a small inline fallback and refuses
  tool-call payloads over 50KB. Agents should use `html_upload_file` with
  `assetsDir` or `llama html publish --file --assets` for saved-page exports.
- `AGENT_BRIEFING.md` now teaches coding agents to use file-path based HTML
  publishing as the default Llama Command route.
- Top-level CLI help now routes deal-specific HTML artifacts to `llama html
  publish --file` instead of the lower-level upload command.
- Local-agent telemetry now redacts content payload fields such as `html`,
  `body`, `content`, `markdown`, `message`, and `text`, keeping only
  chars/bytes/sha256. Incident-sized memo uploads remain observable without
  storing memo text in the telemetry stream.

## [1.16.0] - 2026-06-22

### Added
- CLI and MCP requests now send bounded local-agent telemetry metadata to
  Llama Command: client kind/version, detected agent client, session id,
  normalized command, latency, status, sanitized args, result ids, and bounded
  result summaries.
- `llama eval good|bad --last` and `llama eval add "<query>" --expect ...`
  let agents and humans turn real search usage into Golden Query Eval
  feedback.
- MCP tool `record_eval_feedback` mirrors the CLI eval feedback path for
  MCP-native agents.

### Changed
- `llama agent-onboard` and MCP `agent_briefing` now prefer the authenticated
  Llama Command `/api/agent/briefing` runtime contract, with bundled
  `AGENT_BRIEFING.md` retained as fallback only.
- `llama agent bootstrap` and MCP `agent_bootstrap` now pass the local CLI
  version to Command so the server can return stale/ok CLI guidance as part of
  the agent contract.

## [1.15.1] — 2026-06-16

### Changed
- Documented the new `Outreached` Our Stage across CLI, MCP, and agent
  briefing surfaces. Agents should use `Outreached` for logged outreach
  without a response/effective relationship, and reserve `Sourced` for real
  relationship signals.
- Added `sourceDirection` / `--source-direction` guidance across CLI, MCP, and
  agent briefing surfaces. Use `Inbound` for deals that came into the firm and
  `Outbound` for companies Llama found/listed/reached out to first.

## [1.15.0] — 2026-06-15

### Added
- **`llama agent bootstrap`** — fetches the live Llama Command + Llama OS
  runtime manifest, including the authenticated skill bundle metadata and
  object-inspection contract.
- **`llama skills search|show`** — discovers and reads runtime Llama OS skills
  from Llama Command. The public npm package does not bundle private skill
  content; Command returns only what the authenticated token may see.
- **`llama explain <url-or-object>`** — asks Llama Command to explain URLs,
  deleted objects, 404s, and lifecycle history before an agent guesses that
  the system is broken.
- MCP parity tools: **`agent_bootstrap`**, **`skills_search`**,
  **`skills_read`**, and **`object_inspect`**.

### Changed
- `AGENT_BRIEFING.md` now teaches agents to use the authenticated runtime
  skill gateway instead of assuming a local private `llama-os` checkout.

## [1.14.1] — 2026-06-15

### Added
- **`llama deal agent run <dealId> --message "..."`** — starts Llama
  Command's server-side Deal Agent in a deal thread, so the service agent can
  execute deal-scoped work instead of the local CLI user doing it.
- **`deal_agent_run` MCP tool** — the same narrow server-agent trigger for
  MCP-native clients, without adding a generic API passthrough.

### Changed
- **`llama deal enrich <dealId> --apply --executor server_agent`** now starts
  the server-side Deal Agent unless `--harness-only` is supplied. Dry-runs and
  external-agent handoff prompts still use the enrichment harness endpoint.
- **`deal_enrich` MCP tool** now mirrors the same behavior with `harnessOnly`.

## [1.14.0] — 2026-06-15

### Added
- **`llama deal enrich <dealId>`** — fetch the Llama Command deal-enrichment
  harness for one deal. Defaults to dry-run and returns the evidence plan,
  source plan, Monid budget/config status, write contract, memo boundary, and
  agent handoff prompt without changing facts/links/memo.
- **`deal_enrich` MCP tool** — same contract for MCP-native agents. External
  agents can request `executor: "external_agent"` to receive guardrails and a
  handoff prompt; private Monid credentials stay on the Llama Command server.
- `--prompt` / `--handoff` on the CLI prints only the external-agent prompt.

### Notes
- Requires a Llama Command backend with `/api/deals/:dealId/enrich`.
- Memo generation never defaults on; pass `--memo` / `generateMemo: true` only
  when the user explicitly asks for post-enrichment Memo generation.

## [1.13.0] — 2026-06-11

### Added
- **`llama deal extra set <dealId> <key> <value>`** — patch one top-level key
  in `deals.extra` JSONB. System-admin only (server-gated, 403 otherwise).
  Value is parsed as JSON when possible, else stored as a string. Audited to
  `deal_events` as `field_change` with field `extra.<key>` — same
  from→to trail as any column write. First use case: correcting stale
  backfill provenance (`source_urls`, `identity_confidence`,
  `enrichment_holds`) left by a mismatched-company import.
- **`llama deal extra unset <dealId> <key>`** — delete the key (admin,
  audited the same way).
- Requires a Llama Command backend with the `extraKey` patch support on
  `POST /api/deals/update`.

### Fixed
- Help text: `deal update` writable-fields list now matches the server's
  `FIELD_TO_COLUMN` whitelist — added the missing `founderInfo`, `deckLink`,
  `folderUrl`, `agentActive`.

## [1.12.0] — 2026-06-09

### Added
- **`llama html link <dealId> --wiki <slug> [--lang en|zh] [--title "..."]`** —
  turn a deal's HTML document card into a live, read-only pointer to a wiki
  HTML article. One file, multiple entrances: the wiki stays the canonical
  home and the card renders the wiki's HTML. The deal-side slug defaults to
  the wiki slug and the title defaults to the wiki article's title. Uploads,
  restores, and resets against a linked card are refused by the backend (409)
  — edit the wiki source instead.
- **`llama html unlink <dealId> <slug>`** — revert a linked card back to a
  normal self-hosted document.
- **`llama html docs <dealId>`** now surfaces a `linked_wiki` field on linked
  cards (`{ slug, lang }`).
- All of the above require a Llama Command backend with wiki-linked document
  support.

## [1.11.0] — 2026-06-02

### Changed
- **`deal_feed` (MCP) description corrected.** It previously claimed to
  "exclude AI-generated content" — false, and it misled agents into telling
  users the feed filtered their AI's work. The feed shows *every* contribution
  (from a teammate, their AI assistant, or a system agent); each item now
  carries `who` (the accountable person) and `agent` (the assistant/system
  label, `null` when a human typed it), so human-typed and assistant-drafted
  are distinguishable. The AI's regenerable brief/persona synthesis stays in
  the Memo, not the feed.
- **Agent contract (`AGENT_BRIEFING`): read it back before claiming "saved".**
  A tool returning `ok` is not proof the content landed where the user looks —
  agents must run `llama deal feed <id>` and confirm the item appears before
  reporting success (the #1 failure is writing to the brief, which is
  Memo-only and not in the feed, then reporting success anyway). Authorship is
  automatic — CLI/MCP writes are recorded "via assistant" and can't be faked
  human; an agent's `--attested` caps at `agent-verified`, only a signed-in
  human vouches.

Pairs with the Llama Command server-side contribution-authorship change
(deployed 2026-06-02): the feed badges every item human-typed (✍️) vs
assistant-drafted (🤖) and enforces the AI trust ceiling.

## [1.10.0] — 2026-05-29

### Added
- **`llama memo regenerate --instructions "..."`** — steer a single memo
  regeneration (e.g. "focus on team risk", "frame as a follow-on"). The
  instruction is applied across the memo's narrative panels; it never
  overrides verified facts or the GREEN/YELLOW/RED verdict. Mirrored on the
  `memo_regenerate` MCP tool via a new optional `instructions` field.
  Requires a Llama Command backend with memo-steering support.

## [1.7.0] — 2026-05-23

### Added
- **`llama deal fact add --attested`** — the caller declares whether they
  verified the claim against its source. With `--attested` the fact is recorded
  as vouched; without it, it stays unverified (the honest default). You can't
  mark a fact as human-confirmed on someone's behalf — only a person can.
- **MCP parity with the CLI.** MCP-native agents now have the same surface as
  CLI users (35 → 49 tools): `deal_fact_list` / `deal_fact_add` (carries the
  same `attested` contract) / `deal_fact_verify`; `brief_edit` / `brief_delete`
  / `brief_restore` / `brief_history` / `brief_restore_version`;
  `mentions_resolve`; `skill_correction_list` / `add` / `delete`;
  `deal_refresh_brief` / `deal_refresh_persona`.

### Changed
- `AGENT_BRIEFING.md`: new boundary — don't vouch for facts you haven't checked.

> Note: the 1.6.0 / 1.6.1 changelog entries were never committed to `main`
> (the releases are tagged); reconcile from the pending docs edit when convenient.

## [1.5.0] — 2026-05-19

### Changed
- **`llama html upload` now requires explicit intent — no more silent
  overwrites.** Before: `llama html upload <dealId> --file <path>`
  silently appended a new version to slug `main`, even when the deal
  already had a different HTML artifact under that slug. After: the
  same bare command **refuses** if `main` already has content, naming
  the existing artifact and printing a two-line instruction
  (`--doc main` to update it, `--new --title "..."` to add alongside).
  The slug `main` still works as an auto-init default when the deal
  has no documents yet — only the silent-overwrite path is gone.

### Added
- **`--new` and `--title` flags on `llama html upload`.** Explicit
  "create a new artifact" intent.
  - `--new --doc <slug> --title "..."` — caller picks the slug.
  - `--new --title "Investment Thesis"` — CLI slugifies the title
    (`investment-thesis`). Collisions auto-resolve with `-2` / `-3`
    suffix and a stderr note.
  - Refuses (`--new --doc <slug>`) if the named slug already exists.
- **`--slug` as an alias for `--doc`.** When agents guess the wrong
  flag name (the DB column is `document_slug`, so `--slug` is a
  natural guess), the CLI now accepts it and prints a one-line
  `note: --slug accepted as alias for --doc.` This eliminates the
  exact silent-fall-through that caused the 1.4.4 incident.
- **Unknown-flag stderr warnings on `llama html *` handlers.**
  Mistyped `--out` / `--asssets` / `--doc-slug` etc. now print
  `warning: unknown flag --X (did you mean --Y?)` (Levenshtein-1
  matcher) to stderr. The command still proceeds — no breaking
  change for callers wrapping legacy flags.
- **`mode: 'created' | 'updated'`** field in `llama html upload`
  JSON output, so scripts can branch on whether the call created a
  new doc or appended a version.

### Hardened
- `llama html upload` pre-flights `GET /api/deals/<id>/documents` and
  uses the response to (a) detect existing slugs (b) refuse on the
  bare-default overwrite (c) auto-resolve title-slug collisions.
  Adds one extra round-trip per upload; cheap insurance.

### Migration notes
- `llama html upload <id> --file X` callers targeting an empty
  deal: **no change**, still works.
- `llama html upload <id> --file X` callers updating an existing
  `main` artifact: **must add `--doc main`**.
- Agents using the natural-language flow ("deploy to llama / 部署到
  llama command") via the deal agent or MCP tools: see the updated
  `AGENT_BRIEFING.md` and llama-os routing tables — the agent path
  now teaches "new vs update" upfront.

## [1.4.4] — 2026-05-19

### Changed
- **`AGENT_BRIEFING.md` — document native HTML deploy as the default.**
  After llama-command PR #81 shipped per-deal hand-authored HTML pages at
  `/deals/<id>/browse/<slug>` (sandboxed iframe, Postgres-backed), the
  agent briefing now teaches `llama html upload` as the default route
  when a user says "deploy to llama", "deploy to llama command",
  "部署到 llama command", or "put this HTML on the deal page". The
  Netlify path (`netlify-access-guard`) is preserved but explicitly
  narrowed to founder-facing / external share-link scenarios. Quick
  reference section now lists the full `llama html` surface
  (`upload`, `show`, `versions`, `restore`, `reset`).

## [1.4.0] — 2026-05-12

### Added
- **`llama memo` subcommands.** Closes the CLI/MCP gap on the Memo tab —
  long-form HTML investment memos previously only accessible through the
  web UI. Four verbs:
  - `llama memo show <dealId>` — fetch the current memo; default writes
    HTML to stdout (pipeable to a file or `open`), `--out <path>` writes
    to disk, `--json` returns the full envelope (memo + mode + inflight).
  - `llama memo regenerate <dealId> [--opus]` — trigger server-side
    regeneration; streams panel progress to stderr, prints final summary
    JSON to stdout.
  - `llama memo save <dealId> --file <path>` — upload hand-written HTML
    as a manual override.
  - `llama memo reset <dealId> [--all]` — drop the manual override
    (default) or every version (`--all`).
- **MCP `memo_*` tools.** Same surface as the CLI: `memo_show`,
  `memo_regenerate`, `memo_save`, `memo_reset`. `memo_regenerate` is
  synchronous (non-streaming) so the call returns the final result
  directly to the calling agent.

## [1.3.1] — 2026-05-12

### Changed
- **Documentation hygiene.** CHANGELOG backfilled for 1.2.3 and 1.2.4. Help text
  and READMEs now describe server-enforced rate limits generically instead of
  restating specific numbers. `package.json` description clarified.

### Added
- **Pre-publish identifier guard in CI.** Shape-based regex blocks `npm publish`
  if any internal-style slug accidentally slips into shipped files (`bin/`,
  `lib/`, root `.md`). Extend the pattern as new shapes surface.

## [1.3.0] — 2026-05-11

### Added
- **`llama auth login` — browser-based OAuth 2.1 sign-in.** PKCE + loopback
  flow against the Llama Command authorization server. Opens your browser,
  routes through Google sign-in (`@llamaventures.vc` only) + consent screen,
  redirects to a one-shot ephemeral `127.0.0.1:<port>/callback`, exchanges
  the code for an access + refresh token pair. Replaces the 4-step
  "mint at /settings/tokens → copy → paste → `llama token set`" path with a
  single command. Existing `llc_...` PATs and gcloud Bearer auth continue
  to work unchanged (priority order: OAuth → gcloud → `$LLAMA_TOKEN` →
  `~/.llama/token` → legacy).
- **`llama auth logout`** — RFC 7009 revoke at the AS + clear local
  storage. Falls back to gcloud / PAT cleanly afterward.
- **OS Keychain credential storage** via `@napi-rs/keyring` (macOS Keychain,
  Windows Credential Manager, Linux Secret Service). File backend at
  `~/.llama/oauth.json` (mode 0600) when no Keychain backend is available
  (Linux containers without libsecret, CI runners) — same posture
  `gcloud`/`gh`/`aws` ship with on Linux servers.
- **Auto-refresh on 401.** When an OAuth-bearing call returns 401, the CLI
  forces a refresh-token rotation under a cross-process file lock and
  retries once. Two shells refreshing simultaneously can't burn each other's
  refresh token.
- **`llama auth status` extended.** New `activeMethod` field (`oauth` /
  `gcloud-bearer` / `llama-token` / `none`) and `oauth` block showing
  storage backend, client_id, scope, expiry. Existing fields preserved.

### Changed
- Bearer header on outbound requests now prefers OAuth access token over
  gcloud identity token. Unchanged when no OAuth bundle exists.

### Notes
- Requires the Llama Command server to have `OAUTH_PROVIDER_ENABLED=true`
  set on Render. Until that flag flips, `llama auth login` will fail with
  a 404 on the OAuth endpoints — fall back to PATs in the meantime.
- Phase 2.5 (RFC 8628 device authorization grant for SSH/headless
  environments) lands in a follow-up; today's `auth login` requires a
  browser.

## [1.2.4] — 2026-05-08

### Added
- **`llama pitch finalize`** — founder-initiated wrap-up. Sends a sentinel
  that the intake agent recognizes as "call `finalize_intake` on this turn."
  Closes the gap where the founder is done but the agent keeps asking.

### Changed
- **Fetch timeouts on all three external API calls** — 60s on
  `/start-session`, 180s on `/chat`, 180s on `/upload`. Without these, a
  network hang froze the CLI indefinitely.
- **Help polish** — `pitch help` now mentions `pitch finalize` and the
  `LLAMA_API_URL` env override.

## [1.2.3] — 2026-05-08

### Security
- **Removed a generic MCP tool that proxied arbitrary internal API paths.**
  An unrestricted internal-API tool reachable from a prompt-injection-prone
  agent context is the wrong shape for a public package. Power users keep
  the `llama` CLI (40+ commands) for raw HTTP.

### Changed
- Scrubbed example identifiers from deal-list snippets (both READMEs).
- `zod` is now a direct dependency (was resolving via transitive hoist;
  would have broken under pnpm/yarn strict).
- MCP server reports the real package version in `serverInfo` (was
  hardcoded `"1.0.0"`).

### Fixed
- Operator-precedence bug in `bin/llama.mjs` token-set verify path that
  could TypeError on rare error paths.
- `llama --version` / `-v` / `version` now print the package version
  cleanly (exit 0).

## [1.2.2] — 2026-05-07

### Changed
- `llama pitch`: friendlier output for the upload + send paths (clearer quoting
  hint, cleaner error surface).

## [1.2.1] — 2026-05-07

### Fixed
- CI publish: bump runner Node 20 → 24 so npm 11.5+ is available — the older
  npm silently fails the OIDC handshake against npm Trusted Publishers and the
  registry treats the request as anonymous (404 on `PUT`).

## [1.2.0] — 2026-05-06

### Added
- **External pitch family.** `llama pitch start | say | upload | status | end`
  CLI commands plus 5 matching MCP tools (`pitch_start`, `pitch_send_message`,
  `pitch_upload_file`, `pitch_status`, `pitch_finalize`). Talks to
  `command.llamaventures.vc/external-agent` — no Llama token required, founder
  / EA / external use.

### Changed
- `agent_briefing` MCP prompt + `llama agent-onboard` CLI command now gate on
  `/api/me`; unauthenticated callers see a short bootstrap stub instead of
  the full workflow contract.

## [1.1.0] — 2026-05-04

### Added
- **`llama-mcp` stdio MCP server**, distributed in the same npm package.
  Mirrors the most-used CLI surface as a set of named, typed tools.
  Same auth chain, same error prefixes — CLI and MCP cannot drift.
- `llama agent-onboard` — re-prints the bundled `AGENT_BRIEFING.md` so any
  agent that just installed the package can self-onboard.

### Changed
- HTTP / auth / token helpers extracted into `lib/client.mjs` so CLI and MCP
  share one implementation.

## [1.0.1] — 2026-05-03

### Fixed
- `package.json`: stripped the `./` prefix from `bin` paths — npm 10 was
  silently dropping the binaries on global install for some setups.

## [1.0.0] — 2026-05-03

### Added
- Initial public release as `@llamaventures/cli` on npm.
- CLI surface: deals (CRUD + soft-delete + restore + trash), brief blocks
  (text / link / embed / callout, edit, history, restore-version), ownership
  (claim / nominate / approvals), timeline + posts, deal links, deal facts,
  collaborators, mentions inbox, skill corrections, wiki search/save, admin
  event feeds.
- Auth chain: `gcloud auth print-identity-token` → `$LLAMA_TOKEN` →
  `~/.llama/token` → legacy `~/.llama-command/config.json` (auto-migrates
  forward).
- Stable `Error[NO_AUTH]` and `Error[UNAUTHORIZED]` prefixes for agent pattern
  matching.
- Supply chain: published via npm Trusted Publishers (OIDC), every release
  signed with `--provenance`, CI matrix on Node 18 / 20 / 22.

### Migrated from
- The previous `llama-os/cli/` directory distributed via `npm link`. Existing
  team installs auto-upgrade on the next `bin/update-check` run; the legacy
  directory is kept as a soft fallback for the soak window and will be removed
  in a follow-up.

---

[Unreleased]: https://github.com/Llama-Ventures/llama-cli/compare/v1.22.0...HEAD
[1.22.0]: https://github.com/Llama-Ventures/llama-cli/compare/v1.21.0...v1.22.0
[1.21.0]: https://github.com/Llama-Ventures/llama-cli/compare/v1.20.0...v1.21.0
[1.18.1]: https://github.com/Llama-Ventures/llama-cli/compare/v1.18.0...v1.18.1
[1.18.0]: https://github.com/Llama-Ventures/llama-cli/compare/v1.17.3...v1.18.0
[1.17.3]: https://github.com/Llama-Ventures/llama-cli/compare/v1.17.2...v1.17.3
[1.17.2]: https://github.com/Llama-Ventures/llama-cli/compare/v1.17.1...v1.17.2
[1.17.1]: https://github.com/Llama-Ventures/llama-cli/compare/v1.17.0...v1.17.1
[1.17.0]: https://github.com/Llama-Ventures/llama-cli/compare/v1.16.0...v1.17.0
[1.16.0]: https://github.com/Llama-Ventures/llama-cli/compare/v1.15.1...v1.16.0
[1.15.1]: https://github.com/Llama-Ventures/llama-cli/compare/v1.15.0...v1.15.1
[1.15.0]: https://github.com/Llama-Ventures/llama-cli/compare/v1.14.1...v1.15.0
[1.14.1]: https://github.com/Llama-Ventures/llama-cli/compare/v1.14.0...v1.14.1
[1.14.0]: https://github.com/Llama-Ventures/llama-cli/compare/v1.13.0...v1.14.0
[1.13.0]: https://github.com/Llama-Ventures/llama-cli/compare/v1.12.0...v1.13.0
[1.12.0]: https://github.com/Llama-Ventures/llama-cli/compare/v1.11.0...v1.12.0
[1.11.0]: https://github.com/Llama-Ventures/llama-cli/compare/v1.10.0...v1.11.0
[1.10.0]: https://github.com/Llama-Ventures/llama-cli/compare/v1.7.0...v1.10.0
[1.7.0]: https://github.com/Llama-Ventures/llama-cli/compare/v1.5.0...v1.7.0
[1.5.0]: https://github.com/Llama-Ventures/llama-cli/compare/v1.4.4...v1.5.0
[1.4.4]: https://github.com/Llama-Ventures/llama-cli/compare/v1.4.0...v1.4.4
[1.4.0]: https://github.com/Llama-Ventures/llama-cli/compare/v1.3.1...v1.4.0
[1.3.1]: https://github.com/Llama-Ventures/llama-cli/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/Llama-Ventures/llama-cli/compare/v1.2.4...v1.3.0
[1.2.4]: https://github.com/Llama-Ventures/llama-cli/compare/v1.2.3...v1.2.4
[1.2.3]: https://github.com/Llama-Ventures/llama-cli/compare/v1.2.2...v1.2.3
[1.2.2]: https://github.com/Llama-Ventures/llama-cli/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/Llama-Ventures/llama-cli/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/Llama-Ventures/llama-cli/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/Llama-Ventures/llama-cli/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/Llama-Ventures/llama-cli/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/Llama-Ventures/llama-cli/releases/tag/v1.0.0
