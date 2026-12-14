from httpx import AsyncClient


async def test_health_and_security_headers(client: AsyncClient) -> None:
    resp = await client.get("/api/v1/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"
    assert resp.headers["X-Trace-Id"].startswith("req_")
    assert resp.headers["X-Content-Type-Options"] == "nosniff"
    assert resp.headers["X-Frame-Options"] == "DENY"


async def test_login_free_workspace_resolution_and_rbac(client: AsyncClient) -> None:
    # Default role (no header) resolves to least-privilege patient role
    me_default = await client.get("/api/v1/auth/me")
    assert me_default.status_code == 200
    assert me_default.json()["roles"] == ["patient"]

    # Patient role cannot provision staff or read audit logs
    staff_attempt = await client.post(
        "/api/v1/users/staff",
        headers={"X-CareSense-Role": "patient"},
        json={
            "email": "rogue@caresense.demo",
            "full_name": "Rogue User",
            "password": "StrongPassword!99",
            "role": "admin",
        },
    )
    assert staff_attempt.status_code == 403

    audit_attempt = await client.get(
        "/api/v1/audit/logs",
        headers={"X-CareSense-Role": "patient"},
    )
    assert audit_attempt.status_code == 403

    # Admin role can provision staff and read audit logs
    create_resp = await client.post(
        "/api/v1/users/staff",
        headers={"X-CareSense-Role": "admin"},
        json={
            "email": "newdoc@caresense.demo",
            "full_name": "Dr. Meera Roy",
            "password": "DoctorStrong!2026",
            "role": "doctor",
            "preferred_locale": "bn",
        },
    )
    assert create_resp.status_code == 201
    assert create_resp.json()["roles"] == ["doctor"]

    audit_resp = await client.get(
        "/api/v1/audit/logs",
        headers={"X-CareSense-Role": "admin"},
    )
    assert audit_resp.status_code == 200
    assert "users.staff_created" in [row["action"] for row in audit_resp.json()]
