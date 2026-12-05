# MarketNexa Local First-Run Operator Checklist

**Purpose:** A bounded local walkthrough for an authorized Owner to open the development application, review business setup, create one synthetic product/SKU, and prepare one manually entered price. This is an operator aid, not pilot or production acceptance.

## Source and operating boundary

- Product/catalog baseline: PR #97, exact head `13f7ef42071bf478106a77586fb6e54abffff4b9`.
- Package A integration boundary: PR #103, exact head `2c788de2360da4f84dd367faf2fefbcd76929cbf`.
- During the trial, the existing ERP Sheets remain the official business record. Do not access, export, import, reconcile, or change live Sheets as part of this local walkthrough.
- Use only the explicitly authorized local application and local synthetic/test inputs. Do not enter real business data unless separately authorized. Never put ABNs, contact values, credentials, access tokens, or private customer/supplier details in GitHub evidence.
- This checklist does not authorize POS, stock movements, checkout, payments, tax calculation, accounting posting, migration execution, hosted access, or production use.

## Before starting

- [ ] Confirm the application is the local development instance and its environment banner identifies the intended local/test mode.
- [ ] Record the app commit or PR head and local environment (browser/OS); do not record credentials or session tokens.
- [ ] Sign in using the authorized local Owner test account. Stop if the active business or role is uncertain; do not switch to another tenant to continue.
- [ ] Confirm no live service, hosted database, or live Sheets workbook is connected for this run.

## 1. Review local business setup

- [ ] Open **Administration → Business Settings** as the Owner.
- [ ] Confirm the displayed business is the intended local test business. Record only that the name/context was correct, not a real business identifier.
- [ ] Review the available profile fields: ABN, business contact email/phone, website, address, GST-registration flag, invoice prefix/due-days and invoice notes. Do not infer missing values or change a tax/business setting to make the walkthrough pass.
- [ ] If local synthetic setup values have been explicitly supplied, enter only those values and save once. Otherwise leave fields unchanged and record “setup values not supplied.”
- [ ] Verify the success state by reloading the settings page and checking that the local values persisted. Capture a redacted screenshot only if needed.

**Capture:** local app head/environment; Owner role confirmation; fields reviewed/changed by field name only; save/reload outcome; timestamp and timezone; sanitized error text if any. Do not capture field contents, ABN, email, phone, address, tokens, or business UUID.

## 2. Create one synthetic product/SKU

- [ ] Open **Inventory & Products → Products & SKUs**.
- [ ] Search the local catalog for the planned synthetic SKU before creating it. If it already exists, select and inspect that row; do not create a second copy.
- [ ] Create one clearly synthetic, unique SKU and product name. Use only the Owner-provided local test values; avoid names that identify a real product or customer.
- [ ] Keep stock tracking off for this walkthrough. Do not add opening quantity, location, transfer, stocktake, or adjustment.
- [ ] Submit once, then search for the exact SKU and confirm one product row exists. Record the result using the synthetic SKU only.

**Capture:** synthetic SKU, product creation result, whether one matching row is present, and any sanitized validation message. Do not capture tenant IDs, authorization headers, or full API payloads.

## 3. Prepare one manual price entry

- [ ] Open **Product Costing → Update an existing SKU price** and select the synthetic SKU created above.
- [ ] Verify the selected SKU/name before entering anything. The current UI’s saved-price workflow requires a dated estimate, batch inputs, an explicit tax class, a price preview, a reason, and then a save; it is not a tax-free standalone price form.
- [ ] Enter only Owner-approved local synthetic price/estimate inputs. Do not infer a tax class, registration status, GST rate, cost rate, or effective date. Do not calculate or validate tax as part of this checklist.
- [ ] **Stop before preview or save** unless the necessary synthetic business values and tax classification have been explicitly approved for this local run. If approved values are already supplied, follow that separate instruction and record only the synthetic price workflow result, not tax calculations or real values.
- [ ] If a save is separately authorized, submit once and verify the saved price/history for the same SKU before considering a retry. Do not change the idempotency key or repeat a timed-out write until the saved history has been checked.

**Capture:** selected synthetic SKU, whether the form was reached, whether the stop condition applied, save outcome only when separately authorized, and sanitized errors. Do not include a real price, cost, tax rate/class decision, or business value in GitHub.

## Failure reporting and retry safety

- Report a failure on the active local development task/PR or Issue #34 with the exact source head, step number, expected vs. observed behavior, timestamp/timezone, browser/OS, and sanitized error text. Attach screenshots only after redacting all business/contact values and identifiers.
- Never include passwords, JWTs, API keys, request authorization headers, ABN, phone, email, street address, customer/supplier data, or raw database/API payloads.
- For a timeout or ambiguous write, reload and search the exact synthetic SKU or price history first. If a record exists, do not resubmit. If the result remains uncertain, stop and report it; avoid a duplicate product or price version.

## Stop conditions

Stop immediately if the app is connected to hosted/live services; the active business/Owner identity is uncertain; a real business value is requested but not specifically authorized; a duplicate SKU or ambiguous write is found; a workflow requests stock, POS, checkout, payment, tax calculation, or accounting posting; or the UI response suggests an unexpected persistent effect. Report the sanitized evidence and wait for the responsible workstream to clarify.

## Explicit exclusions

This checklist does not test or authorize POS, stock movement, opening stock, stocktake, checkout, payment processing, tax calculation, accounting/GL posting, production data entry, live Sheets access, hosted service use, merge, or deployment.
