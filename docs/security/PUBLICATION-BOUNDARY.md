# ASTON — Public Repository Publication Boundary

**Status:** Policy proposal for review  
**Scope:** Current public repository content and future contributions.

## Public repository may contain

- Product and architecture overviews that do not expose internal trust boundaries or operational configuration.
- Public API and SDK documentation intentionally designed for external use.
- Sanitized test, assurance, and supply-chain evidence with clearly stated scope.
- General security principles, public specifications, and non-sensitive development guidance.

## Keep out of public content

- Secret values, tokens, private keys, credentials, recovery codes, and credential-bearing examples.
- Live account, tenant, customer, operator, or infrastructure identifiers when not intentionally public.
- Internal hostnames, privileged endpoint maps, binding inventories, environment-specific configuration, and deployment instructions.
- Detailed incident reports, vulnerability exploitation paths, internal audit findings, and unremediated operational weaknesses.
- Private runbooks, access policies, emergency procedures, and sensitive business or legal records.

## Contribution review

Before publishing a change, review the complete diff and any generated artifacts for secrets, personal data, internal identifiers, environment configuration, and operational details. Run the repository's approved secret and dependency scans. A passing scanner is not a substitute for human review.

## Historical Git content

Updating or replacing a file on the current branch does not remove its previous contents from Git history, forks, clones, caches, or previously downloaded artifacts. This PR does not rewrite history and does not claim to remediate historical exposure.

If a credential may have been exposed, treat it as compromised and follow a separately approved rotation and incident-response process. If historical operational information must be removed, assess repository history, forks, releases, artifacts, and backups with GitHub's supported procedures and a separately approved plan. History rewriting is disruptive and is not authorized by this document.

## Approval and enforcement

This document is a proposed publication boundary. Repository owners must review and approve it before treating it as an enforced policy. It does not change repository visibility, access controls, branch protection, or automation settings.
