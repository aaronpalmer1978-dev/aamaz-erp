# P5 — Synthetic Inventory Draft Workbench

## Source and authority

This work is authorized under P5 approval records in Development Knowledge commit `1d31e3289955a85fc2039b99b36945fd3282b1ec` and Task Board commit `5321c345224cde3628f4b3146c7dd3ebbdc358d3`. The implementation branch starts from C6-passed PR #72 head `d2a8f955472dad8c42cf9cbda327f817d13d8abd` and remains a draft stacked on that synthetic preview.

## Operator workflow

The local demo combines Opening Stock preparation and stocktake/discrepancy work in an accessible tabbed Inventory Draft Workbench. Tenant and synthetic role selections are shared across both tabs. Each tab loads and persists only its tenant-keyed browser-local synthetic state.

Stocktake preparation supports:

- **Full:** every synthetic item for the tenant at one selected location.
- **Quick:** a selected subset of synthetic items at one selected location.
- **Custom:** explicit synthetic item/location pairs, which may span locations.

Counts keep an empty string for “not counted”; the string `0` is a recorded zero. Count explanations are optional, line-scoped, limited to 500 characters and locked with reviewed drafts. Owner/Admin can return a reviewed draft to editing with an optional correction note. If its expected fixture version is stale, the old draft remains stale after return; operators must create a fresh draft to compare against current fixtures.

Discrepancy previews compare only versioned synthetic expected quantities. The aggregate summary reports counts of discrepant item/location lines by location. It does not combine unlike item quantities or assign a parent/aggregate quantity to variants.

## Integration and safety boundary

This work adds no shared API, database schema, migration, RPC or live Inventory connection. There is no stock submission, approval/posting, adjustment, movement, balance update, reservation, payment, valuation or accounting path. Browser storage keys and validated payloads remain tenant-partitioned synthetic demo data. No hosted or live data was accessed.

The Stage 2 review/correction interface and idempotent posting verification remain conditional on C1 providing a verified combined source baseline and pinned inventory contracts. Migration 049 remains excluded. Any shared migration, RPC or contract change routes through C1. No variant-tracking, valuation, manufacturing-consumption or reconciliation policy is introduced here.

## Verification

Local validation on the implementation source passed: stocktake **25/25**, Opening Stock **16/16**, barcode **7/7**, frontend build, and `git diff --check`. Lint exited successfully with eight existing warnings in unrelated files. Developer tests do not replace independent Codex 6 exact-head QA.
