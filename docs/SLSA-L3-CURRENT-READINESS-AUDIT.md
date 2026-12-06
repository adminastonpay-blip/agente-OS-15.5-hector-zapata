# ASTON OS — SLSA Build L3 Readiness Audit

**Audit date:** 2026-12-06  
**Repository:** `adminastonpay-blip/agente-OS-15.5-hector-zapata`  
**Audited ref:** `main`  
**Audited commit:** `a9f5d3f9e8aa2a4f7c6481d2b94efe83e8011c54`  
**Result:** L3 not demonstrated; no SLSA level is claimed by this audit.  
**Scope:** read-only inspection of repository tree, workflow definitions, package metadata, governance files and CI run summaries. No production resources, secrets, deployment settings or application runtime were changed.

## 1. Executive finding

ASTON has useful supply-chain controls, but the inspected repository does not yet demonstrate a complete SLSA Build L3 release path. The current supply-chain workflow produces an SPDX SBOM and checksum as a GitHub Actions artifact. The inspected workflows do not generate and publish SLSA provenance for a named release artifact, and no release-specific provenance bundle plus independent verification result was evidenced in this audit.

The green CI runs are evidence that selected checks passed for the audited commit; they are not, by themselves, evidence of SLSA Build L3.

## 2. Verified positive controls

- Audited `main` commit: `a9f5d3f9e8aa2a4f7c6481d2b94efe83e8011c54`.
- Five workflow runs associated with that push were observed completed successfully: Dependency Vulnerability Audit, Secret Leak Scan, ASTON Supply Chain Assurance, Scorecard supply-chain security, and Cloudflare CI.
- `.github/workflows/supply-chain-assurance.yml` uses a pinned SHA for checkout, setup-node and upload-artifact; runs `npm ci --ignore-scripts`; runs `npm audit --audit-level=moderate`; generates SPDX SBOM; validates its structure; computes SHA-256; and uploads SBOM plus checksum as a 30-day Actions artifact.
- Root `package-lock.json` exists (lockfileVersion 3); `package.json` is marked `UNLICENSED`.
- `.github/CODEOWNERS` exists and routes selected sensitive paths to `@adminastonpay-blip`.
- `cloudflare-ci.yml` uses dry-run validation commands; this audit did not perform or authorize a deployment.

## 3. Blocking gaps for a defensible L3 claim

| Control | Observed state | Required evidence |
|---|---|---|
| Release artifact boundary | No dedicated release/provenance workflow found in `.github/workflows/` | Name and build a versioned release artifact with immutable digest |
| SLSA provenance | No generation step found in inspected release workflows | SLSA provenance v1 with source, builder, workflow, invocation and artifact digest |
| Trusted build platform | No separately governed reusable build workflow evidenced | Independently reviewed reusable workflow pinned by immutable commit SHA; caller cannot inject build steps |
| Build isolation | GitHub-hosted runners are used in CI, but L3 isolation boundary was not established | Evidence of ephemeral isolated execution and no persistence between builds |
| Signing identity | Scorecard has `id-token: write`; no release provenance attestation identity was evidenced | OIDC-backed attestation from approved builder, with identity and issuer policy |
| SBOM binding | SPDX SBOM and checksum are uploaded as ordinary workflow artifacts | Attest exact SBOM and bind its digest to the exact release artifact |
| Independent verification | Existing project has application/evidence verifiers, but no release provenance policy gate was found | Verify signature, issuer, repository, source ref, workflow identity, predicate and artifact digest outside the producing workflow |
| Retention/distribution | SBOM artifact retention is 30 days; no release bundle distribution was found | Retain release artifact, provenance, SBOM, checksums and verification report together |
| Workflow immutability | Some workflows pin actions by SHA; Scorecard and OTS workflow still use mutable version tags in the audited `main` snapshot | Pin third-party actions to reviewed full commit SHAs and review updates |
| Ownership coverage | CODEOWNERS covers selected paths only | Extend reviewed ownership to all build/release workflow and policy paths; enforce branch protections in repository settings |

## 4. Important repository-documentation drift

The existing `docs/ASTON-STRICT-GOVERNANCE-SLSA3.md` contains observations that no longer match the audited tree:
- It says the repository is private; the IP strategy file records that it is publicly readable.
- It says no root `package-lock.json` exists; the audited tree contains one.
- It says no CODEOWNERS exists; `.github/CODEOWNERS` exists.
- It describes the old private-repository GitHub Free attestation constraint without reflecting the current public repository posture.

These are documentation corrections to make after owner review. This audit does not alter the existing governance document or licensing posture.

## 5. Recommended implementation sequence

1. Confirm the intended release artifact and release boundary; do not use a dry-run bundle as a release artifact.
2. Select a maintained trusted builder/reusable workflow compatible with the repository's public visibility and current GitHub plan. Review its source, permissions, pin and isolation guarantees before adoption.
3. Add a dedicated release workflow on a protected release tag. Build once, compute immutable artifact digests, generate SLSA provenance v1 and an SBOM for the exact dependency graph.
4. Attest the SBOM and bind it to the release artifact. Use short-lived OIDC identity; do not create or store long-lived signing private keys in repository secrets.
5. Add an independent verification job or external verifier that fails closed on wrong issuer, repository, workflow, source ref, commit, digest, predicate or missing evidence.
6. Test with a non-production test release; retain the artifact, provenance bundle, SBOM, digest manifest, workflow logs and verifier output.
7. Only after all required L3 requirements are independently evidenced, update the public claim. Until then, state “SLSA L3 readiness work in progress; not achieved.”

## 6. Scope and safety constraints

- No ASTON OS 15.5 migration or application architecture changes.
- No changes to production Cloudflare resources, Workers, VPC permissions, secrets, tokens, DNS or deployments.
- No Shopify publication or production release.
- No root license or licensing change; the repository's proprietary/IP posture requires owner/legal review.
- No merge performed. This is an audit record for review, not a certification or conformance assessment by an accredited third party.

## 7. Acceptance criteria for the next engineering change

- A release artifact has a stable name, version and SHA-256 digest.
- Provenance is generated by the approved trusted builder and identifies the exact source commit and workflow.
- The provenance signature and identity verify independently.
- The SBOM is generated from the exact locked dependency graph and cryptographically bound to the same release.
- A negative test proves that altered artifact bytes, an untrusted workflow identity, wrong source ref or mismatched digest are rejected.
- Evidence is retained and the release gate blocks on missing or invalid attestations.

**Conclusion:** ASTON has a useful SBOM and CI foundation, but Build L3 remains unproven. The next change should be a narrowly scoped, separately reviewed release-attestation pipeline—not a migration or a rewrite of the working ASTON OS runtime.
