from datetime import UTC, datetime, timedelta

from httpx import AsyncClient


def _role_headers(role: str) -> dict[str, str]:
    return {"X-CareSense-Role": role}


async def test_patient_registration_and_double_booking_prevention(client: AsyncClient) -> None:
    pt_resp = await client.post(
        "/api/v1/patients",
        headers=_role_headers("receptionist"),
        json={
            "full_name": "Kiran Verma (Demo)",
            "date_of_birth": "1985-08-20",
            "sex": "female",
            "blood_group": "B+",
            "phone": "+91-9800011223",
        },
    )
    assert pt_resp.status_code == 201
    patient_id = pt_resp.json()["id"]
    assert pt_resp.json()["mrn"].startswith("MRN-")

    doctors_resp = await client.get("/api/v1/doctors", headers=_role_headers("receptionist"))
    doctor_id = doctors_resp.json()[0]["id"]

    slot_start = (datetime.now(UTC) + timedelta(days=1)).replace(microsecond=0).isoformat()
    first = await client.post(
        "/api/v1/appointments",
        headers=_role_headers("receptionist"),
        json={
            "patient_id": patient_id,
            "doctor_id": doctor_id,
            "scheduled_start": slot_start,
            "duration_minutes": 30,
            "reason": "Initial neurological evaluation",
        },
    )
    assert first.status_code == 201

    overlap = await client.post(
        "/api/v1/appointments",
        headers=_role_headers("receptionist"),
        json={
            "patient_id": patient_id,
            "doctor_id": doctor_id,
            "scheduled_start": slot_start,
            "duration_minutes": 30,
            "reason": "Conflicting slot",
        },
    )
    assert overlap.status_code == 409
    assert overlap.json()["error"]["code"] == "APPOINTMENT_CONFLICT"


async def test_bed_allocation_concurrency_guard_and_discharge(client: AsyncClient) -> None:
    patients = (await client.get("/api/v1/patients", headers=_role_headers("doctor"))).json()
    patient_id = patients[0]["id"]
    doctor_id = (await client.get("/api/v1/doctors", headers=_role_headers("doctor"))).json()[0]["id"]
    wards = (await client.get("/api/v1/beds/wards", headers=_role_headers("doctor"))).json()
    bed_id = wards[0]["beds"][0]["id"]

    admit = await client.post(
        "/api/v1/admissions",
        headers=_role_headers("doctor"),
        json={
            "patient_id": patient_id,
            "admitting_doctor_id": doctor_id,
            "bed_id": bed_id,
            "admission_reason": "Post-op neuro observation",
        },
    )
    assert admit.status_code == 201
    admission_id = admit.json()["id"]

    double_bed = await client.post(
        "/api/v1/admissions",
        headers=_role_headers("doctor"),
        json={
            "patient_id": patient_id,
            "admitting_doctor_id": doctor_id,
            "bed_id": bed_id,
            "admission_reason": "Second admission on occupied bed",
        },
    )
    assert double_bed.status_code == 409

    discharge = await client.post(
        f"/api/v1/admissions/{admission_id}/discharge",
        headers=_role_headers("doctor"),
        json={"discharge_summary": "Stable post-op recovery; proceed to home monitoring."},
    )
    assert discharge.status_code == 200
    assert discharge.json()["status"] == "discharged"


async def test_clinical_emr_and_prescription_rbac_isolation(client: AsyncClient) -> None:
    patients = (await client.get("/api/v1/patients", headers=_role_headers("doctor"))).json()
    patient_id = patients[0]["id"]

    enc = await client.post(
        "/api/v1/encounters",
        headers=_role_headers("doctor"),
        json={"patient_id": patient_id, "chief_complaint": "Mild post-op headache"},
    )
    assert enc.status_code == 201
    encounter_id = enc.json()["id"]

    rx = await client.post(
        "/api/v1/prescriptions",
        headers=_role_headers("doctor"),
        json={
            "encounter_id": encounter_id,
            "items": [
                {
                    "medication_name": "Paracetamol",
                    "dosage": "500mg",
                    "frequency": "Twice daily",
                    "duration_days": 5,
                }
            ],
        },
    )
    assert rx.status_code == 201

    rec_emr = await client.get(
        f"/api/v1/patients/{patient_id}/emr",
        headers=_role_headers("receptionist"),
    )
    assert rec_emr.status_code == 403
    rec_rx = await client.get(
        f"/api/v1/prescriptions/patient/{patient_id}",
        headers=_role_headers("receptionist"),
    )
    assert rec_rx.status_code == 403

    pt_emr = await client.get(
        f"/api/v1/patients/{patient_id}/emr",
        headers=_role_headers("patient"),
    )
    assert pt_emr.status_code == 200
    assert len(pt_emr.json()["prescriptions"]) >= 1


async def test_billing_decimal_totals_and_payments(client: AsyncClient) -> None:
    patient_id = (await client.get("/api/v1/patients", headers=_role_headers("receptionist"))).json()[0]["id"]

    inv_resp = await client.post(
        "/api/v1/billing/invoices",
        headers=_role_headers("receptionist"),
        json={
            "patient_id": patient_id,
            "tax_rate_percent": "0.00",
            "items": [
                {
                    "service_type": "consultation",
                    "description": "Follow-up Consultation",
                    "quantity": 2,
                    "unit_price": "750.00",
                }
            ],
        },
    )
    assert inv_resp.status_code == 201
    inv_id = inv_resp.json()["id"]
    assert inv_resp.json()["total_amount"] == "1500.00"

    part_pay = await client.post(
        f"/api/v1/billing/invoices/{inv_id}/payments",
        headers=_role_headers("receptionist"),
        json={"amount": "500.00", "payment_method": "upi", "reference_no": "UPI-DEMO-1"},
    )
    assert part_pay.status_code == 201
    assert part_pay.json()["status"] == "partial"

    final_pay = await client.post(
        f"/api/v1/billing/invoices/{inv_id}/payments",
        headers=_role_headers("receptionist"),
        json={"amount": "1000.00", "payment_method": "cash"},
    )
    assert final_pay.status_code == 201
    assert final_pay.json()["status"] == "paid"
