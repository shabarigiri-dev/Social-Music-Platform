# User Roles & Access Control Specification

**Document ID:** `REQ-DOC-ROLES-001`  
**Phase:** Phase 1 — Requirement Analysis  
**Status:** Approved (Baseline v1.0 — Audit Corrections & Defaults Applied)  
**Related Documents:**
- [requirements.md](./requirements.md)
- [application-modules.md](./application-modules.md)
- [functional-requirements.md](./functional-requirements.md)
- [non-functional-requirements.md](./non-functional-requirements.md)

---

## 1. Overview

This document defines all human and contextual user roles for the **Social Music and Watch-Together** web application, including their responsibilities, scope, permission boundaries, role transitions, and areas requiring stakeholder clarification.

To satisfy project documentation standards, each role is tagged as:
- **Confirmed:** Directly derived from the project concept and core user stories.
- **Assumption:** Inferred operational, safety, or convenience role required for a production multi-user social platform; requires stakeholder confirmation.

---

## 2. Role Catalog

### 2.1 `ROLE-01`: Guest (Unauthenticated Visitor)
- **Classification:** Assumption (`ASM-001`) — Clarification needed (`CLQ-001`)
- **Scope:** Global (Pre-authentication)
- **Description:** An unauthenticated visitor accessing the public web application URL.
- **Confirmed / Assumed Capabilities:**
  - View the landing page, platform overview, legal notices (`FR-AUTH-013`), and registration/login screens (`FR-AUTH-001`, `FR-AUTH-002`).
  - *(Approved Default — `CLQ-001`)* Core discovery, profiles, and rooms require authentication; Guests see only the landing page, legal notices, and registration/login flows (plus optional read-only public room titles if enabled).
- **Restrictions:**
  - Cannot create playlists, persist preferences, link external streaming accounts, create or participate in rooms, send chat messages, or follow/connect with users.
- **Role Transition:** Transitions to `ROLE-02` (Registered User) upon completing registration and authentication.

---

### 2.2 `ROLE-02`: Registered User (Listener)
- **Classification:** Confirmed
- **Scope:** Global (Authenticated Standard Account)
- **Description:** The primary end-user role representing any authenticated member of the platform.
- **Core Capabilities:**
  - Register, log in, log out, manage credentials, and link external legal media provider accounts (`MOD-01`, `MOD-04`).
  - Create, edit, and manage personal profile details, avatar, bio, and privacy/playback preferences (`MOD-02`).
  - Search and discover music and supported watch-together media across integrated catalogs (`MOD-03`).
  - Play music and supported media individually via legally supported external integrations (`MOD-04`).
  - Create, edit, reorder, delete, and share personal (and optionally collaborative) playlists (`MOD-05`).
  - Discover and join public or invite-only listening/watch-together rooms (`MOD-06`).
  - Participate in real-time room chat and reactions, subject to room and platform rules (`MOD-07`).
  - Connect with other users (follow/friend requests, direct room invitations, activity viewing, user blocking/reporting) (`MOD-08`).
  - Receive and manage in-app notifications (`MOD-09`, Assumed).
- **Restrictions:**
  - Cannot modify room playback state, room queue, or room settings in rooms hosted by others unless granted `ROLE-03` or `ROLE-04` permissions (or unless the room is explicitly configured for collaborative queueing).
  - Cannot access platform-wide moderation queues or administrative controls.

---

### 2.3 `ROLE-03`: Room Host
- **Classification:** Confirmed (Contextual Role)
- **Scope:** Room-Scoped (Per Listening / Watch-Together Room)
- **Description:** A `ROLE-02` Registered User who creates a listening or watch-together room (or receives transferred ownership of a room). Every active room has one primary Host.
- **Core Capabilities:**
  - Inherits all `ROLE-02` capabilities.
  - Configure room metadata and access controls: room title, description, media mode (music listening vs. watch-together), visibility (public, friends-only, private/invite-only), and capacity limits (`FR-ROOM-001`, `FR-ROOM-002`).
  - Control authoritative synchronized playback state: play, pause, seek, skip, replay, and load/switch media items (`FR-ROOM-005`, `FR-ROOM-006`).
  - Manage the room media queue (add, remove, reorder tracks/videos, toggle collaborative queueing) (`FR-ROOM-007`).
  - Manage room participants: invite users, admit/approve join requests (if gated), mute/unmute chat participants, kick, or ban disruptive users from the room (`FR-ROOM-009`, `FR-ROOM-010`).
  - *(Assumed)* Promote or demote participants to `ROLE-04` (Room Moderator / Co-Host) and transfer Host ownership before leaving (`FR-ROOM-011`, `CLQ-009`).
  - Close/end the room session (`FR-ROOM-012`).
- **Restrictions:**
  - Room Host privileges apply strictly to the specific room(s) owned by that user.
  - Cannot bypass external media provider licensing, regional availability, or participant subscription checks.

---

### 2.4 `ROLE-04`: Room Moderator / Co-Host
- **Classification:** Assumption (`ASM-002`) — Clarification needed (`CLQ-009`)
- **Scope:** Room-Scoped (Assigned by `ROLE-03`)
- **Description:** A `ROLE-02` participant temporarily elevated by a `ROLE-03` Room Host to assist with managing the media queue and moderating room chat/participants during live sessions.
- **Assumed Capabilities:**
  - Inherits all `ROLE-02` capabilities.
  - Manage room queue items (add/remove/reorder) if enabled by Host (`FR-ROOM-007`).
  - *(Optional per room setting)* Control playback (play/pause/skip) (`CLQ-009`).
  - Delete chat messages, mute/timeout participants in chat, and kick or room-ban disruptive non-Host participants (`FR-CHAT-007`, `FR-ROOM-010`); only the `ROLE-03` Room Host may unban users or demote Co-Hosts.
- **Restrictions:**
  - Cannot delete the room, change room ownership, or demote the `ROLE-03` Room Host.

---

### 2.5 `ROLE-05`: Platform Moderator (Trust & Safety)
- **Classification:** Assumption (`ASM-003`) — Clarification needed (`CLQ-014`)
- **Scope:** Global (Operational / Trust & Safety)
- **Description:** An authorized staff/moderation role responsible for reviewing user-submitted abuse reports, enforcing community guidelines, and mitigating harmful content or spam across rooms, profiles, playlists, and chat.
- **Assumed Capabilities:**
  - Access the moderation review queue and inspect reported users, chat logs, room metadata, and playlists (`FR-MODR-002`).
  - Issue warnings, temporarily suspend chat/room privileges, close policy-violating public rooms, or suspend user accounts (`FR-MODR-003`).
  - View audit trails of moderation actions (`FR-MODR-005`).
- **Restrictions:**
  - Cannot alter system-wide configuration, API keys, billing, or administrator accounts.
  - Cannot read private encrypted/non-reported communications outside scoped incident reports (`NFR-PRIV-003`).

---

### 2.6 `ROLE-06`: Platform Administrator
- **Classification:** Assumption (`ASM-004`) — Clarification needed (`CLQ-014`)
- **Scope:** Global (System Administration)
- **Description:** A privileged technical/operational role responsible for overall platform governance, integration configuration, role assignments, and compliance monitoring.
- **Assumed Capabilities:**
  - Manage feature flags, supported external media provider configurations, and rate-limit/room-capacity thresholds (`FR-MODR-004`).
  - Assign or revoke `ROLE-05` (Platform Moderator) and `ROLE-06` roles (`FR-MODR-004`).
  - Access system health, integration quota usage, and security/compliance audit logs (`NFR-MAINT-003`, `FR-MODR-005`).
  - Perform all `ROLE-05` moderation actions as an escalation path.
- **Restrictions:**
  - Must operate under least-privilege and mandatory multi-factor authentication (`NFR-SEC-004`).
  - Administrative actions must be immutably logged (`FR-MODR-005`, `NFR-SEC-008`).

---

## 3. Role Hierarchy & Contextual Inheritance

```text
Global Roles:
  ROLE-01 (Guest)
     └─[registers & verifies]─> ROLE-02 (Registered User)
                                   ├─[elevated by Admin]─> ROLE-05 (Platform Moderator)
                                   │                          └─[elevated]─> ROLE-06 (Platform Admin)
                                   └─[per-room context]──> ROLE-04 (Room Co-Host / Moderator)
                                                              └─[creates room / transferred]─> ROLE-03 (Room Host)
```

---

## 4. Role-Based Access Control (RBAC) Matrix

**Legend:** `A` = Allowed | `C` = Conditional (depends on room/privacy settings, ownership, or scoped incident report) | `N` = Not Allowed

| Capability / Module Action | `ROLE-01` Guest | `ROLE-02` Registered User | `ROLE-03` Room Host | `ROLE-04` Room Co-Host | `ROLE-05` Platform Mod | `ROLE-06` Platform Admin |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **MOD-01: Register / Login** | A | N (Redirect) | N (Redirect) | N (Redirect) | N (Redirect) | N (Redirect) |
| **MOD-01: Password Reset / Recovery & Legal Notices** | A | A | A | A | A | A |
| **MOD-01: Link External Media Account (OAuth)** | N | A | A | A | A | A |
| **MOD-02: Create / Edit Own Profile** | N | A | A | A | A | A |
| **MOD-02: View Public User Profiles** | N (`CLQ-001`) | A | A | A | A | A |
| **MOD-03: Search & Discover Music/Media** | N (`CLQ-001`) | A | A | A | A | A |
| **MOD-04: Solo Media Playback (Legal Integration)** | N | A | A | A | A | A |
| **MOD-05: Create / Edit / Delete Own Playlists** | N | A | A | A | A | A |
| **MOD-05: Edit Collaborative Playlists** | N | C | C | C | C | C |
| **MOD-06: Create Listening / Watch Room** | N | A | A | A | A | A |
| **MOD-06: Join Public Room** | N (`CLQ-001`) | A | A | A | A (Incl. Audit) | A (Incl. Audit) |
| **MOD-06: Join Private / Invite-Only Room** | N | C | A | C | C (Invite only) | C (Invite only) |
| **MOD-06: Control Room Playback (Play/Pause/Seek)** | N | N | A | C (`CLQ-009`) | C (If Host) | C (If Host) |
| **MOD-06: Manage Room Queue** | N | C | A | A | C (If Host/Collab) | C (If Host/Collab) |
| **MOD-06: Kick / Ban User from Room** | N | N | A | A (Non-Host) | C (If Host) | C (If Host) |
| **MOD-06: Unban User from Room** | N | N | A | N | C (If Host) | C (If Host) |
| **MOD-06: Close Room / Transfer Host** | N | N | A | N | C (Force Close Reported) | C (Force Close Reported) |
| **MOD-07: Send Real-Time Chat & Reactions** | N | C (If not muted) | A | A | C (If not muted) | C (If not muted) |
| **MOD-07: Delete Chat Message / Mute Participant** | N | C (Own msg) | A (Room) | A (Room) | A (Global) | A (Global) |
| **MOD-08: Follow / Friend / Invite / Block Users** | N | A | A | A | A | A |
| **MOD-09: Receive / Manage Notifications** | N | A | A | A | A | A |
| **MOD-10: Submit Abuse / Content Reports** | N | A | A | A | A | A |
| **MOD-10: Review Reports & Suspend Accounts** | N | N | N | N | A | A |
| **MOD-10: Manage Platform Settings & Staff Roles** | N | N | N | N | N | A |

---

## 5. Role-Related Clarifications (Resolved via Approved Defaults)

| Clarification ID | Question | Impacted Roles | Approved Resolution |
| :--- | :--- | :--- | :--- |
| `CLQ-001` | Can unauthenticated `ROLE-01` Guests browse public discovery pages, profiles, or view public rooms (read-only), or is the entire application behind login? | `ROLE-01`, `ROLE-02` | **Resolved (Default):** Guests only see landing/legal/login/registration pages; core features require login. |
| `CLQ-009` | Should `ROLE-03` Room Hosts be able to delegate co-host/moderator privileges (`ROLE-04`) and allow collaborative playback/queue control? | `ROLE-03`, `ROLE-04` | **Resolved (Default):** Support optional co-host role (`ROLE-04`) and host-configurable collaborative queue; playback remains Host-only by default. |
| `CLQ-014` | Is a separate administrative/moderation portal (`ROLE-05`, `ROLE-06`) included in MVP scope, or only user self-service reporting/blocking initially? | `ROLE-05`, `ROLE-06` | **Resolved (Default):** Include basic abuse reporting + admin/moderator review capability in MVP architecture. |
