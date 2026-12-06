# ASTON OS — SLSA Build L3 Builder Evaluation

**Status:** evaluation proposal; not an implementation or certification  
**Evaluation date:** 2026-12-06  
**Repository:** `adminastonpay-blip/agente-OS-15.5-hector-zapata`  
**Baseline commit:** `937ecf5fef57fdcc68f18d89362c05f93a4d7018`  
**Scope:** compare hosted build options for a separate release-artifact path while preserving the existing SLSA 1.2 / Build L2 workflow.

## 1. Executive decision

**Preferred candidate for a bounded proof of concept: Google Cloud Build + Artifact Registry (Node.js/npm package).**

This is a candidate, not an approval to connect Google Cloud, create resources, grant IAM roles, add credentials, publish packages, or change release/deployment behavior.

The existing GitHub Actions pipeline must remain unchanged and continue to be the baseline. The proof of concept, if separately approved, must build a non-production test artifact from a fixed commit, publish only to a test Artifact Registry npm repository, capture the builder-produced provenance, and verify it independently. It must not deploy to Cloudflare or Shopify.

## 2. Current ASTON baseline

The inspected `.github/workflows/supply-chain-assurance.yml` currently:

- installs dependencies using `npm ci --ignore-scripts`;
- runs `npm audit --audit-level=moderate`;
- generates and validates an SPDX SBOM;
- builds the Worker bundle using `wrangler deploy --dry-run`;
- hashes and uploads SBOM and Worker bundle evidence;
- invokes a separate attestation workflow and independently verifies its signature, source, branch, builder and subjects;
- configures the verifier with SLSA spec `1.2`, level `2`.

This remains the working baseline. Do not change its policy level, remove its jobs, or replace it as part of the L3 evaluation.

## 3. Candidate comparison

| Candidate | Private GitHub repo / current plan | L3 evidence | ASTON fit | Decision |
|---|---|---|---|---|
| GitHub Actions + native Artifact Attestations + reusable workflow | Native attestations for private repositories require GitHub Enterprise Cloud; Free/Pro/Team support is limited to public repositories | GitHub documents an L3 path using a reusable workflow that owns both build and attestation steps | Technically attractive, but unavailable under the currently documented private + Free constraints | Do not change visibility or plan for this |
| `slsa-github-generator` | GitHub workflow-based; private-repo entitlement and current compatibility would need separate validation | Historically designed for SLSA provenance generation | The project README reports that it is no longer actively maintained; unsuitable as a new critical dependency without a maintenance/security review | Do not adopt |
| Google Cloud Build + Artifact Registry | Cloud Build supports GitHub connections including private repositories | Google documents SLSA provenance meeting Build L3 assurance for supported Artifact Registry artifacts | Node.js/npm packages are explicitly supported; Worker bundle needs a carefully defined package/release boundary | **Preferred bounded PoC candidate** |
| FRSCA | Availability and private-source integration need confirmation | OpenSSF SLSA getting-started page currently describes FRSCA as not generally available and potential Build L2 | Not a practical L3 path for this evaluation | Defer |
| Self-managed runner / generic hosted CI | Depends on provider and configuration | Hosted execution alone does not prove L3 isolation or protected signing | More operational burden; evidence must be independently established | Reject for now |

## 4. Why Google Cloud Build is the leading candidate

Official Google documentation states:

1. Cloud Build can connect to GitHub repositories through Cloud Build repositories (2nd gen) or Developer Connect, including private source repositories.
2. Cloud Build generates SLSA provenance for artifacts stored in Artifact Registry. Its documented supported non-container artifact flows include standalone Node.js/npm packages.
3. For Node.js, the documented workflow builds the package, uploads it to an Artifact Registry npm repository, and can enable provenance generation using `requestedVerifyOption: VERIFIED`.
4. Google documents Cloud Build provenance as meeting SLSA Build L3 assurance based on SLSA provenance specifications v0.1 and v1.0.

**Important boundary:** Google documents automatic provenance generation only for artifacts stored in Artifact Registry. A Wrangler dry-run directory or a generic ZIP uploaded as an ordinary build artifact is not automatically covered by that claim. The Worker release output would need an explicit, deterministic package boundary and must be published as a supported npm package (or another explicitly supported artifact type) before the native provenance claim can be considered.

**Compatibility gate:** the current ASTON verifier policy is configured for SLSA spec 1.2 / level 2. Cloud Build's cited documentation describes provenance based on v0.1 and v1.0. Before any integration, a disposable test must establish whether the exact Cloud Build provenance predicate and builder identity can be independently verified under ASTON's intended policy. Do not weaken the existing verifier from spec 1.2 to accept a different predicate merely to make a test pass. If policy compatibility cannot be demonstrated, record the mismatch and stop.

## 5. Cost and operational implications

Cloud Build's published pricing currently states:

- 2,500 build-minutes per billing account per month are free for the eligible `e2-standard-2` machine type in the default pool;
- additional `e2-standard-2` build time is listed at USD 0.006 per minute;
- queued time is not charged as build time;
- new customers may be eligible for USD 300 in credits, subject to Google's terms.

The free build-minute allowance does **not** mean the entire pipeline is free. Artifact Registry storage, network egress, logs, other Google Cloud services, taxes, and any non-default/private pool usage must be checked against the current regional price sheet before enabling billing. No cost estimate can be finalized until package size, retention, build frequency, region and artifact download path are known.

The GitHub-to-Google connection also requires an authenticated GitHub App/connection and Google Cloud IAM setup. Google documentation describes storing connection credentials in Secret Manager. Use a dedicated robot/service identity with least privilege; do not use a personal broad-scope token if a supported GitHub App connection can be used. Do not create or grant anything during this evaluation.

## 6. Proposed isolated proof of concept

Only after explicit approval and confirmation of an existing Google Cloud billing/project context:

1. Create a dedicated test-only Artifact Registry npm repository in a selected region; no production or ASTON runtime resources.
2. Connect only the private ASTON repository using the supported GitHub App integration, restricted to the minimum repository access.
3. Pin the source to an exact commit and use a reviewed, immutable build configuration.
4. Build a deterministic, versioned test package containing the exact Worker bundle and a manifest; include source commit, package version and SHA-256 digest.
5. Generate an SPDX SBOM from the same lockfile/dependency graph and bind its digest to the same test release record.
6. Enable Cloud Build's required provenance verification setting and publish the package to the test Artifact Registry repository.
7. Retrieve the provenance independently. Verify source URI, exact commit, builder ID, invocation, package digest and predicate. Retain the verifier version and output.
8. Execute negative tests: modified package bytes, wrong source commit, wrong repository, wrong builder identity, missing provenance, altered SBOM digest and wrong predicate must all fail closed.
9. Confirm that no build step can access signing material, that separate builds cannot influence one another, and that the platform's documented isolation guarantees apply to the exact build mode used.
10. Do not deploy the package. Keep the current Cloudflare production and staging flows untouched.

## 7. Acceptance criteria — no SLSA L3 claim before all pass

- A named, versioned Worker release package has an immutable SHA-256 digest.
- The builder itself generates signed provenance for that exact package.
- The provenance identifies the exact repository, source commit, build definition, builder and invocation.
- Build isolation and protection of provenance-signing material are demonstrated for the selected platform.
- The exact SBOM is cryptographically bound to the same release package.
- An independent verifier accepts the valid package and rejects every negative test.
- The verification policy is explicit, versioned and fail-closed.
- Artifact, provenance, SBOM, digest manifest, build logs and verifier report have a documented retention and retrieval process.
- Cost, data residency, IAM, retention and incident-response ownership are approved.

Until all criteria are demonstrated, public wording must remain: **“SLSA Build L3 evaluation in progress; L3 not achieved.”**

## 8. Security and change-control boundaries

- No change to the current L2 workflow or its verifier policy.
- No ASTON OS 15.5 migration, runtime code refactor, or change to Control Gate, SafetyInterlock, AUPC, or other application components.
- No GitHub visibility/plan change.
- No Google Cloud project creation, API enablement, billing activation, GitHub App installation, IAM grant, Secret Manager secret, or Artifact Registry resource without separate explicit approval.
- No new repository credentials, long-lived signing keys, or secrets in GitHub.
- No Cloudflare Worker/VPC/DNS/binding/secret changes or deployments.
- No Shopify theme publication or production release.
- No SLSA certification or compliance claim based solely on a green CI run.

## 9. Official references

- SLSA getting started and builder guidance: https://slsa.dev/how-to/get-started
- SLSA Build requirements v1.2: https://slsa.dev/spec/v1.2/build-requirements
- GitHub Artifact Attestations plan restrictions: https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/use-artifact-attestations
- GitHub reusable workflow L3 guide: https://docs.github.com/en/actions/how-tos/secure-your-work/use-artifact-attestations/increase-security-rating
- Cloud Build SLSA provenance and limitations: https://docs.cloud.google.com/build/docs/securing-builds/generate-validate-build-provenance
- Cloud Build Node.js/npm package build and provenance: https://docs.cloud.google.com/build/docs/building/build-nodejs
- Cloud Build private GitHub repository connection: https://docs.cloud.google.com/build/docs/automating-builds/github/connect-repo-github?generation=2nd-gen
- Cloud Build pricing: https://cloud.google.com/build/pricing
