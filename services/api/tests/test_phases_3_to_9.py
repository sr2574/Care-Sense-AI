import base64
import io

import httpx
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


async def test_active_mri_inference_gemini_evaluation_and_review(
    client: AsyncClient,
    monkeypatch,
) -> None:
    patients = (await client.get("/api/v1/patients", headers=_role("doctor"))).json()
    patient_id = patients[0]["id"]

    buf = io.BytesIO()
    Image.new("L", (128, 128), color=95).save(buf, format="PNG")
    upload = await client.post(
        "/api/v1/imaging/studies",
        headers=_role("doctor"),
        data={"patient_id": patient_id, "clinical_indication": "Suspected glioma T1c"},
        files={"file": ("mri_t1c.png", buf.getvalue(), "image/png")},
    )
    assert upload.status_code == 201
    study_id = upload.json()["study_id"]
    file_id = upload.json()["file_id"]

    models = (await client.get("/api/v1/models", headers=_role("doctor"))).json()
    active_versions = [v for v in models[0]["versions"] if v["status"] == "active"]
    assert active_versions, "Expected seeded active trained model version"
    active_mv_id = active_versions[0]["id"]

    overlay_buf = io.BytesIO()
    Image.new("RGB", (128, 128), color=(180, 20, 20)).save(overlay_buf, format="PNG")
    overlay_b64 = base64.b64encode(overlay_buf.getvalue()).decode("ascii")

    orig_post = httpx.AsyncClient.post

    async def fake_post(self, url, *args, **kwargs):  # type: ignore[no-untyped-def]
        url_str = str(url)
        if not (url_str.endswith("/predict") or "generativelanguage.googleapis.com" in url_str):
            return await orig_post(self, url, *args, **kwargs)
        req = httpx.Request("POST", url_str)
        if url_str.endswith("/predict"):
            return httpx.Response(
                200,
                request=req,
                json={
                    "predicted_class": "glioma",
                    "display_label": "GLIOMA",
                    "confidence": 0.912,
                    "probabilities": {
                        "glioma": 0.912,
                        "meningioma": 0.051,
                        "no_tumor": 0.019,
                        "pituitary": 0.018,
                    },
                    "tumor_detected": True,
                    "mask_positive": True,
                    "conflict_detected": False,
                    "tumor_area_px": 420,
                    "estimated_volume_cm3": 2.1,
                    "segmentation_threshold": 0.35,
                    "uncertainty_note": "Preliminary decision support only.",
                    "overlay_png_base64": overlay_b64,
                    "model_metadata": {"classifier": "EfficientNet-B3 (4-class TTA)"},
                },
            )
        return httpx.Response(
            200,
            request=req,
            json={
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {
                                    "text": (
                                        '{"summary":"Trained EfficientNet-B3 and U-Net indicate a glioma region.",'
                                        '"classification_assessment":"High confidence glioma (91.2%) with mask.",'
                                        '"imaging_observations":"Focal red-masked lesion on axial MRI slice.",'
                                        '"recommended_next_steps":["Review adjacent T1c slices","Confirm pathology"],'
                                        '"confidence_level":"high"}'
                                    )
                                }
                            ]
                        }
                    }
                ]
            },
        )

    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)

    job_resp = await client.post(
        "/api/v1/inference/jobs",
        headers=_role("doctor"),
        json={"study_id": study_id, "file_id": file_id, "model_version_id": active_mv_id},
    )
    assert job_resp.status_code == 201
    job_data = job_resp.json()
    assert job_data["status"] == "awaiting_review"
    pred = job_data["prediction"]
    assert pred["predicted_class"] == "glioma"
    assert pred["probabilities"]["ai_evaluation"]["provider"] == "gemini"
    assert pred["probabilities"]["overlay_available"] is True

    studies = (await client.get("/api/v1/imaging/studies", headers=_role("doctor"))).json()
    matched = next(s for s in studies if s["id"] == study_id)
    assert matched["inference_jobs"][0]["prediction"]["predicted_class"] == "glioma"

    overlay_resp = await client.get(
        f"/api/v1/imaging/jobs/{job_data['id']}/overlay",
        headers=_role("doctor"),
    )
    assert overlay_resp.status_code == 200
    assert overlay_resp.headers["content-type"] == "image/png"

    review_resp = await client.post(
        f"/api/v1/inference/predictions/{pred['id']}/review",
        headers=_role("doctor"),
        json={
            "decision": "approved",
            "review_notes": "Clinician verified glioma region and mask.",
            "released_to_patient": True,
        },
    )
    assert review_resp.status_code == 201
    assert review_resp.json()["released_to_patient"] is True

    released = (
        await client.get(f"/api/v1/imaging/patient/{patient_id}/released", headers=_role("patient"))
    ).json()
    assert any(r["study_id"] == study_id for r in released)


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


async def test_modal_proxy_auth_cold_start_retry_and_runtime_health(
    client: AsyncClient,
    monkeypatch,
) -> None:
    monkeypatch.setenv("ML_SERVICE_URL", "https://demo-ws--care-sense-ml-web-app.modal.run")
    monkeypatch.setenv("ML_MODAL_KEY", "wk-test-key")
    monkeypatch.setenv("ML_MODAL_SECRET", "ws-test-secret")
    monkeypatch.setenv("ML_COLD_START_RETRIES", "2")

    seen_health_headers: dict[str, str] = {}
    orig_get = httpx.AsyncClient.get

    async def fake_get(self, url, *args, **kwargs):  # type: ignore[no-untyped-def]
        url_str = str(url)
        if "modal.run" not in url_str:
            return await orig_get(self, url, *args, **kwargs)
        seen_health_headers.update(kwargs.get("headers") or {})
        req = httpx.Request("GET", url_str)
        return httpx.Response(
            200,
            request=req,
            json={"service": "care-sense-ml", "ready": True, "status": "active"},
        )

    monkeypatch.setattr(httpx.AsyncClient, "get", fake_get)
    health_res = await client.get("/api/v1/models/runtime-health", headers=_role("doctor"))
    assert health_res.status_code == 200
    health_body = health_res.json()
    assert health_body["reachable"] is True
    assert health_body["ready"] is True
    assert health_body["auth_configured"] is True
    assert seen_health_headers.get("Modal-Key") == "wk-test-key"
    assert seen_health_headers.get("Modal-Secret") == "ws-test-secret"

    patients = (await client.get("/api/v1/patients", headers=_role("doctor"))).json()
    patient_id = patients[0]["id"]
    buf = io.BytesIO()
    Image.new("L", (128, 128), color=95).save(buf, format="PNG")
    upload = await client.post(
        "/api/v1/imaging/studies",
        headers=_role("doctor"),
        data={"patient_id": patient_id, "clinical_indication": "Modal cold-start retry test"},
        files={"file": ("mri_modal.png", buf.getvalue(), "image/png")},
    )
    assert upload.status_code == 201
    study_id = upload.json()["study_id"]
    file_id = upload.json()["file_id"]

    models = (await client.get("/api/v1/models", headers=_role("doctor"))).json()
    active_mv_id = [v for v in models[0]["versions"] if v["status"] == "active"][0]["id"]

    predict_attempts = {"count": 0}
    seen_predict_headers: dict[str, str] = {}
    orig_post = httpx.AsyncClient.post

    async def fake_post(self, url, *args, **kwargs):  # type: ignore[no-untyped-def]
        url_str = str(url)
        if "modal.run" not in url_str:
            return await orig_post(self, url, *args, **kwargs)
        predict_attempts["count"] += 1
        seen_predict_headers.update(kwargs.get("headers") or {})
        req = httpx.Request("POST", url_str)
        if predict_attempts["count"] == 1:
            return httpx.Response(503, request=req, text="container warming")
        return httpx.Response(
            200,
            request=req,
            json={
                "predicted_class": "meningioma",
                "display_label": "MENINGIOMA",
                "confidence": 0.87,
                "probabilities": {
                    "glioma": 0.06,
                    "meningioma": 0.87,
                    "no_tumor": 0.03,
                    "pituitary": 0.04,
                },
                "tumor_detected": True,
                "mask_positive": False,
                "conflict_detected": False,
                "tumor_area_px": 0,
                "estimated_volume_cm3": 0.0,
                "segmentation_threshold": 0.35,
                "uncertainty_note": "Preliminary decision support only.",
                "overlay_png_base64": None,
                "model_metadata": {"classifier": "EfficientNet-B3 (4-class TTA)"},
            },
        )

    monkeypatch.setenv("GEMINI_API_KEY", "")
    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)

    job_resp = await client.post(
        "/api/v1/inference/jobs",
        headers=_role("doctor"),
        json={"study_id": study_id, "file_id": file_id, "model_version_id": active_mv_id},
    )
    assert job_resp.status_code == 201
    assert predict_attempts["count"] == 2
    assert seen_predict_headers.get("Modal-Key") == "wk-test-key"
    assert seen_predict_headers.get("Modal-Secret") == "ws-test-secret"
    assert job_resp.json()["status"] == "awaiting_review"
    assert job_resp.json()["prediction"]["predicted_class"] == "meningioma"

    # Verify HTTP 401 surfaces clear proxy authentication error without fallback
    async def fake_post_401(self, url, *args, **kwargs):  # type: ignore[no-untyped-def]
        url_str = str(url)
        if "modal.run" not in url_str:
            return await orig_post(self, url, *args, **kwargs)
        return httpx.Response(401, request=httpx.Request("POST", url_str), text="unauthorized")

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post_401)
    bad_auth_resp = await client.post(
        "/api/v1/inference/jobs",
        headers=_role("doctor"),
        json={"study_id": study_id, "file_id": file_id, "model_version_id": active_mv_id},
    )
    assert bad_auth_resp.status_code == 201
    assert bad_auth_resp.json()["status"] == "failed"
    assert "ML_MODAL_KEY" in bad_auth_resp.json()["error_message"]
