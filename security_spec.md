# PocketSafe Security Specification

## 1. Data Invariants
1. **Strict Owner Isolation (PII & Private Files)**: Every document lives under `/users/{userId}/...`. Only an authenticated user with `request.auth.uid == userId` and `request.auth.token.email_verified == true` may read, list, create, update, or delete any document under their path.
2. **Identity Integrity**: Every document stores `ownerId`, which must equal `request.auth.uid` on create and remain strictly immutable on update.
3. **Path Variable Hardening**: Every single-document ID (`userId`, `folderId`, `itemId`, `chunkId`) matches `^[a-zA-Z0-9_\-]+$` and has length `<= 128`.
4. **Master Gate & Orphan Prevention**: A `VaultChunk` can only exist when its parent `/users/{userId}/vaultItems/{itemId}` exists (via `getAfter` on create, `get` on read/delete) and belongs to `request.auth.uid`.
5. **Temporal Integrity**: `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on create and update.
6. **Strict Bounds & Anti-Shadow Fields**: Every string checks `.size()`; every numeric field checks valid ranges (`sizeBytes <= 15728640`, `chunkCount <= 45`, `data.size() <= 700000`); `create` checks both `hasAll` and `hasOnly`; `update` uses action-based `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Cross-User Read**: User B reads `/users/userA/vaultItems/item1`.
2. **Cross-User Chunk Scrape**: User B lists `/users/userA/vaultItems/item1/chunks`.
3. **Spoofed Owner on Create**: User A creates `/users/userA/vaultItems/item1` with `ownerId: "userB"`.
4. **Unverified Email Access**: Signed-in user with `email_verified: false` reads `/users/userA/private/profile`.
5. **Shadow Field Injection**: User A creates a `VaultItem` with extra field `isAdmin: true`.
6. **ID Poisoning**: User A creates a folder with ID containing invalid chars or > 128 bytes.
7. **Timestamp Forgery**: User A creates a `VaultItem` with client-backdated `createdAt`.
8. **Immutable Field Mutation**: User A updates `VaultItem.sizeBytes` or `VaultItem.ownerId`.
9. **Oversized File Chunk**: User A writes a `VaultChunk` with `data` exceeding `700000` bytes.
10. **Invalid Category Enum**: User A creates a `VaultItem` with `category: "executables"`.
11. **Orphaned Chunk Create**: User A creates a chunk under a non-existent `vaultItems/ghost` parent.
12. **PII Leak**: User B attempts `get` on `/users/userA/private/profile` or `/users/userA/private/security`.
