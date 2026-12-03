from fastapi.testclient import TestClient

from app.main import app
from app.services.chaos_engine import ChaosSimulationEngine

client = TestClient(app)


def test_health_is_available_on_both_paths():
    expected = {"status": "ok", "app": "ChaosBrain AI"}
    for path in ("/health", "/api/health"):
        response = client.get(path)
        assert response.status_code == 200
        assert response.json() == expected


def test_propagation_steps_match_declared_response_shape():
    nodes = [
        {"node_key": "frontend", "name": "Frontend", "type": "frontend", "criticality": 2, "metadata": {}},
        {"node_key": "backend", "name": "Backend", "type": "backend", "criticality": 4, "metadata": {}},
        {"node_key": "database", "name": "DB", "type": "database", "criticality": 5, "metadata": {}},
    ]
    edges = [
        {"edge_key": "e1", "source_key": "frontend", "target_key": "backend", "dependency_type": "sync", "critical": True},
        {"edge_key": "e2", "source_key": "backend", "target_key": "database", "dependency_type": "sync", "critical": True},
    ]
    result = ChaosSimulationEngine().simulate(
        nodes, edges,
        {"experiment_type": "database_failure", "target_node_key": "database", "severity": 4},
    )
    for step in result["propagation_path"]:
        assert set(step) == {"order", "from_node", "to_node", "reason", "resulting_status"}
        assert step["resulting_status"] == result["node_statuses"][step["to_node"]]
