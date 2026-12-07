# ASTON — Documentation & Institutional Knowledge Control Standard

- **Document ID:** ASTON-GOV-DOC-001
- **Version:** 1.0
- **Date:** 2026-12-07
- **Classification:** Internal — Confidential
- **Status:** Proposed standard for founder approval
- **Owner:** Program Owner / Founder

## 1. Purpose

GitHub private repositories are ASTON's version-controlled documentary record for architecture, operating procedures, standards, decisions, requirements, evidence indexes and project continuity. Important knowledge must not exist only in chat, an individual laptop or an undocumented verbal decision.

This standard supports recovery of project context months later and enables a new engineer, operator, reviewer or adviser to understand what was decided, what is verified, what remains open and what is prohibited.

## 2. Source of truth

1. Editable Markdown or another appropriate source format in the private ASTON repository is the primary maintained document.
2. PDF exports are convenient read-only copies; they do not replace the editable source.
3. A chat summary is not a substitute for the repository record.
4. A merged document is version-controlled but is not automatically an approved corporate policy. Its header must state its approval status.
5. No assistant or contributor may claim a document is saved, merged, approved or current without verifying the exact repository path, branch/commit and PR state.

## 3. Required document metadata

Each maintained document should include:
- unique document ID;
- title;
- version;
- creation/update date;
- classification;
- owner/maintainer;
- status;
- scope and exclusions;
- related documents and decisions;
- review cadence or next review date;
- approval authority and approval record, when applicable.

## 4. Status vocabulary

Use consistent states and do not conflate them:

| State | Meaning |
|---|---|
| Proposed | Suggested direction; not approved |
| Draft | Work in progress; review required |
| In review | Submitted for explicit review |
| Approved | Approved by the named authority, with date/evidence |
| Implemented | Change exists in the relevant system |
| Tested | Named test was run on a named version; scope and result recorded |
| Production-verified | Exact deployed version/configuration and end-to-end behavior have dated evidence |
| Superseded | Replaced by a newer document; retain history and link replacement |
| Retired | No longer applicable; retain reason and date |

A document can be approved while the described capability is not implemented. A code change can be implemented while its operational readiness is unverified.

## 5. Versioning and change process

- Minor editorial clarification: increment patch/minor version according to impact and record change history.
- Material architecture, policy, scope or control change: create a new version and document the decision rationale.
- Use a dedicated branch and pull request for meaningful changes.
- PR description must state purpose, files, scope, exclusions, risks, evidence, reviewers and whether approval is required.
- Keep documentation-only changes separate from runtime, infrastructure, Shopify and legal execution changes.
- Do not merge a draft or mark it approved without explicit approval.
- Do not overwrite historical evidence; append a correction or superseding record.
- Link relevant issue/PR/commit and preserve a concise changelog.

## 6. Required record types

Maintain, as relevant:
1. Master program plan and phase/gate register.
2. Architecture decision records (ADRs) and diagrams.
3. Engineering and operator manuals/runbooks.
4. Security, privacy, AI governance and continuity policies.
5. Requirements, risks, control and compliance registers.
6. Test plans, test results and evidence indexes.
7. Incident records and postmortems.
8. Supplier and dependency inventories.
9. Legal/adviser review drafts and decision logs.
10. Release/change records and operational readiness checklists.

## 7. Evidence quality

Every factual assertion about implementation or operational status should identify its evidence:
- repository path and commit;
- CI workflow/run and commit SHA;
- sanitized runtime observation and timestamp;
- approval or review record;
- test artifact or independent report.

Use explicit labels such as designed, implemented, CI-tested, independently assessed and production-verified. Do not treat missing logs as a pass, a code file as proof of deployment, a hash as a signature, or a successful D1 probe as full platform health.

## 8. Security and privacy restrictions

Do not commit:
- passwords, API keys, access tokens, private keys or recovery codes;
- raw customer data, personal data not required for the record, or regulated data;
- signed legal documents or identity documents unless a specifically approved restricted storage policy exists;
- unredacted incident payloads or provider secrets.

Use sanitized evidence, secret references, access-controlled external records and data minimization. Restrict repository membership and review permissions periodically. Keep independent backups of critical documentation; GitHub is not the only copy.

## 9. Session closeout and restart protocol

At the end of each substantial ASTON work session, update or create a short record containing:
1. work performed and exact scope;
2. repository paths, branch, PR and commit references;
3. evidence collected and its limits;
4. decisions made and who approved them;
5. open questions, risks and dependencies;
6. items explicitly not done;
7. current gate and acceptance criteria;
8. one next safe action.

When resuming after a gap:
1. read the six-month master plan;
2. read the latest session closeout and relevant ADRs;
3. verify current GitHub state rather than trusting an old chat;
4. inspect evidence and unresolved blockers;
5. resume from the last gate actually passed;
6. do not infer approval from silence or a merged documentation PR.

## 10. Freeze and authorization control

The following are separate authorization domains and must not be inferred from a general request to continue documentation:
- source-code modification;
- Cloudflare account/configuration/resource changes;
- production deployment or data mutation;
- Shopify theme/page/content publication or editing;
- legal entity formation, filings, contracts, IP assignment or financial commitments.

Until a specific authorization is provided, documentary work and read-only inspection may proceed, but these actions remain frozen. Any proposed exception must state exact target, scope, risk, rollback and approval requirement.

## 11. Review cadence

- Each work session: closeout record.
- Weekly while active: open PRs, blockers, evidence and risk review.
- Monthly: gate and document review.
- Quarterly: owner/access, backup and document-retention review.
- After material incident or architecture change: update affected runbooks, ADRs and risk records.

## 12. Approval and status

This is a proposed internal standard. It becomes an approved ASTON policy only after explicit founder approval and a recorded approval date. Its presence in GitHub does not by itself establish enforcement or compliance.
