"""
TechScape AI: Flyer Image OCR & Optional Vision Extractor
=========================================================
Extracts readable job description text from embedded TopJobs flyer images
(PNG/JPG) using local RapidOCR, with optional Vision LLM fallback.
"""

import base64
import json
import os
import threading
import urllib.request

from python.config import get_llm_settings

_ocr_lock = threading.Lock()
_ocr_engine = None


def _get_rapidocr():
    global _ocr_engine
    if _ocr_engine is not None:
        return _ocr_engine
    with _ocr_lock:
        if _ocr_engine is None:
            try:
                from rapidocr_onnxruntime import RapidOCR

                _ocr_engine = RapidOCR()
            except Exception:
                return None
    return _ocr_engine


def extract_text_with_vision_llm(image_bytes: bytes, mime_type: str = "image/png") -> str:
    """Optional Vision LLM extraction when TECHSCAPE_VISION_MODEL is configured."""
    vision_model = os.environ.get("TECHSCAPE_VISION_MODEL", "").strip()
    settings = get_llm_settings()
    if not vision_model or not settings.api_key:
        return ""

    b64 = base64.b64encode(image_bytes).decode("ascii")
    body = json.dumps(
        {
            "model": vision_model,
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "text",
                            "text": (
                                "Transcribe all job requirements, technical skills, experience, "
                                "and salary details from this job advertisement image as plain text."
                            ),
                        },
                        {
                            "type": "image_url",
                            "image_url": {"url": f"data:{mime_type};base64,{b64}"},
                        },
                    ],
                }
            ],
            "temperature": 0.0,
        }
    ).encode("utf-8")

    req = urllib.request.Request(
        settings.endpoint,
        data=body,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {settings.api_key}",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        return str(data["choices"][0]["message"]["content"] or "").strip()
    except Exception:
        return ""


def extract_text_from_image_bytes(image_bytes: bytes, mime_type: str = "image/png") -> str:
    """
    Extracts text lines from PNG/JPG flyer bytes using RapidOCR (or Vision LLM if configured).
    Returns empty string on failure so ingestion never crashes.
    """
    if not image_bytes:
        return ""

    ocr = _get_rapidocr()
    if ocr is not None:
        try:
            with _ocr_lock:
                result, _ = ocr(image_bytes)
            if result:
                lines = [str(item[1]).strip() for item in result if len(item) >= 2 and item[1]]
                joined = " ".join(lines).strip()
                if joined:
                    return joined[:4000]
        except Exception:
            pass

    return extract_text_with_vision_llm(image_bytes, mime_type=mime_type)[:4000]
