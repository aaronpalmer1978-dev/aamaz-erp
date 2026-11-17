"""Launch one loopback worker and a fresh synthetic fixture; no external services."""
import os
from pathlib import Path
import secrets
import sys
from tempfile import TemporaryDirectory
import time

import jwt

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'backend'))


def token(kind, actor, key):
    now = int(time.time())
    return jwt.encode({'sub': actor, 'iss': 'marketnexa-synthetic-local', 'aud': f'support-{kind}',
                       'iat': now, 'exp': now + 3600}, key, algorithm='HS256')


def configure(path):
    os.environ['SUPPORT_LOCAL_ENABLED'] = '1'
    os.environ['SUPPORT_LOCAL_DATA'] = str(path)
    os.environ['SUPPORT_LOCAL_TENANT_KEY'] = secrets.token_hex(32)
    os.environ['SUPPORT_LOCAL_OPERATOR_KEY'] = secrets.token_hex(32)


if __name__ == '__main__':
    import uvicorn
    with TemporaryDirectory(prefix='marketnexa-support-synthetic-') as data:
        configure(Path(data) / 'database')
        print('SYNTHETIC tokens only. One hour expiry; no real identity or tenant access.', flush=True)
        actors = [('AAMAZ Owner','tenant','20000000-0000-4000-8000-000000000001'),
                  ('AAMAZ Staff','tenant','20000000-0000-4000-8000-000000000002'),
                  ('AAMAZ Admin (own tickets only)','tenant','20000000-0000-4000-8000-000000000003'),
                  ("Smiddy Owner",'tenant','20000000-0000-4000-8000-000000000004'),
                  ('Support Lead','operator','30000000-0000-4000-8000-000000000001'),
                  ('Assigned Agent','operator','30000000-0000-4000-8000-000000000002')]
        for label, kind, actor in actors:
            print(f'{label}: {token(kind, actor, os.environ[f"SUPPORT_LOCAL_{kind.upper()}_KEY"])}', flush=True)
        print('Tenant UI: http://localhost:5173/support-local.html\nOperator UI: http://localhost:5173/support-operator.html', flush=True)
        uvicorn.run('support_app:app', host='127.0.0.1', port=8013, workers=1, access_log=False)
