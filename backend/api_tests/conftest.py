"""API and solver Lambda tests, run against moto's in-memory DynamoDB and Step Functions.

The tests live outside the Lambda folders so they are not packaged with them.
"""

import importlib
import json
import os
import sys

import boto3
import pytest
from moto import mock_aws

API_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "api"))
REPO_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
for path in (API_DIR, REPO_DIR):
    if path not in sys.path:
        sys.path.insert(0, path)

REGION = "ap-southeast-2"
TABLE = "seating-test"


@pytest.fixture
def aws(monkeypatch):
    monkeypatch.setenv("AWS_DEFAULT_REGION", REGION)
    monkeypatch.setenv("AWS_ACCESS_KEY_ID", "testing")
    monkeypatch.setenv("AWS_SECRET_ACCESS_KEY", "testing")
    monkeypatch.setenv("TABLE_NAME", TABLE)
    with mock_aws():
        boto3.client("dynamodb").create_table(
            TableName=TABLE,
            BillingMode="PAY_PER_REQUEST",
            AttributeDefinitions=[{"AttributeName": "PK", "AttributeType": "S"},
                                  {"AttributeName": "SK", "AttributeType": "S"}],
            KeySchema=[{"AttributeName": "PK", "KeyType": "HASH"},
                       {"AttributeName": "SK", "KeyType": "RANGE"}],
        )
        sm = boto3.client("stepfunctions").create_state_machine(
            name="solve-plan",
            definition=json.dumps({"StartAt": "S", "States": {"S": {"Type": "Pass", "End": True}}}),
            roleArn="arn:aws:iam::123456789012:role/sfn",
        )
        monkeypatch.setenv("STATE_MACHINE_ARN", sm["stateMachineArn"])
        yield


@pytest.fixture
def app(aws):
    import app as module
    return importlib.reload(module)


@pytest.fixture
def solver(aws, monkeypatch):
    monkeypatch.setenv("SOLVE_SECONDS", "5")
    from backend.solver_lambda import handler as module
    return importlib.reload(module)


@pytest.fixture
def call(app):
    """Invoke the handler the way an HTTP API (payload v2) would."""

    def _call(route, body=None, **path):
        event = {"routeKey": route, "pathParameters": path or None}
        if body is not None:
            event["body"] = body if isinstance(body, str) else json.dumps(body)
        resp = app.handler(event, None)
        return resp["statusCode"], json.loads(resp["body"])

    return _call
