"""Offline application tests: no inherited credentials, .env or remote sockets."""
import socket
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'backend'))


@pytest.fixture(autouse=True)
def offline(monkeypatch):
    def deny(*args, **kwargs):
        raise AssertionError('Network access is forbidden in unit tests')
    monkeypatch.setattr(socket.socket, 'connect', deny)
    monkeypatch.setattr(socket.socket, 'connect_ex', deny)
    import auth
    settings = auth.Settings(
        _env_file=None,
        supabase_url='https://supabase.invalid',
        supabase_publishable_key='test-public-key',
        supabase_secret_key=None,
        temporary_access_enabled=False,
    )
    monkeypatch.setattr(auth, 'get_settings', lambda: settings)
    # Modules import this function directly; replace each reference too.
    import access_management, invitation_onboarding, main, temporary_access, user_profiles, users
    for module in (access_management, invitation_onboarding, main, temporary_access, user_profiles, users):
        monkeypatch.setattr(module, 'get_settings', lambda: settings)
    main.app.dependency_overrides.clear()
    yield
    main.app.dependency_overrides.clear()
