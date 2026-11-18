import asyncio
import os
import sys
from pathlib import Path

import pytest

# httpx 0.27 raises InvalidURL("Invalid port: ':1]'") when NO_PROXY contains
# bracketed "[::1]" alongside "::1". Keep HTTP_PROXY/HTTPS_PROXY and "::1"
# intact while normalizing bracketed IPv6 loopback for local test collection.
for _proxy_key in ("NO_PROXY", "no_proxy"):
    _raw_no_proxy = os.environ.get(_proxy_key)
    if _raw_no_proxy and "[::1]" in _raw_no_proxy:
        os.environ[_proxy_key] = ",".join(
            part if part.strip() != "[::1]" else "::1"
            for part in _raw_no_proxy.split(",")
        )

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))


@pytest.fixture(autouse=True)
def _event_loop_guard():
    """Keep legacy sync tests independent of module ordering.

    Several modules drive coroutines via ``asyncio.get_event_loop().
    run_until_complete(...)`` while others use ``@pytest.mark.asyncio``;
    pytest-asyncio's teardown can leave the main-thread loop unset or
    closed, poisoning whichever legacy module happens to run next. Restore
    an open loop before each test so outcomes don't depend on file order.
    """
    try:
        loop = asyncio.get_event_loop_policy().get_event_loop()
        needs_fresh_loop = loop.is_closed()
    except RuntimeError:
        needs_fresh_loop = True
    if needs_fresh_loop:
        asyncio.set_event_loop(asyncio.new_event_loop())
    yield
