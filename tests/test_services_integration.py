"""C1 integration checks for the pinned Services currency artifact."""

import hashlib
from pathlib import Path

from services import (
    MANIFEST_RELATIVE_PATH,
    MANIFEST_SHA256,
    canonical_manifest_bytes,
    load_currency_manifest,
)
from main import app


REPOSITORY_ROOT = Path(__file__).resolve().parents[1]


def test_pinned_currency_manifest_is_checked_in_and_digest_matches():
    artifact = REPOSITORY_ROOT / MANIFEST_RELATIVE_PATH
    raw = artifact.read_bytes()

    # Git may materialize CRLF on Windows; the contract hashes canonical
    # UTF-8/LF bytes, independently of checkout line endings.
    assert hashlib.sha256(canonical_manifest_bytes(raw)).hexdigest() == MANIFEST_SHA256
    assert load_currency_manifest() == {"AUD": 2}


def test_services_router_is_registered_in_fastapi_application():
    paths = set(app.openapi()["paths"])
    assert "/api/business/{business_id}/services" in paths
    assert "/api/business/{business_id}/services/{service_id}/pricing" in paths
