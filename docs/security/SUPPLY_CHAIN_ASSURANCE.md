# ASTON Supply Chain Assurance

## Scope

This document describes repository-level supply-chain controls for the private
ASTON OS 15.5 repository. It is an engineering status record, not a certification,
third-party audit, or claim that the deployed Cloudflare Worker has been
independently assessed.

## Controls present in the repository

- GitHub Actions CI performs TypeScript checks, security regression tests,
  AI Control Gate and recovery red-team tests, RAG tenant-isolation tests,
  Ed25519 attestation tests, and Wrangler production/staging dry-runs.
- Dependency Vulnerability Audit runs `npm audit --audit-level=moderate`.
- Secret Leak Scan runs Gitleaks against repository history.
- Scorecard supply-chain analysis is configured. Its result must be interpreted
  in light of private-repository/API permission limitations and is not treated
  as a substitute for the controls above.
- ASTON Supply Chain Assurance generates an SPDX SBOM, validates its structure,
  reports packages without asserted license metadata for manual review, and
  stores the SBOM plus SHA-256 digest as a workflow artifact.

## SLSA status — not yet Level 3

ASTON must not display an SLSA Build Level 3 badge or claim SLSA 3 compliance
at this stage.

The repository is private and uses GitHub Free. GitHub documents native
Artifact Attestations for private repositories as requiring GitHub Enterprise
Cloud. The repository therefore cannot rely on the native GitHub artifact
attestation path under its current plan and visibility.

SLSA Build Level 3 also requires more than a signed file or an SBOM. The build
platform must provide strong isolation between build runs and protect
provenance-signing material from user-defined build steps. The current
Cloudflare CI validates source and Wrangler dry-runs; it does not yet publish a
release artifact with independently verifiable SLSA Build Level 3 provenance.

The former SLSA GitHub Generator is no longer actively maintained. It is not
being introduced as a new security dependency.

## Current maturity statement

- Dependency vulnerability scanning: configured.
- Secret scanning: configured.
- Security regression tests: configured.
- SPDX SBOM generation and digest: configured by this change; execution evidence
  must be obtained from a successful workflow run.
- License metadata review: SBOM reports unknown/unasserted license metadata;
  human review is required before making a license-compliance claim.
- Build provenance: not yet generated for a distributable release artifact.
- SLSA Build Level 3: not achieved or claimed.

## Path to verifiable SLSA Build Level 3

1. Select a maintained, independently trusted hosted builder that explicitly
   meets SLSA Build Level 3 for the chosen artifact type.
2. Confirm it supports private source repositories without changing ASTON's
   repository visibility or moving the application to another repository.
3. Build a versioned release artifact through that builder, not through an
   ad-hoc developer workstation process.
4. Generate signed SLSA provenance from the trusted builder and publish the
   provenance alongside the exact artifact digest.
5. Verify provenance using the builder's documented verifier and enforce
   expected repository, source ref, workflow identity, builder identity,
   artifact name, and digest.
6. Preserve the existing Cloudflare Worker and configuration. No production
   deploy is part of supply-chain assurance CI.

Any external builder adoption, credential configuration, paid-plan change,
repository visibility change, or production deployment requires separate
review and approval.

## Operational boundaries

- No Cloudflare deployment is performed by this workflow.
- No D1, Durable Object, Queue, Workflow, or Wrangler binding is modified.
- No secrets are printed or uploaded.
- Workflow artifacts contain dependency metadata; treat them as internal
  repository evidence and do not publish them without review.
