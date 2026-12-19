# Blanket Run Security Specification

## 1. Core Data Invariants
1. Inventory quantities (`warehouseQuantity`, `reservedQuantity`, `inTransitQuantity`, `distributedQuantity`, `lostQuantity`) must always be non-negative integers.
2. `reservedQuantity` must never exceed `warehouseQuantity`.
3. Inventory transactions (`inventory_transactions/{operationKey}`) are append-only and keyed by deterministic unique operation keys to prevent duplicate stock updates.
4. Public signup roles are restricted to `donor`, `volunteer`, and `shelter`; `ngo_admin` is restricted strictly to the verified bootstrapped admin account.
5. Exact pickup addresses and phone numbers are isolated on `donations` / `shelter_requests` and kept blank on `AVAILABLE` `volunteer_tasks` until claimed or assigned.
6. Users may only read their own `users/{userId}`, `notifications`, `donations`, `shelter_requests`, and `distributions` (admins have global operational access).

## 2. Adversarial Scenarios Covered
- Unverified email claiming admin access: rejected via `request.auth.token.email_verified == true`.
- Donor self-promoting `role` to `ngo_admin` during registration or update: rejected via role allowlist and immutability checks.
- Shadow fields injected into any document write: rejected via `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.
- Oversized ID or text poisoning: rejected via `isValidId()` and `isBoundedStr()`.
- Duplicate warehouse handover or receipt confirmation: blocked atomically inside Firestore transactions using deterministic `operationKey` ledger docs.
- Negative or over-reserved inventory updates: blocked both in transaction logic and `isValidInventory()`.
- Concurrent volunteer task claims: serialized by Firestore transaction reading `status == 'AVAILABLE'`.
- Client-forged timestamps: blocked via `createdAt == request.time` and `updatedAt == request.time`.
- Reading another donor's donation or shelter's request: blocked by `allow get/list` ownership expressions.
- Deleting audit logs or inventory transactions: blocked via `allow update, delete: if false`.
- Unassigned volunteer reading exact donor address: blocked via `donations` rule + blank address fields while task is `AVAILABLE`.
- Updating `assignedVolunteerId` on an already claimed task: blocked by `!(existing().status in ['COMPLETED', 'CANCELLED', 'FAILED'])` and ownership checks.
