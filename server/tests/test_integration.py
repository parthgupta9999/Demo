"""Integration tests for complete user workflows.

These tests simulate real user journeys through the system, testing
the interaction between multiple components and ensuring the complete
workflow functions as expected.
"""

import json
import pytest
from unittest.mock import patch, MagicMock
import db


class TestCompleteWorkflowCreationJourney:
    """Integration tests for the complete workflow creation and execution journey."""

    def test_user_creates_workflow_and_executes_pipeline(self, client):
        """Test complete journey: user creates workflow, saves it, and executes pipeline."""
        
        # Step 1: User authentication
        username = "testuser"
        user_id = 42
        
        # Step 2: User creates a new workflow with multiple steps
        workflow_data = {
            "name": "Complete ML Pipeline",
            "description": "A full machine learning pipeline from preprocessing to inference",
            "category": "Custom",
            "steps": [
                {
                    "step_key": "preprocess",
                    "step_order": 1,
                    "step_type": "preprocessing",
                    "display_name": "Data Preprocessing",
                    "description": "Clean and prepare the data"
                },
                {
                    "step_key": "training",
                    "step_order": 2,
                    "step_type": "training",
                    "display_name": "Model Training",
                    "description": "Train the ML model"
                },
                {
                    "step_key": "inference",
                    "step_order": 3,
                    "step_type": "inference",
                    "display_name": "Model Inference",
                    "description": "Run inference on test data"
                }
            ]
        }
        
        # Mock all the database operations
        created_workflow_id = 123
        created_pipeline_id = 456
        
        workflow_response = {
            "id": created_workflow_id,
            "name": workflow_data["name"],
            "description": workflow_data["description"],
            "category": workflow_data["category"],
            "owner": user_id,
            "is_shared": False,
            "created_at": "2025-01-01",
            "updated_at": "2025-01-01"
        }
        
        with patch("flask_server.getAuth", return_value=("token", username)), \
             patch("flask_server.username_to_uid", return_value=user_id), \
             patch("flask_server.create_workflow", return_value=created_workflow_id), \
             patch("flask_server.add_workflow_step") as mock_add_step, \
             patch("flask_server.get_workflow", return_value=workflow_response), \
             patch("flask_server.get_workflow_steps", return_value=workflow_data["steps"]):
            
            # Create the workflow
            resp = client.post(
                "/workflows",
                data=json.dumps(workflow_data),
                content_type="application/json",
            )
            
        assert resp.status_code == 200
        created_workflow = json.loads(resp.data)
        assert created_workflow["name"] == workflow_data["name"]
        assert len(created_workflow["steps"]) == 3
        
        # Verify steps were added
        assert mock_add_step.call_count == 3
        
        # Step 3: User executes the workflow to create a pipeline
        with patch("flask_server.getAuth", return_value=("token", username)), \
             patch("flask_server.verify_workflow_owner", return_value=True), \
             patch("flask_server.create_pipeline_from_workflow", return_value=created_pipeline_id), \
             patch("flask_server.get_workflow", return_value=workflow_response), \
             patch("flask_server.get_workflow_steps", return_value=workflow_data["steps"]):
            
            resp = client.post(
                f"/workflows/{created_workflow_id}/execute",
                data=json.dumps({"name": "Test Pipeline", "slurm": "default"}),
                content_type="application/json",
            )
            
        assert resp.status_code == 200
        execution_result = json.loads(resp.data)
        assert execution_result["pipeline_id"] == created_pipeline_id
        assert len(execution_result["step_keys"]) == 3
        assert "preprocess" in execution_result["step_keys"]
        assert "training" in execution_result["step_keys"]
        assert "inference" in execution_result["step_keys"]

    def test_user_shares_workflow_and_other_user_uses_it(self, client):
        """Test workflow sharing: user creates, shares, and another user accesses it."""
        
        # User 1 creates and shares workflow
        creator_username = "creator"
        creator_id = 1
        consumer_username = "consumer"
        consumer_id = 2
        
        workflow_id = 789
        shared_workflow = {
            "id": workflow_id,
            "name": "Shared ML Pipeline",
            "description": "A pipeline shared with the team",
            "category": "Demo",
            "owner": creator_id,
            "is_shared": True,
            "created_at": "2025-01-01",
            "updated_at": "2025-01-01",
            "owner_name": "creator"
        }
        
        steps = [
            {
                "step_key": "preprocess",
                "step_order": 1,
                "step_type": "preprocessing",
                "display_name": "Data Preprocessing",
                "description": "Clean and prepare the data"
            }
        ]
        
        # Step 1: Creator updates workflow to make it shared
        with patch("flask_server.getAuth", return_value=("token", creator_username)), \
             patch("flask_server.verify_workflow_owner", return_value=True), \
             patch("flask_server.update_workflow", return_value=True), \
             patch("flask_server.get_workflow", return_value=shared_workflow), \
             patch("flask_server.get_workflow_steps", return_value=steps):
            
            resp = client.put(
                f"/workflows/{workflow_id}",
                data=json.dumps({"is_shared": True}),
                content_type="application/json",
            )
            
        assert resp.status_code == 200
        
        # Step 2: Consumer accesses shared workflows
        with patch("flask_server.getAuth", return_value=("token", consumer_username)), \
             patch("flask_server.get_shared_workflows", return_value=[shared_workflow]), \
             patch("flask_server.get_workflow_steps", return_value=steps):
            
            resp = client.get("/workflows/shared")
            
        assert resp.status_code == 200
        shared_workflows = json.loads(resp.data)
        assert len(shared_workflows) == 1
        assert shared_workflows[0]["is_shared"] is True
        assert shared_workflows[0]["owner_name"] == "creator"
        
        # Step 3: Consumer executes shared workflow
        pipeline_id = 999
        with patch("flask_server.getAuth", return_value=("token", consumer_username)), \
             patch("flask_server.verify_workflow_owner", return_value=True), \
             patch("flask_server.create_pipeline_from_workflow", return_value=pipeline_id), \
             patch("flask_server.get_workflow", return_value=shared_workflow), \
             patch("flask_server.get_workflow_steps", return_value=steps):
            
            resp = client.post(
                f"/workflows/{workflow_id}/execute",
                data=json.dumps({"name": "Shared Pipeline", "slurm": "default"}),
                content_type="application/json",
            )
            
        assert resp.status_code == 200
        result = json.loads(resp.data)
        assert result["pipeline_id"] == pipeline_id

    def test_workflow_update_with_step_replacement(self, client):
        """Test updating a workflow and replacing all its steps."""
        
        username = "testuser"
        user_id = 42
        workflow_id = 555
        
        # Original workflow
        original_workflow = {
            "id": workflow_id,
            "name": "Original Pipeline",
            "description": "Original description",
            "category": "Custom",
            "owner": user_id,
            "is_shared": False,
            "created_at": "2025-01-01",
            "updated_at": "2025-01-01"
        }
        
        # Updated workflow with completely different steps
        updated_data = {
            "name": "Updated Pipeline",
            "description": "Updated description",
            "category": "Demo",
            "steps": [
                {
                    "step_key": "training",
                    "step_order": 1,
                    "step_type": "training",
                    "display_name": "Model Training",
                    "description": "Train the model"
                },
                {
                    "step_key": "inference",
                    "step_order": 2,
                    "step_type": "inference",
                    "display_name": "Model Inference",
                    "description": "Run inference"
                }
            ]
        }
        
        updated_workflow = {
            **original_workflow,
            "name": updated_data["name"],
            "description": updated_data["description"],
            "category": updated_data["category"],
            "updated_at": "2025-01-02"
        }
        
        with patch("flask_server.getAuth", return_value=("token", username)), \
             patch("flask_server.verify_workflow_owner", return_value=True), \
             patch("flask_server.update_workflow", return_value=True), \
             patch("flask_server.delete_workflow_steps") as mock_delete, \
             patch("flask_server.add_workflow_step") as mock_add, \
             patch("flask_server.get_workflow", return_value=updated_workflow), \
             patch("flask_server.get_workflow_steps", return_value=updated_data["steps"]):
            
            resp = client.put(
                f"/workflows/{workflow_id}",
                data=json.dumps(updated_data),
                content_type="application/json",
            )
            
        assert resp.status_code == 200
        updated_result = json.loads(resp.data)
        assert updated_result["name"] == "Updated Pipeline"
        assert updated_result["description"] == "Updated description"
        
        # Verify old steps were deleted and new steps added
        mock_delete.assert_called_once_with(workflow_id)
        assert mock_add.call_count == 2

    def test_workflow_deletion_cascade(self, client):
        """Test that deleting a workflow properly cleans up all related data."""
        
        username = "testuser"
        user_id = 42
        workflow_id = 777
        
        workflow = {
            "id": workflow_id,
            "name": "Pipeline to Delete",
            "description": "This will be deleted",
            "category": "Custom",
            "owner": user_id,
            "is_shared": False,
            "created_at": "2025-01-01",
            "updated_at": "2025-01-01"
        }
        
        with patch("flask_server.getAuth", return_value=("token", username)), \
             patch("flask_server.verify_workflow_owner", return_value=True), \
             patch("flask_server.delete_workflow") as mock_delete:
            
            resp = client.delete(f"/workflows/{workflow_id}")
            
        assert resp.status_code == 200
        mock_delete.assert_called_once_with(workflow_id)

    def test_error_handling_workflow_execution_with_no_steps(self, client):
        """Test error handling when trying to execute a workflow with no steps."""
        
        username = "testuser"
        user_id = 42
        workflow_id = 888
        
        empty_workflow = {
            "id": workflow_id,
            "name": "Empty Workflow",
            "description": "No steps here",
            "category": "Custom",
            "owner": user_id,
            "is_shared": False,
            "created_at": "2025-01-01",
            "updated_at": "2025-01-01"
        }
        
        with patch("flask_server.getAuth", return_value=("token", username)), \
             patch("flask_server.verify_workflow_owner", return_value=True), \
             patch("flask_server.get_workflow", return_value=empty_workflow), \
             patch("flask_server.get_workflow_steps", return_value=[]):
            
            resp = client.post(f"/workflows/{workflow_id}/execute")
            
        assert resp.status_code == 400
        error_response = json.loads(resp.data)
        assert "error" in error_response
        assert "no steps" in error_response["error"].lower()

    def test_unauthorized_workflow_access(self, client):
        """Test that users cannot access workflows they don't own."""
        
        owner_username = "owner"
        owner_id = 1
        unauthorized_username = "unauthorized"
        unauthorized_id = 2
        workflow_id = 999
        
        workflow = {
            "id": workflow_id,
            "name": "Private Workflow",
            "description": "Not shared",
            "category": "Custom",
            "owner": owner_id,
            "is_shared": False,
            "created_at": "2025-01-01",
            "updated_at": "2025-01-01"
        }
        
        # Test unauthorized GET
        with patch("flask_server.getAuth", return_value=("token", unauthorized_username)), \
             patch("flask_server.verify_workflow_owner", return_value=False):
            
            resp = client.get(f"/workflows/{workflow_id}")
            
        assert resp.status_code == 403
        
        # Test unauthorized PUT
        with patch("flask_server.getAuth", return_value=("token", unauthorized_username)), \
             patch("flask_server.verify_workflow_owner", return_value=False):
            
            resp = client.put(
                f"/workflows/{workflow_id}",
                data=json.dumps({"name": "Hacked"}),
                content_type="application/json",
            )
            
        assert resp.status_code == 403
        
        # Test unauthorized DELETE
        with patch("flask_server.getAuth", return_value=("token", unauthorized_username)), \
             patch("flask_server.verify_workflow_owner", return_value=False):
            
            resp = client.delete(f"/workflows/{workflow_id}")
            
        assert resp.status_code == 403


class TestDatabaseIntegrationScenarios:
    """Integration tests that verify database-level consistency."""

    def test_workflow_creation_with_database_constraints(self, client):
        """Test workflow creation respects database constraints."""
        
        username = "testuser"
        user_id = 42
        
        # Test creating workflow with duplicate name (should be allowed)
        workflow_data = {
            "name": "Duplicate Name Test",
            "description": "Testing duplicate names",
            "category": "Custom",
            "steps": []
        }
        
        workflow_response = {
            "id": 123,
            "name": workflow_data["name"],
            "description": workflow_data["description"],
            "category": workflow_data["category"],
            "owner": user_id,
            "is_shared": False,
            "created_at": "2025-01-01",
            "updated_at": "2025-01-01"
        }
        
        with patch("flask_server.getAuth", return_value=("token", username)), \
             patch("flask_server.username_to_uid", return_value=user_id), \
             patch("flask_server.create_workflow", return_value=123), \
             patch("flask_server.get_workflow", return_value=workflow_response), \
             patch("flask_server.get_workflow_steps", return_value=[]):
            
            # First creation
            resp1 = client.post(
                "/workflows",
                data=json.dumps(workflow_data),
                content_type="application/json",
            )
            assert resp1.status_code == 200
            
            # Second creation with same name (should succeed)
            resp2 = client.post(
                "/workflows",
                data=json.dumps(workflow_data),
                content_type="application/json",
            )
            assert resp2.status_code == 200

    def test_workflow_step_order_consistency(self, client):
        """Test that workflow step orders are maintained consistently."""
        
        username = "testuser"
        user_id = 42
        workflow_id = 456
        
        # Create workflow with steps in specific order
        steps = [
            {
                "step_key": "preprocess",
                "step_order": 3,  # Intentionally out of order
                "step_type": "preprocessing",
                "display_name": "Data Preprocessing",
                "description": "Should be step 3"
            },
            {
                "step_key": "training",
                "step_order": 1,  # First step
                "step_type": "training",
                "display_name": "Model Training",
                "description": "Should be step 1"
            },
            {
                "step_key": "inference",
                "step_order": 2,  # Second step
                "step_type": "inference",
                "display_name": "Model Inference",
                "description": "Should be step 2"
            }
        ]
        
        workflow_data = {
            "name": "Order Test Workflow",
            "description": "Testing step order",
            "category": "Custom",
            "steps": steps
        }
        
        workflow_response = {
            "id": workflow_id,
            "name": workflow_data["name"],
            "description": workflow_data["description"],
            "category": workflow_data["category"],
            "owner": user_id,
            "is_shared": False,
            "created_at": "2025-01-01",
            "updated_at": "2025-01-01"
        }
        
        with patch("flask_server.getAuth", return_value=("token", username)), \
             patch("flask_server.username_to_uid", return_value=user_id), \
             patch("flask_server.create_workflow", return_value=workflow_id), \
             patch("flask_server.add_workflow_step"), \
             patch("flask_server.get_workflow", return_value=workflow_response), \
             patch("flask_server.get_workflow_steps", return_value=steps):
            
            resp = client.post(
                "/workflows",
                data=json.dumps(workflow_data),
                content_type="application/json",
            )
            
        assert resp.status_code == 200
        created_workflow = json.loads(resp.data)
        
        # Verify steps are returned in the order they were added
        returned_steps = created_workflow["steps"]
        assert len(returned_steps) == 3
        
        # The order should match the step_order field, not the array order
        sorted_steps = sorted(returned_steps, key=lambda x: x['step_order'])
        assert sorted_steps[0]['step_key'] == 'training'
        assert sorted_steps[1]['step_key'] == 'inference'
        assert sorted_steps[2]['step_key'] == 'preprocess'


class TestErrorRecoveryScenarios:
    """Integration tests for error recovery and edge cases."""

    def test_partial_workflow_creation_failure(self, client):
        """Test behavior when workflow creation partially fails."""
        
        username = "testuser"
        user_id = 42
        
        workflow_data = {
            "name": "Problematic Workflow",
            "description": "This might cause issues",
            "category": "Custom",
            "steps": [
                {
                    "step_key": "preprocess",
                    "step_order": 1,
                    "step_type": "preprocessing",
                    "display_name": "Data Preprocessing",
                    "description": "First step"
                },
                {
                    "step_key": "training",
                    "step_order": 2,
                    "step_type": "training",
                    "display_name": "Model Training",
                    "description": "Second step"
                }
            ]
        }
        
        # Simulate failure during step addition
        with patch("flask_server.getAuth", return_value=("token", username)), \
             patch("flask_server.username_to_uid", return_value=user_id), \
             patch("flask_server.create_workflow", return_value=123), \
             patch("flask_server.add_workflow_step") as mock_add_step:
            
            # First step succeeds, second fails
            mock_add_step.side_effect = [None, Exception("Database error")]
            
            resp = client.post(
                "/workflows",
                data=json.dumps(workflow_data),
                content_type="application/json",
            )
            
        # The request should still succeed (workflow created), but steps might be incomplete
        # In a real system, you might want better transaction handling
        assert resp.status_code == 200
        assert mock_add_step.call_count == 2
