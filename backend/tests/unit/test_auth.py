from fastapi.testclient import TestClient
from fastapi import Response

from app.api.routes_auth import _set_auth_cookies
from app.main import app
from app.db.session import SessionLocal
from app.models.auth import User


client = TestClient(app)


def test_auth_cookie_expiry_uses_utc_datetime():
    response = Response()

    _set_auth_cookies(response, "session-token", "csrf-token")

    cookie = response.headers["set-cookie"]
    assert "chaosbrain_session=session-token" in cookie
    assert "expires=" in cookie.lower()


def test_register_validation_and_duplicate():
    weak = client.post("/api/auth/register", json={
        "full_name": "Test User",
        "email": "auth-test@example.com",
        "password": "weak",
    })
    assert weak.status_code == 422 or weak.status_code == 400

    first = client.post("/api/auth/register", json={
        "full_name": "Test User",
        "email": "auth-test@example.com",
        "password": "StrongPass123",
    })
    assert first.status_code in (201, 409)

    duplicate = client.post("/api/auth/register", json={
        "full_name": "Another User",
        "email": "auth-test@example.com",
        "password": "StrongPass123",
    })
    assert duplicate.status_code == 409


def test_guest_cannot_create_private_graph():
    response = client.post("/api/graphs", json={
        "name": "Private test graph",
        "description": "",
        "nodes": [],
        "edges": [],
    })
    assert response.status_code == 401


def test_public_graphs_remain_readable_to_guests():
    response = client.get("/api/graphs")
    assert response.status_code == 200
    assert isinstance(response.json(), list)
