# Testing Guide for Harvest UI

## Overview

This document provides comprehensive information about the Harvest UI test suite, including how to run tests, test architecture, and best practices for contributing.

## Table of Contents

- [Quick Start](#quick-start)
- [Test Architecture](#test-architecture)
- [Running Tests](#running-tests)
- [Test Categories](#test-categories)
- [Writing New Tests](#writing-new-tests)
- [Debugging Tests](#debugging-tests)
- [Continuous Integration](#continuous-integration)
- [Troubleshooting](#troubleshooting)

## Quick Start

### Prerequisites

```bash
# 1. Setup environment files (first time only)
./setup-local-dev.sh

# 2. Activate conda environment (required for backend tests)
conda activate harvestdb

# 3. Install test dependencies (backend)
pip install -r server/requirements-test.txt

# 4. Install frontend dependencies
cd client && npm install
```

### Run All Tests

```bash
# From project root
./run-tests.sh
```

### Run Specific Test Categories

```bash
# Backend unit tests only
cd server && python -m pytest tests/test_db_functions.py tests/test_flask_endpoints.py -v

# Frontend tests only
cd client && npm test

# Property-based tests (edge case generation)
cd server && python -m pytest tests/test_property_based.py -v

# Performance tests (requires --run-performance flag)
cd server && python -m pytest tests/test_performance.py --run-performance -v
```

## Test Architecture

### Backend Tests (Python)

**Location**: `server/tests/`

**Test Files**:
- `conftest.py` - Global test configuration and fixtures
- `test_db_functions.py` - Unit tests for database CRUD operations
- `test_flask_endpoints.py` - Integration tests for Flask API endpoints
- `test_property_based.py` - Property-based tests using Hypothesis
- `test_performance.py` - Performance and scalability tests
- `test_integration.py` - End-to-end integration tests

**Key Architecture Features**:
- **Complete Isolation**: All external dependencies mocked (database, auth, file system)
- **No Live Database**: Uses `unittest.mock` to simulate database operations
- **Test Environment**: Uses test database credentials (`testdb`, `testuser`)
- **Flask Test Client**: Provides isolated HTTP testing environment

### Frontend Tests (TypeScript/Vitest)

**Location**: `client/app/components/WorkflowBuilder/reducer.test.ts`

**Test Coverage**:
- Redux-style reducer logic testing
- State management validation
- User interaction simulation
- Edge case handling

## Running Tests

### Backend Tests

#### Unit Tests
```bash
cd server
python -m pytest tests/test_db_functions.py -v --tb=short
```

#### Integration Tests
```bash
cd server
python -m pytest tests/test_flask_endpoints.py -v --tb=short
```

#### Property-Based Tests
```bash
cd server
python -m pytest tests/test_property_based.py -v --tb=short
```

#### Performance Tests
```bash
cd server
python -m pytest tests/test_performance.py --run-performance -v
```

#### All Backend Tests
```bash
cd server
python -m pytest tests/ -v --tb=short
```

### Frontend Tests

#### Unit Tests
```bash
cd client
npm test
```

#### Watch Mode
```bash
cd client
npm run test:watch
```

#### Coverage
```bash
cd client
npm run test -- --coverage
```

### Combined Test Run

```bash
# From project root
./run-tests.sh
```

## Test Categories

### 1. Unit Tests

**Purpose**: Test individual functions in isolation
**Characteristics**: Fast, focused, reliable
**Coverage**: Core business logic, data transformation

#### Backend Unit Tests (`test_db_functions.py`)
- Workflow CRUD operations
- Database query validation
- Data transformation logic
- Error handling

#### Frontend Unit Tests (`reducer.test.ts`)
- State management logic
- Reducer function behavior
- Action handling

### 2. Integration Tests

**Purpose**: Test component interactions
**Characteristics**: Slower, more complex, realistic
**Coverage**: API endpoints, authentication, workflows

#### Backend Integration Tests (`test_flask_endpoints.py`)
- Flask API endpoint testing
- Authentication/authorization
- Request/response validation
- Error scenarios

#### Integration Test Example:
```python
def test_creates_workflow_and_returns_it(client):
    with patch("flask_server.create_workflow", return_value=123):
        resp = client.post("/workflows", json={"name": "Test"})
        assert resp.status_code == 200
        assert json.loads(resp.data)["id"] == 123
```

### 3. Property-Based Tests

**Purpose**: Find edge cases through random generation
**Characteristics**: Comprehensive, surprising, slower
**Coverage**: Input validation, boundary conditions

#### Property-Based Tests (`test_property_based.py`)
- Random data generation with Hypothesis
- Edge case discovery
- Input validation testing
- Robustness verification

#### Property-Based Test Example:
```python
@given(workflow_id=st.integers(min_value=1, max_value=1000000))
def test_handles_various_workflow_ids(self, workflow_id):
    with patch("db.execute_query", return_value=[]):
        result = db.get_workflow(workflow_id)
        assert result is None
```

### 4. Performance Tests

**Purpose**: Ensure system scales with load
**Characteristics**: Resource-intensive, benchmarked
**Coverage**: Large datasets, memory usage, response times

#### Performance Tests (`test_performance.py`)
- Large dataset handling (100+ workflows)
- Memory usage validation
- Response time benchmarking
- Scalability testing

#### Performance Test Example:
```python
@pytest.mark.parametrize("num_workflows", [10, 50, 100, 500])
def test_get_user_workflows_performance(self, benchmark, num_workflows):
    workflows = generate_large_dataset(num_workflows)
    result = benchmark(db.get_user_workflows, "testuser")
    assert len(result) == num_workflows
```

### 5. Integration Workflow Tests

**Purpose**: Test complete user journeys
**Characteristics**: Complex, realistic, end-to-end
**Coverage**: Multi-component workflows, error recovery

#### Integration Workflow Tests (`test_integration.py`)
- Complete user workflows
- Multi-step operations
- Error recovery scenarios
- Authorization flows

## Writing New Tests

### Backend Test Template

```python
class TestNewFunction:
    def test_normal_case(self):
        """Test expected behavior with valid inputs"""
        with patch("db.execute_query", return_value=[(1, "test")]):
            result = function_under_test("valid_input")
            assert result == expected_output

    def test_edge_case(self):
        """Test boundary conditions"""
        with patch("db.execute_query", return_value=[]):
            result = function_under_test("edge_case_input")
            assert result is None

    def test_error_case(self):
        """Test error handling"""
        with patch("db.execute_query", side_effect=Exception("DB Error")):
            with pytest.raises(Exception):
                function_under_test("invalid_input")
```

### Frontend Test Template

```typescript
describe('NewComponent', () => {
  it('handles normal case', () => {
    const state = createInitialState();
    const result = reducer(state, { type: 'ACTION', payload: 'test' });
    expect(result.someProperty).toBe('expected');
  });

  it('handles edge case', () => {
    const state = createInitialState();
    const result = reducer(state, { type: 'EDGE_CASE_ACTION' });
    expect(result.someProperty).toBe('edge_expected');
  });
});
```

### Property-Based Test Template

```python
@given(valid_input=strategy_for_valid_inputs())
def test_property_based_function(self, valid_input):
    """Test with generated inputs to find edge cases"""
    result = function_under_test(valid_input)
    assert some_property_holds(result)
```

## Test Data and Mocking

### Database Mocking

All database operations are mocked to avoid requiring a live database:

```python
# In conftest.py
_mock_cursor = MagicMock()
_mock_cursor.fetchone.return_value = (1,)
_mock_cursor.fetchall.return_value = []

_mock_conn = MagicMock()
_mock_conn.cursor.return_value = _mock_cursor

_mock_pool = MagicMock()
_mock_pool.getconn.return_value = _mock_conn

sys.modules["psycopg2"] = _mock_psycopg2
```

### Authentication Mocking

Authentication is mocked to simulate different user scenarios:

```python
def _auth(user="testuser"):
    """Patch flask_server.getAuth to return (token, user)."""
    return patch("flask_server.getAuth", return_value=("tok", user))
```

### External Service Mocking

External dependencies are mocked:

```python
# Mock Tapis auth
_mock_auth = MagicMock()
_mock_auth.get_username.return_value = "testuser"
sys.modules["iciflaskn"] = _mock_iciflaskn
```

## Debugging Tests

### Backend Debugging

```bash
# Run with verbose output
python -m pytest tests/test_file.py -v -s

# Run with debugger
python -m pytest tests/test_file.py --pdb

# Run specific test with debugging
python -m pytest tests/test_file.py::TestClass::test_method --pdb -s
```

### Frontend Debugging

```bash
# Run in watch mode for interactive debugging
npm run test:watch

# Run with coverage for detailed output
npm run test -- --reporter=verbose
```

### Common Debugging Techniques

1. **Print Statements**: Use `print()` for quick debugging (remove before commit)
2. **Breakpoints**: Use `--pdb` for Python debugging
3. **Mock Inspection**: Check mock call counts and arguments
4. **Test Isolation**: Run tests individually to isolate issues

## Continuous Integration

### GitHub Actions Configuration

The test suite is designed to run in CI/CD pipelines:

```yaml
# Example CI configuration
- name: Run Backend Tests
  run: |
    conda activate harvestdb
    cd server
    python -m pytest tests/ -v --cov=.

- name: Run Frontend Tests
  run: |
    cd client
    npm test
```

### Test Requirements

- **Fast tests**: Unit tests for every PR
- **Comprehensive tests**: Integration tests for validation
- **Performance tests**: Nightly builds for scalability
- **Property tests**: Comprehensive validation weekly

## Troubleshooting

### Common Issues

1. **Import Errors**: Ensure conda environment is activated
2. **Mock Conflicts**: Check for conflicting patches in test setup
3. **Database Errors**: Verify mocks are properly configured
4. **Performance Test Failures**: May need more resources or longer timeouts

### Debugging Tips

- Use `pytest -s` to see print statements
- Use `pytest --pdb` for interactive debugging
- Use `--cov-report=term-missing` to see uncovered lines
- Use `--hypothesis-show-statistics` for property test insights

### Test Environment Issues

```bash
# Reset test environment
cd server
rm -rf .pytest_cache __pycache__
python -m pytest tests/ -v

# Clear frontend cache
cd client
rm -rf node_modules/.cache
npm test
```

## Best Practices

1. **Test Isolation**: Each test should be independent
2. **Descriptive Names**: Test names should describe what they test
3. **Arrange-Act-Assert**: Structure tests clearly
4. **Mock External Dependencies**: Avoid network/database calls
5. **Test Both Success and Failure Cases**: Comprehensive coverage
6. **Use Fixtures**: Reuse test setup code
7. **Keep Tests Fast**: Prefer unit tests for quick feedback

## Coverage Goals

- **Unit tests**: 95%+ line coverage
- **Integration tests**: 80%+ endpoint coverage  
- **Property tests**: Edge case validation
- **Performance tests**: Scalability verification

## Test Dependencies

### Backend Requirements

See `server/requirements-test.txt`:
- `pytest>=7.0.0` - Core testing framework
- `hypothesis>=6.70.0` - Property-based testing
- `pytest-benchmark>=4.0.0` - Performance testing
- `pytest-cov>=4.0.0` - Coverage reporting

### Frontend Dependencies

See `client/package.json`:
- `vitest>=3.2.4` - Test runner
- `@testing-library/react>=16.3.2` - React testing utilities
- `jsdom>=27.0.1` - DOM environment

## Contributing

When adding new tests:

1. **Follow existing patterns**: Use similar structure to existing tests
2. **Add appropriate mocks**: Mock all external dependencies
3. **Test edge cases**: Consider boundary conditions and error scenarios
4. **Update documentation**: Add new test categories to this guide
5. **Run full suite**: Ensure all tests pass before submitting

## Test Results Interpretation

### Success Indicators
- **All tests pass**: Green checkmarks in output
- **High coverage**: 90%+ line coverage
- **Fast execution**: Unit tests complete in <2 minutes
- **No warnings**: Clean test execution

### Warning Signs
- **Flaky tests**: Tests that sometimes fail
- **Slow tests**: Tests taking >10 seconds
- **Low coverage**: <80% line coverage
- **Mock failures**: Incorrect mock setup

---

*Last updated: 2025-04-13*  
*Maintainer: Harvest UI Development Team*
