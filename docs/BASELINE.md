# OSPS Baseline — ASTON OS

**Assessment date:** 2026-12-06  
**Baseline version assessed:** [OSPS Baseline v2026.08.28](https://baseline.openssf.org/versions/2026-08-28.html)  
**Target:** Level 1  
**Assessment type:** Internal evidence-based self-assessment; not an OpenSSF certification or independent audit.

> **Current conclusion: ASTON OS cannot claim OSPS Baseline Level 1.** The repository is intentionally private and the source is proprietary. The current Level 1 baseline requires a publicly readable source repository (OSPS-QA-01.01) and an OSI/FSF-compliant open-source license for source and released assets (OSPS-LE-02.01/02.02). Those requirements conflict with the current private/proprietary posture. This document records the gaps; it does not recommend changing repository visibility or licensing to obtain a badge.

## Executive summary

| Area | Evidence observed | Assessment |
|---|---|---|
| Access control | Workflow permissions are read-only by default; repository MFA, collaborator defaults, branch rules not verified | Partial / verify settings |
| Build & release | CI validates untrusted inputs only where explicitly implemented; CI runs tests and dry-runs; no complete evidence for all Level 1 controls | Partial |
| Documentation | SECURITY.md exists; CONTRIBUTING.md, CODE_OF_CONDUCT.md and release user guides not found at repository root | Gaps |
| Governance | No public discussion channel or contribution policy located; repo is private | Gaps / incompatible with public-project baseline |
| Legal | LICENSE states proprietary/confidential and all rights reserved; package.json declares UNLICENSED | **Fail — incompatible** |
| Quality | package.json declares dependencies; CI workflows and history exist; repository private | **Fail — QA-01.01** |
| Vulnerability management | SECURITY.md provides private GitHub Security Advisory reporting path | Partial; external accessibility/contact must be checked |

## Level 1 control mapping

Status meanings:
- **PASS (evidence):** repository artifact directly demonstrates the requirement.
- **PARTIAL:** some evidence exists, but coverage or enforcement is incomplete/unverified.
- **FAIL / BLOCKED:** observed state conflicts with the requirement.
- **VERIFY:** depends on GitHub/org settings or operational evidence not visible in repository files.

| Control | Level 1 requirement (summary) | ASTON evidence / gap | Status |
|---|---|---|---|
| OSPS-AC-01.01 | MFA for access to sensitive authoritative-repository resources | GitHub MFA enforcement for every maintainer/collaborator is an account/org setting; not verified through repository files | VERIFY |
| OSPS-AC-02.01 | Explicit manual permission assignment or lowest privilege by default for new collaborators | Workflow-level `permissions: contents: read` is least-privilege CI evidence, but does not prove repository collaborator invitation defaults | PARTIAL |
| OSPS-AC-03.01 | Prevent direct commits to primary branch | CI is configured for push and pull_request; this does not enforce branch protection or PR-only changes. Ruleset/branch protection not verified | VERIFY |
| OSPS-AC-03.02 | Require explicit confirmation before deleting primary branch | GitHub branch deletion protection/ruleset not verified | VERIFY |
| OSPS-BR-01.01 | Sanitize and validate untrusted pipeline metadata | Workflow uses GitHub expressions for refs/SHA and runs scripts; no complete audit of all metadata-to-shell/data paths has been performed | PARTIAL |
| OSPS-BR-01.03 | Untrusted code snapshots must not access privileged CI credentials/assets | Cloudflare CI declares read-only contents permission and no deploy credentials in the inspected workflow; audit all workflows, environments and repository secrets before passing | PARTIAL |
| OSPS-BR-03.01 | Official project-channel URIs delivered only over encrypted channels | README links inspected use HTTPS; full URI inventory and redirect policy not audited | PARTIAL |
| OSPS-BR-03.02 | Official distribution channels protected by authenticated encrypted channels | GitHub HTTPS delivery is available; release/distribution channel configuration and signed release process not evidenced | PARTIAL |
| OSPS-BR-07.01 | Prevent unencrypted sensitive data from being stored in VCS | SECURITY.md prohibits committing secrets and CI has a Secret Leak Scan (historical green status); scan coverage/history and false-negative handling need evidence | PARTIAL |
| OSPS-DO-01.01 | On release, provide user guides for all basic functionality | README has setup, endpoint and feature descriptions, but completeness as a release user guide is not established; no release inventory reviewed | PARTIAL |
| OSPS-DO-02.01 | On release, provide defect-reporting guide | SECURITY.md explains vulnerability reporting; ordinary defect reporting path/guide not found | PARTIAL |
| OSPS-GV-02.01 | Provide one or more mechanisms for public discussions | Repository is private; no public discussion forum/channel evidenced | FAIL / BLOCKED |
| OSPS-GV-03.01 | Explain contribution process or state public contributions are not accepted | CONTRIBUTING.md not found. Add an explicit policy, including if contributions are not accepted | FAIL |
| OSPS-LE-02.01 | Source license meets OSI Open Source Definition or FSF Free Software Definition | LICENSE says proprietary/confidential, all rights reserved; package.json says UNLICENSED | **FAIL — intentional proprietary posture** |
| OSPS-LE-02.02 | Released software assets license meets OSI/FSF definition | Same proprietary license; no separate permissive/open-source release licensing evidence | **FAIL — intentional proprietary posture** |
| OSPS-LE-03.01 | Source license maintained in LICENSE/COPYING/LICENSES/ or LICENSE/ | LICENSE exists, but its proprietary terms do not satisfy LE-02.01 | PARTIAL (location PASS; substance FAIL) |
| OSPS-LE-03.02 | License for released assets included alongside release assets | No release package/license inclusion evidence inspected | VERIFY |
| OSPS-QA-01.01 | Source repository publicly readable at static URL | Repository is private by explicit product-owner decision | **FAIL / BLOCKED** |
| OSPS-QA-01.02 | Publicly readable change history identifies changes, authors and dates | Git history exists but is not publicly readable while repository is private | **FAIL / BLOCKED** |
| OSPS-QA-02.01 | Dependency manifest lists direct language dependencies when supported | package.json and lockfile-backed npm workflow; package.json declares direct dependencies | PASS (manifest evidence; verify lockfile committed) |
| OSPS-QA-04.01 | For multi-repository projects, document all project codebases | Related private core / public SDK / other codebases are not comprehensively inventoried in this repository | VERIFY / likely gap |
| OSPS-QA-05.01 | No generated executable artifacts in VCS | No repository-wide artifact scan performed for this assessment | VERIFY |
| OSPS-QA-05.02 | No unreviewable binary artifacts in VCS | No repository-wide binary inventory performed for this assessment | VERIFY |
| OSPS-VM-02.01 | Documentation includes security contacts | SECURITY.md links to private GitHub Security Advisories but notes external reporters may not have access; no accountable external contact is listed | PARTIAL |

## Evidence inspected

- `.github/workflows/cloudflare-ci.yml`: GitHub Actions workflow triggers on pull requests to main and selected pushes; job permissions are `contents: read`; runs TypeScript checks, security/observability/adversarial tests and Wrangler dry-runs. These are CI validations, not production deployment evidence.
- `.github/workflows/supply-chain-assurance.yml`: dependency audit, SPDX SBOM generation/validation, Worker dry-run bundle, artifact upload, separate SLSA attestation and independent verification configured for spec 1.2 / policy level 2.
- `package.json`: direct dependencies and test scripts; package metadata currently declares `"license": "UNLICENSED"`.
- `SECURITY.md`: private vulnerability-reporting route, scope, testing rules and credential handling.
- `LICENSE`: proprietary and confidential, all rights reserved.
- `README.md`: project overview, setup and endpoint documentation; existing SLSA policy-level-2 and OpenSSF Scorecard/Best Practices badges.

## Required remediation plan (without changing privacy or licensing)

These actions improve operational security but **cannot remove the public-readability and open-source-license blockers** while ASTON remains private/proprietary.

1. Verify GitHub MFA enforcement for all maintainers and collaborators.
2. Inspect primary-branch ruleset: require PRs, block direct pushes, protect branch deletion, and document authorized bypasses.
3. Audit every workflow for untrusted PR metadata/code, shell interpolation, token scope, environment secrets and privileged runners.
4. Add `CONTRIBUTING.md` that clearly states whether contributions are accepted; add a defect-reporting guide distinct from vulnerability disclosure.
5. Add an accountable security contact and confirm the reporting channel is usable by the intended reporters.
6. Inventory related codebases and repositories without moving or migrating any project.
7. Verify tracked files for generated executables and unreviewable binaries.
8. Review release packaging so each distributed asset carries its applicable license and user documentation.
9. Reassess every control against the exact current baseline version before publishing a dated self-attestation.

## Badge policy

Do not display an “OSPS Baseline Level 1 compliant” badge or claim Level 1. The OpenSSF FAQ states projects may self-attest, but the status is point-in-time and is not an independent certification. If ASTON's private/proprietary model remains unchanged, publish this gap assessment without claiming conformance.

## References

- [OSPS Baseline v2026.08.28 — current control catalog](https://baseline.openssf.org/versions/2026-08-28.html)
- [OSPS Baseline FAQ — self-attestation and limits](https://baseline.openssf.org/faq)
- [OSPS Baseline release notes](https://baseline.openssf.org/release_notes)
