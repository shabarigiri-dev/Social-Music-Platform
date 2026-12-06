# Phase 1 Quality Audit Report: Requirement Analysis

**Audit Document ID:** `REQ-AUDIT-P1-001`  
**Audit Date:** 2026-12-06  
**Scope:** Phase 1 — Requirement Analysis (`docs/requirements/` & workspace verification)  
**Overall Verdict:** **Conditionally Acceptable — Revisions Recommended Prior to Phase 2 Sign-Off**

---

## 1. Overall Assessment

The Phase 1 requirements package establishes a strong, modular foundation for an original **Social Music and Watch-Together** web application. All five required specification documents exist in `docs/requirements/`, maintain a clean separation from architecture/database design, use a consistent unique ID scheme (`76 FR`, `44 NFR`, `6 ROLE`, `10 MOD`, `7 UJ`, `7 EXT`, `7 TC`, `14 ASM`, `15 CLQ`) with **zero duplicate IDs** and **zero broken cross-references**, and clearly identify legal/licensing boundaries (`TC-001`, `NFR-COMP-001`–`004`).

However, a rigorous line-by-line audit across all 12 quality dimensions identified **22 issues** (**1 Critical**, **11 Major**, **10 Minor**) that should be resolved before locking Phase 1 and advancing to Phase 2:
- **Key strengths:** Clear module decomposition (`MOD-01`–`MOD-10`), strong legal compliance and playback constraints, thorough security/privacy NFR coverage, and well-structured user journeys.
- **Primary gaps:** One direct contradiction in registration error handling, RBAC matrix inconsistencies for elevated roles and room co-hosts, missing authenticated credential-update (`password`/`email` change) requirements referenced by other docs, several missing edge-case functional requirements (watch-together URL submission/viewer controls, room passcode configuration, room idle-timeout behavior, unavailable playlist track handling, legal notice pages), overly optimistic `"Confirmed"` tags on analyst-inferred safety/moderation requirements, and single-criterion acceptance criteria on 29 FRs.

### Workspace & Source Code Verification
- **Result:** **PASS**
- **Details:** A full recursive workspace inspection confirmed that **zero application source code** (frontend or backend), **zero database schemas/tables**, and **zero dependency manifests/installations** exist anywhere in the repository.
- **Note on Root Directory:** Five pre-existing zero-byte `.md` placeholder files (`requirements.md`, `functional-requirements.md`, `on-functional-requirements.md`, `user-roles.md`, `application-modules.md`) remain in the project root outside `docs/requirements/`. While harmless to Phase 1 artifacts, they should be removed or clarified to prevent developer confusion.

---

## 2. Documents Reviewed

| # | Document | Path | Size / Scope |
| :-: | :--- | :--- | :--- |
| 1 | Master Requirements Analysis | [requirements.md](./requirements.md) | 252 lines — Concept, Scope, `UJ-001`–`007`, `EXT-001`–`007`, `TC-001`–`007`, `ASM-001`–`014`, `CLQ-001`–`015` |
| 2 | Functional Requirements | [functional-requirements.md](./functional-requirements.md) | 577 lines — `FR-AUTH-001`–`FR-MODR-005` (76 FRs across 10 modules) |
| 3 | Non-Functional Requirements | [non-functional-requirements.md](./non-functional-requirements.md) | 319 lines — `NFR-PERF-001`–`NFR-MAINT-004` (44 NFRs across 9 categories) |
| 4 | User Roles & RBAC | [user-roles.md](./user-roles.md) | 171 lines — `ROLE-01`–`ROLE-06`, hierarchy, RBAC matrix |
| 5 | Application Modules | [application-modules.md](./application-modules.md) | 218 lines — `MOD-01`–`MOD-10`, entities, dependencies, mappings |

---

## 3. Audit Dimension Summary (12-Point Checklist)

| # | Audit Dimension | Status | Findings Summary |
| :-: | :--- | :---: | :--- |
| 1 | Completeness of requirements | Partial | Core flows covered; missing credential-change FRs, legal notice views, and watch-together URL/control flows. |
| 2 | Functional requirements coverage | Partial | 76 FRs cover all 10 modules; gaps in `MOD-01`, `MOD-04`, `MOD-05`, `MOD-06`. |
| 3 | Non-functional requirements coverage | Strong | All 9 NFR categories covered; 2 minor metric ambiguities (`NFR-PERF-001`, `NFR-SEC-003`) and 1 phrasing conflict (`NFR-PRIV-004`). |
| 4 | User roles and permissions | Needs Revision | RBAC matrix contradicts role hierarchy for `ROLE-05`/`ROLE-06` and mismatches `ROLE-04` ban scope. |
| 5 | Application module coverage | Partial | All 10 modules mapped to FRs, but 21 of 44 NFRs are omitted from `application-modules.md` mappings, plus 2 scope mismatches (`FR-AUTH-009`, `FR-ROOM-012`). |
| 6 | Unique requirement IDs | Pass | All 125+ requirement/role/module/assumption/question IDs are unique with zero duplicates. |
| 7 | Acceptance criteria | Needs Revision | 29 of 76 FRs have only a single acceptance criterion, lacking negative/error/authorization conditions. |
| 8 | Consistency between all 5 documents | Needs Revision | Cross-ID references resolve cleanly, but 5 functional/behavioral discrepancies exist across documents. |
| 9 | Missing requirements | Identified | 6 missing functional/operational requirements identified (`AUD-04`, `AUD-05`, `AUD-06`, `AUD-07`, `AUD-08`, `AUD-09`). |
| 10 | Contradictory requirements | Identified | 1 direct intra-requirement contradiction (`FR-AUTH-001`), plus RBAC and moderation contradictions (`AUD-01`, `AUD-02`, `AUD-10`). |
| 11 | Unsupported assumptions | Identified | Several inferred safety/standard FRs are marked `Confirmed` instead of `Assumption`, and `ASM-007`/`ASM-008`/`ASM-009` lack `CLQ-*` confirmation questions. |
| 12 | Ambiguous requirements | Identified | Multiple unquantified limits/policies (password rules, chat char limits, slow-mode intervals, unverified user bounds, broadband definition, data export). |

---

## 4. Issues Identified & Recommended Corrections

### Critical Issues

#### `AUD-01` — Direct Contradiction in Registration Duplicate-Account Error Handling
- **Filename:** `docs/requirements/functional-requirements.md` (`FR-AUTH-001`, line 32)
- **Severity:** **Critical**
- **Issue:** Acceptance Criterion 2 states: *"Duplicate email or username returns a clear, non-enumerating or field-appropriate error without creating duplicate accounts."* Returning a `"non-enumerating"` error (hiding whether an email is already registered) and returning a `"field-appropriate"` error (explicitly telling the user the email is taken) are mutually contradictory security behaviors. Leaving `"or"` unresolved creates an untestable security requirement.
- **Suggested Correction:** Split email and username handling explicitly: enforce real-time uniqueness feedback for public **usernames/handles**, and decide on a single policy for **email addresses** (recommended: anti-enumeration generic response + notification email to existing account, or explicitly confirm field-level error if UX takes precedence over anti-enumeration).

---

### Major Issues

#### `AUD-02` — RBAC Matrix Contradicts Role Hierarchy for `ROLE-05` & `ROLE-06`
- **Filename:** `docs/requirements/user-roles.md` (Section 3 lines 125–127 vs. Section 4 lines 147–155)
- **Severity:** **Major**
- **Issue:** Section 3 defines `ROLE-05` (Platform Moderator) and `ROLE-06` (Platform Administrator) as elevated from `ROLE-02` (Registered User), and the RBAC matrix grants them `A` for `Create Listening / Watch Room` (line 148) and `Join Public Room` (line 149). However, the same matrix marks `ROLE-05` and `ROLE-06` as `N` (Not Allowed) for `Edit Collaborative Playlists` (line 147), `Join Private / Invite-Only Room` (line 150), `Control Room Playback` (line 151), `Manage Room Queue` (line 152), and `Send Real-Time Chat & Reactions` (line 155). If a `ROLE-05`/`ROLE-06` user creates a room (`A`), they become `ROLE-03` Room Host and cannot simultaneously be forbidden (`N`) from controlling playback, managing the queue, or chatting.
- **Suggested Correction:** Clarify in `user-roles.md` that `ROLE-05`/`ROLE-06` inherit `ROLE-02` standard consumer capabilities when using personal/social features (marked `C` or `A` when acting as participant/creator), while **staff-privileged** moderation actions are strictly scoped to reported incidents (`NFR-PRIV-003`) and logged (`FR-MODR-005`).

#### `AUD-03` — `ROLE-04` (Room Co-Host) Ban Permission Mismatch & Missing Unban Flow
- **Filename:** `docs/requirements/user-roles.md` (line 85 vs. line 153) & `docs/requirements/functional-requirements.md` (`FR-ROOM-010`, lines 383–387)
- **Severity:** **Major**
- **Issue:** `user-roles.md` line 85 limits `ROLE-04` Room Co-Host capabilities to *"kick participants from the room"*, omitting **ban**. In contrast, the RBAC matrix (line 153) grants `ROLE-04` `A` for `Kick / Ban User from Room`, and `FR-ROOM-010` explicitly grants Co-Hosts both kick and ban privileges while stating *"unless unbanned by the Host"* (leaving unbanning behavior and whether Co-Hosts can unban undefined).
- **Suggested Correction:** Align `user-roles.md` line 85 with `FR-ROOM-010` (explicitly state whether Co-Hosts can only kick or both kick and ban) and add explicit acceptance criteria in `FR-ROOM-010` for unbanning and preventing Co-Hosts from kicking/banning the `ROLE-03` Room Host.

#### `AUD-04` — Missing Requirements for Authenticated Password & Email Change (`MOD-01`)
- **Filename:** `docs/requirements/functional-requirements.md` (`MOD-01`) & `docs/requirements/application-modules.md` (line 47) & `docs/requirements/functional-requirements.md` (`FR-NOTIF-004`, line 539)
- **Severity:** **Major**
- **Issue:** `application-modules.md` line 47 claims `MOD-01` provides *"Credential update & multi-factor authentication (MFA) support (`FR-AUTH-009`)"*, and `FR-NOTIF-004` requires sending security alerts on *"password/email change"*. However, `FR-AUTH-009` only specifies TOTP MFA, and there is **no functional requirement** in `MOD-01` for an authenticated user to change their password (requiring current password verification) or update their email address (requiring verification of the new email).
- **Suggested Correction:** Add `FR-AUTH-010` (Change Password while Authenticated) and `FR-AUTH-011` (Update & Re-verify Email Address) in `functional-requirements.md`, and update `application-modules.md` line 47–51 to reference them.

#### `AUD-05` — Missing Watch-Together Media URL Submission & Viewer Control Requirements (`MOD-04`, `MOD-06`)
- **Filename:** `docs/requirements/functional-requirements.md` (`FR-PLAY-004`, `FR-ROOM-005`, `FR-ROOM-007`)
- **Severity:** **Major**
- **Issue:** While `FR-DISC-001` covers catalog search and `FR-PLAY-004` mentions loading *"whitelisted/supported provider URLs/IDs validated server-side"*, there is no requirement specifying how users submit/paste an external Watch-Together media URL (e.g., YouTube/Vimeo link) into a room queue or playlist, how invalid/embed-disabled videos are rejected prior to queuing, or how local Watch-Together viewer controls (fullscreen/theater mode, local captions/subtitles, video resolution) operate independently of synchronized playback.
- **Suggested Correction:** Add a dedicated functional requirement (e.g., `FR-PLAY-009` or expand `FR-PLAY-004`/`FR-ROOM-007`) defining supported URL parsing/validation, pre-queue embeddability checks, and local-only video viewport/caption controls.

#### `AUD-06` — Orphaned Room Passcode Feature (`FR-ROOM-003`) & Missing Idle Timeout (`FR-ROOM-012`)
- **Filename:** `docs/requirements/functional-requirements.md` (`FR-ROOM-001`, `FR-ROOM-003` line 335, `FR-ROOM-012` lines 395–400) & `docs/requirements/application-modules.md` (line 133)
- **Severity:** **Major**
- **Issue:** Two cross-document functional gaps exist in `MOD-06`:
  1. `FR-ROOM-003` states Private rooms require *"an authorized invite link, passcode, or direct user invitation"*, but neither `FR-ROOM-001` nor `FR-ROOM-002` allows a Host to set, change, or disable a room passcode.
  2. `application-modules.md` line 133 states `FR-ROOM-012` covers *"Room closure, idle timeout handling, and host-disconnect policy"*, yet `FR-ROOM-012` in `functional-requirements.md` omits idle/abandoned room timeout handling entirely.
- **Suggested Correction:** Either add optional passcode configuration to `FR-ROOM-001`/`FR-ROOM-002` (or remove passcode from `FR-ROOM-003` if invite links suffice), and add explicit idle-room timeout rules/acceptance criteria to `FR-ROOM-012`.

#### `AUD-07` — Missing Requirements for Unavailable Tracks in Saved Playlists (`MOD-05`)
- **Filename:** `docs/requirements/functional-requirements.md` (`MOD-05`)
- **Severity:** **Major**
- **Issue:** External provider catalogs frequently remove or region-lock tracks (`TC-002`). While `FR-PLAY-007` addresses playback errors at play time, `MOD-05` has no requirement defining how saved playlists display unavailable/removed external tracks, whether users can remove/replace them, or how `FR-PLST-008` behaves when pushing a playlist containing unavailable items into a room queue.
- **Suggested Correction:** Add acceptance criteria to `FR-PLST-003`/`FR-PLST-008` (or a new FR) specifying how stale/unavailable external media references are flagged in playlist views and skipped cleanly during room queueing.

#### `AUD-08` — Unresolved Moderation Authority Over Reported Private / Friends-Only Rooms
- **Filename:** `docs/requirements/functional-requirements.md` (`FR-MODR-003` line 562) & `docs/requirements/user-roles.md` (line 150 vs. line 154) & `docs/requirements/non-functional-requirements.md` (`NFR-PRIV-003`)
- **Severity:** **Major**
- **Issue:** `FR-MODR-001` allows reporting any abusive room or chat message, and `NFR-PRIV-003` states moderation access is scoped to submitted incident reports. However, `FR-MODR-003` limits force-closure to *"policy-violating **public** rooms"*, creating a safety loophole where a reported Private or Friends-Only room hosting severe abuse cannot be terminated by `ROLE-05`/`ROLE-06`.
- **Suggested Correction:** Clarify `FR-MODR-003` and `user-roles.md` line 154 so `ROLE-05`/`ROLE-06` may force-close **any** room (including Private/Friends-Only) strictly in response to a verified abuse report (`FR-MODR-001`), with full audit logging (`FR-MODR-005`).

#### `AUD-09` — Over-Classification of Inferred Requirements as "Confirmed" Instead of "Assumption"
- **Filename:** `docs/requirements/functional-requirements.md` (`FR-AUTH-005`, `FR-PROF-004`, `FR-PLST-004`, `FR-ROOM-003`, `FR-ROOM-010`, `FR-CHAT-007`, `FR-SOC-008`) & `docs/requirements/requirements.md` (Section 7.1, lines 200–210)
- **Severity:** **Major**
- **Issue:** Per Project Rule #11 (*"Identify missing requirements instead of making unsupported assumptions"*), only capabilities directly derived from the user's project concept should be marked **Confirmed**. Several standard but unstated capabilities — such as Password Reset (`FR-AUTH-005`), Room Passcodes (`FR-ROOM-003`), Room Kick/Ban (`FR-ROOM-010`), Chat Slow Mode/Muting (`FR-CHAT-007`), and User Blocking (`FR-SOC-008`) — are tagged `Confirmed` (or `Confirmed (Safety)`), and `requirements.md` Section 7.1 omits `FR-AUTH-005` despite `functional-requirements.md` marking it `Confirmed`.
- **Suggested Correction:** Reclassify inferred standard/safety controls (`FR-AUTH-005`, `FR-ROOM-010`, `FR-CHAT-007`, `FR-SOC-008`, etc.) as `Assumption (Standard Security/Safety Practice)` under a dedicated `ASM-*` entry (or explicitly confirm them with the stakeholder in Section 8) and synchronize `requirements.md` Section 7.1.

#### `AUD-10` — Conflicting Optionality of Data Export Between `NFR-PRIV-004` and `FR-AUTH-008`
- **Filename:** `docs/requirements/non-functional-requirements.md` (`NFR-PRIV-004`, line 193) & `docs/requirements/functional-requirements.md` (`FR-AUTH-008`)
- **Severity:** **Major**
- **Issue:** `NFR-PRIV-004` states *"Users shall be able to delete their accounts (`FR-AUTH-008`) and **optionally** export their personal profile/playlist data"*. Using `"optionally"` inside a `"shall"` requirement makes GDPR/CCPA data export ambiguous (optional for the *user* to trigger, or optional for the *system* to build?), and `FR-AUTH-008` contains no functional requirement or acceptance criterion for data export.
- **Suggested Correction:** Either add a dedicated `FR-AUTH-012` (Personal Data Export) marked `Should/Could Have` pending `CLQ-015`, or move data export out of `NFR-PRIV-004`'s `"shall"` statement into a `CLQ-015` post-MVP note.

#### `AUD-11` — Incomplete NFR Traceability in `application-modules.md`
- **Filename:** `docs/requirements/application-modules.md` (Module `Mapped Requirements` lines 51, 67, 83, 100, 117, 137, 155, 173, 187, 202)
- **Severity:** **Major**
- **Issue:** 21 out of 44 NFRs (including critical requirements such as `NFR-SEC-002`, `NFR-SEC-003`, `NFR-SEC-004`, `NFR-SEC-009`, `NFR-PRIV-005`, `NFR-PRIV-006`, `NFR-COMP-003`, `NFR-SCAL-002`, `NFR-SCAL-004`, `NFR-AVAIL-001`, `NFR-AVAIL-002`, `NFR-USAB-001`, `NFR-PORT-001`, `NFR-PORT-003`, `NFR-MAINT-001`) are not explicitly mapped anywhere in `application-modules.md`. For example, `NFR-SEC-004` (RBAC), `NFR-COMP-003` (Sync-Playback Licensing Guardrails), and `NFR-SCAL-002` (Room Capacity) directly govern `MOD-04` and `MOD-06` but are missing from their mappings.
- **Suggested Correction:** Add module-specific NFRs (`NFR-COMP-003`, `NFR-SCAL-002`, `NFR-SCAL-004`, `NFR-PRIV-005`, `NFR-PRIV-006`, `NFR-SEC-004`) to the corresponding module mappings and add a "Cross-Cutting / Platform-Wide NFRs" section in `application-modules.md` mapping global NFRs (`NFR-PERF-001`, `NFR-AVAIL-001`, `NFR-USAB-*`, `NFR-PORT-*`, `NFR-MAINT-*`).

#### `AUD-12` — 29 Functional Requirements Contain Only a Single Acceptance Criterion
- **Filename:** `docs/requirements/functional-requirements.md` (Multiple FRs, e.g., `FR-PROF-007`, `FR-DISC-002`, `FR-DISC-006`, `FR-DISC-007`, `FR-PLAY-006`, `FR-PLAY-008`, `FR-PLST-005`, `FR-PLST-006`, `FR-PLST-008`, `FR-ROOM-002`, `FR-ROOM-009`, `FR-ROOM-011`, `FR-CHAT-003`–`006`, `FR-CHAT-008`, `FR-SOC-002`–`004`, `FR-SOC-006`–`007`, `FR-NOTIF-001`–`004`, `FR-MODR-002`–`004`)
- **Severity:** **Major**
- **Issue:** 29 of 76 FRs rely on a single happy-path acceptance criterion, omitting boundary, error, and authorization checks. Examples:
  - `FR-PLST-008` does not specify authorization failure when a non-privileged user queues a playlist into a Host-Only room, or overflow behavior when playlist length exceeds remaining room queue capacity.
  - `FR-ROOM-011` does not cover demoting a Co-Host, transferring ownership to an offline/departed user, or updating UI badges immediately.
  - `FR-MODR-003` does not cover appealing/lifting temporary suspensions or notifying the affected user of suspension reason/duration.
- **Suggested Correction:** Expand acceptance criteria on critical `Must Have` and `Should Have` FRs to include at least one positive path and one negative/edge/authorization condition per requirement.

---

### Minor Issues

#### `AUD-13` — Missing Legal Policy & Copyright/DMCA Notice Pages (`MOD-01` / `ROLE-01`)
- **Filename:** `docs/requirements/user-roles.md` (line 31), `docs/requirements/non-functional-requirements.md` (`NFR-PRIV-005`, `NFR-COMP-004`)
- **Severity:** **Minor**
- **Issue:** `user-roles.md` states `ROLE-01` Guests can view *"legal notices"*, and `NFR-PRIV-005` requires presenting Terms of Service and Privacy Policy at registration, yet no FR defines public accessible pages/links for Terms of Service, Privacy Policy, or Copyright/DMCA reporting contact info.
- **Suggested Correction:** Add a minor FR (e.g., `FR-AUTH-013` or `FR-MODR-006`) specifying publicly accessible Terms of Service, Privacy Policy, and DMCA/Legal Notice pages.

#### `AUD-14` — Unquantified Password Policy & Unverified-Account Bounds (`FR-AUTH-001`, `FR-AUTH-004`)
- **Filename:** `docs/requirements/functional-requirements.md` (lines 29, 56)
- **Severity:** **Minor**
- **Issue:** `FR-AUTH-001` references `"password meeting complexity rules"` without defining a baseline minimum (e.g., ≥ 8 or 12 characters, breached-password check), and `FR-AUTH-004` AC3 leaves unverified account restrictions open (`"configurable policy"`) without stating what unverified users *can* do (e.g., solo playback, profile edit).
- **Suggested Correction:** Specify concrete baseline defaults (e.g., minimum 8–12 chars per NIST 800-63B; unverified accounts restricted from public rooms, chat, and invites).

#### `AUD-15` — Missing Baseline Bounds for Room Queues, Slow-Mode & Chat Length (`MOD-06`, `MOD-07`)
- **Filename:** `docs/requirements/functional-requirements.md` (`FR-ROOM-002` line 329, `FR-ROOM-007` line 366, `FR-CHAT-001` line 411, `FR-CHAT-007` line 447)
- **Severity:** **Minor**
- **Issue:** `FR-ROOM-007` references `"per-user queue limits"`, `FR-ROOM-002`/`FR-CHAT-007` reference `"slow mode"`, and `FR-CHAT-001` references `"maximum character limit"` without suggested configurable defaults (whereas `NFR-SCAL-002` gives concrete defaults for participants and total queue size). Also, `FR-ROOM-007` does not state whether completed tracks stay in a room playback history or disappear from the queue.
- **Suggested Correction:** Add baseline defaults (e.g., chat max 500 chars; slow-mode options 5s/15s/30s/60s; default per-user queue limit 5–10 items; completed items move to room played history).

#### `AUD-16` — Minor Ambiguities in NFR Target Metrics (`NFR-PERF-001`, `NFR-SEC-003`)
- **Filename:** `docs/requirements/non-functional-requirements.md` (lines 28, 130)
- **Severity:** **Minor**
- **Issue:** `NFR-PERF-001` benchmarks initial load against `"standard broadband"` without defining a test bandwidth profile (e.g., 10 Mbps / simulated 4G), and `NFR-SEC-003` specifies `"≤ 15–60 min"` access-token lifetime as a range rather than a single verifiable upper bound.
- **Suggested Correction:** Define `"standard broadband"` (e.g., ≥ 10 Mbps down, < 50 ms RTT) and pick a single upper bound (e.g., access token TTL ≤ 15 min, max 60 min).

#### `AUD-17` — Missing Clarification Questions (`CLQ-*`) for Assumed Scope Items (`ASM-007`, `ASM-008`, `ASM-009`)
- **Filename:** `docs/requirements/requirements.md` (Section 7.2 lines 221–223 vs. Section 8 lines 236–252)
- **Severity:** **Minor**
- **Issue:** `ASM-007` (Notifications `MOD-09`), `ASM-008` (History, Personalized Recommendations, Playlist Search), and `ASM-009` (Persistent Mini-Player, Chat History/Replies/Typing Indicators) represent non-trivial MVP scope choices, yet none of them have a corresponding `CLQ-*` entry in Section 8 for stakeholder confirmation.
- **Suggested Correction:** Add `CLQ-016` (Confirm MVP inclusion of `MOD-09` Notification Center and quality-of-life features in `ASM-008`/`ASM-009`).

#### `AUD-18` — Missing Room Discovery & Social Presence Edge Cases (`FR-DISC-004`, `FR-SOC-004`)
- **Filename:** `docs/requirements/functional-requirements.md` (lines 173–179, 482–486)
- **Severity:** **Minor**
- **Issue:** `FR-DISC-004` does not state whether **Friends-Only** rooms appear in a dedicated "Friends' Live Rooms" section (outside the global public directory) or only via `FR-SOC-004` friend presence, and `FR-SOC-004` does not state how solo listening vs. in-room listening presence is prioritized or refreshed.
- **Suggested Correction:** Clarify Friends-Only room discoverability in `FR-DISC-004` AC3 / `FR-SOC-004` AC1.

#### `AUD-19` — Missing Room Playlist Attribution & Queue Attribution (`MOD-06`)
- **Filename:** `docs/requirements/functional-requirements.md` (`FR-ROOM-007`)
- **Severity:** **Minor**
- **Issue:** In collaborative rooms, `FR-ROOM-007` does not specify displaying **who added** each queued item (`addedBy` username), which is essential for queue transparency and moderation.
- **Suggested Correction:** Add acceptance criterion to `FR-ROOM-007` requiring each queue item to display the contributor's username/handle.

#### `AUD-20` — `ROLE-02` Registration Action Marked `A` in RBAC Matrix for Already Authenticated Roles
- **Filename:** `docs/requirements/user-roles.md` (line 140)
- **Severity:** **Minor**
- **Issue:** The RBAC row `MOD-01: Register / Login / Password Reset` marks `A` (Allowed) for `ROLE-02`–`ROLE-06`, even though Registration and Login are pre-authentication (`ROLE-01`) actions.
- **Suggested Correction:** Split `Register / Login` (`A` for `ROLE-01`, `N`/Redirect for authenticated roles) from `Password Reset / Account Recovery` (`A` for all roles).

#### `AUD-21` — Missing `ROLE-01` Guest Preview Behavior in User Journeys
- **Filename:** `docs/requirements/requirements.md` (Section 3 `UJ-001`–`UJ-007`)
- **Severity:** **Minor**
- **Issue:** If `CLQ-001` is answered to allow read-only `ROLE-01` Guest browsing of public discovery/rooms, no User Journey currently models that pre-login browsing-to-signup conversion path.
- **Suggested Correction:** Add a conditional alternate flow in `UJ-001` or `UJ-005` covering Guest preview → prompt to register/login upon attempting playback, chat, or social interaction.

#### `AUD-22` — Empty Placeholder `.md` Files in Project Root
- **Filename:** Workspace root (`requirements.md`, `functional-requirements.md`, `on-functional-requirements.md`, `user-roles.md`, `application-modules.md`)
- **Severity:** **Minor**
- **Issue:** Five 0-byte markdown files exist in the repository root (including a misspelled `on-functional-requirements.md`), duplicating the names of the actual specifications inside `docs/requirements/`.
- **Suggested Correction:** Remove the five empty root placeholder files (with user approval) so `docs/requirements/` is the unambiguous single source of truth.

---

## 5. Summary of Recommended Corrections (Prioritized)

1. **Immediate / Pre-Approval Fixes (Critical & High-Impact Major):**
   - Resolve the `FR-AUTH-001` email enumeration contradiction (`AUD-01`).
   - Fix RBAC matrix inheritance contradictions for `ROLE-05`/`ROLE-06` (`AUD-02`) and align `ROLE-04` kick/ban/unban rules (`AUD-03`).
   - Add missing authenticated password/email update FRs (`AUD-04`), Watch-Together URL/viewer control FRs (`AUD-05`), room passcode & idle-timeout specifications (`AUD-06`), unavailable playlist track handling (`AUD-07`), and private-room abuse force-closure rules (`AUD-08`).
   - Reconcile `NFR-PRIV-004` data export wording with `FR-AUTH-008` (`AUD-10`) and properly tag inferred standard controls as `Assumption` vs. `Confirmed` (`AUD-09`).
2. **Traceability & Testability Polish:**
   - Complete NFR mappings in `application-modules.md` (`AUD-11`).
   - Expand single-criterion FRs with negative/edge/authorization acceptance criteria (`AUD-12`).
   - Tighten minor ambiguities, legal notice FRs, and root placeholder cleanup (`AUD-13`–`AUD-22`).

---

## 6. Outstanding Questions for Stakeholder Decision

In addition to `CLQ-001` through `CLQ-015` in [requirements.md](./requirements.md#L232-L252), this audit surfaces the following decision points needed before finalizing Phase 1 and beginning Phase 2:

1. **Email Enumeration vs. UX (`AUD-01`):** On registration (`FR-AUTH-001`), should duplicate emails return an explicit *"Email already registered"* field error for usability, or an anti-enumeration generic response?
2. **Co-Host Ban Authority (`AUD-03`):** Should `ROLE-04` Room Co-Hosts have **kick-only** permissions, or both **kick and room-ban** permissions?
3. **Private Room Moderation (`AUD-08`):** Should `ROLE-05`/`ROLE-06` be authorized to force-close **any** room (including Private/Friends-Only) when a verified abuse report is submitted?
4. **Data Export in MVP (`AUD-10`):** Is self-service personal data export (JSON/CSV) required in MVP (`NFR-PRIV-004`), or deferred post-MVP?
5. **Assumed Supporting Features (`AUD-17`):** Do you approve including `MOD-09` (In-App Notification Center), `FR-PROF-006` (Listening History), `FR-DISC-006` (Recommendations), and `FR-PLAY-006` (Persistent Mini-Player) in MVP scope?
6. **Permission to Apply Revisions & Clean Root Placeholders (`AUD-22`):** Do you authorize updating the five `docs/requirements/*.md` specifications to apply the audit corrections above and deleting the five 0-byte placeholder `.md` files in the root directory?

---

**Next Step:** Waiting for stakeholder answers on `CLQ-001`–`CLQ-015` and the audit questions above, and explicit approval before modifying Phase 1 documents or proceeding to Phase 2.
