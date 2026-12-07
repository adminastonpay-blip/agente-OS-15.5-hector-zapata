# ASTON — Customer Pilot Onboarding (One-Page Draft)

**Status:** Internal draft — do not use with a customer until legal, security and pilot gates are approved.

## 1. Before provisioning
- [ ] Executed pilot agreement, SOW, NDA (if needed) and DPA (if required).
- [ ] Named customer sponsor, technical owner, security contact and ASTON service owner.
- [ ] Approved use case, success criteria, duration, support hours and escalation path.
- [ ] Approved data classification, permitted data, retention, region and subprocessors.
- [ ] Tenant ID and environment approved; no production integration without separate written approval.
- [ ] Customer and ASTON access roles documented with least privilege.

## 2. Identity and cryptographic keys
- [ ] Agree key ownership, purpose, algorithm, key ID, validity, rotation and revocation policy.
- [ ] Generate Ed25519 key pairs using an approved, controlled environment and vetted cryptographic tooling.
- [ ] Private keys remain under the customer's custody or an explicitly contracted custody arrangement; never transmit private keys by email, chat or support ticket.
- [ ] Exchange public keys and trust anchors through an authenticated, integrity-protected channel; verify fingerprints out of band.
- [ ] Document recovery and revocation contacts. A lost private key cannot be reconstructed from its public key.

## 3. Provision and verify
- [ ] Provision tenant and individual identities; enforce MFA where available.
- [ ] Run anonymous-denial, role-boundary and cross-tenant negative tests.
- [ ] Deliver documented SDK/client configuration and public trust material only.
- [ ] Perform a non-production test receipt: issue, export, verify online and verify offline.
- [ ] Explain VALID / INVALID / INDETERMINATE outcomes; never interpret INDETERMINATE as VALID.
- [ ] Confirm audit events and evidence package integrity.

## 4. Operate the pilot
- [ ] Weekly review of agreed metrics, incidents, blocked actions, evidence completeness and user feedback.
- [ ] Changes through reviewed release process; no scope expansion without written approval.
- [ ] Customer updates distinguish confirmed facts, hypotheses and planned actions.
- [ ] Escalate security, tenant-isolation, key compromise or evidence-integrity events immediately.

## 5. Closeout
- [ ] Compare results with signed acceptance criteria.
- [ ] Deliver approved customer-scoped evidence bundle and limitations report.
- [ ] Revoke identities and credentials; rotate/revoke keys as required.
- [ ] Export or delete Customer Data according to DPA, contract and retention schedule.
- [ ] Record acceptance, unresolved risks, lessons and renewal/no-go decision.

**Important:** This checklist does not itself authorise a pilot, create a service commitment, or establish that any ASTON capability is deployed or verified.
