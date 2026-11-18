"""Offline application tests: no inherited credentials, .env or remote sockets."""
import socket
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'backend'))


@pytest.fixture(autouse=True)
def offline(monkeypatch):
    # asyncio on Windows creates its event-loop self-pipe over loopback. Allow
    # only that local transport; all non-loopback network access stays blocked.
    socket_connect = socket.socket.connect
    socket_connect_ex = socket.socket.connect_ex

    def require_loopback(address):
        host = address[0] if isinstance(address, tuple) and address else None
        if host not in {'127.0.0.1', '::1'}:
            raise AssertionError('Non-loopback network access is forbidden in unit tests')

    def deny_remote(self, address):
        require_loopback(address)
        return socket_connect(self, address)

    def deny_remote_ex(self, address):
        require_loopback(address)
        return socket_connect_ex(self, address)

    monkeypatch.setattr(socket.socket, 'connect', deny_remote)
    monkeypatch.setattr(socket.socket, 'connect_ex', deny_remote_ex)
    import auth
    settings = auth.Settings(
        _env_file=None,
        supabase_url='https://supabase.invalid',
        supabase_publishable_key='test-public-key',
        supabase_secret_key=None,
    )
    monkeypatch.setattr(auth, 'get_settings', lambda: settings)
    # Modules import this function directly; replace each reference too.
    import access_management, accounting, inventory, invitation_onboarding, main, market_events, products, product_costing, product_templates, procurement_plans, sales, temporary_access, user_profiles, users
    for module in (access_management, accounting, inventory, invitation_onboarding, main, market_events, products, product_costing, product_templates, procurement_plans, sales, temporary_access, user_profiles, users):
        monkeypatch.setattr(module, 'get_settings', lambda: settings)
    async def temporary_access_disabled(_token=None):
        return False
    monkeypatch.setattr(users, 'is_temporary_access_enabled', temporary_access_disabled)
    monkeypatch.setattr(temporary_access, 'is_temporary_access_enabled', temporary_access_disabled)
    main.app.dependency_overrides.clear()
    yield
    main.app.dependency_overrides.clear()
