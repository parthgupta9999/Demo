"""Unit tests for db.py CRUD functions.

All tests patch `db.execute_query` (or higher-level db helpers) so that no live
database connection is required.
"""

import pytest
from unittest.mock import patch, call, MagicMock

import db


# ─────────────────────────────────────────────────────────────────────────────
# get_workflow
# ─────────────────────────────────────────────────────────────────────────────

class TestGetWorkflow:
    def test_returns_none_when_not_found(self):
        with patch("db.execute_query", return_value=[]):
            assert db.get_workflow(999) is None

    def test_returns_dict_with_all_fields(self):
        row = (1, "My Workflow", "A description", "Custom", 5, False, "2025-01-01", "2025-01-02")
        with patch("db.execute_query", return_value=[row]):
            result = db.get_workflow(1)
        assert result == {
            "id": 1,
            "name": "My Workflow",
            "description": "A description",
            "category": "Custom",
            "owner": 5,
            "is_shared": False,
            "created_at": "2025-01-01",
            "updated_at": "2025-01-02",
        }

    def test_null_timestamps_become_none(self):
        row = (1, "WF", "", "Custom", 5, False, None, None)
        with patch("db.execute_query", return_value=[row]):
            result = db.get_workflow(1)
        assert result["created_at"] is None
        assert result["updated_at"] is None

    def test_queries_by_workflowid(self):
        with patch("db.execute_query", return_value=[]) as mock_eq:
            db.get_workflow(42)
        mock_eq.assert_called_once()
        args = mock_eq.call_args[0]
        assert "42" in str(args[1])  # workflowid 42 is in the values tuple


# ─────────────────────────────────────────────────────────────────────────────
# get_workflow_steps
# ─────────────────────────────────────────────────────────────────────────────

class TestGetWorkflowSteps:
    def test_returns_empty_list_when_no_steps(self):
        with patch("db.execute_query", return_value=[]):
            result = db.get_workflow_steps(1)
        assert result == []

    def test_returns_list_of_step_dicts(self):
        rows = [
            (10, 1, "preprocess", 1, "preprocessing", "Data Preprocessing", "desc1"),
            (11, 1, "training",   2, "training",      "Model Training",     "desc2"),
        ]
        with patch("db.execute_query", return_value=rows):
            result = db.get_workflow_steps(1)
        assert len(result) == 2
        assert result[0] == {
            "id": 10,
            "workflowid": 1,
            "step_key": "preprocess",
            "step_order": 1,
            "step_type": "preprocessing",
            "display_name": "Data Preprocessing",
            "description": "desc1",
        }
        assert result[1]["step_key"] == "training"
        assert result[1]["step_order"] == 2


# ─────────────────────────────────────────────────────────────────────────────
# get_user_workflows
# ─────────────────────────────────────────────────────────────────────────────

class TestGetUserWorkflows:
    def test_returns_empty_list_when_no_workflows(self):
        with patch("db.username_to_uid", return_value=1), \
             patch("db.execute_query", return_value=[]):
            result = db.get_user_workflows("alice")
        assert result == []

    def test_returns_list_of_workflow_dicts(self):
        rows = [
            (1, "WF1", "desc", "Custom", 1, False, "2025-01-01", "2025-01-02"),
            (2, "WF2", "",     "Demo",   1, True,  None,         "2025-01-03"),
        ]
        with patch("db.username_to_uid", return_value=1), \
             patch("db.execute_query", return_value=rows):
            result = db.get_user_workflows("alice")
        assert len(result) == 2
        assert result[0]["name"] == "WF1"
        assert result[0]["is_shared"] is False
        assert result[1]["name"] == "WF2"
        assert result[1]["is_shared"] is True
        assert result[1]["created_at"] is None

    def test_passes_uid_to_query(self):
        with patch("db.username_to_uid", return_value=99) as mock_uid, \
             patch("db.execute_query", return_value=[]) as mock_eq:
            db.get_user_workflows("bob")
        mock_uid.assert_called_once_with("bob")
        args = mock_eq.call_args[0]
        assert 99 in args[1]  # uid 99 in query values


# ─────────────────────────────────────────────────────────────────────────────
# get_shared_workflows
# ─────────────────────────────────────────────────────────────────────────────

class TestGetSharedWorkflows:
    def test_returns_empty_list_when_none_shared(self):
        with patch("db.username_to_uid", return_value=1), \
             patch("db.execute_query", return_value=[]):
            result = db.get_shared_workflows("alice")
        assert result == []

    def test_includes_owner_name(self):
        rows = [(1, "Shared WF", "desc", "Custom", 5, True, "2025-01-01", "2025-01-02")]
        with patch("db.username_to_uid", return_value=1), \
             patch("db.execute_query", return_value=rows), \
             patch("db.get_username", return_value="owner_user"):
            result = db.get_shared_workflows("alice")
        assert len(result) == 1
        assert result[0]["owner_name"] == "owner_user"
        assert result[0]["is_shared"] is True

    def test_owner_name_is_unknown_when_owner_is_null(self):
        rows = [(1, "Shared WF", "desc", "Custom", None, True, "2025-01-01", None)]
        with patch("db.username_to_uid", return_value=1), \
             patch("db.execute_query", return_value=rows), \
             patch("db.get_username", return_value="irrelevant"):
            result = db.get_shared_workflows("alice")
        assert result[0]["owner_name"] == "Unknown"


# ─────────────────────────────────────────────────────────────────────────────
# update_workflow
# ─────────────────────────────────────────────────────────────────────────────

class TestUpdateWorkflow:
    def test_returns_false_with_no_fields_and_no_touch(self):
        with patch("db.execute_query") as mock_eq:
            result = db.update_workflow(1)
        assert result is False
        mock_eq.assert_not_called()

    def test_returns_true_when_name_provided(self):
        with patch("db.execute_query") as mock_eq:
            result = db.update_workflow(1, name="New Name")
        assert result is True
        mock_eq.assert_called_once()

    def test_sql_contains_updated_fields(self):
        with patch("db.execute_query") as mock_eq:
            db.update_workflow(1, name="Updated", is_shared=True)
        sql, values = mock_eq.call_args[0]
        assert "name = %s" in sql
        assert "is_shared = %s" in sql
        assert "updated_at = NOW()" in sql
        assert "Updated" in values
        assert True in values
        assert 1 in values  # workflowid in WHERE clause

    def test_touch_only_updates_timestamp(self):
        with patch("db.execute_query") as mock_eq:
            result = db.update_workflow(1, touch=True)
        assert result is True
        sql, values = mock_eq.call_args[0]
        assert "updated_at = NOW()" in sql
        assert values == (1,)  # only workflowid

    def test_does_not_include_none_fields_in_sql(self):
        with patch("db.execute_query") as mock_eq:
            db.update_workflow(1, name="X", description=None)
        sql, _ = mock_eq.call_args[0]
        assert "description" not in sql


# ─────────────────────────────────────────────────────────────────────────────
# create_workflow
# ─────────────────────────────────────────────────────────────────────────────

class TestCreateWorkflow:
    def test_returns_new_workflow_id(self):
        with patch("db.execute_query", return_value=7):
            wid = db.create_workflow("Test WF", "desc", "Custom", 1)
        assert wid == 7

    def test_passes_all_fields_to_query(self):
        with patch("db.execute_query", return_value=1) as mock_eq:
            db.create_workflow("WF Name", "My desc", "Demo", 5, is_shared=True)
        _, values = mock_eq.call_args[0]
        assert "WF Name" in values
        assert "My desc" in values
        assert "Demo" in values
        assert 5 in values
        assert True in values


# ─────────────────────────────────────────────────────────────────────────────
# create_pipeline_from_workflow
# ─────────────────────────────────────────────────────────────────────────────

class TestCreatePipelineFromWorkflow:
    def test_returns_none_when_workflow_has_no_steps(self):
        with patch("db.username_to_uid", return_value=1), \
             patch("db.get_workflow_steps", return_value=[]):
            result = db.create_pipeline_from_workflow("user1", 1, "Test", "default")
        assert result is None

    def test_returns_string_pipeline_id_on_success(self):
        steps = [{"step_key": "training"}]
        with patch("db.username_to_uid", return_value=1), \
             patch("db.get_workflow_steps", return_value=steps), \
             patch("db.execute_query", return_value=42):
            result = db.create_pipeline_from_workflow("user1", 1, "My Pipeline", "default")
        assert result == "42"

    def test_uses_object_detection_type_when_step_present(self):
        steps = [{"step_key": "object_detection"}]
        with patch("db.username_to_uid", return_value=1), \
             patch("db.get_workflow_steps", return_value=steps), \
             patch("db.execute_query", return_value=5) as mock_eq:
            db.create_pipeline_from_workflow("user1", 1, "Pipeline", "default")
        pipeline_insert = mock_eq.call_args_list[0]
        assert "object-detection" in pipeline_insert[0][1]

    def test_uses_object_classification_type_by_default(self):
        steps = [{"step_key": "training"}]
        with patch("db.username_to_uid", return_value=1), \
             patch("db.get_workflow_steps", return_value=steps), \
             patch("db.execute_query", return_value=5) as mock_eq:
            db.create_pipeline_from_workflow("user1", 1, "Pipeline", "default")
        pipeline_insert = mock_eq.call_args_list[0]
        assert "object-classification" in pipeline_insert[0][1]

    def test_inserts_step_rows_for_known_step_keys(self):
        steps = [
            {"step_key": "preprocess"},
            {"step_key": "training"},
            {"step_key": "inference"},
        ]
        with patch("db.username_to_uid", return_value=1), \
             patch("db.get_workflow_steps", return_value=steps), \
             patch("db.execute_query", return_value=10) as mock_eq:
            db.create_pipeline_from_workflow("user1", 1, "Pipeline", "default")
        # 1 pipeline INSERT + 3 step INSERTs
        assert mock_eq.call_count == 4

    def test_skips_unknown_step_keys_silently(self):
        steps = [{"step_key": "training"}, {"step_key": "unknown_step_xyz"}]
        with patch("db.username_to_uid", return_value=1), \
             patch("db.get_workflow_steps", return_value=steps), \
             patch("db.execute_query", return_value=10) as mock_eq:
            db.create_pipeline_from_workflow("user1", 1, "Pipeline", "default")
        # 1 pipeline INSERT + 1 known step INSERT (unknown is skipped)
        assert mock_eq.call_count == 2


# ─────────────────────────────────────────────────────────────────────────────
# replace_workflow_steps  (uses its own transaction, not execute_query)
# ─────────────────────────────────────────────────────────────────────────────

class TestReplaceWorkflowSteps:
    def test_rollback_on_cursor_error(self):
        mock_conn = MagicMock()
        mock_cursor = MagicMock()
        mock_cursor.execute.side_effect = [None, Exception("DB error")]
        mock_conn.cursor.return_value = mock_cursor
        mock_pool = MagicMock()
        mock_pool.getconn.return_value = mock_conn

        with patch("db.get_connection_pool", return_value=mock_pool):
            with pytest.raises(Exception, match="DB error"):
                db.replace_workflow_steps(1, [{"step_key": "training", "step_order": 1,
                                               "step_type": "training", "display_name": "T",
                                               "description": ""}])
        mock_conn.rollback.assert_called_once()
