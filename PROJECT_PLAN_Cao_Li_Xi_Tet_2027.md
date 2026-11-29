# Cào Lì Xì Tết 2027 — MVP Project Plan

> **Purpose:** Single source of truth for product requirements, architecture, API, implementation roadmap, and Cursor coding workflow.
> **Token-efficiency principle:** Cursor should read only the section(s) relevant to the current task. Do not paste this entire document into every prompt.

---

## 1. Product Overview

**Product:** Cào Lì Xì Tết 2027  
**Type:** Lightweight web app for creating a room and letting participants scratch virtual lucky envelopes.

### Core flow
1. Host creates a room and configures prizes and envelope quantities.
2. App creates a shareable room link.
3. Participants open the link, enter a nickname, and claim one envelope.
4. Participant scratches the envelope to reveal the prize.
5. Host views room status, claimed envelopes, and results.

### Money handling
- Prize values may be displayed in VND.
- Any real cash prize is paid by the host outside the app.
- The app does **not** process payments, transfer money, hold funds, provide wallets, or guarantee prize fulfillment.

### MVP principles
- No participant accounts or login.
- No payment integration.
- No chat.
- No WebSocket/realtime requirement; use REST and refresh/poll only if needed.
- No admin platform for MVP.
- Build only what is required for the core flow.

---

## 2. Technology Stack

### Monorepo
- npm workspaces
- `apps/web`: React + Vite + TypeScript
- `apps/api`: NestJS + TypeScript
- MongoDB + Mongoose
- REST API
- SCSS/CSS for styling
- React Router for frontend routing

### Avoid in MVP
- Nx / Turborepo
- Redis
- Kafka
- Microservices
- Kubernetes
- WebSockets
- Redux unless state complexity proves it necessary
- UI framework unless there is a clear need
- Unnecessary dependencies or abstraction layers

### Proposed root structure
```text
tet-scratch-2027/
├── apps/
│   ├── web/
│   └── api/
├── docs/                  # Optional only if documentation is later split
├── .cursor/
│   └── rules/
│       └── project.mdc
├── .gitignore
├── package.json
└── README.md
```

---

## 3. Product Requirements

### 3.1 Host — Create room
Host can:
- Set room name.
- Set optional description.
- Set total number of envelopes.
- Add prizes (cash prize or message/non-cash result).
- Configure quantity for each prize.
- Optionally configure room expiration.
- Create room and receive:
  - Room code.
  - Shareable URL.
  - Host secret/token (shown once; do not lose it).

Validation:
- Room name is required.
- At least one prize is required.
- Prize quantities must be positive integers.
- Total prize quantities must equal total envelopes.
- Cash prizes must have a valid non-negative integer VND value.
- Do not allow invalid or inconsistent prize totals.
- Prize configuration is locked after the room starts or the first participant claims, whichever happens first.

### 3.2 Participant — Join room
Participant can:
- Open room from share link.
- See room name, description, envelope count/status, and allowed public information.
- Enter nickname.
- Claim exactly one available envelope.
- Receive participant token and envelope number.
- Scratch their envelope.
- View result after reveal.

Constraints:
- Joining is limited to one claim per participant token/browser session, not one claim per real person.
- Without account authentication, participants can potentially bypass this restriction by clearing browser storage or using another device.
- Do not expose prize allocation for unclaimed envelopes.
- Do not expose participant/host secrets.

### 3.3 Scratch and reveal
- Scratch interaction is visual only; prize assignment is already made by the backend.
- Backend assigns the prize before the participant scratches.
- Scratch completion triggers reveal request.
- Reveal endpoint returns the already assigned result.
- Reveal must be idempotent: repeated calls return the same result.
- Provide a reveal button/fallback for accessibility and devices where scratching is difficult.
- Scratch progress threshold is a frontend UX setting, initially around 55%; it does not determine prize selection.

### 3.4 Host dashboard
Host can:
- View total envelopes.
- View claimed and unclaimed counts.
- View participants and their claimed envelope numbers.
- View revealed results, subject to room settings.
- Close room to prevent new claims.
- Delete room and associated data.
- View basic totals for cash prizes/results.

Host actions must require host token.

### 3.5 Room status
Suggested statuses:
- `DRAFT`: room created/configurable; not open for claims.
- `ACTIVE`: participants may claim envelopes.
- `COMPLETED`: all envelopes claimed (or host marks complete).
- `CLOSED`: host closes the room; no new claims.
- `EXPIRED`: room expiry reached.

Keep status transitions simple and validate them on the backend.

---

## 4. Database Design (MongoDB / Mongoose)

Use four collections for MVP. Adjust only if implementation demonstrates a clear need.

### 4.1 `rooms`
Suggested fields:
- `roomCode`: unique, indexed.
- `name`
- `description`
- `hostTokenHash`: hash of host secret; never store plaintext.
- `status`: `DRAFT | ACTIVE | COMPLETED | CLOSED | EXPIRED`.
- `totalEnvelopes`
- `claimedEnvelopes`
- `settings`:
  - `allowPublicResults`
  - `allowParticipantList`
  - `maxParticipants` (optional; usually limited by envelope count)
- `startsAt` (optional)
- `expiresAt` (optional)
- `createdAt`
- `updatedAt`

### 4.2 `prizes`
Suggested fields:
- `roomId`
- `name`
- `description`
- `type`: `CASH | MESSAGE`
- `value`: integer VND; zero for message/non-cash type as appropriate
- `quantity`
- `createdAt`
- `updatedAt`

### 4.3 `envelopes`
Suggested fields:
- `roomId`
- `envelopeNumber`
- `prizeId` (private assignment; never include in public room response before claim/reveal)
- `status`: `AVAILABLE | CLAIMED`
- `participantId` (nullable)
- `claimedAt` (nullable)
- `createdAt`

Indexes:
- Unique `(roomId, envelopeNumber)`.
- Index `(roomId, status)` for available-envelope lookup.

### 4.4 `participants`
Suggested fields:
- `roomId`
- `nickname`
- `participantTokenHash`: hash of participant secret.
- `envelopeId`: unique.
- `status`: `CLAIMED | REVEALED`.
- `joinedAt`
- `revealedAt` (nullable)

Indexes:
- Unique `(roomId, participantTokenHash)`.
- Unique `envelopeId`.
- `(roomId, joinedAt)` for dashboard queries.

### 4.5 Data integrity
- Use MongoDB transactions for claim operations if deployment supports replica sets (MongoDB Atlas does).
- Claim must atomically select/claim one available envelope and create participant record.
- Prevent two participants from claiming the same envelope.
- Update room claimed count consistently; consider deriving count from envelope/participant data if counter integrity becomes complex.
- Use secure random generation (CSPRNG) for tokens, room codes, and prize shuffle.
- Shuffle prize assignment using secure Fisher–Yates shuffle.
- Do not return prize IDs or prize details for unclaimed envelopes to public clients.

---

## 5. Backend API Specification

**Base URL:** `/api/v1`

All DTOs must validate and sanitize input. Use consistent error response format and appropriate HTTP status codes.

### 5.1 Rooms
| Method | Endpoint | Purpose | Auth |
|---|---|---|---|
| POST | `/rooms` | Create room and prize configuration | None; returns host token once |
| GET | `/rooms/:code` | Public room information | None |
| PATCH | `/rooms/:code` | Edit room settings/configuration before claims | Host |
| PATCH | `/rooms/:code/status` | Activate/close/reopen room, if allowed | Host |
| GET | `/rooms/:code/dashboard` | Host dashboard data | Host |
| DELETE | `/rooms/:code` | Delete room and associated records | Host |

### 5.2 Participants
| Method | Endpoint | Purpose | Auth |
|---|---|---|---|
| POST | `/rooms/:code/join` | Claim one envelope with nickname | None initially; returns participant token |
| GET | `/rooms/:code/me` | Get participant's envelope/status | Participant |
| POST | `/rooms/:code/reveal` | Reveal assigned prize | Participant |

### 5.3 Prizes (optional separate CRUD)
Use room configuration endpoints initially if simpler. If separate endpoints are implemented, host-only:
- `GET /rooms/:code/prizes`
- `POST /rooms/:code/prizes`
- `PATCH /rooms/:code/prizes/:prizeId`
- `DELETE /rooms/:code/prizes/:prizeId`

Prize edits must be prohibited after claims begin.

### 5.4 API behavior notes
- `POST /rooms`: validate quantities; create room, prizes, envelopes, and secure shuffled assignments; return room code, share URL, and host token exactly once.
- `GET /rooms/:code`: public fields only; never return host token, participant tokens, or hidden prize assignments.
- `POST /join`: atomically claim one available envelope; return participant token and envelope number; do not reveal prize.
- `GET /me`: authenticate participant token and return their own claim state.
- `POST /reveal`: authenticate participant token; return assigned prize; repeated requests return same prize.
- Host dashboard: verify host token before returning private room/participant/result data.
- Deletion: host-authorized; delete related records consistently.
- Rate-limit room creation, joining, and reveal requests as practical.
- Do not log secret tokens or sensitive reveal data.

### 5.5 Token handling
- Generate host and participant tokens using cryptographically secure random bytes.
- Store token hashes in MongoDB, not raw tokens.
- Return raw token only when issued.
- Client stores its token locally for the MVP (e.g., session/local storage); consider UX and device-sharing implications.
- Send tokens through an authorization header or a clearly defined custom header.
- Never include tokens in URLs.

---

## 6. Prize Allocation and Claim Safety

### Room creation
1. Validate prize list and quantities.
2. Generate all envelope records.
3. Expand prize quantities into an assignment list.
4. Securely shuffle assignments.
5. Assign prizes to envelopes.
6. Persist room, prizes, and envelopes.

### Claiming an envelope
1. Validate room exists, is `ACTIVE`, and is not expired/closed.
2. Validate nickname.
3. In a transaction, claim one `AVAILABLE` envelope.
4. Create participant record linked to envelope.
5. Update claim counter (or derive it).
6. Return envelope number and participant token, but not prize.

### Reveal
1. Validate participant token.
2. Find participant and assigned envelope.
3. Resolve prize from server-side records.
4. Mark participant revealed.
5. Return result.
6. Repeated reveal calls return identical result.

### Concurrency requirement
Write tests for concurrent claims. Example test: room has 10 envelopes; send 20 concurrent claim attempts. Exactly 10 should succeed, each gets a unique envelope, no envelope is double-claimed, and room counts remain consistent.

---

## 7. Frontend Routes and Screens

Routes:
- `/` — Landing page
- `/create` — Create room
- `/r/:roomCode` — Room/lobby and join flow
- `/r/:roomCode/scratch` — Scratch envelope
- `/r/:roomCode/result` — Result page
- `/r/:roomCode/host` — Host dashboard

### 7.1 Landing
- Explain the app in one short section.
- CTA: create room.
- CTA/input: join via room code or link.
- Mobile-first responsive design.
- Tết-inspired visual style; keep visual assets lightweight.

### 7.2 Create room
- Room name, optional description.
- Envelope count.
- Prize list editor: prize name/type/value/quantity.
- Live total validation.
- Submit to backend.
- Display room link and host credential once; provide copy actions.
- Do not lose host token without warning.

### 7.3 Room/lobby
- Show room information and available/claimed count.
- Enter nickname.
- Join/claim envelope.
- Show claimed envelope number.
- Preserve participant token locally so refresh can resume their own claim.

### 7.4 Scratch screen
- Show envelope number and scratch surface.
- Implement scratch with Canvas:
  - `destination-out` to erase overlay.
  - Pointer events for mouse, touch, stylus.
  - Responsive canvas and device pixel ratio.
  - Calculate erased/scratch progress.
  - Reveal at configured threshold.
  - Provide manual reveal button/fallback.
- Scratch component should be independent of API logic.
- On reveal, call backend; do not choose or modify the prize client-side.

### 7.5 Result
- Display prize name, message, and cash value if applicable.
- Clear, celebratory but lightweight animation.
- Show room name and envelope number.
- Provide share/return actions if useful.
- Avoid implying that app pays cash.

### 7.6 Host dashboard
- Room status and controls.
- Total/claimed/available envelopes.
- Participant list and results according to settings.
- Close room.
- Delete room with confirmation.
- Refresh data manually; realtime is out of scope.

---

## 8. UI/UX Guidelines

- Mobile-first; most participants will use a phone.
- Responsive layouts.
- Vietnamese language first.
- Keep components focused and reusable.
- Use SCSS/CSS; do not add a UI framework by default.
- Tết theme: festive but not cluttered; prioritize readable text and usable scratch surface.
- Include loading, empty, error, and success states.
- Prevent duplicate form submission.
- Confirm destructive host actions.
- Make scratching usable with touch and mouse.
- Ensure result reveal is accessible via button.

---

## 9. Security, Abuse, and MVP Limitations

- Validate every API request on backend.
- Authorization for host and participant operations.
- Token hashes stored server-side.
- CSPRNG for tokens, room codes, and shuffle.
- Atomic claim operations and concurrency tests.
- Rate limiting for create/join/reveal.
- No prize assignment exposed before reveal.
- Do not trust frontend scratch completion for security.
- Avoid leaking secrets in logs or errors.
- Limit nickname length and sanitize display output.
- Room expiry and cleanup strategy.
- No account-based identity; one-claim enforcement is only token/browser-level.
- Host is responsible for paying any real-world prize outside this app.
- This MVP is not a payment, gambling compliance, or prize-fulfillment system. Review applicable local laws and platform rules before public launch.

---

## 10. Implementation Roadmap

**Important:** Implement one task at a time. Do not ask Cursor to build the entire app in one prompt.

### Phase 0 — Repository foundation
- [x] **0.1** Initialize npm-workspaces monorepo.
  - Root `package.json`, workspaces, scripts.
  - `apps/web` and `apps/api` directories.
  - `.gitignore`, concise README.
  - No React/Nest app generation yet.
- [x] **0.2** Setup frontend React + Vite + TypeScript + Router + SCSS.
  - Minimal starter only.
  - No feature screens.
- [x] **0.3** Setup backend NestJS app.
  - Basic app bootstrap.
  - No business logic.
- [x] **0.4** Configure environment variables and health endpoint.
  - API: MongoDB URI, port, frontend origin.
  - Web: API base URL.
  - `.env.example`; never commit real secrets.

### Phase 1 — Backend core
- [x] **1.1** MongoDB connection, Mongoose schemas, indexes.
- [x] **1.2** Create room endpoint and DTO validation.
- [x] **1.3** Prize assignment generation and secure shuffle; unit tests.
- [x] **1.4** Public get-room endpoint and response DTO (no hidden prize data).
- [x] **1.5** Atomic join/claim endpoint; transaction and concurrency tests.
- [x] **1.6** Participant `/me` and reveal endpoint; idempotent reveal tests.
- [x] **1.7** Host authorization and dashboard endpoint.
- [x] **1.8** Host room status and delete operations.
- [x] **1.9** Rate limiting and basic security hardening.

### Phase 2 — Frontend gameplay
- [x] **2.1** Router, shared layout, responsive theme and global styles.
- [x] **2.2** Landing page.
- [x] **2.3** Create-room form with client validation.
- [x] **2.4** Integrate create-room API; show/copy link and host token.
- [x] **2.5** Room page, nickname and join flow.
- [x] **2.6** Scratch Canvas component in isolation (demo/test without API).
- [x] **2.7** Integrate scratch/reveal API.
- [x] **2.8** Result page and error/loading states.

### Phase 3 — Host and release features
- [x] **3.1** Host dashboard and participant/results view.
- [ ] **3.2** Share URL and QR code (QR dependency only if needed).
- [ ] **3.3** Expiration handling and completed-room states.
- [x] **3.4** Host close/reopen and delete confirmation UI.

### Phase 4 — QA and hardening
- [x] **4.1** Backend unit/integration tests.
- [x] **4.2** Concurrent claims test: 20 attempts for 10 envelopes; exactly 10 successes.
- [x] **4.3** Verify no prize leakage in public endpoints.
- [x] **4.4** Verify host and participant authorization.
- [x] **4.5** Verify reveal idempotency.
- [ ] **4.6** Responsive checks (mobile, tablet, desktop).
- [ ] **4.7** Error/loading/empty states.
- [x] **4.8** Manual end-to-end test: create → share → join → scratch → reveal → host dashboard.
- [ ] **4.9** Review rate limits, secrets, logging, and room expiration.

### Phase 5 — Deployment
- [ ] **5.1** Production environment configuration.
- [ ] **5.2** Deploy frontend (e.g. Vercel or equivalent).
- [ ] **5.3** Deploy API (e.g. Render or equivalent).
- [ ] **5.4** MongoDB Atlas configuration.
- [ ] **5.5** Configure CORS, environment variables, and frontend API URL.
- [ ] **5.6** Smoke test production.
- [x] **5.7** Write concise deploy/run instructions.

---

## 11. Suggested Sprint Plan

### Sprint 1 — Foundation + backend core
Tasks: 0.1–0.4, 1.1–1.5  
**Goal:** Room creation and safe envelope claiming work through API.

### Sprint 2 — Gameplay
Tasks: 1.6–1.9, 2.1–2.8  
**Goal:** A participant can join, scratch, and reveal a fixed server-assigned result.

### Sprint 3 — Host + launch
Tasks: 3.1–3.4, Phase 4 QA, Phase 5 deployment  
**Goal:** Host can manage the room and the app is ready for a small real-world trial.

---

## 12. Cursor Token-Efficiency Workflow

### Rules
1. Give Cursor **one task per prompt**.
2. Use a new chat for a new task or phase when the old context is no longer useful.
3. Ask Plan mode to reason before implementation only for complex tasks (transactions, concurrency, architecture, difficult bugs).
4. For straightforward setup/CRUD/CSS, use a fast/low-cost model when available.
5. Do not paste this whole file into prompts; tell Cursor to read only the named section/task.
6. Avoid unrelated refactoring.
7. Do not ask Cursor to explain every file or print full source code.
8. Keep responses limited to summary, files changed, verification, blockers.
9. Run focused tests/typecheck/build for each task.
10. Review diffs and commit after each completed task.
11. If a task fails repeatedly, stop looping; inspect the error/root cause before retrying.
12. Do not add dependencies without a concrete requirement.
13. Use repository docs as the source of truth instead of repeating specs in prompts.
14. Do not let Cursor start future roadmap tasks automatically.

### Recommended model selection
- Fast/low-cost model: boilerplate, workspace setup, DTOs, straightforward CRUD, styles, forms.
- Strong reasoning model: security, transactions, concurrency, allocation correctness, architecture, complex debugging.
- Use Plan mode for complex tasks; Agent mode for implementing one agreed task.

### Canonical document strategy
This file is the product/architecture source of truth.
When prompting Cursor, specify:
- Task ID.
- Exact section(s) to consult.
- Requirements for this task only.
- Files/areas that should be changed (if known).
- Verification command.
- Short output format.

---

## 13. Cursor Project Rules

Suggested `.cursor/rules/project.mdc`:

```md
---
description: Project rules for Tet Scratch MVP
alwaysApply: true
---

# Project
- Monorepo: apps/web (React Vite TS), apps/api (NestJS).
- MongoDB with Mongoose.
- REST API; no account login. Host/player secret tokens.
- MVP only. Do not implement features outside the current task.

# Coding
- TypeScript strict. Avoid any.
- Follow existing folder patterns and reuse code.
- Keep functions/components small and focused.
- No unnecessary dependencies.
- Do not refactor unrelated files.
- Do not generate docs unless requested or required by task.

# Workflow
- Inspect only files relevant to the task.
- Implement only the requested task.
- Run relevant tests/typecheck/build.
- Fix errors introduced by the task.
- Report changed files and verification briefly.
- Do not print full files or large outputs.
- Ask before architectural changes.

# Security
- Prize assignment is backend-only.
- Never expose unclaimed envelope prizes to clients.
- Host/player tokens must not be stored plaintext in database.
- Validate DTO input.
- Claim operations must be atomic.
```

---

## 14. Cursor Prompt Template

Use this template and replace placeholders:

```text
Task: [TASK ID — TASK NAME]

Read only the relevant section(s) in the project plan (PROJECT_PLAN.md) and inspect files related to this task.

Implement only:
[Specific task requirements]

Constraints:
- Follow existing project architecture and rules.
- Keep changes limited to this task.
- No unrelated refactoring.
- No future roadmap tasks.
- No new dependencies unless necessary; explain before adding one.
- Do not print full source files.

Verification:
- Run the relevant test, typecheck, or build command.
- Fix errors introduced by this task.

Return only:
- Summary (brief)
- Changed files
- Verification results
- Blockers (if any)
```

---

## 15. First Cursor Prompt — Task 0.1

```text
Task: 0.1 — Initialize npm workspaces monorepo.

Read PROJECT_PLAN.md section 2 and task 0.1 in section 10.
Inspect the current repository before making changes.

Requirements:
- Create apps/web and apps/api directories.
- Configure npm workspaces in the root package.json.
- Add minimal root scripts only where useful.
- Add a basic .gitignore.
- Add a concise README with workspace structure and setup notes.

Do not create React or NestJS apps yet.
Do not add extra tooling or dependencies.
Do not implement features.
Do not start task 0.2 or 0.3.

Verify workspace configuration and report briefly:
- Changed files
- Commands/checks run
- Result
- Blockers
```

---

## 16. Task Prompt Examples

### Task 0.2 — Frontend scaffold
```text
Task: 0.2 — Setup frontend scaffold.

Read PROJECT_PLAN.md section 2 and task 0.2 in section 10.
Implement only the React + Vite + TypeScript frontend in apps/web.
Add React Router and SCSS if needed for the planned stack.
Keep the app as a minimal starter; no product pages/features yet.
Do not modify backend or unrelated root configuration.

Run frontend build/typecheck and report changed files and results briefly.
```

### Task 1.3 — Prize allocation
```text
Task: 1.3 — Secure prize assignment and shuffle.

Read PROJECT_PLAN.md sections 4, 6, and task 1.3 in section 10.
Inspect existing backend implementation first.

Implement only secure envelope prize assignment:
- Expand prize quantities into assignment list.
- Use cryptographically secure randomness for Fisher–Yates shuffle.
- Assign shuffled prizes to envelope records.
- Add focused unit tests for quantity integrity and assignment distribution structure.
- Do not expose allocation through public API.
- Do not implement room/join/reveal endpoints in this task.

Run relevant tests and report changed files/results briefly.
```

### Task 1.5 — Atomic claim
```text
Task: 1.5 — Atomic join/claim envelope.

Read PROJECT_PLAN.md sections 4, 5.2, 6 and task 1.5 in section 10.
Inspect existing models/services before coding.

Implement only join/claim:
- Validate room is active and not expired.
- Validate nickname.
- Atomically claim one available envelope and create participant.
- Prevent duplicate envelope claims under concurrent requests.
- Return envelope number and participant token; never return prize details.
- Hash participant token before storing.
- Add focused tests, including concurrent claim attempts if test environment supports it.

Do not implement scratch UI, reveal, dashboard, or future tasks.
Run relevant tests and report briefly.
```

### Task 1.6 — Reveal
```text
Task: 1.6 — Participant /me and reveal endpoint.

Read PROJECT_PLAN.md sections 4, 5.2, 6 and task 1.6 in section 10.
Inspect the claim implementation.

Implement only:
- Participant-token authentication.
- GET participant's own claim status.
- POST reveal that returns the server-assigned prize.
- Idempotent reveal (same participant receives same result on repeated calls).
- Store participant token hash, not plaintext.
- Focused tests for authentication and idempotency.

Do not change prize allocation or claim logic unless necessary; explain any required changes.
Do not implement frontend.
Run relevant tests and report briefly.
```

---

## 17. Git Checkpoint Strategy

Commit after each task, using concise messages:
- `chore: initialize npm workspaces`
- `chore(web): setup vite react typescript`
- `chore(api): setup nestjs`
- `feat(api): add room and prize schemas`
- `feat(api): create room endpoint`
- `feat(api): generate shuffled envelopes`
- `feat(api): claim envelope atomically`
- `feat(api): reveal assigned prize`
- `feat(web): create room flow`
- `feat(web): scratch envelope`
- `feat(web): reveal result`
- `feat(web): host dashboard`
- `test: add claim concurrency tests`
- `chore: prepare deployment`

Keep commits small and review the diff before committing.

---

## 18. Definition of MVP Done

MVP is considered ready for a small trial when:
- [x] Host can create a room with valid prize quantities.
- [x] Room has a working share URL.
- [x] Participant can join with nickname and claim exactly one envelope per stored token.
- [x] Backend assigns prizes securely before scratch.
- [x] Public APIs do not leak unclaimed prize assignments.
- [x] Participant can scratch and reveal.
- [x] Reveal is idempotent.
- [x] Host can view dashboard and close room.
- [x] Host can delete room and associated records.
- [x] Concurrent claims cannot claim the same envelope.
- [x] Mobile layout is usable.
- [x] Basic abuse/security protections are implemented.
- [ ] Production environment is configured and smoke-tested.
- [x] No app payment or wallet functionality exists.

---

## 19. Important Instruction for Cursor

**Do not implement the project in one shot.**

At the beginning of each task:
1. Read only the task and referenced specification sections.
2. Inspect the relevant existing code.
3. Implement the task, and nothing beyond it.
4. Run focused checks.
5. Report succinctly.
6. Wait for the next task.

The user/developer will decide when to move to the next task.
