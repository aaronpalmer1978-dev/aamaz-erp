# Validation milestone: audit baseline

This package adds validation and repairs the missing browser Supabase client. It does not implement temporary roles. It also fixes profile PATCH omission handling and malformed access-management RPC responses. Existing backend role rules and all SQL migrations are unchanged.

## Run locally

Use Python 3.12 and Node 24. From the repository root:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --require-hashes -r requirements-test.lock
.\.venv\Scripts\python.exe -m compileall -q backend
.\.venv\Scripts\python.exe -m pytest -ra
cd frontend
npm ci --ignore-scripts
npm run lint
npm run build
npm audit --audit-level=high
```

On Linux/macOS, use `python3.12` and `.venv/bin/python` in place of the Windows commands. Tests use synthetic identities, dependency overrides and mocked HTTP responses. They override settings with `_env_file=None` and forbid socket connections; no Supabase credentials are required. The build requires no actual configuration because Vite only emits the client code. To run the application interactively, copy `frontend/.env.example` to `frontend/.env.local` and configure a development project's URL and publishable key. Never put service-role or secret credentials in a frontend file or VITE variable.

`backend/requirements.txt` pins direct dependencies selected for this audit. It does not establish the versions used on the original Windows machine. `requirements-test.lock` pins the transitive validation environment with hashes. Regenerate it deliberately after dependency review using `uv pip compile requirements-test.txt --python-version 3.12 --universal --generate-hashes --output-file requirements-test.lock`.

## What a green workflow means

The backend imports, compiles, and passes the baseline API/JWT checks; the frontend lints, builds and passes the dependency advisory threshold. Lint warnings currently remain visible and do not fail CI. The regression tests for A05 and A06 in AUDIT.md now pass; no expected-failure markers remain.

This is an initial regression gate, not complete security certification. RLS policies, RPC privileges, SQL transaction rollback, audit writes, concurrent access changes, actual Supabase response behavior, end-to-end authentication and temporary-role expiry are not verified by these tests. No automated database operations or production secrets are included in this workflow.

## Applying the package

Create a feature branch from your actual development branch before copying the complete files. Compare the package with your current local work; do not overwrite uncommitted changes blindly. The delivered ZIP contains the entire updated source snapshot, not patches. Preserve local environment files separately; none are included.

Run the commands above before proposing a commit. The new GitHub workflow becomes available when these files are pushed; it has not been installed or executed remotely by this session. Branch protection and required checks must be enabled in GitHub settings after the first successful run. Those settings are not changed by adding this file.
