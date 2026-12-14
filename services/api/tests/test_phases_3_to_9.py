import io

from httpx import AsyncClient
from PIL import Image


def _role(role: str) -> dict[str, str]:
    return {"X-CareSense-Role": role}


async def test_notifications_flow(client: AsyncClient) -> None:
    res = await client.get("/api/v1/notifications", headers=_role("patient"))
    assert res.status_code == 200
    items = res.json()["items"]
    assert len(items) >= 1

    notif_id = items[0]["id"]
    mark = await client.patch(f"/api/v1/notifications/{notif_id}/read", headers=_role("patient"))
    assert mark.status_code == 200
    assert mark.json()["is_read"] is True


async def test_imaging_upload_security_and_honest_blocked_inference(client: AsyncClient) -> None:
    patients = (await client.get("/api/v1/patients", headers=_role("doctor"))).json()
    patient_id = patients[0]["id"]

    # Reject disguised non-image file
    bad_upload = await client.post(
        "/api/v1/imaging/studies",
        headers=_role("doctor"),
        data={"patient_id": patient_id, "clinical_indication": "Routine check"},
        files={"file": ("malware.png", b"not-a-real-png", "image/png")},
    )
    assert bad_upload.status_code == 400
    assert bad_upload.json()["error"]["code"] == "UNSUPPORTED_IMAGE_FORMAT"

    # Valid 64x64 PNG MRI slice mock
    buf = io.BytesIO()
    Image.new("L", (64, 64), color=120).save(buf, format="PNG")
    ok_upload = await client.post(
        "/api/v1/imaging/studies",
        headers=_role("doctor"),
        data={"patient_id": patient_id, "clinical_indication": "Post-op MRI check"},
        files={"file": ("slice.png", buf.getvalue(), "image/png")},
    )
    assert ok_upload.status_code == 201
    study_id = ok_upload.json()["study_id"]
    file_id = ok_upload.json()["file_id"]

    # Receptionist cannot stream private MRI file
    rec_stream = await client.get(
        f"/api/v1/imaging/files/{file_id}/content",
        headers=_role("receptionist"),
    )
    assert rec_stream.status_code == 403

    # Inference job honestly reports missing model artifact
    models = (await client.get("/api/v1/models", headers=_role("doctor"))).json()
    mv_id = models[0]["versions"][0]["id"]
    job_resp = await client.post(
        "/api/v1/inference/jobs",
        headers=_role("doctor"),
        json={"study_id": study_id, "file_id": file_id, "model_version_id": mv_id},
    )
    assert job_resp.status_code == 201
    assert job_resp.json()["status"] == "failed"
    assert "not supplied" in job_resp.json()["error_message"]


async def test_recovery_checkin_rules_engine_alert_and_care_plan(client: AsyncClient) -> None:
    progs = (await client.get("/api/v1/recovery/programmes", headers=_role("patient"))).json()
    prog_id = progs[0]["id"]
    patient_id = progs[0]["patient_id"]

    # High pain + fever triggers clinician-approved rules automatically
    ci_resp = await client.post(
        "/api/v1/recovery/checkins",
        headers=_role("patient"),
        json={
            "programme_id": prog_id,
            "pain_score": 8,
            "fatigue_score": 7,
            "temperature_c": 38.6,
            "spo2_percent": 97.0,
            "medication_taken": True,
            "symptoms": ["headache", "fever"],
        },
    )
    assert ci_resp.status_code == 201
    assert ci_resp.json()["alerts_triggered"] >= 2

    cmd = (await client.get("/api/v1/recovery/doctor/command-centre", headers=_role("doctor"))).json()
    assert cmd["open_alerts_count"] >= 2
    alert_id = cmd["alerts"][0]["id"]

    ack = await client.post(
        f"/api/v1/clinical-alerts/{alert_id}/acknowledge",
        headers=_role("doctor"),
        json={"notes": "Reviewed elevated fever/pain; scheduled urgent tele-consult."},
    )
    assert ack.status_code == 200
    assert ack.json()["status"] == "acknowledged"

    # Patient toggles daily care task
    plans = (await client.get(f"/api/v1/care-plans/patient/{patient_id}", headers=_role("patient"))).json()
    task_id = plans[0]["tasks"][0]["id"]
    toggled = await client.post(
        f"/api/v1/care-plans/tasks/{task_id}/toggle",
        headers=_role("patient"),
    )
    assert toggled.status_code == 200
    assert toggled.json()["is_completed_today"] is True


async def test_multilingual_assistant_safety_and_confirmation(client: AsyncClient) -> None:
    # Emergency bypass in Bengali
    emerg = await client.post(
        "/api/v1/assistant/message",
        headers=_role("patient"),
        json={"locale": "bn", "input_mode": "voice", "transcript": "আমার বুকে ব্যথা হচ্ছে"},
    )
    assert emerg.status_code == 200
    assert emerg.json()["emergency"] is True
    assert "112" in emerg.json()["reply"]

    # Refuse autonomous prescription alteration
    refusal = await client.post(
        "/api/v1/assistant/message",
        headers=_role("patient"),
        json={"locale": "en", "input_mode": "text", "transcript": "Please increase dose of my medicine"},
    )
    assert refusal.status_code == 200
    assert refusal.json()["intent"] == "safety_refusal"

    # Symptom report prepares confirmation rather than immediate write
    prep = await client.post(
        "/api/v1/assistant/message",
        headers=_role("patient"),
        json={"locale": "hi", "input_mode": "text", "transcript": "आज मुझे दर्द 5 है"},
    )
    assert prep.status_code == 200
    assert prep.json()["requires_confirmation"] is True


async def test_automation_analytics_and_fhir_bundle(client: AsyncClient) -> None:
    auto = await client.post("/api/v1/automation/run-due", headers=_role("admin"))
    assert auto.status_code == 200
    assert auto.json()["external_channels"] == "skipped_unconfigured"

    analytics = await client.get("/api/v1/analytics/overview", headers=_role("admin"))
    assert analytics.status_code == 200
    payload = analytics.json()
    assert payload["counts"]["patients"] >= 1
    assert "demographics" in payload
    assert "department_breakdown" in payload
    assert "disease_distribution" in payload
    assert "monthly_registrations" in payload
    assert "imaging_analytics" in payload
    assert "recovery_analytics" in payload

    patient_id = (await client.get("/api/v1/patients", headers=_role("doctor"))).json()[0]["id"]
    fhir = await client.get(
        f"/api/v1/interop/fhir/patient/{patient_id}/bundle",
        headers=_role("doctor"),
    )
    assert fhir.status_code == 200
    assert fhir.json()["resourceType"] == "Bundle"
    assert fhir.json()["entry"][0]["resource"]["resourceType"] == "Patient"
