# ASTON OS 15.5 — Sovereign Assurance Layer Threat Model

**Status:** proposed threat model; controls below are design requirements unless explicitly verified in implementation  
**Scope:** proposed Kill Switch, Inter-Cloud Notary, Bitemporal Decision Ledger, and Autonomous Fail-Closed capabilities, integrated with Control Gate and SafetyInterlock  
**Out of scope:** proof that the current production Worker already implements these controls; certification or legal compliance claims.

## 1. Security objectives

1. Prevent protected actions without valid, current, scoped authority.
2. Make authorized stop commands effective at the enforcement boundary and provide evidence of their handling.
3. Authenticate cross-cloud participants and bind both parties to the same handshake transcript.
4. Preserve enough time-versioned context to reconstruct historical decisions.
5. Detect evidence alteration and make silent rewriting materially harder.
6. Contain critical integrity or authority failures by denying protected actions.
7. Preserve tenant isolation, confidentiality, availability where safe, and accountable recovery.

## 2. Assets

- Agent/workload identities, credentials, delegated authority, and revocation state.
- Control Gate policies, versions, decision context, and approvals.
- SafetyInterlock state, stop epochs, fencing tokens, and enforcement results.
- AUPC receipts, signing keys, public-key history, and trust roots.
- Ledger metadata, evidence objects, hash chains, checkpoints, and retention settings.
- Cross-cloud handshake transcripts, nonces, and participant assertions.
- Tenant data, resource identifiers, operational telemetry, and recovery approvals.

## 3. Trust boundaries and assumptions

- Agents, models, prompts, tools, and external providers are untrusted inputs.
- Control Gate is the policy decision point; SafetyInterlock is the enforcement point. A decision must not bypass enforcement.
- Cloud providers and external counterparties are separate trust domains. ASTON cannot assume their logs or key-management systems are independently trustworthy.
- Signing keys and recovery credentials are high-value assets requiring separate access controls and lifecycle management.
- AUPC verification depends on canonical serialization, trusted key distribution, key status, and the correctness of the evidence source.
- A receipt signed by ASTON proves a statement was signed by the corresponding key; it does not, without additional trusted evidence, prove that the described external event occurred.
- Current Health Check scope is D1 only; a successful D1 probe is not evidence that the complete SAL or all Cloudflare dependencies are healthy.

## 4. Threats and mitigations by capability

### 4.1 Deterministic Kill Switch

| Threat | Example / impact | Required mitigation | Residual limitation |
|---|---|---|---|
| Unauthorized stop command | Attacker disables legitimate operations | Strong identity, scoped roles, MFA/step-up, signed command, audit | Compromised authorized account remains a risk |
| Stop-command replay | Old command is replayed or applied to wrong scope | Unique command ID, nonce, expiry, monotonic stop epoch, tenant/resource binding | Requires durable replay state |
| Race with in-flight action | Action passes authorization just before stop | Serialized state transition, fencing/epoch check immediately before effect, concurrency tests | Cannot undo an external side effect already completed |
| Stale authorization reuse | Previously allowed action executes after stop | Short-lived scoped authorization and current epoch validation at enforcement | Depends on every protected path enforcing the check |
| Bypass of enforcement point | Agent invokes external API directly | Network/tool boundary controls, credential isolation, deny-by-default adapters, egress restrictions | ASTON cannot stop paths outside its control |
| False stop acknowledgement | Receipt says stopped when only command was received | Distinct command-received, state-committed, action-denied, and external-cancelled events | External cancellation may be unobservable |

### 4.2 Neutral Inter-Cloud Notary

| Threat | Example / impact | Required mitigation | Residual limitation |
|---|---|---|---|
| Participant impersonation | Attacker claims to be an agent in another cloud | Workload identity, proof of key possession, trusted issuer validation | Trust roots and provider identity systems can be compromised |
| Handshake tampering | Operation, audience, or resource changed in transit | Canonical transcript, signatures/MACs, channel protection, transcript hash in receipt | Endpoints may still lie about their own state |
| Replay / relay | Valid handshake reused for another session or resource | Nonce, expiry, audience, participant binding, unique interaction ID | Requires replay cache or durable nonce policy |
| Confused deputy | Agent uses ASTON authority for a different tenant or purpose | Explicit tenant, audience, purpose, resource, and action constraints | Policy mistakes remain possible |
| Downgrade / algorithm confusion | Parties negotiate weaker protocol or signature algorithms | Version pinning, explicit algorithm allowlist, downgrade rejection | Future algorithm transitions require governance |
| One-sided evidence | One provider disputes the other's record | Both parties sign/bind the same transcript hash and retain receipts | Does not force participation or resolve factual disputes |
| Cross-tenant leakage | Handshake reveals another tenant's metadata | Tenant-bound identifiers, data minimization, authorization and isolation tests | Metadata can still leak through timing or operational channels |

### 4.3 Bitemporal Decision Ledger

| Threat | Example / impact | Required mitigation | Residual limitation |
|---|---|---|---|
| Evidence deletion | Operator or attacker deletes decision records | Append-only event model, retention controls, independent checkpoints, protected backups | Privileged storage compromise may affect unanchored data |
| Evidence rewriting | Attacker changes a past policy or decision | Hash-linked records, signed periodic roots, external anchoring, immutable/versioned objects where available | Hash chains alone do not prevent full-chain rewrite |
| Backdating / timestamp manipulation | Historical decision appears to use a different policy | Separate valid-time and transaction-time fields, trusted time source, signed checkpoints | Time-source compromise or clock drift remains possible |
| Policy substitution | Current policy is shown instead of historical version | Immutable policy version IDs and content digests bound into receipt | Digest proves content identity, not policy correctness |
| Input reconstruction failure | Evidence lacks what model/agent saw | Input provenance references, model/tool/version metadata, minimized reproducible context | Full prompt/data retention may be unsafe or unlawful |
| Tenant evidence disclosure | Auditor accesses another tenant's evidence | Tenant-scoped references, authorization at every read, encryption and access audit | Misconfigured privileged access remains a risk |
| Signing-key compromise | Attacker forges receipts | Key isolation, rotation/revocation, key IDs, short validity, external key-status history | Receipts signed before compromise need trustworthy timestamp/anchor context |
| Hash collision / canonicalization ambiguity | Different payloads verify as same or signatures disagree | Approved modern hash/signature algorithms, strict canonical serialization, versioned schemas | Algorithm obsolescence requires migration planning |

### 4.4 Autonomous Fail-Closed

| Threat | Example / impact | Required mitigation | Residual limitation |
|---|---|---|---|
| Dependency outage | Policy, key, or ledger service unavailable | Deny protected actions when required verification cannot complete; bounded retries | Availability decreases by design |
| Integrity-check bypass | Tampered ledger or policy still allows actions | Verify digests/checkpoints and policy version before authorization | Detection depends on trusted anchors |
| Interlock state rollback | Attacker restores an older unlocked state | Monotonic epochs, durable state, external checkpoint/anti-rollback mechanism | Storage and coordinator compromise remain relevant |
| Recovery abuse | Attacker reactivates agents after lockout | MFA, role separation, dual approval for critical scopes, recovery receipt | Colluding approvers remain a risk |
| Denial-of-service via false alarms | Attacker repeatedly forces lockout | Authenticated signals, thresholding, scoped containment, rate limits, independent review | Fail-closed design can be abused to reduce availability |
| Global shutdown overreach | Local fault disables unrelated tenants | Tenant/resource-scoped lock state and blast-radius policy | Some shared control-plane failures may require broader suspension |
| Diagnostic evidence loss | Lockout prevents writing to the same compromised store | Independent protected evidence path and local bounded buffering | No single evidence path is guaranteed under total infrastructure compromise |

## 5. Cross-cutting threats

- **Prompt injection / malicious tool output:** treat all model and tool content as untrusted data; policy and enforcement must not be delegated to prompt instructions.
- **Privilege escalation:** least-privilege roles, explicit delegation scopes, separation of duties, and tests for unauthorized workers/operators.
- **Tenant confusion:** bind tenant identity into every authorization, receipt, ledger key, and storage path; reject missing or mismatched tenant context.
- **Secret exfiltration:** never include credentials, private keys, or sensitive payloads in receipts, traces, or public SDK examples.
- **Supply-chain compromise:** pin dependencies, review lockfile changes, scan artifacts, protect CI permissions, and verify release provenance.
- **Insider threat:** separate policy authors, operators, key custodians, and recovery approvers for high-impact scopes.
- **Audit evasion:** monitor gaps in sequence numbers, missing checkpoints, unexpected key changes, and unanchored ledger intervals.

## 6. Abuse cases and required tests

Before production use, provide automated tests for at least:

1. Unauthenticated, wrong-role, cross-tenant, expired, and revoked authority is denied.
2. A stop command racing with a protected action has a deterministic, documented ordering.
3. A stale authorization epoch cannot execute after stop commit.
4. Replayed stop commands and handshake nonces are rejected.
5. A modified receipt, policy digest, or evidence object fails verification.
6. A missing ledger/key/policy dependency blocks protected actions.
7. Recovery cannot occur without required MFA and independent approvals.
8. Ledger corrections append a superseding record and do not overwrite history.
9. Independent SDK validates valid receipts and rejects malformed, tampered, unknown-key, revoked-key, and unsupported-version receipts.
10. Tenant isolation holds across all receipt, ledger, handshake, and recovery operations.

## 7. Claims discipline

Do not claim “mathematical proof that no harm occurred,” universal millisecond shutdown, unalterable logs, complete forensic reconstruction, or universal multi-cloud neutrality based only on a signed receipt or hash chain.

Use precise claims such as:

- “ASTON rejected this protected action at the configured enforcement boundary.”
- “This receipt verifies under the identified public key and schema version.”
- “The evidence chain matches the independently retained checkpoint.”
- “The action outcome was observed through the identified connector,” when that observation is independently supported.

## 8. Current implementation status

This file defines intended controls and tests. It does not establish that any of the four SAL capabilities is implemented, deployed, externally audited, or certified. The production Health Check remains the prerequisite for beginning implementation work. No code or production changes are part of this document.
