# Goldrift Security Specification

## Data Invariants
1. **Strict Ownership (`users/{userId}`)**: A player can only read, create, or update their own account document where `request.auth.uid == userId` and `email_verified == true`. No player can list other accounts.
2. **Immutable Ownership & Timestamps**: `userId` and `createdAt` can never be changed on update. `createdAt` and `updatedAt` must match `request.time`.
3. **Append-Only Ledger (`users/{userId}/transactions/{txId}`)**: Transactions require the parent `/users/{userId}` document to exist, strictly match the authenticated owner, and cannot be updated or deleted from client SDKs.
4. **Split Public Leaderboard (`leaderboard/{userId}`)**: Contains zero PII (only display username and aggregate stats). Only authenticated verified players can query it, and each player can only write their own entry (`request.auth.uid == userId`).
5. **Bounded Types & No Shadow Fields**: Every write uses `hasAll()` + `hasOnly()`, `size()` limits on strings, numeric bounds on balance/counts, and `affectedKeys().hasOnly()` on updates.

## Dirty Dozen Adversarial Payloads
1. Unauthenticated read of `/users/alice`. -> `PERMISSION_DENIED`
2. Authenticated user Bob attempting `get` on `/users/alice`. -> `PERMISSION_DENIED`
3. Unverified email user creating `/users/bob`. -> `PERMISSION_DENIED`
4. User spoofing `userId: "alice"` inside `/users/bob`. -> `PERMISSION_DENIED`
5. Shadow field injection (`isAdmin: true` or `role: "admin"`) on `/users/bob`. -> `PERMISSION_DENIED`
6. Negative balance write (`balance: -50`) on `/users/bob`. -> `PERMISSION_DENIED`
7. Oversized username (`"A".repeat(100)`) or invalid characters in `username`. -> `PERMISSION_DENIED`
8. Spoofed client timestamp (`createdAt: 2020-01-01`). -> `PERMISSION_DENIED`
9. Updating immutable `createdAt` or `userId` on `/users/bob`. -> `PERMISSION_DENIED`
10. Updating or deleting a transaction in `/users/bob/transactions/tx1`. -> `PERMISSION_DENIED`
11. Bob overwriting Alice's `/leaderboard/alice` entry. -> `PERMISSION_DENIED`
12. Creating a transaction with invalid `type: "hack"` or oversized `label`. -> `PERMISSION_DENIED`
