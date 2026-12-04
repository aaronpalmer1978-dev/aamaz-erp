"""Independent local PostgreSQL sessions for the Package A post retry race."""
from __future__ import annotations

import os
import subprocess
import sys
from ipaddress import ip_address
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Barrier

HOST = "127.0.0.1"
PORT = "55437"
DATABASE = "marketnexa_package_a_upgrade"
USER = "postgres"
PSQL = Path(r"C:\Program Files\PostgreSQL\17\bin\psql.exe")
BUSINESS = "90000000-0000-4000-8000-000000000001"
ADMIN = "91000000-0000-4000-8000-000000000004"
CREATE_KEY = "v2:pkg-a-stocktake-create-001"


def run(sql: str) -> str:
    command = [
        str(PSQL), "--no-psqlrc", "-X", "-w", "-q", "-A", "-t",
        "-v", "ON_ERROR_STOP=1", "-h", HOST, "-p", PORT,
        "-U", USER, "-d", DATABASE, "-c", sql,
    ]
    result = subprocess.run(command, capture_output=True, text=True, check=False)
    if result.returncode:
        # Postgres diagnostics are safe to show; no connection secrets are in SQL or output.
        raise RuntimeError(result.stderr.strip() or "psql operation failed")
    return result.stdout.strip()


def main() -> int:
    expected = {
        "PGHOST": HOST, "PGPORT": PORT,
        "PGDATABASE": DATABASE, "PGUSER": USER,
    }
    if any(os.environ.get(name) != value for name, value in expected.items()):
        raise RuntimeError("Exact local PostgreSQL target guard failed")
    if not os.environ.get("PGPASSFILE") or not Path(os.environ["PGPASSFILE"]).is_file():
        raise RuntimeError("Protected local PostgreSQL password file is unavailable")
    if not PSQL.is_file():
        raise RuntimeError("PostgreSQL 17 psql client is unavailable")

    identity = run(
        "SELECT current_database()||'|'||current_user||'|'||inet_server_addr()::text"
        "||'|'||current_setting('server_version')"
    ).split("|")
    try:
        container_address = ip_address(identity[2]) if len(identity) == 4 else None
    except ValueError:
        container_address = None
    if (
        len(identity) != 4
        or identity[:2] != [DATABASE, USER]
        or container_address is None
        or not identity[3].startswith("17.")
    ):
        raise RuntimeError("Database identity check failed")

    take = run(
        "SELECT id FROM public.business_stocktakes "
        f"WHERE business_id='{BUSINESS}' AND idempotency_key='{CREATE_KEY}'"
    )
    if not take:
        raise RuntimeError("Synthetic approved stocktake fixture is missing")

    sql = (
        "SET ROLE authenticated; "
        f"SELECT set_config('request.jwt.claim.sub','{ADMIN}',false); "
        "SELECT public.aamaz_post_stocktake_v2("
        f"'{BUSINESS}','{take}','pkg-a-concurrent-post-001')->>'replayed';"
    )
    barrier = Barrier(2)

    def concurrent_call() -> str:
        barrier.wait(timeout=20)
        output = run(sql)
        values = [line.strip() for line in output.splitlines() if line.strip() in {"true", "false"}]
        if not values:
            raise RuntimeError("Concurrent RPC returned no replay marker")
        return values[-1]

    with ThreadPoolExecutor(max_workers=2) as pool:
        futures = [pool.submit(concurrent_call) for _ in range(2)]
        results = [future.result(timeout=40) for future in futures]
    if sorted(results) != ["false", "true"]:
        raise RuntimeError(f"Concurrent retry results were {results!r}, expected one apply and one replay")
    print("PASS two independent authenticated PostgreSQL sessions: one stocktake post, one idempotent replay")

    evidence = run(
        "SELECT count(*)::text||'|'||coalesce(sum(quantity_delta),0)::text||'|'||"
        "(SELECT quantity_on_hand::text FROM public.business_stock_location_balances "
        "WHERE business_id='90000000-0000-4000-8000-000000000001' "
        "AND location_id=(SELECT location_id FROM public.business_stocktake_lines "
        f"WHERE business_id='{BUSINESS}' AND stocktake_id='{take}' LIMIT 1) "
        "AND inventory_item_id=(SELECT inventory_item_id FROM public.business_stocktake_lines "
        f"WHERE business_id='{BUSINESS}' AND stocktake_id='{take}' LIMIT 1)) "
        f"FROM public.business_stock_movements WHERE business_id='{BUSINESS}' AND source_stocktake_id='{take}'"
    )
    if evidence != "1|-1.000|5.000":
        raise RuntimeError(f"Unexpected post/movement/balance evidence: {evidence}")
    print("PASS exactly one -1.000 movement and final synthetic location balance 5.000")

    close = run(
        "SET ROLE authenticated; "
        f"SELECT set_config('request.jwt.claim.sub','{ADMIN}',false); "
        "SELECT (public.aamaz_close_stocktake("
        f"'{BUSINESS}','{take}','pkg-a-concurrent-close-001')->>'status')"
        "||'|'||(public.aamaz_close_stocktake("
        f"'{BUSINESS}','{take}','pkg-a-concurrent-close-001')->>'replayed');"
    )
    close_rows = [line.strip() for line in close.splitlines() if line.strip().startswith("closed|")]
    if not close_rows or close_rows[-1] != "closed|true":
        raise RuntimeError("Authorized close did not leave the posted stocktake closed with an idempotent replay")
    closed_status = run(
        "SELECT status FROM public.business_stocktakes "
        f"WHERE business_id='{BUSINESS}' AND id='{take}'"
    )
    if closed_status != "closed":
        raise RuntimeError(f"Stocktake must be closed before correction creation; received {closed_status!r}")
    print("PASS Admin explicitly closes the posted stocktake before requesting a linked correction")

    correction = run(
        "SET ROLE authenticated; "
        f"SELECT set_config('request.jwt.claim.sub','{ADMIN}',false); "
        "SELECT (public.aamaz_create_stocktake_correction("
        f"'{BUSINESS}','{take}','Synthetic PostgreSQL linked correction','pkg-a-correction-001')->>'stocktake_id')"
        "||'|'||(public.aamaz_create_stocktake_correction("
        f"'{BUSINESS}','{take}','Synthetic PostgreSQL linked correction','pkg-a-correction-001')->>'stocktake_id')"
        "||'|'||(public.aamaz_create_stocktake_correction("
        f"'{BUSINESS}','{take}','Synthetic PostgreSQL linked correction','pkg-a-correction-001')->>'replayed');"
    )
    values = [line.strip() for line in correction.splitlines() if "|" in line]
    if not values:
        raise RuntimeError("Linked correction RPC returned no identity/replay evidence")
    correction_id, replay_id, replayed = values[-1].split("|", 2)
    if correction_id != replay_id or replayed != "true":
        raise RuntimeError("Linked correction retry did not return the same draft identity as its original request")
    link = run(
        "SELECT (c.original_stocktake_id=o.id)::int::text||'|'||"
        "(s.correction_of_stocktake_id=o.id)::int::text||'|'||"
        "(s.id<>o.id)::int::text||'|'||"
        "(SELECT count(*)::text FROM public.business_stock_movements WHERE source_stocktake_id=c.correction_stocktake_id) "
        "FROM public.business_stocktake_corrections c JOIN public.business_stocktakes s "
        "ON s.business_id=c.business_id AND s.id=c.correction_stocktake_id "
        "JOIN public.business_stocktakes o ON o.business_id=c.business_id AND o.id=c.original_stocktake_id "
        f"WHERE c.business_id='{BUSINESS}' AND c.correction_stocktake_id='{correction_id}'"
    )
    if link != "1|1|1|0":
        raise RuntimeError(f"Correction link or no-posting evidence failed: {link}")
    print("PASS correction replay preserves its draft ID; original and correction IDs remain distinct, both backlinks match, and no movement is posted")
    print("PASS PostgreSQL 17 identity and exact database target verified")
    return 0


if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except Exception as error:  # noqa: BLE001 - report a concise local test failure.
        print(f"FAIL {error}", file=sys.stderr)
        raise SystemExit(1)
