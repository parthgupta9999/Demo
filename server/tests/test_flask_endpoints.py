"""Integration-style tests for the workflow Flask API endpoints.

Uses Flask's test client.  All database calls are patched so no live DB is
needed.  `getAuth` is patched per-test to simulate an authenticated user.
"""

import json
import pytest
from unittest.mock import patch, MagicMock


# ── Helpers ───────────────────────────────────────────────────────────────────

def _auth(user="testuser"):
    """Patch flask_server.getAuth to return (token, user)."""
    return patch("flask_server.getAuth", return_value=("tok", user))


def _workflow(wid=1, owner=1, name="Test WF", is_shared=False):
    return {
        "id": wid, "name": name, "description": "desc",
        "category": "Custom", "owner": owner, "is_shared": is_shared,
        "created_at": "2025-01-01", "updated_at": "2025-01-02",
    }


# ── GET /workflows ─────────────────────────────────────────────────────────────

class TestGetWorkflows:
    def test_returns_user_workflows_with_steps(self, client):
        wfs = [_workflow()]
        with _auth(), \
             patch("flask_server.get_user_workflows", return_value=wfs), \
             patch("flask_server.get_workflow_steps", return_value=[]):
            resp = client.get("/workflows")
        assert resp.status_code == 200
        data = json.loads(resp.data)
        assert len(data) == 1
        assert data[0]["name"] == "Test WF"
        assert "steps" in data[0]

    def test_attaches_steps_to_each_workflow(self, client):
        steps = [{"id": 1, "step_key": "training", "step_order": 1,
                  "step_type": "training", "display_name": "Training", "description": ""}]
        with _auth(), \
             patch("flask_server.get_user_workflows", return_value=[_workflow()]), \
             patch("flask_server.get_workflow_steps", return_value=steps):
            resp = client.get("/workflows")
        data = json.loads(resp.data)
        assert data[0]["steps"] == steps


# ── GET /workflows/shared ──────────────────────────────────────────────────────

class TestGetShared:
    def test_returns_shared_workflows(self, client):
        wfs = [_workflow(wid=2, is_shared=True)]
        with _auth(), \
             patch("flask_server.get_shared_workflows", return_value=wfs), \
             patch("flask_server.get_workflow_steps", return_value=[]):
            resp = client.get("/workflows/shared")
        assert resp.status_code == 200
        data = json.loads(resp.data)
        assert data[0]["is_shared"] is True


# ── POST /workflows ────────────────────────────────────────────────────────────

class TestCreateWorkflow:
    def test_creates_and_returns_workflow(self, client):
        created = _workflow(wid=10, name="New WF")
        with _auth(), \
             patch("flask_server.username_to_uid", return_value=1), \
             patch("flask_server.create_workflow", return_value=10), \
             patch("flask_server.add_workflow_step"), \
             patch("flask_server.get_workflow", return_value=created), \
             patch("flask_server.get_workflow_steps", return_value=[]):
            resp = client.post(
                "/workflows",
                data=json.dumps({"name": "New WF", "steps": []}),
                content_type="application/json",
            )
        assert resp.status_code == 200
        data = json.loads(resp.data)
        assert data["name"] == "New WF"
        assert data["id"] == 10

    def test_adds_steps_if_provided(self, client):
        steps_payload = [{"step_key": "training", "step_order": 1,
                          "step_type": "training", "display_name": "T", "description": ""}]
        with _auth(), \
             patch("flask_server.username_to_uid", return_value=1), \
             patch("flask_server.create_workflow", return_value=5), \
             patch("flask_server.add_workflow_step") as mock_add, \
             patch("flask_server.get_workflow", return_value=_workflow(wid=5)), \
             patch("flask_server.get_workflow_steps", return_value=steps_payload):
            client.post(
                "/workflows",
                data=json.dumps({"name": "WF", "steps": steps_payload}),
                content_type="application/json",
            )
        mock_add.assert_called_once()


# ── GET /workflows/<id> ────────────────────────────────────────────────────────

class TestGetSingleWorkflow:
    def test_returns_404_when_workflow_not_found(self, client):
        with _auth(), \
             patch("flask_server.username_to_uid", return_value=1), \
             patch("flask_server.get_workflow", return_value=None):
            resp = client.get("/workflows/999")
        assert resp.status_code == 404

    def test_returns_403_when_user_is_not_owner(self, client):
        wf = _workflow(owner=99, is_shared=False)
        with _auth(), \
             patch("flask_server.username_to_uid", return_value=1), \
             patch("flask_server.get_workflow", return_value=wf):
            resp = client.get("/workflows/1")
        assert resp.status_code == 403

    def test_returns_workflow_for_owner(self, client):
        wf = _workflow(owner=1)
        with _auth(), \
             patch("flask_server.username_to_uid", return_value=1), \
             patch("flask_server.get_workflow", return_value=wf), \
             patch("flask_server.get_workflow_steps", return_value=[]):
            resp = client.get("/workflows/1")
        assert resp.status_code == 200
        data = json.loads(resp.data)
        assert data["id"] == 1

    def test_shared_workflow_accessible_by_non_owner(self, client):
        wf = _workflow(owner=99, is_shared=True)
        with _auth(), \
             patch("flask_server.username_to_uid", return_value=1), \
             patch("flask_server.get_workflow", return_value=wf), \
             patch("flask_server.get_workflow_steps", return_value=[]):
            resp = client.get("/workflows/1")
        assert resp.status_code == 200


# ── PUT /workflows/<id> ────────────────────────────────────────────────────────

class TestUpdateWorkflow:
    def test_updates_workflow_and_returns_it(self, client):
        wf = _workflow(owner=1, name="Updated")
        with _auth(), \
             patch("flask_server.username_to_uid", return_value=1), \
             patch("flask_server.get_workflow", return_value=wf), \
             patch("flask_server.update_workflow"), \
             patch("flask_server.get_workflow_steps", return_value=[]):
            resp = client.put(
                "/workflows/1",
                data=json.dumps({"name": "Updated"}),
                content_type="application/json",
            )
        assert resp.status_code == 200
        data = json.loads(resp.data)
        assert data["name"] == "Updated"

    def test_replaces_steps_when_steps_key_is_present(self, client):
        wf = _workflow(owner=1)
        with _auth(), \
             patch("flask_server.username_to_uid", return_value=1), \
             patch("flask_server.get_workflow", return_value=wf), \
             patch("flask_server.update_workflow"), \
             patch("flask_server.replace_workflow_steps") as mock_replace, \
             patch("flask_server.get_workflow_steps", return_value=[]):
            client.put(
                "/workflows/1",
                data=json.dumps({"steps": []}),
                content_type="application/json",
            )
        mock_replace.assert_called_once_with(1, [])


# ── DELETE /workflows/<id> ─────────────────────────────────────────────────────

class TestDeleteWorkflow:
    def test_deletes_owned_workflow(self, client):
        wf = _workflow(owner=1)
        with _auth(), \
             patch("flask_server.username_to_uid", return_value=1), \
             patch("flask_server.get_workflow", return_value=wf), \
             patch("flask_server.delete_workflow") as mock_del:
            resp = client.delete("/workflows/1")
        assert resp.status_code == 200
        data = json.loads(resp.data)
        assert data["success"] is True
        mock_del.assert_called_once_with(1)

    def test_returns_403_when_not_owner(self, client):
        wf = _workflow(owner=99, is_shared=False)
        with _auth(), \
             patch("flask_server.username_to_uid", return_value=1), \
             patch("flask_server.get_workflow", return_value=wf):
            resp = client.delete("/workflows/1")
        assert resp.status_code == 403


# ── POST /workflows/<id>/execute ──────────────────────────────────────────────

class TestExecuteWorkflow:
    def test_returns_400_when_workflow_has_no_steps(self, client):
        wf = _workflow(owner=1)
        with _auth(), \
             patch("flask_server.username_to_uid", return_value=1), \
             patch("flask_server.get_workflow", return_value=wf), \
             patch("flask_server.create_pipeline_from_workflow", return_value=None), \
             patch("flask_server.get_workflow_steps", return_value=[]):
            resp = client.post(
                "/workflows/1/execute",
                data=json.dumps({"name": "Run"}),
                content_type="application/json",
            )
        assert resp.status_code == 400

    def test_returns_pipeid_and_step_keys_on_success(self, client):
        wf = _workflow(owner=1)
        steps = [
            {"step_key": "training",  "step_order": 1, "id": 1, "workflowid": 1,
             "step_type": "training", "display_name": "T", "description": ""},
            {"step_key": "inference", "step_order": 2, "id": 2, "workflowid": 1,
             "step_type": "inference", "display_name": "I", "description": ""},
        ]
        with _auth(), \
             patch("flask_server.username_to_uid", return_value=1), \
             patch("flask_server.get_workflow", return_value=wf), \
             patch("flask_server.create_pipeline_from_workflow", return_value="7"), \
             patch("flask_server.get_workflow_steps", return_value=steps):
            resp = client.post(
                "/workflows/1/execute",
                data=json.dumps({"name": "My Run"}),
                content_type="application/json",
            )
        assert resp.status_code == 200
        data = json.loads(resp.data)
        assert data["pipeid"] == "7"
        assert set(data["step_keys"]) == {"training", "inference"}
