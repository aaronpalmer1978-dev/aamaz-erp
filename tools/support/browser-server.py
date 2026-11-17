"""Disposable loopback server for browser acceptance tests only."""
from pathlib import Path
from tempfile import TemporaryDirectory
import os
import sys

import uvicorn

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'backend'))
with TemporaryDirectory(prefix='marketnexa-support-browser-') as directory:
    os.environ.update(SUPPORT_LOCAL_ENABLED='1', SUPPORT_LOCAL_DATA=str(Path(directory) / 'database'),
                      SUPPORT_LOCAL_TENANT_KEY='synthetic-browser-tenant-key-not-real-0001',
                      SUPPORT_LOCAL_OPERATOR_KEY='synthetic-browser-operator-key-not-real-0002',
                      SUPPORT_LOCAL_ORIGINS='http://127.0.0.1:5174')
    uvicorn.run('support_app:app', host='127.0.0.1', port=8013, workers=1, access_log=False)
