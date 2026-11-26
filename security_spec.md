# Security Specification — MCMV Lead Agent (Pitágoras Vendas)

## 1. Data Invariants
1. **Public Lead Write-Only Isolation**: Public visitors (without Google sign-in) can `create` a validated `/leads/{leadId}` document with `ownerId == 'public_web'`, `consentAccepted == true`, `status == 'novo'`, and `assignedBrokerId == ''`. Public visitors can NEVER `get`, `list`, `update`, or `delete` any lead document.
2. **Verified Broker & Admin Read Access**: Reading the lead queue (`/leads`) and accessing `/leads/{leadId}/messages` requires Google-authenticated verified identity (`request.auth.token.email_verified == true`), enforced both on the Express server (`/api/broker/verify` via `firebase-admin/auth` `verifyIdToken`) and in `firestore.rules`.
3. **Atomic Single-Broker Claim Lock**: A lead can only be claimed while `existing().status == 'novo'` and `existing().assignedBrokerId == ''`. Concurrent clicks are serialized via Firestore `runTransaction` and enforced by `firestore.rules`.
4. **5-Minute SLA Requeue Guard**: A claimed lead (`status == 'em_atendimento'`, `brokerResponded == false`) can only be returned to the `'novo'` queue after `request.time >= existing().claimedAt + duration.value(5, 'm')`.
5. **No Self-Assigned Roles**: Regular users creating `/users/{userId}` can only set `role == 'buyer'`; only an admin can create `/brokers/{brokerId}` or elevate roles.
6. **Immutable Provenance & Temporal Integrity**: `ownerId` and `createdAt` are immutable; `createdAt` and `updatedAt` must equal `request.time`.
7. **Terminal State Locking**: Leads in `aprovado` or `arquivado` status cannot be modified by non-admins.

## 2. The "Dirty Dozen" Payloads (Adversarial Test Matrix)
1. **Public Visitor Attempts Lead Read (`get`)**: Unauthenticated visitor attempts `get` on `/leads/lead_1` -> `PERMISSION_DENIED`.
2. **Public Visitor Attempts Queue Scraping (`list`)**: Unauthenticated visitor attempts `list` on `/leads` -> `PERMISSION_DENIED`.
3. **Unverified Email Admin Spoof**: User with `email: 'waldecisantose@gmail.com'` and `email_verified: false` attempts `list` on `/leads` -> `PERMISSION_DENIED`.
4. **Self-Assigned Admin Role**: Buyer attempts `create` on `/users/buyer_1` with `role: 'admin'` -> `PERMISSION_DENIED`.
5. **Shadow Field Injection on Public Lead**: Visitor creates `/leads/lead_shadow_2` with valid fields plus ghost field `isVipApproved: true` -> `PERMISSION_DENIED`.
6. **Missing Pitágoras Vendas Consent**: Visitor creates `/leads/lead_noconsent` with `consentAccepted: false` -> `PERMISSION_DENIED`.
7. **Pre-Assigned Broker Forgery**: Visitor creates `/leads/lead_forged` with `status: 'em_atendimento'` or non-empty `assignedBrokerId` -> `PERMISSION_DENIED`.
8. **Path ID Poisoning**: Visitor attempts `create` on `/leads/bad$id!poison` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Visitor creates `/leads/lead_ts_4` with `createdAt` set to a past timestamp instead of `request.time` -> `PERMISSION_DENIED`.
10. **Second Broker Overwrites Claimed Lead**: Broker B attempts `update` on `/leads/lead_claimed` where `assignedBrokerId == 'broker_a'` -> `PERMISSION_DENIED`.
11. **Premature 5-Minute SLA Steal**: Broker B attempts to requeue `/leads/lead_claimed` before 5 minutes have elapsed since `claimedAt` -> `PERMISSION_DENIED`.
12. **Cross-Tenant Buyer Read**: Signed-in non-broker Buyer A attempts `get` on `/leads/lead_b` -> `PERMISSION_DENIED`.
