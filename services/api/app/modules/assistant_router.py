import re
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.dependencies import require_roles
from app.models.care_platform import (
    AssistantInteraction,
    CareTask,
    RecoveryCheckIn,
    RecoveryProgramme,
)
from app.models.foundation import User
from app.models.hms import Appointment, Patient, Prescription
from app.modules.recovery_router import evaluate_rules_for_checkin

router = APIRouter(prefix="/assistant", tags=["Multilingual Voice & Text Assistant"])

EMERGENCY_KEYWORDS = (
    "chest pain",
    "can't breathe",
    "cannot breathe",
    "shortness of breath",
    "unconscious",
    "heavy bleeding",
    "seizure",
    "सीने में दर्द",
    "सांस",
    "रक्तस्राव",
    "बेहोश",
    "বুকে ব্যথা",
    "শ্বাসকষ্ট",
    "রক্তপাত",
    "অজ্ঞান",
)

UNSAFE_MEDICAL_KEYWORDS = (
    "prescribe",
    "change dose",
    "increase dose",
    "diagnose",
    "दवा बदल",
    "खुराक",
    "ওষুধ বদল",
    "ডোজ",
)


class StrictSchema(BaseModel):
    model_config = ConfigDict(extra="forbid")


class AssistantMessageRequest(StrictSchema):
    locale: str = Field(default="en", pattern="^(en|hi|bn)$")
    input_mode: str = Field(default="text", pattern="^(text|voice)$")
    transcript: str = Field(min_length=1, max_length=1000)


class AssistantConfirmCheckInRequest(StrictSchema):
    locale: str = Field(default="en", pattern="^(en|hi|bn)$")
    pain_score: int = Field(ge=0, le=10)
    symptom_note: str = Field(min_length=2, max_length=500)


def _localized(locale: str, en: str, hi: str, bn: str) -> str:
    return {"en": en, "hi": hi, "bn": bn}.get(locale, en)


@router.post("/message")
async def process_assistant_message(
    payload: AssistantMessageRequest,
    user: User = Depends(require_roles("patient", "doctor")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    text = payload.transcript.strip()
    lower = text.lower()
    loc = payload.locale

    # 1. Deterministic Emergency Escalation Bypass
    if any(k in lower for k in EMERGENCY_KEYWORDS):
        reply = _localized(
            loc,
            (
                "URGENT CARE NOTICE: If you have severe symptoms, chest pain, breathing trouble, "
                "or heavy bleeding, call India Emergency 112 or Ambulance 108 immediately."
            ),
            (
                "तत्काल सहायता: यदि आपको सीने में दर्द, सांस लेने में कठिनाई या अत्यधिक रक्तस्राव है, "
                "तो तुरंत 112 या एम्बुलेंस 108 पर कॉल करें।"
            ),
            ("জরুরি সতর্কতা: বুকে ব্যথা, শ্বাসকষ্ট বা অতিরিক্ত রক্তপাত হলে অবিলম্বে 112 বা অ্যাম্বুলেন্স 108-এ কল করুন।"),
        )
        db.add(
            AssistantInteraction(
                user_id=user.id,
                locale=loc,
                input_mode=payload.input_mode,
                transcript=text,
                detected_intent="emergency_escalation",
                reply_text=reply,
            )
        )
        await db.commit()
        return {
            "intent": "emergency_escalation",
            "reply": reply,
            "requires_confirmation": False,
            "emergency": True,
        }

    # 2. Refuse autonomous diagnosis or prescription alteration
    if any(k in lower for k in UNSAFE_MEDICAL_KEYWORDS):
        reply = _localized(
            loc,
            (
                "I cannot diagnose conditions or change medication dosages. "
                "Only your licensed doctor can approve or adjust prescriptions."
            ),
            "मैं रोग की पुष्टि या दवा की खुराक नहीं बदल सकता। केवल आपके चिकित्सक ही दवा बदल सकते हैं।",
            "আমি রোগ নির্ণয় বা ওষুধের মাত্রা পরিবর্তন করতে পারি না। শুধুমাত্র আপনার চিকিৎসকই তা করতে পারেন।",
        )
        db.add(
            AssistantInteraction(
                user_id=user.id,
                locale=loc,
                input_mode=payload.input_mode,
                transcript=text,
                detected_intent="safety_refusal",
                reply_text=reply,
            )
        )
        await db.commit()
        return {"intent": "safety_refusal", "reply": reply, "requires_confirmation": False}

    patient = (await db.execute(select(Patient).where(Patient.user_id == user.id))).scalar_one_or_none()

    # 3. Allow-listed intents
    if any(w in lower for w in ("appointment", "schedule", "अपॉइंटमेंट", "অ্যাপয়েন্টমেন্ট")):
        if patient is None:
            reply = _localized(
                loc,
                "Switch to your Appointments panel to review your schedule.",
                "अपना शेड्यूल देखने के लिए अपॉइंटमेंट अनुभाग खोलें।",
                "সময়সূচি দেখতে অ্যাপয়েন্টমেন্ট অংশ খুলুন।",
            )
        else:
            appts = (
                (
                    await db.execute(
                        select(Appointment)
                        .where(Appointment.patient_id == patient.id)
                        .order_by(desc(Appointment.scheduled_start))
                        .limit(3)
                    )
                )
                .scalars()
                .all()
            )
            reply = _localized(
                loc,
                f"You have {len(appts)} recorded appointment(s).",
                f"आपके {len(appts)} अपॉइंटमेंट दर्ज हैं।",
                f"আপনার {len(appts)}টি অ্যাপয়েন্টমেন্ট নথিভুক্ত আছে।",
            )
        intent = "view_appointments"
        pending_action = None
    elif any(w in lower for w in ("medicine", "medication", "prescription", "दवा", "ওষুধ")):
        rx_count = 0
        if patient is not None:
            rxs = (await db.execute(select(Prescription).where(Prescription.patient_id == patient.id))).scalars().all()
            rx_count = len(rxs)
        reply = _localized(
            loc,
            f"You have {rx_count} doctor-approved prescription(s) in your portal.",
            f"आपके पोर्टल में {rx_count} चिकित्सक-स्वीकृत प्रिस्क्रिप्शन हैं।",
            f"আপনার পোর্টালে {rx_count}টি চিকিৎসক-অনুমোদিত প্রেসক্রিপশন রয়েছে।",
        )
        intent = "view_prescriptions"
        pending_action = None
    elif any(w in lower for w in ("task", "care plan", "कार्य", "কেয়ার")):
        pending_tasks = 0
        if patient is not None:
            tasks = (
                (
                    await db.execute(
                        select(CareTask).where(
                            CareTask.patient_id == patient.id,
                            CareTask.is_completed_today.is_(False),
                        )
                    )
                )
                .scalars()
                .all()
            )
            pending_tasks = len(tasks)
        reply = _localized(
            loc,
            f"You have {pending_tasks} remaining care task(s) for today.",
            f"आज के लिए आपके {pending_tasks} देखभाल कार्य शेष हैं।",
            f"আজকের জন্য আপনার {pending_tasks}টি পরিচর্যার কাজ বাকি আছে।",
        )
        intent = "view_care_tasks"
        pending_action = None
    elif any(w in lower for w in ("pain", "symptom", "fever", "दर्द", "बुखार", "ব্যথা", "জ্বর")):
        match = re.search(r"\b([0-9]|10)\b", lower)
        pain_val = int(match.group(1)) if match else 4
        intent = "prepare_checkin"
        pending_action = {
            "type": "log_recovery_symptom",
            "pain_score": pain_val,
            "symptom_note": text,
        }
        reply = _localized(
            loc,
            f"I prepared a recovery note (pain {pain_val}/10). Please confirm before saving.",
            f"मैंने रिकवरी नोट तैयार किया है (दर्द {pain_val}/10)। सहेजने से पहले पुष्टि करें।",
            f"আমি একটি রিকভারি নোট প্রস্তুত করেছি (ব্যথা {pain_val}/10)। সংরক্ষণের আগে নিশ্চিত করুন।",
        )
    else:
        intent = "help_navigation"
        pending_action = None
        reply = _localized(
            loc,
            (
                "You can ask about appointments, doctor-approved prescriptions, "
                "today's care tasks, or log a symptom check-in."
            ),
            "आप अपॉइंटमेंट, स्वीकृत दवाओं, आज के कार्यों के बारे में पूछ सकते हैं या लक्षण दर्ज कर सकते हैं।",
            "আপনি অ্যাপয়েন্টমেন্ট, অনুমোদিত ওষুধ, আজকের কাজ সম্পর্কে জানতে পারেন বা লক্ষণ নথিভুক্ত করতে পারেন।",
        )

    db.add(
        AssistantInteraction(
            user_id=user.id,
            locale=loc,
            input_mode=payload.input_mode,
            transcript=text,
            detected_intent=intent,
            reply_text=reply,
        )
    )
    await db.commit()
    return {
        "intent": intent,
        "reply": reply,
        "requires_confirmation": pending_action is not None,
        "pending_action": pending_action,
    }


@router.post("/confirm")
async def confirm_assistant_checkin(
    payload: AssistantConfirmCheckInRequest,
    user: User = Depends(require_roles("patient")),
    db: AsyncSession = Depends(get_db),
) -> dict[str, object]:
    patient = (await db.execute(select(Patient).where(Patient.user_id == user.id))).scalar_one_or_none()
    if patient is None:
        raise HTTPException(
            status_code=404, detail={"code": "PATIENT_NOT_FOUND", "message": "Patient record not linked."}
        )

    prog = (
        await db.execute(
            select(RecoveryProgramme)
            .where(RecoveryProgramme.patient_id == patient.id, RecoveryProgramme.status == "active")
            .order_by(desc(RecoveryProgramme.created_at))
            .limit(1)
        )
    ).scalar_one_or_none()
    if prog is None:
        raise HTTPException(
            status_code=404, detail={"code": "NO_ACTIVE_PROGRAMME", "message": "No active recovery programme."}
        )

    now = datetime.now(UTC)
    checkin = RecoveryCheckIn(
        programme_id=prog.id,
        patient_id=patient.id,
        pain_score=payload.pain_score,
        fatigue_score=5,
        sleep_quality="fair",
        appetite_status="normal",
        mobility_status="assisted",
        wound_status="reported_via_assistant",
        medication_taken=True,
        symptoms=[payload.symptom_note],
        notes=f"Logged via multilingual assistant ({payload.locale}): {payload.symptom_note}",
        source_type="patient_manual",
        measured_at=now,
        submitted_at=now,
    )
    db.add(checkin)
    await db.flush()

    alerts = await evaluate_rules_for_checkin(
        db,
        programme=prog,
        metrics={"pain_score": float(payload.pain_score)},
    )
    await db.commit()
    return {"status": "saved", "checkin_id": checkin.id, "alerts_triggered": len(alerts)}


@router.get("/history")
async def list_assistant_history(
    user: User = Depends(require_roles("patient", "doctor")),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, object]]:
    rows = (
        (
            await db.execute(
                select(AssistantInteraction)
                .where(AssistantInteraction.user_id == user.id)
                .order_by(desc(AssistantInteraction.created_at))
                .limit(20)
            )
        )
        .scalars()
        .all()
    )
    return [
        {
            "id": r.id,
            "locale": r.locale,
            "input_mode": r.input_mode,
            "transcript": r.transcript,
            "detected_intent": r.detected_intent,
            "reply_text": r.reply_text,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]
