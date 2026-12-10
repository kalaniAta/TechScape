"""Unit tests for .env loading and centralized LLM configuration."""

import os
from unittest.mock import patch

from python.config import get_llm_settings


def test_get_llm_settings_loads_dotenv_file(tmp_path):
    env_file = tmp_path / ".env"
    env_file.write_text(
        "# Comment line\n"
        'TECHSCAPE_LLM_PROVIDER="openai"\n'
        "TECHSCAPE_LLM_API_KEY='test-key-123'\n"
        "TECHSCAPE_LLM_ENDPOINT=https://example.invalid/v1/chat/completions\n"
        "TECHSCAPE_LLM_MODEL=custom-model\n",
        encoding="utf-8",
    )

    with patch.dict(os.environ, {}, clear=True):
        settings = get_llm_settings(env_path=env_file)

    assert settings.provider == "openai"
    assert settings.api_key == "test-key-123"
    assert settings.endpoint == "https://example.invalid/v1/chat/completions"
    assert settings.model == "custom-model"
    assert settings.is_live_enabled is True


def test_os_environ_overrides_dotenv_file(tmp_path):
    env_file = tmp_path / ".env"
    env_file.write_text(
        "TECHSCAPE_LLM_PROVIDER=openai\n"
        "TECHSCAPE_LLM_API_KEY=from-dotenv\n",
        encoding="utf-8",
    )

    with patch.dict(
        os.environ,
        {"TECHSCAPE_LLM_PROVIDER": "mock", "TECHSCAPE_LLM_API_KEY": ""},
        clear=True,
    ):
        settings = get_llm_settings(env_path=env_file)

    assert settings.provider == "mock"
    assert settings.api_key == ""
    assert settings.is_live_enabled is False
