"""
TechScape Configuration & .env Loader
=====================================
Loads local settings from `.env` (without overriding existing OS environment
variables) so secrets and provider settings stay out of source control.
"""

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_LLM_ENDPOINT = "https://api.openai.com/v1/chat/completions"
DEFAULT_LLM_MODEL = "gpt-4o-mini"


def load_env_file(env_path: Optional[Path] = None) -> None:
    """Populate os.environ from a .env file without overwriting existing vars."""
    path = env_path or (PROJECT_ROOT / ".env")
    if not path.is_file():
        return

    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        if key.startswith("export "):
            key = key[len("export "):].strip()
        value = value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in ('"', "'"):
            value = value[1:-1]
        if key:
            os.environ.setdefault(key, value)


@dataclass(frozen=True)
class LLMSettings:
    provider: str
    api_key: str
    endpoint: str
    model: str

    @property
    def is_live_enabled(self) -> bool:
        return self.provider in {"openai", "openai_compatible"} and bool(self.api_key)


def get_llm_settings(env_path: Optional[Path] = None) -> LLMSettings:
    """Load .env (if present) and return normalized LLM configuration."""
    load_env_file(env_path)
    return LLMSettings(
        provider=os.environ.get("TECHSCAPE_LLM_PROVIDER", "mock").strip().lower() or "mock",
        api_key=os.environ.get("TECHSCAPE_LLM_API_KEY", "").strip(),
        endpoint=os.environ.get("TECHSCAPE_LLM_ENDPOINT", DEFAULT_LLM_ENDPOINT).strip() or DEFAULT_LLM_ENDPOINT,
        model=os.environ.get("TECHSCAPE_LLM_MODEL", DEFAULT_LLM_MODEL).strip() or DEFAULT_LLM_MODEL,
    )
