# GHOSTGRID Security Specification

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document in `users`, `decoySessions`, `securityEvents`, `threatReports`, `simulationSettings`, and `notifications` belongs strictly to one `ownerUid` (or `uid`) matching `request.auth.uid`. Cross-user reads, lists, updates, and deletes are rejected.
2. **No Privilege Escalation**: Clients may only create `users/{uid}` with `role: 'analyst'`, and `role` is immutable after creation.
3. **Referential Integrity**: Every `securityEvent` and `threatReport` must reference a `sessionId` whose `decoySessions/{sessionId}` document exists (checked with `getAfter()` for atomic batch creation and `get()` for reports) and is owned by `request.auth.uid`.
4. **Immutable Core Fields**: `ownerUid`, `uid`, `sessionId`, `eventId`, `reportId`, `notificationId`, `createdAt`, `startedAt`, and `generatedAt` cannot be modified after creation.
5. **Temporal Integrity**: `createdAt`, `lastLoginAt`, `startedAt`, `lastActivityAt`, `timestamp`, `generatedAt`, and `updatedAt` must equal `request.time`.
6. **Terminal State Locking**: Once a `decoySession` reaches `status: 'Completed'`, updates to that session are denied (owner may delete/archive or launch a new session).
7. **Deterministic Score Bounds**: `threatScore` and `scoreDelta` are numeric values constrained strictly to `0 <= value <= 100`.
8. **Zero Shell Execution & Key Safety**: Terminal input is evaluated strictly against an in-memory allowlist. Gemini API calls execute exclusively on the Express backend with verified Firebase ID tokens.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Identity Spoofing on Session Create**: `{ sessionId: "s1", ownerUid: "other-user", ... }` -> Denied (`ownerUid != request.auth.uid`).
2. **Self-Assigned Admin Role**: `{ uid: "me", role: "admin", ... }` -> Denied (`role != 'analyst'`).
3. **Shadow Ghost Field Injection**: `{ ...validSession, isVerified: true }` -> Denied (`hasOnly` rejects extra keys).
4. **Cross-User PII Read**: Authenticated user A reads `/users/userB` -> Denied (`uid != request.auth.uid`).
5. **Blanket List Query Scraping**: `collection('securityEvents').get()` without `where('ownerUid', '==', uid)` -> Denied (`resource.data.ownerUid == request.auth.uid`).
6. **Orphan Security Event**: Event pointing to nonexistent `sessionId: "ghost"` -> Denied (`getAfter` ownership check fails).
7. **Client-Spoofed Timestamp**: `{ ...validEvent, timestamp: "2020-01-01T00:00:00Z" }` -> Denied (`timestamp != request.time`).
8. **Oversized ID Poisoning**: Document ID of 200 characters or containing spaces/symbols -> Denied (`isValidId`).
9. **Threat Score Overflow**: `{ ...validSession, threatScore: 9999 }` -> Denied (`threatScore <= 100`).
10. **Mutation of Completed Session**: Updating `threatScore` when `existing().status == 'Completed'` -> Denied (terminal state lock).
11. **Unbounded Array Injection**: `detectionRuleIds` with 50 entries -> Denied (`size() <= 10`).
12. **Role Mutation on User Update**: Updating `/users/me` with `affectedKeys: ['role']` -> Denied (`affectedKeys().hasOnly(['displayName', 'photoURL', 'lastLoginAt'])`).
