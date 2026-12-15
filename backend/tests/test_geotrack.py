import os
import sys
from datetime import datetime, timedelta, timezone
import pytest
from fastapi.testclient import TestClient

# Ensure test uses isolated SQLite DB
os.environ["DATABASE_URL"] = "sqlite:///./test_geotrack.db"
os.environ["ENVIRONMENT"] = "development"

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database import Base, engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="module", autouse=True)
def setup_db():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)
    engine.dispose()
    if os.path.exists("test_geotrack.db"):
        os.remove("test_geotrack.db")


client = TestClient(app)


def _register_and_login(email: str, username: str, full_name: str, password: str = "StrongPass123!"):
    reg = client.post(
        "/api/auth/register",
        json={"email": email, "username": username, "full_name": full_name, "password": password},
    )
    assert reg.status_code == 201, reg.text
    return reg.json()


def test_auth_lifecycle_and_password_reset():
    # Unauthenticated requests to protected routes must be rejected (401)
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/journeys").status_code == 401
    assert client.get("/api/analytics/overview").status_code == 401
    assert client.get("/api/sharing/outgoing").status_code == 401

    data = _register_and_login("alice@test.io", "alice", "Alice Travel")
    token = data["access_token"]
    refresh = data["refresh_token"]
    headers = {"Authorization": f"Bearer {token}"}

    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["email"] == "alice@test.io"

    # Session refresh works
    ref_res = client.post("/api/auth/refresh", json={"refresh_token": refresh})
    assert ref_res.status_code == 200
    assert "access_token" in ref_res.json()

    # Password reset flow
    reset_req = client.post("/api/auth/password-reset/request", json={"email": "alice@test.io"})
    assert reset_req.status_code == 200
    dev_token = reset_req.json()["dev_reset_token"]

    reset_conf = client.post(
        "/api/auth/password-reset/confirm",
        json={"token": dev_token, "new_password": "NewStrongPass456!"},
    )
    assert reset_conf.status_code == 200

    bad_login = client.post("/api/auth/login", json={"email_or_username": "alice", "password": "StrongPass123!"})
    assert bad_login.status_code == 401

    good_login = client.post("/api/auth/login", json={"email_or_username": "alice", "password": "NewStrongPass456!"})
    assert good_login.status_code == 200

    logout_res = client.post("/api/auth/logout", headers={"Authorization": f"Bearer {good_login.json()['access_token']}"})
    assert logout_res.status_code == 200
    assert logout_res.json()["status"] == "logged_out"


def test_journey_tracking_privacy_and_analytics():
    alice = client.post("/api/auth/login", json={"email_or_username": "alice", "password": "NewStrongPass456!"}).json()
    bob = _register_and_login("bob@test.io", "bob", "Bob Viewer")
    alice_h = {"Authorization": f"Bearer {alice['access_token']}"}
    bob_h = {"Authorization": f"Bearer {bob['access_token']}"}

    # Start journey
    start_res = client.post(
        "/api/journeys/start",
        headers=alice_h,
        json={
            "title": "Home to College",
            "origin_name": "Adyar",
            "origin_lat": 13.0012,
            "origin_lng": 80.2565,
            "destination_name": "Guindy Campus",
            "destination_lat": 13.0108,
            "destination_lng": 80.2354,
            "transport_mode": "driving",
        },
    )
    assert start_res.status_code == 201, start_res.text
    j_id = start_res.json()["id"]

    # Add GPS points
    t0 = datetime.now(timezone.utc)
    p1 = client.post(
        f"/api/journeys/{j_id}/points",
        headers=alice_h,
        json={"latitude": 13.0055, "longitude": 80.2460, "recorded_at": (t0 + timedelta(minutes=3)).isoformat()},
    )
    assert p1.status_code == 200
    p2 = client.post(
        f"/api/journeys/{j_id}/points",
        headers=alice_h,
        json={"latitude": 13.0108, "longitude": 80.2354, "recorded_at": (t0 + timedelta(minutes=7)).isoformat()},
    )
    assert p2.status_code == 200

    # Bob MUST NOT be able to access Alice's private journey
    unauth = client.get(f"/api/journeys/{j_id}", headers=bob_h)
    assert unauth.status_code == 404

    # Pause & Resume
    assert client.post(f"/api/journeys/{j_id}/pause", headers=alice_h).status_code == 200
    assert client.post(f"/api/journeys/{j_id}/resume", headers=alice_h).status_code == 200

    # End journey
    end_res = client.post(f"/api/journeys/{j_id}/end", headers=alice_h, json={"notes": "Smooth ride"})
    assert end_res.status_code == 200
    ended = end_res.json()
    assert ended["status"] == "completed"
    assert ended["distance_km"] > 1.5

    # Analytics reflects real journey
    analytics = client.get("/api/analytics/overview?period=30d", headers=alice_h)
    assert analytics.status_code == 200
    assert analytics.json()["summary"]["total_journeys"] == 1
    assert analytics.json()["summary"]["total_distance_km"] > 1.5


def test_sharing_permissions_history_filter_and_revocation():
    alice = client.post("/api/auth/login", json={"email_or_username": "alice", "password": "NewStrongPass456!"}).json()
    bob = client.post("/api/auth/login", json={"email_or_username": "bob", "password": "StrongPass123!"}).json()
    charlie = _register_and_login("charlie@test.io", "charlie", "Charlie Unauthorized")
    alice_h = {"Authorization": f"Bearer {alice['access_token']}"}
    bob_h = {"Authorization": f"Bearer {bob['access_token']}"}
    charlie_h = {"Authorization": f"Bearer {charlie['access_token']}"}

    # Preview today's journeys
    prev = client.post(
        "/api/sharing/history/preview",
        headers=alice_h,
        json={"recipient_email": "bob@test.io", "filter_type": "today"},
    )
    assert prev.status_code == 200
    assert prev.json()["count"] >= 1

    # Confirm=False must be rejected
    unconfirmed = client.post(
        "/api/sharing/history",
        headers=alice_h,
        json={"recipient_email": "bob@test.io", "filter_type": "today", "confirmed": False},
    )
    assert unconfirmed.status_code == 400

    # Confirmed share to Bob
    shared = client.post(
        "/api/sharing/history",
        headers=alice_h,
        json={"recipient_email": "bob@test.io", "filter_type": "today", "confirmed": True},
    )
    assert shared.status_code == 201
    perm_id = shared.json()["permission_id"]
    share_token = shared.json()["share_token"]

    # Bob can see shared journey
    bob_inc = client.get("/api/sharing/incoming", headers=bob_h)
    assert bob_inc.status_code == 200
    assert len(bob_inc.json()) == 1
    assert len(bob_inc.json()[0]["shared_journeys"]) == 1

    # Charlie CANNOT access Bob's private share token
    charlie_view = client.get(f"/api/sharing/token/{share_token}", headers=charlie_h)
    assert charlie_view.status_code == 403

    # Alice revokes immediately
    rev = client.post(f"/api/sharing/{perm_id}/revoke", headers=alice_h)
    assert rev.status_code == 200

    # Bob no longer has access
    bob_after = client.get(f"/api/sharing/token/{share_token}", headers=bob_h)
    assert bob_after.status_code in (403, 404)


def test_multi_agent_coordinator_eta_and_open_agentic_web():
    alice = client.post("/api/auth/login", json={"email_or_username": "alice", "password": "NewStrongPass456!"}).json()
    alice_h = {"Authorization": f"Bearer {alice['access_token']}"}

    # Coordinator query
    q_res = client.post(
        "/api/agents/assistant/query",
        headers=alice_h,
        json={
            "query": "How far have I travelled today and show my last journey?",
            "current_lat": 13.0108,
            "current_lng": 80.2354,
        },
    )
    assert q_res.status_code == 200, q_res.text
    body = q_res.json()
    assert "TravelInsightsAgent" in body["agents_invoked"]
    assert "JourneyAnalysisAgent" in body["agents_invoked"]

    # Voice sharing command without confirmation must be blocked by SharingPermissionAgent
    share_voice = client.post(
        "/api/agents/assistant/query",
        headers=alice_h,
        json={"query": "Share my location with family", "confirm_sensitive_action": False},
    )
    assert share_voice.status_code == 200
    assert any(r["status"] == "denied" for r in share_voice.json()["agent_results"])

    # ETA Agent honesty when < 5 completed journeys
    eta_res = client.post(
        "/api/agents/eta/predict",
        headers=alice_h,
        json={
            "origin_lat": 13.0012,
            "origin_lng": 80.2565,
            "dest_lat": 13.0108,
            "dest_lng": 80.2354,
            "destination_name": "Guindy Campus",
            "transport_mode": "driving",
        },
    )
    assert eta_res.status_code == 200
    assert eta_res.json()["data"]["model_tier"] == "baseline_routing"
    assert eta_res.json()["data"]["confidence"] == "low_insufficient_history"

    # Open Agentic Web public artifacts
    manifest = client.get("/open-agentic/agent-manifest.json")
    assert manifest.status_code == 200
    assert manifest.headers.get("access-control-allow-origin") == "*"
    assert manifest.json()["networks"][0]["name"] == "geotrack_spatial"

    net = client.get("/open-agentic/geotrack_spatial.network.json")
    assert net.status_code == 200
    assert net.json()["sly_data_policy"]["default"] == "deny"

    # Public MCP capabilities check
    mcp = client.post("/open-agentic/mcp", json={"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {}})
    assert mcp.status_code == 200
    assert len(mcp.json()["result"]["tools"]) >= 2


def test_ml_eta_after_five_completed_journeys_and_test_peer_service():
    alice = client.post("/api/auth/login", json={"email_or_username": "alice", "password": "NewStrongPass456!"}).json()
    alice_h = {"Authorization": f"Bearer {alice['access_token']}"}

    # Add 4 more completed journeys (total >= 5)
    t0 = datetime.now(timezone.utc)
    for idx in range(4):
        st = client.post(
            "/api/journeys/start",
            headers=alice_h,
            json={
                "title": f"Commute #{idx + 2}",
                "origin_lat": 13.0012,
                "origin_lng": 80.2565,
                "destination_name": "Guindy Campus",
                "destination_lat": 13.0108,
                "destination_lng": 80.2354,
                "transport_mode": "driving",
            },
        )
        assert st.status_code == 201
        jid = st.json()["id"]
        client.post(
            f"/api/journeys/{jid}/points",
            headers=alice_h,
            json={"latitude": 13.0108, "longitude": 80.2354, "recorded_at": (t0 + timedelta(minutes=15)).isoformat()},
        )
        assert client.post(f"/api/journeys/{jid}/end", headers=alice_h, json={}).status_code == 200

    eta_ml = client.post(
        "/api/agents/eta/predict",
        headers=alice_h,
        json={
            "origin_lat": 13.0012,
            "origin_lng": 80.2565,
            "dest_lat": 13.0108,
            "dest_lng": 80.2354,
            "destination_name": "Guindy Campus",
            "transport_mode": "driving",
        },
    )
    assert eta_ml.status_code == 200
    assert eta_ml.json()["data"]["model_tier"] == "personalized_ml_hybrid", eta_ml.json()
    assert eta_ml.json()["data"]["total_training_journeys"] >= 5

    # Verify independent Development Test Peer service artifacts & MCP endpoint
    peer_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "peer_agent_service"))
    sys.path.insert(0, peer_dir)
    from main import app as peer_app  # noqa: E402

    peer_client = TestClient(peer_app)
    pm = peer_client.get("/agent-manifest.json")
    assert pm.status_code == 200
    assert pm.headers.get("access-control-allow-origin") == "*"
    assert pm.json()["deployment"]["environment"] == "development_test_agent"

    pn = peer_client.get("/transit_weather_peer.network.json")
    assert pn.status_code == 200
    assert pn.json()["tools"][0]["name"] == "corridor_weather_advisor"

    pmcp = peer_client.post(
        "/mcp",
        json={"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": {"name": "get_corridor_weather_advisory", "arguments": {"coarse_lat": 13.01, "coarse_lng": 80.24}}},
    )
    assert pmcp.status_code == 200
    assert pmcp.json()["result"]["label"] == "DEVELOPMENT_TEST_AGENT"

