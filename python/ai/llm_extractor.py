"""
TechScape AI: Provider-Agnostic LLM Job Extractor & Audit Logger
================================================================
Extracts structured job attributes from raw titles/descriptions with
Pydantic validation, confidence scores, evidence spans, and DB audit logging.
"""

import abc
import json
import urllib.request
import uuid
from typing import List, Optional

from pydantic import BaseModel, Field, field_validator
from sqlalchemy.orm import Session

from python.ai.normalizers import normalize_job_title, normalize_skill_name
from python.config import get_llm_settings
from python.db.models import AIExtraction
from python.ingestion.schemas import (
    VALID_CAREER_CATEGORIES,
    VALID_CURRENCIES,
    VALID_WORK_MODES,
)
from python.preprocessing.live_parser import (
    classify_career_category,
    classify_seniority,
    classify_work_mode,
    extract_experience_bounds,
    extract_salary_bounds,
    extract_skills_from_text,
)


class ExtractedJobPayload(BaseModel):
    """Strict Pydantic schema for AI-extracted job attributes."""
    job_title: str = Field(..., min_length=2)
    career_category: str
    seniority_level: str = "Mid"
    work_mode: str = "Hybrid"
    experience_min: Optional[float] = Field(default=None, ge=0)
    experience_max: Optional[float] = Field(default=None, ge=0)
    salary_min: Optional[float] = Field(default=None, gt=0)
    salary_max: Optional[float] = Field(default=None, gt=0)
    currency: Optional[str] = None
    skills: List[str] = Field(default_factory=list)
    confidence_score: float = Field(default=0.85, ge=0.0, le=1.0)
    raw_evidence_span: str = Field(default="")

    @field_validator("career_category")
    @classmethod
    def check_category(cls, v: str) -> str:
        if v not in VALID_CAREER_CATEGORIES:
            raise ValueError(f"Unsupported career_category: {v}")
        return v

    @field_validator("work_mode")
    @classmethod
    def check_work_mode(cls, v: str) -> str:
        if v not in VALID_WORK_MODES:
            raise ValueError(f"Unsupported work_mode: {v}")
        return v

    @field_validator("currency")
    @classmethod
    def check_currency(cls, v: Optional[str]) -> Optional[str]:
        if v is not None and v not in VALID_CURRENCIES:
            raise ValueError(f"Unsupported currency: {v}")
        return v


class BaseLLMClient(abc.ABC):
    """Abstract interface for structured job extraction backends."""
    model_version: str = "base-0.0"
    extraction_method: str = "llm"

    @abc.abstractmethod
    def extract(self, raw_title: str, description_text: str) -> ExtractedJobPayload:
        """Extracts structured fields from raw title and description."""
        raise NotImplementedError


class MockLLMClient(BaseLLMClient):
    """Deterministic, offline-safe extractor combining live_parser + normalizers."""
    model_version = "deterministic-hybrid-v1"
    extraction_method = "hybrid"

    def extract(self, raw_title: str, description_text: str) -> ExtractedJobPayload:
        combined = f"{raw_title} {description_text}".strip()
        norm_title = normalize_job_title(raw_title) or raw_title
        category = classify_career_category(raw_title, description_text)
        exp_min, exp_max = extract_experience_bounds(combined)
        seniority = classify_seniority(raw_title, description_text, exp_min)
        work_mode = classify_work_mode(combined)
        sal_min, sal_max, currency, _ = extract_salary_bounds(combined)
        raw_skills = extract_skills_from_text(combined)
        norm_skills = sorted({normalize_skill_name(s_name) for s_name, _ in raw_skills if s_name})

        return ExtractedJobPayload(
            job_title=norm_title,
            career_category=category,
            seniority_level=seniority,
            work_mode=work_mode,
            experience_min=exp_min,
            experience_max=exp_max,
            salary_min=sal_min,
            salary_max=sal_max,
            currency=currency,
            skills=norm_skills,
            confidence_score=0.90 if norm_skills else 0.75,
            raw_evidence_span=combined[:240],
        )


class OpenAICompatibleLLMClient(BaseLLMClient):
    """Optional HTTP client for OpenAI-compatible JSON extraction endpoints."""

    def __init__(
        self,
        api_key: Optional[str] = None,
        endpoint: Optional[str] = None,
        model_version: Optional[str] = None,
    ):
        settings = get_llm_settings()
        self.api_key = api_key or settings.api_key
        self.endpoint = endpoint or settings.endpoint
        self.model_version = model_version or settings.model
        self.extraction_method = "llm"

    def extract(self, raw_title: str, description_text: str) -> ExtractedJobPayload:
        if not self.api_key:
            raise RuntimeError("TECHSCAPE_LLM_API_KEY is not configured.")
        prompt = (
            "Extract Sri Lankan IT job attributes as JSON with keys: "
            "job_title, career_category, seniority_level, work_mode, experience_min, "
            "experience_max, salary_min, salary_max, currency, skills, confidence_score, raw_evidence_span.\n"
            f"Title: {raw_title}\nDescription: {description_text[:2000]}"
        )
        body = json.dumps(
            {
                "model": self.model_version,
                "messages": [{"role": "user", "content": prompt}],
                "response_format": {"type": "json_object"},
                "temperature": 0.0,
            }
        ).encode("utf-8")
        req = urllib.request.Request(
            self.endpoint,
            data=body,
            headers={
                "Content-Type": "application/json",
                "Authorization": f"Bearer {self.api_key}",
            },
        )
        with urllib.request.urlopen(req, timeout=30) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        content = data["choices"][0]["message"]["content"]
        return ExtractedJobPayload.model_validate_json(content)


def get_default_llm_client() -> BaseLLMClient:
    """Returns configured LLM client, defaulting to offline-safe MockLLMClient."""
    settings = get_llm_settings()
    if settings.is_live_enabled:
        return OpenAICompatibleLLMClient(
            api_key=settings.api_key,
            endpoint=settings.endpoint,
            model_version=settings.model,
        )
    return MockLLMClient()


def extract_and_audit_job(
    session: Session,
    job_id: str,
    raw_title: str,
    description_text: str,
    version_number: int = 1,
    client: Optional[BaseLLMClient] = None,
) -> AIExtraction:
    """Runs extraction, validates via Pydantic, and persists an AIExtraction audit row."""
    llm = client or get_default_llm_client()
    payload = llm.extract(raw_title, description_text)

    audit_row = AIExtraction(
        extraction_id=f"ext_{uuid.uuid4().hex[:12]}",
        job_id=job_id,
        version_number=version_number,
        extraction_method=llm.extraction_method,
        model_version=llm.model_version,
        extracted_payload_json=payload.model_dump_json(),
        confidence_score=payload.confidence_score,
        raw_evidence_span=payload.raw_evidence_span,
        review_status="auto_accepted" if payload.confidence_score >= 0.80 else "pending_review",
    )
    session.add(audit_row)
    session.flush()
    return audit_row
