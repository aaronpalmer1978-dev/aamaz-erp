"""Offline application tests: no inherited credentials, .env or remote sockets."""
import socket
import sys
import threading
import inspect
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'backend'))


@pytest.fixture(autouse=True)
def offline(monkeypatch):
    original_connect = socket.socket.connect
    original_connect_ex = socket.socket.connect_ex
    original_pair = socket.socketpair
    # Windows implements socketpair in Python and calls connect; on Unix it is
    # commonly native and makes no connect call.
    pair_code = getattr(original_pair, '__code__', None)
    pair_state = threading.local()

    def pair(*args, **kwargs):
        # Permit the loopback TCP construction only while the original
        # socketpair implementation is synchronously creating its endpoints.
        pair_state.constructing = True
        try:
            return original_pair(*args, **kwargs)
        finally:
            pair_state.constructing = False

    def guarded_connect(sock, address, *args, **kwargs):
        caller = inspect.currentframe().f_back
        if (getattr(pair_state, 'constructing', False) and caller is not None and
            caller.f_code is pair_code and isinstance(address, tuple) and address[0] in {'127.0.0.1', '::1'}):
            return original_connect(sock, address, *args, **kwargs)
        raise AssertionError('Network access is forbidden in unit tests')

    def guarded_connect_ex(sock, address, *args, **kwargs):
        caller = inspect.currentframe().f_back
        if (getattr(pair_state, 'constructing', False) and caller is not None and
            caller.f_code is pair_code and isinstance(address, tuple) and address[0] in {'127.0.0.1', '::1'}):
            return original_connect_ex(sock, address, *args, **kwargs)
        raise AssertionError('Network access is forbidden in unit tests')

    monkeypatch.setattr(socket, 'socketpair', pair)
    monkeypatch.setattr(socket.socket, 'connect', guarded_connect)
    monkeypatch.setattr(socket.socket, 'connect_ex', guarded_connect_ex)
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
    import access_management, accounting, inventory, invitation_onboarding, main, market_events, products, product_costing, product_templates, procurement_plans, sales, temporary_access, user_profiles, users
    for module in (access_management, accounting, inventory, invitation_onboarding, main, market_events, products, product_costing, product_templates, procurement_plans, sales, temporary_access, user_profiles, users):
        monkeypatch.setattr(module, 'get_settings', lambda: settings)
    main.app.dependency_overrides.clear()
    yield
    main.app.dependency_overrides.clear()
