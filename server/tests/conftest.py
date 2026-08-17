"""Global test setup for the server test suite.

Patches psycopg2 and iciflaskn at the sys.modules level *before* any server
module is imported, so no live database or Tapis connection is required.
"""

import sys
import os
import types
from pathlib import Path
from unittest.mock import MagicMock

# ── Paths ─────────────────────────────────────────────────────────────────────
SERVER_DIR = str(Path(__file__).parent.parent)
if SERVER_DIR not in sys.path:
    sys.path.insert(0, SERVER_DIR)

# Change cwd to the server directory so relative paths (config.yaml, templates/)
# resolve correctly when flask_server.py is imported during test collection.
os.chdir(SERVER_DIR)

# ── Required DB environment variables ─────────────────────────────────────────
for _k, _v in {
    "DB_HOST": "localhost",
    "DB_PORT": "5432",
    "DB_NAME": "testdb",
    "DB_USER": "testuser",
    "DB_PASSWORD": "testpassword",
}.items():
    os.environ.setdefault(_k, _v)

# ── Mock psycopg2 (no live database needed) ───────────────────────────────────
_mock_cursor = MagicMock()
_mock_cursor.fetchone.return_value = (1,)
_mock_cursor.fetchall.return_value = []

_mock_conn = MagicMock()
_mock_conn.cursor.return_value = _mock_cursor

_mock_pool = MagicMock()
_mock_pool.getconn.return_value = _mock_conn

_mock_psycopg2 = MagicMock()
_mock_psycopg2.pool.ThreadedConnectionPool.return_value = _mock_pool

sys.modules["psycopg2"] = _mock_psycopg2
sys.modules["psycopg2.pool"] = _mock_psycopg2.pool

# ── Mock iciflaskn (external auth package, not needed for unit tests) ─────────
_mock_auth = MagicMock()
_mock_auth.get_username.return_value = "testuser"

_mock_iciflaskn = MagicMock()
_mock_iciflaskn.auth = _mock_auth

sys.modules["iciflaskn"] = _mock_iciflaskn
sys.modules["iciflaskn.config"] = MagicMock()

# ── Stub job_scheduler to avoid starting a non-daemon thread on import ───────
_job_scheduler_stub = types.ModuleType("job_scripts.job_scheduler")


class _JobSchedulerStub:
    def __init__(self, *args, **kwargs):
        pass

    def submit(self, *args, **kwargs):
        raise RuntimeError("JobScheduler is disabled in tests")

    def wait(self, *args, **kwargs):
        return True

    def get_status(self, *args, **kwargs):
        return "DISABLED"


_job_scheduler_stub.JobScheduler = _JobSchedulerStub
sys.modules["job_scripts.job_scheduler"] = _job_scheduler_stub

# ── Import db now so the module is cached before any test file imports it ─────
import db  # noqa: E402

import pytest


# ── Flask app fixture (session-scoped — imported once per test session) ───────
@pytest.fixture(scope="session")
def flask_app():
    """Return the Flask app configured for testing.

    subprocess.run is patched during import so that module-level
    nfs4_setfacl / shell calls in flask_server.py do not hang the test suite.
    """
    from unittest.mock import patch as _patch
    with _patch("subprocess.run"), _patch("subprocess.Popen"):
        import flask_server
    flask_server.app.config["TESTING"] = True
    flask_server.app.config["WTF_CSRF_ENABLED"] = False
    return flask_server.app


@pytest.fixture
def client(flask_app):
    """Flask test client with a fresh context for each test."""
    with flask_app.test_client() as c:
        yield c
