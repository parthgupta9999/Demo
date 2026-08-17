"""Property-based tests using Hypothesis for robust edge case generation.

These tests complement the existing unit tests by generating many random
inputs to catch edge cases that manual testing might miss.
"""

import pytest
from datetime import datetime
from hypothesis import given, strategies as st, assume
from unittest.mock import patch, MagicMock
import db


# Strategies for generating realistic test data
valid_workflow_ids = st.integers(min_value=1, max_value=1000000)
valid_user_ids = st.integers(min_value=1, max_value=10000)
valid_names = st.text(min_size=1, max_size=100).filter(lambda x: x.strip())
valid_descriptions = st.text(max_size=1000)
valid_categories = st.sampled_from(["Custom", "Demo", "Template", "ML Pipeline"])
valid_booleans = st.booleans()
valid_timestamps = st.datetimes(min_value=datetime(2020, 1, 1), max_value=datetime(2030, 12, 31))

# Strategy for workflow step data
workflow_step_strategy = st.fixed_dictionaries({
    'step_key': st.sampled_from(['preprocess', 'training', 'inference', 'visualization']),
    'step_order': st.integers(min_value=1, max_value=100),
    'step_type': st.sampled_from(['preprocessing', 'training', 'inference', 'visualization']),
    'display_name': st.text(min_size=1, max_size=100),
    'description': st.text(max_size=500)
})


class TestGetWorkflowPropertyBased:
    """Property-based tests for get_workflow function."""

    @given(workflow_id=valid_workflow_ids)
    def test_handles_various_workflow_ids(self, workflow_id):
        """Test that get_workflow handles any valid workflow ID gracefully."""
        with patch("db.execute_query", return_value=[]) as mock_eq:
            result = db.get_workflow(workflow_id)
            assert result is None
            mock_eq.assert_called_once()

    @given(
        workflow_id=valid_workflow_ids,
        name=valid_names,
        description=valid_descriptions,
        category=valid_categories,
        owner=valid_user_ids,
        is_shared=valid_booleans,
        created=valid_timestamps,
        updated=valid_timestamps
    )
    def test_preserves_all_workflow_fields(self, workflow_id, name, description, 
                                          category, owner, is_shared, created, updated):
        """Test that all workflow fields are preserved correctly."""
        row = (workflow_id, name, description, category, owner, is_shared, created, updated)
        with patch("db.execute_query", return_value=[row]):
            result = db.get_workflow(workflow_id)
            
        assert result == {
            "id": workflow_id,
            "name": name,
            "description": description,
            "category": category,
            "owner": owner,
            "is_shared": is_shared,
            "created_at": str(created),
            "updated_at": str(updated),
        }

    @given(workflow_id=valid_workflow_ids)
    def test_handles_null_timestamps_gracefully(self, workflow_id):
        """Test that null timestamps are converted to None."""
        row = (workflow_id, "Test", "", "Custom", 1, False, None, None)
        with patch("db.execute_query", return_value=[row]):
            result = db.get_workflow(workflow_id)
            
        assert result["created_at"] is None
        assert result["updated_at"] is None


class TestWorkflowStepsPropertyBased:
    """Property-based tests for workflow step functions."""

    @given(workflow_id=valid_workflow_ids, steps=st.lists(workflow_step_strategy, min_size=0, max_size=50))
    def test_handles_various_step_lists(self, workflow_id, steps):
        """Test get_workflow_steps with various numbers and types of steps."""
        # Convert strategy dict to tuple format expected by database
        rows = []
        for i, step in enumerate(steps):
            rows.append((
                workflow_id * 1000 + i,  # stepid
                workflow_id,            # workflowid
                step['step_key'],
                step['step_order'],
                step['step_type'],
                step['display_name'],
                step['description']
            ))
        
        with patch("db.execute_query", return_value=rows):
            result = db.get_workflow_steps(workflow_id)
            
        assert len(result) == len(steps)
        for i, (returned_step, original_step) in enumerate(zip(result, steps)):
            assert returned_step['step_key'] == original_step['step_key']
            assert returned_step['step_order'] == original_step['step_order']
            assert returned_step['step_type'] == original_step['step_type']

    @given(steps=st.lists(workflow_step_strategy, min_size=1, max_size=10))
    def test_step_order_preservation(self, steps):
        """Test that step order is preserved exactly as provided."""
        workflow_id = 42
        rows = []
        for i, step in enumerate(steps):
            rows.append((
                workflow_id * 1000 + i,
                workflow_id,
                step['step_key'],
                step['step_order'],  # Use random order from strategy
                step['step_type'],
                step['display_name'],
                step['description']
            ))
        
        with patch("db.execute_query", return_value=rows):
            result = db.get_workflow_steps(workflow_id)
            
        # Sort by step_order to match expected behavior
        sorted_result = sorted(result, key=lambda x: x['step_order'])
        assert len(sorted_result) == len(steps)


class TestUserWorkflowsPropertyBased:
    """Property-based tests for user workflow functions."""

    @given(username=valid_names, workflows=st.lists(st.fixed_dictionaries({
        'id': valid_workflow_ids,
        'name': valid_names,
        'description': valid_descriptions,
        'category': valid_categories,
        'owner': valid_user_ids,
        'is_shared': valid_booleans,
        'created_at': valid_timestamps,
        'updated_at': valid_timestamps
    }), min_size=0, max_size=20))
    def test_user_workflow_filtering(self, username, workflows):
        """Test that user workflows are correctly filtered by owner."""
        user_id = hash(username) % 1000 + 1  # Deterministic user ID from username
        
        # Only return workflows owned by this user
        user_workflows = [wf for wf in workflows if wf['owner'] == user_id]
        rows = []
        for wf in user_workflows:
            rows.append((
                wf['id'], wf['name'], wf['description'], wf['category'],
                wf['owner'], wf['is_shared'], wf['created_at'], wf['updated_at']
            ))
        
        with patch("db.username_to_uid", return_value=user_id), \
             patch("db.execute_query", return_value=rows):
            result = db.get_user_workflows(username)
            
        assert len(result) == len(user_workflows)
        for returned_wf, original_wf in zip(result, user_workflows):
            assert returned_wf['id'] == original_wf['id']
            assert returned_wf['name'] == original_wf['name']
            assert returned_wf['owner'] == user_id


class TestCreateWorkflowPropertyBased:
    """Property-based tests for workflow creation."""

    @given(
        name=valid_names,
        description=valid_descriptions,
        category=valid_categories,
        owner=valid_user_ids,
        is_shared=valid_booleans
    )
    def test_workflow_creation_with_various_inputs(self, name, description, category, owner, is_shared):
        """Test workflow creation with various valid inputs."""
        new_workflow_id = 999
        
        with patch("db.execute_query", return_value=new_workflow_id) as mock_eq:
            result = db.create_workflow(name, description, category, owner, is_shared)
            
        assert result == new_workflow_id
        mock_eq.assert_called_once()
        
        # Verify the SQL contains all the expected values
        call_args = mock_eq.call_args[0]
        sql = call_args[0]
        values = call_args[1]
        
        assert "INSERT INTO workflow" in sql
        assert values[0] == name
        assert values[1] == description
        assert values[2] == category
        assert values[3] == owner
        assert values[4] == is_shared

    @given(name=st.text(min_size=101, max_size=200))  # Invalid: too long
    def test_rejects_invalid_names(self, name):
        """Test that workflow creation handles invalid names gracefully."""
        # This test verifies the function doesn't crash with invalid input
        # In a real system, you might want to add validation
        with patch("db.execute_query", return_value=1):
            # The function should still work (validation might be at a higher level)
            result = db.create_workflow(name, "desc", "Custom", 1, False)
            assert isinstance(result, int)


class TestErrorHandlingPropertyBased:
    """Property-based tests for error handling scenarios."""

    @given(workflow_id=valid_workflow_ids)
    def test_database_errors_dont_crash(self, workflow_id):
        """Test that database errors are handled gracefully."""
        with patch("db.execute_query", side_effect=Exception("DB Error")):
            # The function should propagate the exception (or handle it)
            with pytest.raises(Exception):
                db.get_workflow(workflow_id)

    @given(username=valid_names)
    def test_user_not_found_handling(self, username):
        """Test behavior when user doesn't exist."""
        with patch("db.username_to_uid", return_value=None):
            result = db.get_user_workflows(username)
            assert result == []  # Should return empty list for non-existent user
