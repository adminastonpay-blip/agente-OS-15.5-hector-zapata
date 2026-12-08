# ASTON Q3 — Pre-Implementation Readiness Review

**Status:** Internal design review; not an independent cryptographic approval  
**Scope:** Documentation only; no runtime or deployment impact  
**Baseline:** ASTON OS 15.5 — preserve existing working components

## 1. Executive disposition

**Decision: NO-GO for implementation at this time.**

The Q3 protocol concept, threat model, and candidate M1–M5 message flow are now documented. The design is not yet a complete protocol specification. It lacks an independently reviewed transcript definition, exact wire encoding, approved cryptographic profile, KDF/AEAD/nonce schedule, key lifecycle, and operational state/replay semantics.

This review converts those gaps into explicit acceptance criteria. It does not claim that an internal document review replaces an independent cryptographic review.

## 2. Current evidence boundary

| Item | Evidence status | What it does not prove |
|---|---|---|
| Q2 isolated ML-DSA-65 / ML-KEM-768 lab | Local workerd tests passed in CI | No complete authenticated session or production channel |
| Q3 protocol design | Design document merged | No implementation or cryptographic approval |
| Q3 threat model | Threat register and gates merged | No independent audit or formal verification |
| Candidate M1–M5 flow | Review draft merged | Not a final wire protocol |
| ASTON P1 local governance flow | Prior local integration checks passed | No production identity, Access/MFA, KMS/HSM or external side-effect proof |
| Production PQC readiness | Not established | No production deployment or certification claim |

## 3. Transcript construction: required design artifact

A final protocol must define exactly which bytes each peer authenticates. The following staged transcript is a candidate structure for reviewers to analyze, not an approved cryptographic construction.

### Stage A — ClientHello

Define canonical bytes for the complete M1 message, including protocol/version, initiator and responder identities/key IDs, tenant, audience, purpose, offered profiles, fresh session ID, nonce, and policy/trust constraints.

Candidate transcript checkpoint:

`TH_0 = H(DS_{hello} || Encode(M1))`

### Stage B — ServerHello

Define canonical bytes for the unsigned M2 fields, including selected profile, responder identity/key ID, responder nonce, ephemeral ML-KEM public key/key ID, expiry, and trust/policy versions.

Candidate server-authentication input:

`ServerAuthInput = DS_{server} || TH_0 || Encode(M2_unsigned)`

The responder signature must authenticate the exact M1 context and the exact ephemeral KEM public key. The initiator verifies this signature and the responder's trust record before encapsulating.

### Stage C — ClientKeyExchange and ClientAuth

Define canonical bytes for the unsigned M3 fields, including the exact KEM ciphertext and references to the preceding messages.

Candidate client-authentication input:

`TH_1 = H(DS_{transcript} || TH_0 || Encode(M2_unsigned) || ServerSignature)`

`ClientAuthInput = DS_{client} || TH_1 || Encode(M3_unsigned)`

The client signature must bind the exact KEM ciphertext and all identity/tenant/audience/purpose/profile fields. The responder verifies the client signature and policy before treating the initiator as authenticated. Decapsulation success or implicit rejection is not peer authentication.

### Stage D — Final transcript and key confirmation

Define a final transcript checkpoint that unambiguously includes both authentication signatures and all handshake messages:

`TH_final = H(DS_{final} || TH_1 || Encode(M3_unsigned) || ClientSignature)`

Both peers must derive confirmation and traffic keys from the reviewed key schedule and the same transcript context. Finished messages must use distinct role-specific labels and confirmation keys. Neither peer may enter ACTIVE until both confirmations validate.

**Blocking note:** The symbols H, DS, Encode, key schedule, signature profiles, and Finished construction are placeholders. Their exact standardized algorithms, encodings, labels, and byte-level test vectors must be selected and independently reviewed. This sketch must not be copied into runtime code as-is.

## 4. Acceptance criteria before implementation

| Gate ID | Required artifact or proof | Pass condition |
|---|---|---|
| R01 | Normative wire format | Every field, type, length, encoding, duplicate-field rule and parser behavior specified |
| R02 | Transcript specification | Exact byte strings signed and hashed; no circularity or omitted security context |
| R03 | Authentication analysis | Peer identities, roles, tenant, audience, purpose and key IDs bound; reflection and unknown-key-share addressed |
| R04 | KEM lifecycle | Ephemeral/static choice justified; private-key custody, expiry, deletion limits and compromise behavior specified |
| R05 | Key schedule | Reviewed KDF, salt, labels, outputs, directional separation and confirmation-key separation |
| R06 | Record protection | Exact AEAD, nonce uniqueness, associated data, record limits, rekey and sequence exhaustion |
| R07 | Trust lifecycle | Issuer chain, registry authenticity/freshness, revocation, offline mode and rollback behavior |
| R08 | State and replay | Atomic transitions, duplicate handling, concurrency, restart, timeout and replay-window semantics |
| R09 | Failure behavior | All cryptographic/provider/trust failures fail closed; no downgrade after failure |
| R10 | Interoperability | At least two independent implementations pass common published vectors |
| R11 | Adversarial testing | Every threat in the Q3 register has a reproducible negative test or documented justified exclusion |
| R12 | Independent review | Written review by qualified independent cryptographers; findings resolved and recorded |
| R13 | ASTON non-regression | Existing Ed25519, AUPC, Control Gate, SafetyInterlock, permits, tenant isolation and production configs unchanged |
| R14 | Explicit authorization | Separate user approval for isolated prototype; separate approvals for staging and production |

## 5. Questions the reviewer must decide

1. Does the candidate M1–M5 flow provide the intended mutual authentication and key establishment, or is a standardized, reviewed handshake construction preferable to a bespoke protocol?
2. Is an ephemeral responder KEM key sufficient for the desired forward-secrecy properties, and what are the limits of that claim?
3. What prevents replay of an entire handshake after process restart or state loss?
4. What are the exact identity and trust semantics for a peer whose key is rotated or revoked during an active session?
5. Is the proposed transcript construction resistant to unknown-key-share, reflection, cross-protocol, and role-confusion attacks?
6. What is the correct handling of KEM implicit rejection without creating a decapsulation oracle?
7. What metadata is safe to expose in audit receipts and telemetry without leaking keys, shared secrets, or sensitive session content?
8. Should ASTON use an established standardized secure-channel protocol with approved PQC suites rather than define a new bespoke wire protocol? This option must be explicitly evaluated.

## 6. No-go conditions

Implementation remains prohibited while any of the following is true:

- transcript bytes or canonical serialization are ambiguous;
- exact standardized algorithm profiles or encodings are unspecified;
- KDF, AEAD, nonce, or Finished construction is not independently reviewed;
- key custody, revocation, and session-state lifecycle are undefined;
- replay, downgrade, reflection, or cross-tenant behavior lacks negative evidence;
- independent review has unresolved critical/high findings;
- a proposed change would require modifying existing production paths or migrations;
- the user has not explicitly authorized the next implementation stage.

## 7. Preservation and scope controls

This review changes no code, tests, dependencies, secrets, keys, schemas, D1/DO bindings, Wrangler files, production services, AUPC, Control Gate, SafetyInterlock, payments, or Shopify assets.

The existing Q2 lab remains isolated. The existing ASTON OS 15.5 runtime remains the source of truth. No migration, rewrite, fallback, or automatic crypto-profile switch is proposed.

A secure session, if ever implemented, remains separate from authorization: it cannot grant action permission, bypass human approval, replace one-use action-bound permits, or establish that an external side effect occurred.

## 8. Review record

**Disposition:** NO-GO pending independent cryptographic review and closure of R01–R14.

Record:
- reviewer identity and qualifications;
- exact documents and revision hashes reviewed;
- scope and assumptions;
- findings with severity and reproducible evidence;
- remediation owner and closure evidence;
- explicit approval or rejection;
- date and conflicts of interest.

This document is an internal readiness assessment, not a certification or independent audit.
