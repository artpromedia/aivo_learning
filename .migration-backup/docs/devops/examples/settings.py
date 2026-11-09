"""Reference: fail-fast settings for AIVO Python services (ai/brain/curriculum/mastery).

Today these services read raw os.environ.get(...) with insecure dev fallbacks
(see env-validation-runbook.md). Adopt this pydantic-settings pattern so a service
REFUSES TO BOOT in staging/production when a required secret is missing or is a
known development default. Only the variable NAME and reason are ever printed —
never the value.

    pip install pydantic-settings
    from settings import settings  # import first in main.py
"""
from __future__ import annotations

import sys
from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_DEV_MARKERS = ("dev", "change-me", "changeme", "placeholder", "do-not-ship", "test-secret")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(case_sensitive=True, extra="ignore")

    ENV: str = Field(default="development")  # development|test|staging|production
    NODE_ENV: str = Field(default="")        # some deployments set NODE_ENV instead
    PORT: int = 3000
    LOG_LEVEL: str = "info"

    # Service-to-service auth (shared mesh token). Required when deployed.
    INTERNAL_SERVICE_TOKEN: str = ""

    # AI providers — optional (services degrade to deterministic/stub output),
    # but if present must look like real keys.
    ANTHROPIC_API_KEY: str = ""
    OPENAI_API_KEY: str = ""

    # Speech-buddy transcript encryption (ai-svc) — REQUIRED when deployed.
    SPEECH_BUDDY_TRANSCRIPT_MASTER_KEY: str = ""

    # Optional persistence.
    DATABASE_URL: str = ""

    @property
    def deployed(self) -> bool:
        return "production" in (self.ENV, self.NODE_ENV) or "staging" in (self.ENV, self.NODE_ENV)

    @field_validator("ANTHROPIC_API_KEY")
    @classmethod
    def _anthropic_shape(cls, v: str) -> str:
        if v and not v.startswith("sk-ant-"):
            raise ValueError("ANTHROPIC_API_KEY set but does not look like sk-ant-…")
        return v

    @model_validator(mode="after")
    def _require_deployed_secrets(self) -> "Settings":
        if not self.deployed:
            return self
        problems: list[str] = []

        def needs(name: str, value: str) -> None:
            if not value:
                problems.append(f"{name}: required in {self.ENV or self.NODE_ENV} but empty")
            elif any(m in value.lower() for m in _DEV_MARKERS):
                problems.append(f"{name}: looks like a development/default value")

        needs("INTERNAL_SERVICE_TOKEN", self.INTERNAL_SERVICE_TOKEN)
        needs("SPEECH_BUDDY_TRANSCRIPT_MASTER_KEY", self.SPEECH_BUDDY_TRANSCRIPT_MASTER_KEY)

        if problems:
            # Value-free output.
            sys.stderr.write(
                "\n[env] invalid configuration for ENV="
                f"{self.ENV or self.NODE_ENV}:\n"
                + "\n".join(f"  - {p}" for p in problems)
                + "\n\n"
            )
            raise SystemExit(1)
        return self


settings = Settings()
