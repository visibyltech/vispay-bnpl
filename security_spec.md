# VisPay Firestore Security Specification

## 1. Data Invariants
1. A merchant account cannot self-verify (`verificationStatus` starts as `pending`) or change its `commissionRate` (fixed at `0.025`).
2. User profiles cannot self-escalate `role` to `admin`.
3. API secret keys are never stored in plaintext inside Firestore — only SHA-256 `keyHash` and masked prefix metadata.
4. A transaction reaching `approved` MUST have `fundingConfirmed == false`; `fundingConfirmed == true` is only permitted when `status == 'funded'`.
5. Terminal transaction states (`declined`, `refunded`, `reversed`) cannot be mutated by non-admin callers.
6. `ledgerEntries` and `auditLogs` are strictly append-only (no client `update` or `delete`).
7. Every `create` timestamp must equal `request.time` and every `update` `updatedAt` must equal `request.time`.
8. Every `list` query strictly enforces `resource.data` ownership (`ownerUid` / `merchantOwnerUid` / `actorUid`) or `isAdmin()`.
9. Every `string` field enforces explicit `.size()` bounds and every document ID matches `^[a-zA-Z0-9_\-]+$`.
10. Admin operations require verified email matching `usitakatelvin@gmail.com` or an existing `/admins/{uid}` document.

## 2. Dirty Dozen Adversarial Payloads
1. **Self-Admin Escalation**: Creating `/users/u1` with `{ role: 'admin' }`. -> `PERMISSION_DENIED`
2. **Unverified Admin Email Spoof**: Calling admin read with `email: 'usitakatelvin@gmail.com', email_verified: false`. -> `PERMISSION_DENIED`
3. **Merchant Self-Verification**: Updating `/merchants/m1` with `{ verificationStatus: 'verified' }` as owner. -> `PERMISSION_DENIED`
4. **Commission Rate Tampering**: Creating `/merchants/m1` with `{ commissionRate: 0.001 }`. -> `PERMISSION_DENIED`
5. **Shadow Ghost Field Injection**: Updating `/merchants/m1` with `{ businessName: 'Acme', isBypassed: true }`. -> `PERMISSION_DENIED`
6. **ID Poisoning**: Creating `/merchants/<150-char string with spaces>` -> `PERMISSION_DENIED`
7. **Approved-as-Funded Shortcut**: Creating `/transactions/t1` with `{ status: 'approved', fundingConfirmed: true }`. -> `PERMISSION_DENIED`
8. **Terminal State Resurrection**: Updating `/transactions/t1` from `refunded` to `funded` as merchant. -> `PERMISSION_DENIED`
9. **Ledger Rewrite**: Updating or deleting `/ledgerEntries/l1`. -> `PERMISSION_DENIED`
10. **Cross-Merchant Transaction Read**: Merchant A listing `/transactions` without `merchantOwnerUid == auth.uid`. -> `PERMISSION_DENIED`
11. **Forged Timestamp**: Creating `/auditLogs/a1` with a client-supplied past timestamp. -> `PERMISSION_DENIED`
12. **Blanket PII Read**: Non-owner calling `get /users/otherUid`. -> `PERMISSION_DENIED`
