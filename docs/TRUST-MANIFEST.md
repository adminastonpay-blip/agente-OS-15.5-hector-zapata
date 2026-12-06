# ASTON OS 15.5 — Trust Manifest Architecture

**Status:** proposed architecture; documentation only  
**Scope:** portable, independently verifiable evidence package for a precisely identified ASTON OS 15.5 source revision  
**Baseline:** private ASTON OS repository and existing runtime remain unchanged  
**Implementation gate:** separate owner approval after evidence inventory, key-custody review, and verification-contract review  
**Non-goals:** this document does not issue a certificate, assert that Hito 5 or Hito 6 currently pass, create keys, sign artifacts, submit OTS proofs, publish a repository, or authorize deployment.

## 1. Executive summary

The Trust Manifest is a versioned evidence index that binds a specific source revision to the test reports, software bill of materials (SBOM), IP strategy document, build provenance, and timestamp evidence available for that revision.

A verifier must be able to download the package and validate it locally, without calling an ASTON signing service or trusting ASTON's website. The verification result is a set of explicit findings, not a single unqualified "certified" flag.

The package combines four different evidence classes:

1. **Content identity:** SHA-256 digests identify exact bytes.
2. **Issuer authenticity:** Ed25519 verifies that the holder of a particular private key signed a precisely defined statement.
3. **Build/test provenance:** CI records, workflow identities, test reports, SBOMs, and ideally independently reproduced results describe how evidence was produced.
4. **Existence-by-time evidence:** an OpenTimestamps proof, independently upgraded and verified against Bitcoin, supports the claim that the anchored digest existed no later than the time represented by the validated proof.

None of these alone proves that ASTON is secure, compliant, correct in every environment, or independently certified.

## 2. Goals and non-goals

### Goals

- Bind the manifest to the full Git commit SHA of the selected `main` revision, not a moving branch name.
- Identify exact Hito 5 and Hito 6 test evidence, including workflow/run identity, conclusion, environment, and report hashes.
- Bind the SBOM and `docs/sovereign-assurance-layer/IP_STRATEGY.md` by SHA-256 of their exact published bytes.
- Reuse the existing canonical JSON, SHA-256, and Ed25519 primitives in `src/core/attestation.ts`, after contract review and conformance tests.
- Anchor a precisely defined signed artifact digest using the existing OTS engine/procedure, without publishing source evidence or confidential payloads to Bitcoin.
- Distribute the package through a public, immutable, mirrored channel so a bank, investor, auditor, or regulator can independently download and verify it.
- Preserve the proprietary boundary: no signing keys, private engine code, customer data, tenant identifiers, private policies, credentials, or internal infrastructure details.

### Non-goals

- This is not a certification, audit opinion, regulatory approval, legal-compliance statement, or guarantee of runtime behavior.
- A green CI result is not an independent security assessment.
- A valid signature does not prove the signer made a truthful statement.
- An OTS/Bitcoin timestamp does not prove authorship, correctness, test quality, or that the system remained unchanged after anchoring.
- The public distribution repository is not a trust root. It is an untrusted mirror/distribution channel.
- No migration to another ASTON repository, repository visibility change, production change, or code implementation is implied.

## 3. Trust model and actors

| Actor | Responsibility | Must not be trusted for |
|---|---|---|
| ASTON evidence builder | Collect exact source and evidence artifacts; construct manifest payload | Self-validating its own claims without inspectable evidence |
| Ed25519 signing authority | Sign the canonical attestation statement | Defining its own trust root or silently changing key status |
| CI/build provider | Report workflow identity, source revision, environment, test results, and artifact provenance | Being the sole independent proof of correctness |
| OTS calendar(s) | Receive and return timestamp attestations | Being the final Bitcoin verification authority |
| Bitcoin network + independently operated verifier | Validate the timestamp proof against the selected active chain/checkpoint policy | Proving source authorship or test correctness |
| Public proof repository / IPFS pin | Distribute immutable files | Authenticating or authorizing those files |
| External verifier | Pin trust roots independently, download evidence, verify signatures, hashes, provenance, and OTS | Trusting a public key merely because it is bundled beside the manifest |

### Trust bootstrap

The verifier must obtain the Ed25519 public key (or a Trust Bundle containing it) through a channel independent of the downloaded Trust Manifest. Acceptable bootstrap methods include a pre-agreed fingerprint delivered through a signed contract/evidence exchange, an organization-controlled key ceremony, or a separately authenticated trust registry whose root was pinned in advance.

A public key included in the same package is useful for key identification but is not self-authenticating. A package cannot establish its own trust root.

Key lifecycle evidence must cover key ID, algorithm, scope, activation time, retirement/revocation status, and compromise-effective time. Rotation requires an authenticated transition signed by the prior trusted root or another independently pinned recovery authority. A verifier must fail closed or return INDETERMINATE when key status cannot be established.

## 4. Artifact model and package layout

The logical release package is immutable and versioned:

```text
aston-trust-proof/
  releases/
    <manifest-id>/
      manifest.payload.json
      attestation.envelope.json
      attestation.ots
      verification-policy.json
      trust-bundle.json
      evidence/
        source-revision.json
        hito-5/
          test-summary.json
          junit-or-native-report
          workflow-provenance.json
        hito-6/
          test-summary.json
          regtest-evidence.json
          ots-engine-evidence/
          workflow-provenance.json
        sbom.cdx.json
        ip-strategy.md
        artifact-checksums.txt
      README.verify.md
  keys/
    trust-root-fingerprint.txt
    key-lifecycle/
  schemas/
    trust-manifest.schema.json
    attestation-envelope.schema.json
```

This is a proposed layout, not a direction to create the repository now. Use only artifacts that actually exist and have been reviewed. Do not manufacture missing test reports or replace them with summaries written after the fact. If an evidence file cannot be distributed, publish its digest and a controlled retrieval reference, and state that the verifier cannot independently inspect that evidence from the public package.

### Required payload sections

| Section | Required fields |
|---|---|
| Identity | schema version, manifest ID, release sequence, creation time, subject/product name |
| Source | repository canonical URL, full commit SHA, tree SHA if available, branch label as informational only, commit timestamp |
| Test evidence | Hito identifier, workflow name, run ID/URL, head SHA, conclusion, execution time, runner/toolchain, report file path, SHA-256, test counts if directly reported |
| Supply chain | SBOM format/version, exact file digest, generator/version, dependency lockfile digest, build provenance reference |
| IP boundary | exact path, commit-bound file digest, visibility/licensing posture as documented, review date |
| OTS | target artifact definition, digest algorithm/value, proof file digest, proof state, Bitcoin network, block/checkpoint evidence and verifier version |
| Signer | key ID, algorithm, signed-at timestamp, public-key fingerprint reference |
| Status | issued/superseded/revoked/expired and status evidence reference |
| Limitations | explicit statements of what was and was not tested or independently verified |

All digests of evidence files must be SHA-256 over the exact raw file bytes. Git object/blob IDs are useful source-control identifiers but are not substitutes for raw-file SHA-256 values. For a directory or multiple artifacts, use a deterministic file inventory sorted by normalized relative path; do not hash an unspecified archive whose metadata can change.

## 5. Manifest and signature construction

### 5.1 Payload

Construct `manifest.payload.json` as a strict JSON data model using the canonicalization contract already present in `src/core/attestation.ts`. The payload includes all immutable claims and evidence references. It must not contain its own digest, signature, OTS proof, or mutable status field.

The existing canonicalizer sorts object keys, normalizes negative zero, and rejects unsupported values, sparse arrays, non-finite numbers, circular references, and unsafe object keys. The document's implementation phase must test cross-runtime byte-for-byte compatibility and define UTF-8 encoding, Unicode handling, number policy, and schema validation. Do not silently assume that "JSON" alone implies canonical bytes.

### 5.2 Ed25519 envelope

Use the existing Attestation SDK envelope contract, subject to a code review and test vectors. At minimum the signed statement binds:

- envelope/schema version;
- manifest ID;
- `algorithm = Ed25519`;
- key ID;
- SHA-256 digest of the canonical payload bytes;
- the canonical payload itself (or a strictly specified digest-bound payload reference);
- signed-at timestamp.

The signature must cover the exact canonical signing statement. The private key is never included in the package, source control, logs, CI artifacts, SBOM, or API response. It remains in a separately approved key-custody boundary. CI should receive only a narrowly scoped signing capability if the security review approves it; ordinary test jobs must not have signing access.

The current `AttestationEnvelope` shape includes `transparency.anchor_status = not_submitted`. Treat this field as mutable, detached transparency metadata unless the implementation contract is explicitly revised and reviewed. Do not mutate signed bytes after issuance. The final OTS proof and anchor status are separate artifacts/events.

### 5.3 Deterministic artifact targeted by OTS

To avoid a circular dependency, freeze the exact OTS target bytes:

1. Canonicalize the signed envelope's immutable signed fields, including the signature, but excluding the detached `transparency` status object and any later OTS metadata.
2. Encode that canonical representation as UTF-8.
3. Compute SHA-256 over those exact bytes.
4. Submit that 32-byte digest to the OTS workflow.
5. Store the returned proof as `attestation.ots`; calculate and record a separate SHA-256 for the proof file itself.

The schema must name this target definition (for example, `aston-attestation-envelope-v1`) and its canonicalization version. A verifier must reject an unknown target definition rather than guessing which bytes were anchored.

Do not anchor the mutable Git branch, a ZIP with unstable metadata, private source files, tenant payloads, personal data, raw test logs containing secrets, or a digest that cannot be reconstructed from the distributed envelope.

## 6. Hito 5 and Hito 6 evidence requirements

The manifest must record the actual status observed for the exact source commit. It must not infer a passing status from a merged PR, a previous commit, a screenshot, or a narrative summary.

### Hito 5

Include, where available:

- full source commit SHA tested;
- exact workflow/run identifier and immutable run URL;
- test command and pinned toolchain/runtime;
- machine-readable report (JUnit or native equivalent);
- total/passed/failed/skipped counts as reported by the runner;
- test report SHA-256 and workflow provenance;
- explicit indication whether the run tested the same source commit that the manifest identifies.

If a Hito 5 test report is absent, mark the evidence `missing` and the Hito 5 claim `not_verified`. Do not reconstruct a report from remembered counts.

### Hito 6

Separate the evidence classes instead of collapsing them into a single "Bitcoin verified" statement:

- OTS source build provenance and dependency pins;
- source and binary artifact SHA-256 values;
- SBOM and dependency audit outputs;
- official OTS vector parsing/inspection results;
- public Bitcoin-header cross-checks, including source, network, height, block hash, confirmation depth, and verification time;
- Bitcoin Core regtest contract output, node version, network, block data, and acceptance assertions;
- proof-verification result and exact verifier implementation/version;
- egress-isolation evidence and logs, if claimed.

The repository's Hito 6 documentation explicitly distinguishes offline `ots info` parsing from Bitcoin end-to-end proof verification. Preserve that distinction in the manifest. A public-header cross-check, a local regtest, an OTS parser run, and a fully validated mainnet proof are different claims and must have separate fields/statuses.

For every test gate use one of: `PASS`, `FAIL`, `INDETERMINATE`, `NOT_RUN`, or `MISSING_EVIDENCE`. A missing or inconclusive result must never be coerced to PASS. The overall manifest may be cryptographically authentic while one or more test claims remain unverified.

## 7. SBOM and IP strategy binding

### SBOM

- Prefer CycloneDX JSON or SPDX JSON with explicit format and version.
- Bind the exact SBOM file bytes by SHA-256.
- Record the source commit, generation tool/version, dependency lockfile digest, target (runtime, build, container, or all), and generation workflow.
- Separate build-time and runtime dependency inventories where they differ.
- Include license identifiers and known vulnerability/audit results as separate evidence, not as conclusions inferred from the SBOM alone.
- Do not claim a clean or complete SBOM unless its artifact exists and was inspected.

### IP strategy

Include the exact repository path `docs/sovereign-assurance-layer/IP_STRATEGY.md`, the full source commit SHA, and SHA-256 of the raw Markdown bytes. This binds the manifest to the specific public/private IP boundary text used at issuance.

The Trust Manifest is not a license grant. Keep the ASTON OS repository private and proprietary. The public package must not expose Control Gate, SafetyInterlock, Trust Fabric internals, private signing orchestration, private policies, secrets, customer evidence, or infrastructure topology. Publishing the manifest or a proof mirror does not publish source code or change licensing.

## 8. OpenTimestamps and Bitcoin lifecycle

OTS is asynchronous. The state machine must distinguish:

- `NOT_SUBMITTED`: no OTS submission has occurred;
- `PENDING`: a calendar has returned an incomplete proof;
- `PROOF_AVAILABLE`: a proof artifact exists but has not yet passed the required independent Bitcoin checks;
- `ANCHORED_VERIFIED`: the proof has been independently upgraded/verified against the configured Bitcoin network and active-chain/checkpoint policy;
- `INDETERMINATE`: evidence or chain access is insufficient;
- `FAILED`: submission or proof validation failed.

A calendar response or pending proof is not a confirmed Bitcoin anchor. A proof must be validated by a verifier independent of the submitting calendar and ASTON issuer. Record the Bitcoin network, block height/hash, checkpoint source, confirmation policy, verifier version, verification time, and relevant reorg policy. Do not hard-code a universal confirmation count in the schema; publish the policy used for that release.

The OTS proof is detached from the signed envelope. If proof upgrade later changes the proof bytes, publish a new immutable proof object and append a new status event; do not rewrite the original envelope or pretend the original timestamp field changed retroactively.

Bitcoin anchoring establishes, subject to proof and chain validation, that the targeted digest existed no later than the time represented by the anchor. It does not prove who authored it, that tests were meaningful, that the source was deployed, or that ASTON was secure at that time.

## 9. Independent verification procedure

The public verifier should operate offline once it has the package, a pinned trust root/Trust Bundle, and the required OTS evidence:

1. Acquire the package from one or more distribution mirrors; record retrieval URL, retrieval time, and package digest.
2. Obtain the expected trust-root fingerprint independently. Reject a key whose only provenance is the package being verified.
3. Validate the schema and supported versions; reject unknown critical fields and unsupported algorithms.
4. Recompute SHA-256 for every included evidence file and compare it with the manifest inventory.
5. Recompute the canonical payload bytes and payload digest.
6. Validate the Ed25519 signature over the exact canonical signing statement.
7. Validate key ID, scope, lifecycle status, validity interval, revocation/compromise boundary, and trust-bundle chain/anti-rollback state.
8. Confirm the source commit exists and matches the full commit SHA. Where possible, independently retrieve the repository commit/tree and compare file digests. A commit reference is not proof that CI tested that commit.
9. Validate CI provenance and ensure each test report's head SHA equals the manifest source SHA. Report provider identity and any limits in attestation verification.
10. Inspect SBOM format, digest, scope, generation provenance, and license/vulnerability evidence.
11. Recompute the OTS target bytes from the envelope, verify the OTS proof against the declared Bitcoin network and policy, and validate the reported block/checkpoint evidence.
12. Produce a machine-readable verification report with separate results for signature, key trust, source identity, each test gate, SBOM, IP strategy, and OTS anchoring.

The verifier must not call ASTON's private issuer, signing endpoint, or hosted verification API. If the offline package lacks a required artifact, trust root, key status, or Bitcoin evidence, report `INDETERMINATE` or `MISSING_EVIDENCE`; do not silently fall back to ASTON.

### Suggested output

| Check | Possible result |
|---|---|
| Manifest schema | VALID / INVALID |
| Payload digest | VALID / INVALID |
| Ed25519 signature | VALID / INVALID |
| Signer trust and key status | TRUSTED / UNTRUSTED / INDETERMINATE |
| Source commit binding | MATCH / MISMATCH / INDETERMINATE |
| Hito 5 | PASS / FAIL / NOT_VERIFIED |
| Hito 6 | PASS / FAIL / INDETERMINATE / NOT_VERIFIED |
| SBOM integrity | VALID / INVALID / MISSING |
| IP strategy binding | VALID / INVALID / MISSING |
| OTS / Bitcoin | ANCHORED_VERIFIED / PENDING / INDETERMINATE / INVALID |
| Overall | AUTHENTIC_WITH_LIMITATIONS / INVALID / INDETERMINATE |

"AUTHENTIC_WITH_LIMITATIONS" means the signed statement is authentic under the pinned trust root while the report lists the limits or incomplete evidence. It must not be displayed as "ASTON certified".

## 10. Public distribution architecture

Preferred logical distribution: a dedicated public, read-only proof repository (provisionally named `aston-trust-proof`) containing only release packages, schemas, public keys/trust-bundle snapshots, verification instructions, and status history. It must be separate from the private ASTON OS repository.

Alternative: IPFS for content-addressed distribution, with at least two independently operated pins/gateways and a conventional public mirror for discoverability. An IPFS CID is a content identifier, not a signature or trust root. Verify the downloaded bytes against the signed manifest regardless of gateway.

Recommended publication controls:

- immutable release directories/tags; never force-update or overwrite a released manifest;
- append-only supersession, revocation, and key-status records;
- signed release metadata and reproducible checksums;
- at least two mirrors or independent retrieval paths;
- no customer/tenant data or private source;
- public key bootstrap instructions and key lifecycle history;
- documented retention and incident response.

Repository creation, public release, naming, ownership, license, and publication of any public key require a separate owner approval. Do not change visibility of the existing ASTON OS repository. Existing public ASTON repositories must not be repurposed without checking ownership, contents, and intended role.

## 11. Threats and required mitigations

| Threat | Mitigation |
|---|---|
| Manifest replaced on a public mirror | Pinned external root, Ed25519 signature, digest checks, independent mirrors |
| Public key substituted beside manifest | Out-of-band fingerprint/Trust Bundle bootstrap |
| Stale or revoked signing key | Append-only key lifecycle evidence; anti-rollback and compromise-effective time |
| False claim that tests passed | Bind exact CI run, head SHA, raw report, provenance, and counts; external reproduction for high-assurance claims |
| Evidence file changed | SHA-256 inventory and immutable package version |
| OTS pending misrepresented as final | Explicit OTS state machine and independent Bitcoin verification |
| Reorg or wrong network/checkpoint | Network binding, active-chain check, checkpoint provenance, confirmation policy |
| Secret or customer data leakage | Public allow-list, redaction review, no raw sensitive artifacts, automated secret scanning |
| Whole release rewritten | Independent mirrors, signed checkpoints, append-only release history |
| Canonicalization disagreement | Versioned canonicalization contract and cross-implementation test vectors |
| Signing key compromised | Key isolation, rotation/revocation, compromise boundary, incident status and re-issuance |

## 12. Implementation and release gates

This document authorizes no implementation. If separately approved, use this sequence:

1. **Evidence inventory:** identify existing Hito 5/Hito 6 workflow runs, artifacts, SBOM, source commit, and IP strategy file. Verify each artifact exists and is tied to the same source SHA.
2. **Contract freeze:** finalize schema, canonicalization, exact OTS target bytes, status semantics, key bootstrap, and verification report format.
3. **Threat/key review:** review key custody, root ceremony, rotation/revocation, CI signing permissions, public disclosure, and privacy.
4. **Offline verifier tests:** positive/negative vectors for payload tampering, signature mismatch, unknown/revoked key, malformed schema, missing artifacts, pending OTS, wrong network, reorg, and rollback.
5. **Independent reproduction:** rebuild/test the exact commit in a separate environment; compare artifacts and reports where reproducibility is claimed.
6. **Test issuance:** create a non-production sample package using test keys and test Bitcoin regtest only; label it clearly as test evidence.
7. **External review:** have an independent party verify the package from a clean environment without ASTON network access.
8. **Public release approval:** approve the dedicated repository/IPFS publication channel, exact contents, public key material, licensing, and release wording.
9. **Production issuance:** only after explicit approval of the real signing key custody, OTS mainnet process, status/revocation operations, and publication runbook.

Every stage is additive. No migration, production deployment, Cloudflare change, secret/binding change, Shopify publication, or change to existing ASTON OS behavior is implied.

## 13. Acceptance criteria

The architecture is ready for implementation review only when:

- [ ] Manifest schema and canonicalization are versioned and independently implementable.
- [ ] Every file is bound by SHA-256 over exact raw bytes.
- [ ] Source commit, Hito 5 and Hito 6 reports, SBOM, and IP strategy all refer to the same declared source revision or clearly disclose their different revisions.
- [ ] CI provenance includes workflow identity, immutable run ID, tested head SHA, environment, and report digests.
- [ ] Ed25519 signature validates with a key whose trust root was pinned out-of-band.
- [ ] Private key material is never distributed and is held outside ordinary CI/test jobs.
- [ ] OTS target bytes are unambiguous and independently reproducible.
- [ ] OTS proof is verified against Bitcoin under a declared network/checkpoint/confirmation policy.
- [ ] Pending, missing, failed, or inconclusive evidence never becomes PASS.
- [ ] An offline verifier produces a detailed report without calling ASTON.
- [ ] A second independent verifier implementation agrees on published test vectors.
- [ ] Public release has passed privacy, security, legal, IP, and owner review.

## 14. Current status

This document is a design proposal only. It does not attest to the current status of Hito 5, Hito 6, the production Worker, the Attestation SDK as a deployed service, or any Bitcoin mainnet anchor. The repository contains canonical JSON/SHA-256/Ed25519 primitives in `src/core/attestation.ts`; their existence does not establish production key custody or a completed certificate service. The OTS documentation distinguishes offline parsing, public-header cross-checks, and Bitcoin Core regtest verification; the Trust Manifest must preserve those distinctions.

No manifest has been generated or signed. No OTS submission has been made. No public proof repository or IPFS publication has been created.
