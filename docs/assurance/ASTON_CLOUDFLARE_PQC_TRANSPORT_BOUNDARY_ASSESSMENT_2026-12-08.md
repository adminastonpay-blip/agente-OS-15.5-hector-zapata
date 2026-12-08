# ASTON — Cloudflare Post-Quantum Transport Boundary Assessment

**Date:** 2026-12-08  
**Disposition:** Architecture evidence only. No configuration change authorized.  
**Runtime implementation:** NO-GO pending independent review and deployment-specific evidence.

## 1. Executive finding

ASTON's post-quantum transport posture must be evaluated at the TLS termination and network-boundary layer, not inferred from the Worker’s Web Crypto API.

Cloudflare's current documentation describes X25519MLKEM768 hybrid TLS key agreement for:
- visitor/client to Cloudflare edge, including Workers custom domains and `workers.dev` hostnames, when the client negotiates the hybrid group;
- Cloudflare edge to customer origin, when the origin supports the hybrid group;
- Cloudflare Tunnel connections, with separate scope and limitations.

Cloudflare also documents ML-DSA support on the Cloudflare-to-origin leg through Authenticated Origin Pulls and Custom Origin Trust Store. Its current product matrix distinguishes that from visitor-to-edge signatures, which are still listed as planned.

These are platform capabilities, not evidence that ASTON's specific hostname, client population, origin, Worker fetch destinations, or internal service connections negotiated PQC. No ASTON zone settings, Logpush data, TLS handshake traces, account configuration, or production traffic were inspected in this assessment.

## 2. Critical distinction: Web Crypto is not TLS negotiation

Cloudflare Workers Web Crypto documentation lists opt-in support for ML-KEM-768/1024 and ML-DSA-44/65/87 behind `webcrypto_modern_algorithms`. This gives application code cryptographic primitives.

It does **not** mean that enabling that flag:
- changes the TLS group negotiated by browsers connecting to a Worker;
- changes the TLS group used by Cloudflare to connect to an origin;
- makes D1, Durable Objects, R2, Workers AI, or other internal Cloudflare service links PQC;
- creates an authenticated application session protocol;
- provides ASTON identity, tenant authorization, approval, or action permits.

The isolated ASTON PQC lab validates primitive behavior in local workerd. It does not validate transport negotiation or a secure-channel protocol.

## 3. Connection-by-connection map

| Connection | Documented Cloudflare capability | ASTON evidence still required |
|---|---|---|
| Operator/browser → Cloudflare edge | X25519MLKEM768 supported for proxied hostnames and Workers hostnames, if the client negotiates it | Exact Command Center hostname, client/browser cohort, TLS 1.3 status, negotiated-group telemetry |
| Cloudflare edge → ASTON origin | X25519MLKEM768 supported when origin supports it; automatic key exchange can prefer it | Whether an origin exists for each route, origin TLS capabilities, actual negotiated group, certificate/authentication posture |
| Worker `fetch()` → third-party API/origin | Uses zone origin-connection settings; automatic key exchange may select PQC where destination supports it | Per-destination compatibility and handshake evidence; monitor 525/handshake failures |
| Worker → D1 / Durable Objects / R2 / Workers AI | Cloudflare describes these as internal service connections; its PQC matrix says most internal connections migrated, with a remaining long tail | ASTON cannot infer per-service negotiated group from Web Crypto support; obtain platform-level evidence where available |
| `cloudflared` ↔ Cloudflare | Tunnel TLS 1.3 hybrid key agreement documented | Confirm whether ASTON actually uses a tunnel in the relevant path; do not reintroduce a duplicate backend |
| Cloudflare edge ↔ origin authentication | ML-DSA available via Authenticated Origin Pulls / Custom Origin Trust Store on supported origin path | Confirm product/config support and key/certificate lifecycle; no ASTON configuration changes authorized |

## 4. Practical measurement without changing production

Cloudflare documents the `ClientTLSKeyExchangeGroup` field in the `http_requests` Logpush dataset and Log Explorer. It reports the group negotiated on the client-to-Cloudflare edge connection. `X25519MLKEM768` indicates the hybrid group; classical groups such as `X25519` and `P-256` indicate classical key agreement; `UNK` means undetermined.

A future read-only evidence collection should:
1. identify the exact hostname(s) used by ASTON Command Center and API clients;
2. verify TLS 1.3 is enabled for those hostnames;
3. inspect existing Log Explorer/Logpush data for `ClientTLSKeyExchangeGroup`;
4. report counts and proportions by hostname, user-agent cohort, and time window;
5. separately inspect outbound origin connection settings and available evidence;
6. record unknown/unmeasured legs as **UNKNOWN**, never as PQC-protected.

This assessment did not access Cloudflare account settings or logs. No claim is made about ASTON's current negotiated transport.

## 5. Configuration safety

Do not enable a strict “Post-quantum hybrid” compliance requirement as an exploratory test. Cloudflare warns that if a destination does not support the required hybrid group, outbound connections can fail with HTTP 525, including Worker `fetch()` calls under the zone.

The documented default automatic key exchange is the safer compatibility-preserving starting point; it prefers PQC when the origin supports it while retaining supported alternatives. Any change to zone configuration requires a separate explicit authorization, impact assessment, rollback plan, and maintenance window.

No Cloudflare setting was changed for this document.

## 6. Consequences for ASTON architecture

1. Prefer standardized TLS 1.3 hybrid key establishment at the transport boundary where Cloudflare manages it, rather than recreating transport cryptography inside a bespoke Worker handshake.
2. Keep ASTON's PCE governance separate: identity, tenant, purpose, Control Gate decision, human approval, one-use action-bound permit, side-effect enforcement, evidence, AUPC receipt, and independent verification.
3. Do not treat transport PQC as post-quantum application signatures. ML-DSA application signing requires separate identity/key binding, lifecycle, trust resolution, and verification design.
4. Do not treat a successful local ML-KEM/ML-DSA primitive test as proof of TLS negotiation, end-to-end security, or production PQC readiness.
5. Maintain existing Ed25519 receipt verification and current production authorization paths unchanged.

## 7. Evidence gates

Before any ASTON PQC transport claim:
- identify each connection leg and its TLS termination point;
- capture negotiated key-exchange evidence for the exact hostname/client or origin path;
- establish TLS 1.3 and certificate/authentication posture;
- validate third-party origin compatibility and failure behavior;
- verify telemetry coverage and unknown values;
- independently review the security claims and deployment topology.

Before any custom application-layer PQC session implementation:
- complete the independent cryptographic review requested in the Q3 review package;
- justify why standard TLS hybrid key exchange is insufficient;
- define key trust/lifecycle, transcript, authorization separation, negative tests, and interoperability;
- obtain separate approval for code changes.

## 8. Non-regression constraints

This document changes no runtime source, tests, dependencies, Worker routes, secrets, keys, schemas, bindings, Wrangler files, Cloudflare settings, AUPC, Control Gate, SafetyInterlock, production or staging environment.

No migration, rewrite, automatic fallback, or production deployment is authorized. Existing ASTON OS 15.5 behavior remains the baseline.

## 9. Primary references

- IETF RFC 10024 — Post-Quantum Traditional (PQ/T) Hybrid Key Agreement Mechanisms for TLS 1.3: https://www.rfc-editor.org/rfc/rfc10024
- IETF RFC 9954 — Hybrid Key Exchange in TLS 1.3: https://www.rfc-editor.org/rfc/rfc9954
- Cloudflare — Post-quantum cryptography: https://developers.cloudflare.com/ssl/post-quantum-cryptography/
- Cloudflare — PQC in Cloudflare products: https://developers.cloudflare.com/ssl/post-quantum-cryptography/pqc-cloudflare-products/
- Cloudflare — Post-quantum between Cloudflare and origin servers: https://developers.cloudflare.com/ssl/post-quantum-cryptography/pqc-to-origin/
- Cloudflare — Web Crypto API: https://developers.cloudflare.com/workers/runtime-apis/web-crypto/
- Cloudflare — Per-zone post-quantum visibility: https://developers.cloudflare.com/changelog/post/2026-08-20-pqc-key-exchange-visibility/

**Final status:** Cloudflare provides a plausible standardized transport path for hybrid PQC. ASTON's actual negotiated coverage remains unverified. Keep custom Q3 handshake implementation at **NO-GO**.
