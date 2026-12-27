# RoadCode audit remediation

This records the changes made against the December 27, 2026 audit of commit `e7eaaf9`. The changes are in the local workspace.

## Security, privacy, and access

| Finding | Remediation |
| --- | --- |
| RC-001 | New attachments use private UploadThing objects. The API authorizes each download, retrieves the object with a short-lived URL, and omits the storage URL from attachment metadata. The migration queues ACL changes for existing objects. |
| RC-002 | PostgreSQL enqueues notes, attachments, and company packs for remote deletion in the same transaction as account erasure. |
| RC-003 | Admin deletion uses the same database outbox as self-erasure. |
| RC-004 | Database triggers clear verification and review evidence when resource content changes and return previously reviewed content to moderation. |
| RC-005 | Database triggers return approved roadmaps to moderation after substantive metadata, graph, section, or topic edits. Study progress changes preserve approval. |
| RC-006 | Public resource responses omit parent IDs and relations. Queries explicitly filtered by roadmap or topic require the parent roadmap to be independently public. |
| RC-007 | The community resource catalog selects an explicit public field set. Private notes and internal review metadata are excluded. |
| RC-008 | Public topic data clears `startedAt`, `lastReviewedAt`, and the other progress fields. |
| RC-009 | Edge SEO, the sitemap, and detail authorization use a common publication policy. |
| RC-010 | The Worker bypasses edge caches for content that can be unpublished. Relevant responses use `no-store`. |
| RC-011 | Attachment responses use `private, no-store`, including authenticated downloads. |
| RC-012 | Notes and packs now use authorized application download routes backed by private objects. Unpublishing also requests revocation of the permanent storage URL. Existing objects are queued for ACL updates. |
| RC-013 | Disabling progress sharing clears the slug. Re-enabling issues a new link. The dialog lists the data exposed through the link. |
| RC-014 | Registration persists age attestation. Both the consent endpoint and AI processing enforce the minor-account restriction. |
| RC-015 | Guardian grants are expiring, username-bound, single-use, and revocable. Issuance and redemption require an active adult-attested account. **Open** Guardian identity, age, and relationship still rely on self-attestation. Independent verification needs a product and privacy decision. |
| RC-016 | Quota exemptions use the administrator role. Registration and username changes reserve `roadcode_curated`. |
| RC-017 | The Worker normalizes case and trailing slashes before matching rate-limit paths. |
| RC-018 | Removed the standalone count endpoint. The authorized download path checks that storage returned the expected bytes before updating the public counter. Inline previews and failed transfers do not count. |
| RC-019 | DOCX archives are validated with streamed byte, entry, time, and checksum limits before extraction. PDF extraction has page, text, and time limits and reads text progressively. **Open** PDF decoding still runs inside the Worker runtime. An independently enforced memory budget requires an isolated parser service. |
| RC-020 | Browser XLSX preview checks ZIP directory bounds and verifies entry size and CRC. Decompression stops when an entry exceeds its declared budget. |
| RC-021 | Attachment downloads read bounded chunks and cancel an oversized upstream response. |
| RC-022 | The consent endpoint looks up each purpose independently of the recent history window. |
| RC-023 | Export includes session metadata, company packs, user reactions, feedback, guardian-grant metadata, and AI usage history. The export identifies exclusions for authentication secrets, file bytes, and internal admin logs. |
| RC-024 | Authentication, privacy, account, and other sensitive responses default to `private, no-store`. |
| RC-025 | Malformed JSON returns HTTP 400 and oversized bodies return HTTP 413. Existing upload validators retain their specific 4xx responses. |
| RC-026 | Client logout clears authenticated state only after server confirmation. A failure stays on the current page and presents a retryable error. Retry also clears cookies when the earlier request already revoked the session. |
| RC-027 | Self-erasure and administrator deletion protect the last active administrator within serializable transactions. |
| RC-028 | Identifier masking recognizes additional digit formats, separators, and letter case. The AI workspace asks learners to omit personal or confidential information. |

## Dependencies, API, study, and AI

| Finding | Remediation |
| --- | --- |
| RC-029, RC-030 | Effect resolved to 3.22.2. |
| RC-031 | DeepmergeTS resolved to 8.0.0 while Prisma remains on the existing major version. |
| RC-032 | Effect Platform resolved to 0.97.2. |
| RC-033 | Three.js core and renderer build as separate lazy chunks. The previous 552 kB combined chunk became approximately 189 kB and 367 kB. Combined cold-download size is roughly unchanged. |
| RC-034 | Study material has capped pages, server-side search and category filtering, and a category directory with counts. The client can load more results. |
| RC-035 | Company packs have capped pages and server-side filters. The company directory is fetched independently of the current page. |
| RC-036 | Curated and database resources use a single deterministic page window. The client can load additional pages. |
| RC-037 | Static worksheets no longer present a download count. |
| RC-038 | Resource writes validate the parent roadmap against the selected topic and derive the parent where needed. |
| RC-039 | A partial unique index enforces one active timer per account. During migration, duplicate older timers are closed at zero minutes and the latest timer remains active. |
| RC-040 | Timer mutations use conditional writes. Concurrent changes fail cleanly instead of updating a completed timer. |
| RC-041 | Leaderboard time comes from server-timed sessions. Each quiz contributes XP from its first attempt. Existing sessions with unknown timing provenance remain in study history with zero competitive timer credit. |
| RC-042 | Quiz generation and listings return questions without answer keys. Submission returns grading details. |
| RC-043 | Short-answer grading compares normalized whole answers. |
| RC-044 | Generated quizzes must match the requested count and define valid answer choices for each question type. |
| RC-045 | Failed provider calls and rejected outputs refund the quota reservation for its original window. |
| RC-046 | Gemini retries use an overall deadline with bounded network attempts. AI document import shares one deadline across all chunks. |
| RC-047 | The extraction and chunk limits agree at 120,000 characters. The splitter preserves text and enforces each chunk's maximum length. |
| RC-048 | Uploads register cleanup by custom ID before contacting storage. The record is cleared only when the database commits ownership of the file. Remote failures can be retried from a durable outbox. |
| RC-049 | Roadmap deletion and file cleanup use the same transaction-backed outbox. The external deletion runs after the database commit. |

## Website, visualizer, and games

| Finding | Remediation |
| --- | --- |
| RC-050 | The DSA registry checks own properties before selecting a pattern. |
| RC-051 | Prefix Sum requires two ordered integer indices within the supplied array. |
| RC-052 | Top K requires an integer within the array bounds. |
| RC-053 | Rotated binary search validates that the input is a rotated ascending array of distinct values. |
| RC-054 | Custom inputs are validated before playback. Errors preserve the previous trace and describe the expected input. |
| RC-055 | XOR checks the byte range and the one-unpaired-value invariant. |
| RC-056 | Cyclic Sort requires a permutation of 1 through the array length. |
| RC-057 | The bracket checker accepts one bracket and validates the character set and length without rewriting the input. |
| RC-058 | Dutch National Flag requires values from 0 through 2. |
| RC-059 | Playback shortcuts work when the visualization surface has focus and ignore modified keystrokes. |
| RC-060 | Landing links target the home route and scroll to the section after it mounts. |
| RC-061 | The dynamic sitemap includes the DSA visualizer. |
| RC-062 | The edge returns a noindex 404 for a company slug without a published pack. |
| RC-063 | Client and edge share one visualizer title. The interactive count comes from the registry. |
| RC-064 | Private route metadata replaces prior public metadata and applies noindex. |
| RC-065 | Landing navbar links receive button styling directly, eliminating the nested controls. |
| RC-066 | The visualizer is listed in `llms.txt`. |
| RC-067 | Roadmap Flow phase cards use wider labels that wrap and expose a full title on hover. |
| RC-068 | Flow Graph starts near the root. Fit to View and an overview control expose the entire graph. |
| RC-069 | View buttons expose their selected state, and the attachments button identifies its dialog. |
| RC-070 | The cookie notice sits in page layout. Dialogs render above page chrome and manage keyboard focus. |
| RC-071 | The topic panel surfaces estimated time and prerequisites, and offers a next step when curated details are missing. |
| RC-072 | The application opens the print dialog after the printable page loads, without injecting an inline script. |
| RC-073 | New Journey prompts before replacing an existing save. |
| RC-074 | Signed-in Garden saves are scoped to the account. The previous browser-wide save remains available to the guest profile. |
| RC-075 | Continue requires a valid save. Corrupt saves present a recovery message. |
| RC-076 | WebGL context loss stops animation and disposes graphics resources before displaying fallback. |
| RC-077 | Unavailable or failed local storage is reported in the Garden UI. |
| RC-078 | Fetch and upload requests have timeouts. Uploads can be cancelled when leaving their page. |

## Local verification

- The workspace suite passed 204 tests across 35 suites. The sign-out retry regression also passed after its final change.
- The production build, lint, and Cloudflare Worker dry run passed.
- Full and production-only npm audits reported zero vulnerabilities.
- All 21 migrations applied to an isolated PostgreSQL 18 database. API checks covered minor AI consent enforcement, public response redaction, review invalidation, concurrent timers, progress-link rotation, and account-erasure cleanup.
- Streaming ZIP validation passed against a checked-in XLSX fixture.

## Rollout verification

Apply the Prisma migrations before switching application traffic. UploadThing must allow per-request ACL overrides for private uploads. [UploadThing access controls](https://docs.uploadthing.com/concepts/regions-acl). Verify that the scheduled Worker drains the legacy ACL jobs, that retained permanent URLs are denied by UploadThing, and that the storage retry path works against the deployment's actual provider configuration. Existing unused guardian tokens from the former flow will need to be reissued. Review any downstream clients that used direct file URLs or the standalone download count POST.

Production storage ACLs, cache behavior, guardian identity verification, and real-device rendering require deployment or staging verification. No production migration or deployment was run for this workspace change.
