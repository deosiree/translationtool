<!--
Sync Impact Report
Version change: initial placeholder -> 1.0.0
Modified principles: five project principles established from the existing repository rules
Added sections: project constraints, change workflow
Removed sections: unused example placeholders
Follow-up TODOs: none
-->
# Translation Tool Constitution

## Core Principles

### I. Existing Repository Rules Remain Authoritative
Requirements and plans MUST follow the repository root `AGENTS.md` and the applicable
documents in `translation/docs/`. This constitution summarizes those rules for Spec Kit;
it does not supersede them. When guidance conflicts, follow the higher-priority repository
source and record the mismatch for correction.

### II. Respect Module Ownership
New backend capabilities MUST default to `terminology-agent/` (Python). The Java service
`translationtoolservice/` is a maintenance surface for necessary fixes or changes to existing
Java contracts. Frontend work belongs in `translation/` and follows its current architecture
and component conventions. A UI location alone does not justify expanding the Java surface.

### III. Specify Behavior Before Technical Design
Specifications MUST describe user goals, observable behavior, boundaries, edge cases, and
testable acceptance criteria. They MUST distinguish source-backed requirements from
assumptions and unresolved decisions. Implementation choices belong in a later plan unless
an existing repository constraint already settles them.

### IV. Prefer the Smallest Clear Design
Use the existing module boundaries and local patterns. Keep responsibilities separate,
avoid duplicated business rules, and do not add abstractions or defensive fallback paths
without a concrete need. Keep human-facing candidate specifications in `translation/humanDocs/`
until the product owner accepts them into the active product documentation.

### V. Protect Data and Prove Changes
Secrets MUST remain outside version control. Changes MUST preserve unrelated user work and
follow the applicable intake lane, validation matrix, and quality loop. Completion claims
MUST cite command output or other admissible evidence; a specification-only change does not
claim that the described feature has been implemented.

## Project Constraints

- The product has a Vue 3 frontend, a legacy Java service, and a Python Agent backend. Follow
  `translation/docs/ARCHITECTURE.md` and the relevant decision records for current boundaries.
- API requests belong in the frontend API layer. Shared state belongs in stores; complex
  business behavior belongs in composables or the relevant backend module.
- Keep credentials in environment configuration and out of documents and source control.

## Change Workflow

- For repository changes, run the Windows Harness bootstrap and classify the work through
  `translation/docs/FEATURE_INTAKE.md` before editing.
- Use the selected lane's story and validation artifacts when required. Do not create
  implementation stories for candidate specifications that have not been accepted.
- Before declaring work complete, follow `translation/docs/QUALITY_LOOP.md` and report the
  exact checks run and any verification boundary.

## Governance

This file is a Spec Kit aid derived from the repository's active rules. `AGENTS.md`, the
applicable `translation/docs/` documents, and accepted architecture decisions remain the
governing sources. Amend this file when those sources change in ways that affect Spec Kit
workflows; do not introduce policy here that has not been accepted in those sources.

**Version**: 1.0.0 | **Ratified**: 2026-11-23 | **Last Amended**: 2026-11-23
