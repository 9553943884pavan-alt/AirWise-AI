"""OpenAPI contract parity test comparing FastAPI /openapi.json with docs/API_CONTRACT.yaml."""

from pathlib import Path
from typing import Any

import yaml
from fastapi.testclient import TestClient

from app.main import create_app


def test_openapi_contract_parity() -> None:
    contract_path = Path(__file__).resolve().parents[2] / "docs" / "API_CONTRACT.yaml"
    spec: dict[str, Any] = yaml.safe_load(contract_path.read_text(encoding="utf-8"))

    app = create_app()
    client = TestClient(app)
    resp = client.get("/openapi.json")
    assert resp.status_code == 200
    generated: dict[str, Any] = resp.json()

    expected_paths: dict[str, Any] = spec["paths"]
    generated_paths: dict[str, Any] = generated["paths"]

    http_methods = {"get", "post", "put", "patch", "delete"}

    for rel_path, path_item in expected_paths.items():
        full_path = f"/api/v1{rel_path}"
        assert full_path in generated_paths, f"Missing route in FastAPI app: {full_path}"
        expected_methods = {m for m in path_item if m in http_methods}
        actual_methods = {m for m in generated_paths[full_path] if m in http_methods}
        assert expected_methods == actual_methods, (
            f"Method mismatch for {full_path}: expected {expected_methods}, got {actual_methods}"
        )

        for method in expected_methods:
            expected_op = path_item[method]
            actual_op = generated_paths[full_path][method]
            if "operationId" in expected_op:
                assert actual_op.get("operationId") == expected_op["operationId"]
            # Check primary 2xx response status code exists
            expected_2xx = {k for k in expected_op["responses"] if str(k).startswith("2")}
            actual_2xx = {k for k in actual_op["responses"] if str(k).startswith("2")}
            assert expected_2xx.issubset(actual_2xx), (
                f"2xx response mismatch on {method.upper()} {full_path}"
            )

    # Verify no unexpected /api/v1 routes exist outside the contract
    expected_full_paths = {f"/api/v1{p}" for p in expected_paths}
    actual_api_paths = {p for p in generated_paths if p.startswith("/api/v1")}
    assert actual_api_paths == expected_full_paths
