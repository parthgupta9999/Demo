# Test Suite Documentation

This directory contains comprehensive tests for the Harvest UI server backend, including unit tests, integration tests, property-based tests, and performance tests.

## Test Structure

### Core Test Files

- **`conftest.py`** - Global test configuration and fixtures
  - Mocks database and external dependencies
  - Provides Flask app and client fixtures
  - Sets up test environment variables

- **`test_db_functions.py`** - Unit tests for database functions
  - Tests CRUD operations for workflows and workflow steps
  - Tests data transformation and validation
  - Tests edge cases and error conditions

- **`test_flask_endpoints.py`** - Integration tests for Flask API endpoints
  - Tests all workflow CRUD endpoints
  - Tests authentication and authorization
  - Tests request/response formats

### Enhanced Test Files

- **`test_property_based.py`** - Property-based tests using Hypothesis
  - Generates random test data to find edge cases
  - Tests with various input combinations
  - Catches unexpected behavior patterns

- **`test_performance.py`** - Performance and scalability tests
  - Tests with large datasets (100+ workflows, 100+ steps)
  - Memory usage validation
  - Response time benchmarking

- **`test_integration.py`** - End-to-end integration tests
  - Complete user workflow journeys
  - Multi-component interaction testing
  - Error recovery scenarios

## Running Tests

### Basic Test Run

```bash
# Activate conda environment first
conda activate harvestdb

# Run all tests
pytest tests/ -v

# Run with coverage
pytest tests/ --cov=. --cov-report=html

# Run specific test file
pytest tests/test_db_functions.py -v
```

### Property-Based Tests

```bash
# Run property-based tests (may take longer)
pytest tests/test_property_based.py -v

# Run with custom hypothesis settings
HYPOTHESIS_PROFILE=dev pytest tests/test_property_based.py -v
```

### Performance Tests

```bash
# Run performance tests (requires --run-performance flag)
pytest tests/test_performance.py --run-performance -v

# Run benchmarks only
pytest tests/test_performance.py --benchmark-only
```

### Integration Tests

```bash
# Run integration tests
pytest tests/test_integration.py -v

# Run with detailed output
pytest tests/test_integration.py -v -s
```

## Test Categories

### Unit Tests
- **Purpose**: Test individual functions in isolation
- **Characteristics**: Fast, focused, reliable
- **Coverage**: Core business logic, data transformation

### Integration Tests  
- **Purpose**: Test component interactions
- **Characteristics**: Slower, more complex, realistic
- **Coverage**: API endpoints, workflows, authentication

### Property-Based Tests
- **Purpose**: Find edge cases through random generation
- **Characteristics**: Slower, comprehensive, surprising
- **Coverage**: Input validation, boundary conditions

### Performance Tests
- **Purpose**: Ensure system scales with load
- **Characteristics**: Resource-intensive, benchmarked
- **Coverage**: Large datasets, memory usage, response times

## Test Data and Mocking

### Database Mocking
All database operations are mocked using `unittest.mock` to avoid requiring a live database during testing. The `conftest.py` file sets up comprehensive mocks for:

- `psycopg2` database connections
- `execute_query` function calls
- Transaction handling

### Authentication Mocking
Authentication is mocked to simulate different user scenarios:
- Valid authenticated users
- Unauthorized access attempts
- User ownership verification

### External Service Mocking
External dependencies are mocked:
- Tapis API calls
- File system operations
- Job scheduler interactions

## Writing New Tests

### Unit Test Template

```python
class TestNewFunction:
    def test_normal_case(self):
        # Test expected behavior
        pass
        
    def test_edge_case(self):
        # Test boundary conditions
        pass
        
    def test_error_case(self):
        # Test error handling
        pass
```

### Property-Based Test Template

```python
@given(valid_input=st.some_strategy())
def test_property_based_function(self, valid_input):
    # Test with generated inputs
    result = function_under_test(valid_input)
    assert some_property(result)
```

### Integration Test Template

```python
def test_complete_user_journey(self, client):
    # Mock all dependencies
    with patch(...) as mock1, patch(...) as mock2:
        # Execute complete workflow
        resp = client.post("/endpoint", data=json.dumps(payload))
        assert resp.status_code == 200
```

## Test Configuration

### Environment Variables
Tests use predefined environment variables (set in `conftest.py`):
- `DB_HOST=localhost`
- `DB_PORT=5432`
- `DB_NAME=testdb`
- `DB_USER=testuser`
- `DB_PASSWORD=testpassword`

### Pytest Configuration
The `pytest.ini` file configures:
- Test discovery patterns
- Output formatting
- Warning handling

## Coverage Goals

Current coverage targets:
- **Unit tests**: 95%+ line coverage
- **Integration tests**: 80%+ endpoint coverage
- **Property tests**: Edge case validation
- **Performance tests**: Scalability verification

## Continuous Integration

These tests are designed to run in CI/CD pipelines:
- Fast unit tests for every PR
- Integration tests for validation
- Performance tests for nightly builds
- Property tests for comprehensive validation

## Troubleshooting

### Common Issues

1. **Import errors**: Ensure conda environment is activated
2. **Mock conflicts**: Check for conflicting patches in test setup
3. **Database errors**: Verify mocks are properly configured
4. **Performance test failures**: May need more resources or longer timeouts

### Debugging Tips

- Use `pytest -s` to see print statements
- Use `pytest --pdb` for interactive debugging
- Use `--cov-report=term-missing` to see uncovered lines
- Use `--hypothesis-show-statistics` for property test insights

## Best Practices

1. **Test isolation**: Each test should be independent
2. **Descriptive names**: Test names should describe what they test
3. **Arrange-Act-Assert**: Structure tests clearly
4. **Mock external dependencies**: Avoid network/database calls
5. **Test both success and failure cases**: Comprehensive coverage
6. **Use fixtures**: Reuse test setup code
7. **Keep tests fast**: Prefer unit tests for quick feedback
