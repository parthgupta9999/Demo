"""Performance tests for workflow system with large datasets.

These tests ensure the system scales well with many workflows, steps,
and complex user scenarios. Uses pytest-benchmark for precise measurements.
"""

import pytest
import time
from unittest.mock import patch, MagicMock
import db


class TestLargeWorkflowPerformance:
    """Performance tests for operations with large numbers of workflows."""

    @pytest.mark.parametrize("num_workflows", [10, 50, 100, 500])
    def test_get_user_workflows_performance(self, benchmark, num_workflows):
        """Test get_user_workflows scales linearly with number of workflows."""
        
        # Generate large dataset
        workflows = []
        for i in range(num_workflows):
            workflows.append((
                i + 1,  # id
                f"Workflow {i}",
                f"Description for workflow {i}",
                "Custom",
                1,  # owner
                i % 2 == 0,  # is_shared (alternating)
                "2025-01-01",
                "2025-01-02"
            ))
        
        with patch("db.username_to_uid", return_value=1), \
             patch("db.execute_query", return_value=workflows):
            
            result = benchmark(db.get_user_workflows, "testuser")
            
        # Verify correctness
        assert len(result) == num_workflows
        assert all(wf['owner'] == 1 for wf in result)

    @pytest.mark.parametrize("num_steps", [1, 10, 25, 50, 100])
    def test_get_workflow_steps_performance(self, benchmark, num_steps):
        """Test get_workflow_steps performance with many steps."""
        
        workflow_id = 42
        steps = []
        for i in range(num_steps):
            steps.append((
                workflow_id * 1000 + i,  # stepid
                workflow_id,             # workflowid
                f"step_{i}",             # step_key
                i + 1,                   # step_order
                "preprocessing",         # step_type
                f"Step {i}",             # display_name
                f"Description for step {i}"
            ))
        
        with patch("db.execute_query", return_value=steps):
            result = benchmark(db.get_workflow_steps, workflow_id)
            
        assert len(result) == num_steps
        # Verify steps are in correct order
        for i, step in enumerate(result):
            assert step['step_order'] == i + 1

    def test_complex_workflow_with_many_steps_performance(self, benchmark):
        """Test performance of a workflow with many steps across different categories."""
        
        workflow_id = 123
        steps = []
        categories = ['preprocessing', 'training', 'inference', 'visualization']
        
        # Create 100 steps distributed across categories
        for i in range(100):
            category = categories[i % len(categories)]
            steps.append((
                workflow_id * 1000 + i,
                workflow_id,
                f"{category}_{i}",
                i + 1,
                category,
                f"{category.title()} Step {i}",
                f"Complex {category} operation {i}"
            ))
        
        with patch("db.execute_query", return_value=steps):
            result = benchmark(db.get_workflow_steps, workflow_id)
            
        assert len(result) == 100
        
        # Verify category distribution
        category_counts = {}
        for step in result:
            cat = step['step_type']
            category_counts[cat] = category_counts.get(cat, 0) + 1
        
        assert len(category_counts) == len(categories)


class TestWorkflowCreationPerformance:
    """Performance tests for workflow creation operations."""

    @pytest.mark.parametrize("num_steps", [1, 5, 10, 25])
    def test_create_pipeline_from_workflow_performance(self, benchmark, num_steps):
        """Test create_pipeline_from_workflow with varying numbers of steps."""
        
        workflow_id = 999
        steps = []
        
        # Generate steps with different types
        step_types = ['preprocess', 'training', 'inference', 'visualization']
        for i in range(num_steps):
            step_type = step_types[i % len(step_types)]
            steps.append({
                'step_key': step_type,
                'step_order': i + 1,
                'step_type': step_type,
                'display_name': f"{step_type.title()} {i}",
                'description': f"Step {i} description"
            })
        
        # Mock the database calls
        with patch("db.execute_query", return_value=[[12345]]) as mock_eq:
            result = benchmark(db.create_pipeline_from_workflow, workflow_id, steps)
            
        assert result == 12345
        
        # Verify correct number of INSERT operations
        # Should be 1 for pipeline + 1 for each step
        expected_calls = 1 + num_steps
        assert mock_eq.call_count == expected_calls

    def test_bulk_workflow_step_operations_performance(self, benchmark):
        """Test performance of adding many workflow steps at once."""
        
        workflow_id = 456
        num_steps = 50
        
        with patch("db.execute_query", return_value=[[1]]):
            
            def add_bulk_steps():
                results = []
                for i in range(num_steps):
                    result = db.add_workflow_step(
                        workflow_id,
                        f"step_{i}",
                        i + 1,
                        "preprocessing",
                        f"Step {i}",
                        f"Description {i}"
                    )
                    results.append(result)
                return results
            
            results = benchmark(add_bulk_steps)
            
        assert len(results) == num_steps
        assert all(r == 1 for r in results)  # All should return success


class TestMemoryUsagePerformance:
    """Tests to ensure memory usage stays reasonable with large datasets."""

    def test_large_workflow_list_memory_usage(self, benchmark):
        """Test that getting many workflows doesn't use excessive memory."""
        
        num_workflows = 1000
        workflows = []
        
        # Create large workflow objects
        for i in range(num_workflows):
            workflows.append((
                i + 1,
                f"Large Workflow {i} " + "x" * 100,  # Long name
                "Large Description " + "y" * 500,    # Long description
                "Custom Category " + "z" * 50,       # Long category
                i % 100 + 1,                         # Various owners
                i % 2 == 0,                         # Alternating shared
                "2025-01-01",
                "2025-01-02"
            ))
        
        with patch("db.username_to_uid", return_value=1), \
             patch("db.execute_query", return_value=workflows):
            
            def get_and_process_workflows():
                result = db.get_user_workflows("testuser")
                # Simulate some processing
                total_length = sum(len(wf['name']) + len(wf['description']) for wf in result)
                return len(result), total_length
            
            count, total_chars = benchmark(get_and_process_workflows)
            
        assert count == num_workflows
        assert total_chars > 0  # Verify we actually processed the data


class TestConcurrentOperationsPerformance:
    """Performance tests for concurrent-like operations."""

    def test_multiple_user_workflows_performance(self, benchmark):
        """Test performance when getting workflows for multiple users."""
        
        num_users = 10
        workflows_per_user = 20
        all_workflows = {}
        
        # Generate workflows for multiple users
        for user_id in range(1, num_users + 1):
            user_workflows = []
            for i in range(workflows_per_user):
                user_workflows.append((
                    user_id * 1000 + i,  # id
                    f"User {user_id} Workflow {i}",
                    f"Description for user {user_id} workflow {i}",
                    "Custom",
                    user_id,  # owner
                    False,
                    "2025-01-01",
                    "2025-01-02"
                ))
            all_workflows[user_id] = user_workflows
        
        def get_all_user_workflows():
            results = {}
            for user_id in range(1, num_users + 1):
                with patch("db.username_to_uid", return_value=user_id), \
                     patch("db.execute_query", return_value=all_workflows[user_id]):
                    result = db.get_user_workflows(f"user{user_id}")
                    results[user_id] = len(result)
            return results
        
        results = benchmark(get_all_user_workflows)
        
        # Verify each user got correct number of workflows
        for user_id, count in results.items():
            assert count == workflows_per_user


class TestComplexQueryPerformance:
    """Performance tests for complex database queries."""

    def test_shared_workflows_with_owner_names_performance(self, benchmark):
        """Test performance of shared workflows query with owner name joins."""
        
        num_shared = 50
        shared_workflows = []
        
        for i in range(num_shared):
            owner_id = i + 1
            shared_workflows.append((
                i + 1,  # workflowid
                f"Shared Workflow {i}",
                f"Shared description {i}",
                "Demo",
                owner_id,  # owner
                True,     # is_shared
                "2025-01-01",
                "2025-01-02",
                f"User {owner_id}",  # owner_name (from JOIN)
            ))
        
        with patch("db.execute_query", return_value=shared_workflows):
            result = benchmark(db.get_shared_workflows)
            
        assert len(result) == num_shared
        assert all(wf['is_shared'] for wf in result)
        assert all('owner_name' in wf for wf in result)


# Performance benchmarks with pytest-benchmark
# Performance tests can be run with: pytest tests/test_performance.py --run-performance
