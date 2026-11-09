import asyncio
import sys
from pathlib import Path

import pytest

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
