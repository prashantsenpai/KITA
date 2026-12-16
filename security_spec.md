# Security Specification — Kita Cloud Backup & Auth

## Data Invariants
1. A user profile at `/users/{userId}` can only be read, created, updated, or deleted by the verified Google user whose `request.auth.uid == userId` and `request.auth.token.email_verified == true`.
2. User PII (`email`) resides strictly inside `/users/{userId}` with no cross-user `list` or `get` access.
3. Every subcollection document (`/users/{userId}/backups/{backupId}`, `/users/{userId}/memories/{memoryId}`, `/users/{userId}/messages/{messageId}`) requires the parent `/users/{userId}` document to exist with `uid == request.auth.uid` (Master Gate), enforces `ownerId == request.auth.uid`, validates exact field sets (`hasAll`/`hasOnly`), types, lengths, and server timestamps (`request.time`).
4. Immutable ownership and creation fields (`uid`, `ownerId`, `createdAt`) cannot be modified after creation.

## Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated read on `/users/uid1/backups/main` -> denied (`request.auth == null`).
2. Unverified email write on `/users/uid1` (`email_verified: false`) -> denied.
3. Cross-user read on `/users/uid1` by `uid2` -> denied (`userId != request.auth.uid`).
4. Cross-user `list` on `/users/uid1/memories` by `uid2` -> denied.
5. Identity spoofing on `/users/uid1/backups/main` create with `ownerId: "uid2"` -> denied.
6. Shadow field injection (`{ ..., isAdmin: true }`) on `/users/uid1` or `/backups/main` -> denied by `hasOnly(...)`.
7. Oversized path ID (`1500`-char `{memoryId}`) -> denied by `isValidId()`.
8. Oversized string (`fact` length > 200 or `text` length > 2000) -> denied by `.size()` bounds.
9. Invalid enum (`sceneTheme: "cyberpunk"` or `role: "admin"`) -> denied by enum check.
10. Client-forged `createdAt` or `updatedAt` timestamp (`!= request.time`) -> denied.
11. Modifying immutable `ownerId` or `createdAt` during update -> denied.
12. Creating a backup/memory/message before parent `/users/{userId}` exists -> denied by Master Gate `exists()`.
