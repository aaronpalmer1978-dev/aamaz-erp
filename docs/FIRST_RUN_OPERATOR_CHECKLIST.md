# MarketNexa Local First-Run Operator Checklist

**Purpose:** A bounded local walkthrough for an authorized Owner to complete AAMAZ business setup, create one product with its approved AAZ SKU, and save one final AUD gross catalog amount. The Owner has authorized real AAMAZ business/profile/product/price values in the local application only. This is not pilot or production acceptance.

## Source and operating boundary

- Product/catalog baseline: PR #97, exact head `13f7ef42071bf478106a77586fb6e54abffff4b9`.
- First-business setup source: PR #113, exact head `3981d0de197976b91eda75f92ab5db97ff2b3049`.
- Integrated first-run/gross-amount candidate: PR #115, exact head `3e4f1332d8aa0435efedc1f802ce968c7eb80341`; C6 scoped synthetic PASS: [review #6207061669](https://github.com/aaronpalmer1978-dev/aamaz-erp/pull/115#pullrequestreview-6207061669).
- During the trial, existing ERP Sheets remain the official business record and the source for the final gross selling amount. The Owner must provide/transcribe that amount into the local application; this checklist does not access, export, import, reconcile, or change live Sheets.
- Real AAMAZ profile, product and price values are authorized in the local application only after the local-target checks below pass. Keep all such values out of GitHub, logs, test output and screenshots. Never record credentials or access tokens.
- PR #115's connected Auth/PostgREST/browser acceptance is not verified. This local procedure must not proceed until the running browser, API and database targets are positively verified as local, not hosted.
- No POS, checkout, stock movement, sale, tax calculation/display, accounting posting, migration execution, hosted access or production use is included.

## Before starting

- [ ] Confirm the browser origin is a local development origin (`localhost` or `127.0.0.1`) and the application identifies the intended local environment.
- [ ] Verify the running source is PR #115 exact head or an explicitly approved descendant. In the browser, confirm the development origin is local. Check local stack status (for example, the local Supabase CLI status when that stack is used), then compare the browser API requests and backend's Supabase/PostgREST/database host settings against those local endpoints. Every layer must resolve to the local stack/service/container. A local browser origin or API alone is not proof that the database is local.
- [ ] Inspect only host/port/project labels and service status; never display, log, or share values containing passwords, tokens, or keys. If any endpoint cannot be independently matched to the local stack, do not sign in or enter data.
- [ ] If any API/database destination is remote, hosted, unclear, or cannot be independently confirmed local, stop before sign-in or data entry.
- [ ] Record the approved source head and local environment (browser/OS), not credentials, tokens, secret values, or business values.
- [ ] Sign in using the authorized local Owner account. Stop if the AAMAZ business context or Owner role is uncertain; do not switch tenants to continue.
- [ ] Confirm no live Sheets workbook is opened or connected for this run. The Owner supplies the final amount separately.

## 1. Complete or verify the AAMAZ Owner setup

- [ ] Sign in to the local app with the authorized Owner account. If AAMAZ Creations already exists in this local instance, select and verify that business; do not create another. If it does not exist, use the first-business setup once to create AAMAZ and its initial Owner membership.
- [ ] Enter the Owner-authorized AAMAZ legal/trading name, ABN/contact/address, country/currency/timezone and invoice profile values in the local setup form. Use the supplied values; do not guess or change tax-registration fields without Owner-provided values. The setup records configuration only and does not verify registration or calculate tax.
- [ ] Submit the first-business setup once. Confirm the resulting business context is AAMAZ Creations and role is Owner. Then open **Administration → Business Settings**, reload, and confirm the supplied profile values persisted locally.
- [ ] If setup or profile save fails or times out, sign in/reload and verify whether the business/profile exists before retrying. Do not create a second business or repeat an ambiguous setup submission.

**Capture:** verified local browser/API/database target labels, app head/environment, Owner role confirmation, field names changed, save/reload outcome, timestamp/timezone and sanitized error text. Do not capture actual field values, ABN, email, phone, address, tokens, database URLs or business UUID.

## 2. Create one real AAMAZ product and AAZ SKU

- [ ] Open **Inventory & Products → Products & SKUs**.
- [ ] Search for the Owner-selected AAMAZ product/SKU before creating it. If it already exists, inspect that row and do not create a duplicate.
- [ ] Create the one Owner-selected real AAMAZ product with its approved `AAZ` SKU and product details. Keep **Track stock** off.
- [ ] Submit once, then search for the exact SKU and confirm one product row exists with stock tracking off. Do not set an opening quantity, location, transfer, stocktake or adjustment.
- [ ] If creation fails or times out, reload and search the exact SKU before any retry. Retry only if the record is confirmed absent; stop if the result remains uncertain.

**Capture:** completion/duplicate-check result and whether exactly one product row with tracking off is present. Keep the actual SKU and product/business values out of GitHub, logs and screenshots. Do not capture tenant IDs, authorization headers or API payloads.

## 3. Save and verify one final gross AUD amount

- [ ] In the product row for the AAZ SKU, open **Set manual gross amount** (the dollar-sign action). Do not use Product Costing or any tax-aware price workflow.
- [ ] Confirm the dialog shows the intended SKU/product. Enter the final gross AUD amount provided/transcribed by the Owner from the official Sheets record. Do not access Sheets from this run, derive GST, select a tax class, or perform a tax calculation/display.
- [ ] Save once. The integrated UI saves and reloads the amount. Verify the reloaded value matches the Owner-supplied amount exactly to two decimal places.
- [ ] If the amount needs an update, use the final corrected amount supplied by the Owner from Sheets; save the update once, reload, and compare its exact two-decimal value again. Do not invent a test amount or use a second amount not supplied by the Owner.
- [ ] If save fails or times out, use **Reload saved amount** first. If the expected value is present, do not resubmit. If it is absent, retry once only after confirming the selected local product and entering the same Owner-supplied amount; stop if persistence remains ambiguous.

**Capture:** that the manual gross amount was saved and reloaded successfully, whether it matched to two decimal places, and sanitized error text. Keep the real amount, SKU, business/profile values and screenshots/logs containing them out of GitHub. Do not log or screenshot tax calculations (none are part of this flow).

## Failure reporting and retry safety

- Report a failure on the active local first-run PR or Issue #34 with the exact source head, step number, expected vs. observed behavior, timestamp/timezone, browser/OS, sanitized local target label, and sanitized error. Do not paste screenshots unless all real values and identifiers have been fully removed.
- Never include passwords, JWTs, API keys, request authorization headers, AAMAZ ABN/contact/address, product details, SKU, price, database/API payloads, or configuration containing credentials.
- For an ambiguous profile, product or amount write, reload and inspect the existing record first. If the requested value is present, do not resubmit. If absent, retry at most once after target and record identity are reconfirmed. Stop and report if the result remains uncertain; avoid duplicate product rows or amount updates.

## Stop conditions

Stop immediately if browser/API/database local targets cannot all be positively verified; any target is hosted/remote or uncertain; active AAMAZ/Owner identity is uncertain; a duplicate SKU or ambiguous write is found; the UI requests stock, POS, checkout, payment, tax calculation/display or accounting posting; or the response suggests an unexpected persistent effect. Report sanitized evidence and wait for the responsible workstream to clarify.

## Explicit exclusions

This checklist does not test or authorize POS, stock movement/opening stock, stocktake, checkout, payment processing, tax calculation/display, accounting/GL posting, production data entry, live Sheets access, hosted service use, merge, or deployment. It does not establish connected Auth/PostgREST/browser acceptance; that remains unverified pending C6 follow-up.
