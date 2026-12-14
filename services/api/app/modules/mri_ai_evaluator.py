from __future__ import annotations

import base64
import json
import logging
import os
from typing import Any

import httpx

from app.core.config import get_settings

logger = logging.getLogger(__name__)

PRELIMINARY_DISCLAIMER = (
    "Preliminary AI-assisted findings. Not a medical diagnosis. Requires qualified clinician review."
)


def _build_fallback_evaluation(
    ml_result: dict[str, Any],
    clinical_indication: str,
    reason: str,
) -> dict[str, Any]:
    pred = str(ml_result.get("display_label") or ml_result.get("predicted_class") or "unknown")
    conf = float(ml_result.get("confidence") or 0.0)
    probs = ml_result.get("probabilities") or {}
    mask_pos = bool(ml_result.get("mask_positive"))
    conflict = bool(ml_result.get("conflict_detected"))
    vol = ml_result.get("estimated_volume_cm3")

    if conflict:
        conf_level = "low_uncertain"
    elif conf >= 0.85:
        conf_level = "high"
    elif conf >= 0.60:
        conf_level = "moderate"
    else:
        conf_level = "low_uncertain"

    prob_summary = ", ".join(f"{k}: {float(v) * 100:.1f}%" for k, v in probs.items())
    return {
        "provider": "trained_model_only",
        "model_used": "EfficientNet-B3 + 2D U-Net",
        "fallback_reason": reason,
        "confidence_level": conf_level,
        "summary": (
            f"Trained MRI models evaluated the study for '{clinical_indication}'. "
            f"Primary classification: {pred} ({conf * 100:.1f}% confidence); "
            "U-Net segmentation mask "
            f"{'detected a candidate lesion' if mask_pos else 'did not isolate a discrete lesion'}"
            f"{f' (~{vol} cm3 est.)' if vol is not None and mask_pos else ''}."
        ),
        "classification_assessment": (
            f"4-class distribution: {prob_summary or 'unavailable'}. "
            + (
                "Conflict noted between positive U-Net mask and no_tumor classifier score; "
                "verify on T1 contrast-enhanced slices."
                if conflict
                else str(ml_result.get("uncertainty_note") or "")
            )
        ).strip(),
        "imaging_observations": (
            "Review the red U-Net heatmap overlay alongside the original MRI slice "
            "to verify lesion boundaries and contrast enhancement."
        ),
        "recommended_next_steps": [
            "Inspect adjacent axial/coronal T1 contrast-enhanced (T1c) slices.",
            "Correlate automated classification and U-Net mask with patient clinical history.",
            "Record clinician approval or disagreement before releasing findings to the patient portal.",
        ],
        "disclaimer": PRELIMINARY_DISCLAIMER,
    }


async def evaluate_mri_with_gemini(
    *,
    image_bytes: bytes,
    mime_type: str,
    clinical_indication: str,
    ml_result: dict[str, Any],
) -> dict[str, Any]:
    """Use Gemini multimodal API grounded on the trained PyTorch model outputs to evaluate an MRI slice."""
    settings = get_settings()
    api_key = os.getenv("GEMINI_API_KEY") or settings.gemini_api_key
    model_name = os.getenv("GEMINI_MODEL") or settings.gemini_model or "gemini-3.5-flash-lite"

    if not api_key:
        return _build_fallback_evaluation(
            ml_result,
            clinical_indication,
            "GEMINI_API_KEY is not configured.",
        )

    probs = ml_result.get("probabilities") or {}
    trained_context = {
        "clinical_indication": clinical_indication,
        "predicted_class": ml_result.get("predicted_class"),
        "display_label": ml_result.get("display_label"),
        "confidence": ml_result.get("confidence"),
        "class_probabilities": probs,
        "tumor_detected": ml_result.get("tumor_detected"),
        "mask_positive": ml_result.get("mask_positive"),
        "conflict_detected": ml_result.get("conflict_detected"),
        "tumor_area_px": ml_result.get("tumor_area_px"),
        "estimated_volume_cm3": ml_result.get("estimated_volume_cm3"),
        "segmentation_threshold": ml_result.get("segmentation_threshold"),
        "uncertainty_note": ml_result.get("uncertainty_note"),
        "model_metadata": ml_result.get("model_metadata"),
    }

    prompt = (
        "You are a neuro-radiology AI clinical decision-support assistant inside CARE-SENSE AI. "
        "You are given: (1) an uploaded 2D brain MRI slice, (2) optional U-Net red tumor segmentation overlay, "
        "and (3) the exact quantitative outputs from our trained EfficientNet-B3 4-class brain tumor classifier "
        "(classes: glioma, meningioma, no_tumor, pituitary) and 2D U-Net tumor segmentation model.\n\n"
        "Based strictly on the trained model outputs and visual inspection of the provided MRI image, produce a "
        "concise, clinically grounded preliminary evaluation for the attending clinician. Do NOT fabricate numbers "
        "or claim a definitive diagnosis. Explicitly note any uncertainty, close top-2 probabilities, or "
        "classifier-vs-segmentation conflict (especially plain-T1 vs T1-contrast limitations).\n\n"
        f"Trained Model Output JSON:\n{json.dumps(trained_context, indent=2)}\n\n"
        "Return ONLY valid JSON with these exact keys:\n"
        "{\n"
        '  "summary": "2-3 sentence preliminary clinical evaluation grounded on trained model output and MRI",\n'
        '  "classification_assessment": "interpretation of 4-class probabilities, confidence, and conflict",\n'
        '  "imaging_observations": "visual observations from the MRI slice and red U-Net mask overlay",\n'
        '  "recommended_next_steps": ["action 1", "action 2", "action 3"],\n'
        '  "confidence_level": "high | moderate | low_uncertain"\n'
        "}"
    )

    parts: list[dict[str, Any]] = [
        {"text": prompt},
        {
            "inlineData": {
                "mimeType": mime_type,
                "data": base64.b64encode(image_bytes).decode("ascii"),
            }
        },
    ]
    overlay_b64 = ml_result.get("overlay_png_base64")
    if isinstance(overlay_b64, str) and overlay_b64:
        parts.append(
            {
                "inlineData": {
                    "mimeType": "image/png",
                    "data": overlay_b64,
                }
            }
        )

    candidate_models = list(
        dict.fromkeys([model_name, "gemini-3.5-flash-lite", "gemini-3.6-flash", "gemini-3.7-flash"])
    )
    payload = {
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {
            "temperature": 0.2,
            "responseMimeType": "application/json",
        },
    }

    try:
        resp: httpx.Response | None = None
        used_model = model_name
        async with httpx.AsyncClient(timeout=25.0) as client:
            for candidate in candidate_models:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{candidate}:generateContent"
                resp = await client.post(url, params={"key": api_key}, json=payload)
                used_model = candidate
                if resp.status_code == 200 or resp.status_code not in {404, 429, 503}:
                    break
        if resp is None or resp.status_code != 200:
            code = resp.status_code if resp is not None else "unknown"
            logger.warning("Gemini MRI evaluation returned HTTP %s", code)
            return _build_fallback_evaluation(
                ml_result,
                clinical_indication,
                f"Gemini API returned HTTP {code}.",
            )

        body = resp.json()
        candidates = body.get("candidates") or []
        text = ""
        if candidates:
            content_parts = candidates[0].get("content", {}).get("parts", [])
            text = "".join(str(p.get("text", "")) for p in content_parts).strip()

        parsed = json.loads(text)
        steps = parsed.get("recommended_next_steps")
        if not isinstance(steps, list):
            steps = [str(steps)] if steps else []
        conf_level = str(parsed.get("confidence_level") or "moderate")
        if conf_level not in {"high", "moderate", "low_uncertain"}:
            conf_level = "moderate"

        return {
            "provider": "gemini",
            "model_used": used_model,
            "confidence_level": conf_level,
            "summary": str(parsed.get("summary") or "").strip(),
            "classification_assessment": str(parsed.get("classification_assessment") or "").strip(),
            "imaging_observations": str(parsed.get("imaging_observations") or "").strip(),
            "recommended_next_steps": [str(s).strip() for s in steps if str(s).strip()][:5],
            "disclaimer": PRELIMINARY_DISCLAIMER,
        }
    except Exception as exc:
        logger.warning("Gemini MRI evaluation failed: %s", type(exc).__name__)
        return _build_fallback_evaluation(
            ml_result,
            clinical_indication,
            f"Gemini API error ({type(exc).__name__}).",
        )
