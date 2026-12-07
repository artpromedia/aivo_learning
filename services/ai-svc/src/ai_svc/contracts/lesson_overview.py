"""Strict Python wire models for the shared lesson overview contract."""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Grade = Literal["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]
Digest = Annotated[str, Field(pattern=r"^sha256:[0-9a-f]{64}$")]
Locale = Annotated[str, Field(max_length=63, pattern=r"^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$")]
Text = Annotated[str, Field(min_length=1, max_length=1200)]
Chunk = Annotated[str, Field(min_length=1, max_length=160)]
LessonScriptMode = Literal["llm_required", "llm_preferred", "llm_test_bridge"]


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, hide_input_in_errors=True)


class OverviewLevel(StrictModel):
    delivery_level: Grade
    reading_demand: Grade | None
    source: Literal["lesson_cell"]

    @property
    def reading_level(self) -> Grade:
        return self.reading_demand or self.delivery_level


class ValidatedLessonFacts(StrictModel):
    title: Text
    objective: Text
    facts: list[Text] = Field(min_length=1, max_length=36)
    item_prompts: list[Text] = Field(max_length=36)
    item_answers: list[Text] = Field(default_factory=list, max_length=36)


class OverviewRequest(StrictModel):
    tenant_id: str = Field(min_length=1, max_length=180)
    lesson_content_hash: Digest
    level: OverviewLevel
    locale: Locale
    lesson: ValidatedLessonFacts
    lesson_script_mode: LessonScriptMode = "llm_required"


class Idea(StrictModel):
    title: Text
    chunks: list[Chunk] = Field(max_length=6)


class WorkedExample(StrictModel):
    id: Text
    prompt: Text
    steps: list[Text] = Field(max_length=12)
    answer: Text
    # Omitting the optional check is valid. An explicit empty or null check
    # fails validation and is never promoted to a canonical extension.
    check: Text = Field(default_factory=str)


class Misconception(StrictModel):
    mistake: Text
    correction: Text


class OverviewContent(StrictModel):
    ideas: list[Idea] = Field(max_length=4)
    worked_examples: list[WorkedExample] = Field(max_length=3)
    misconceptions: list[Misconception] = Field(max_length=3)
    connections: list[Text] = Field(max_length=2)

    def prose(self) -> list[str]:
        return [
            *(text for idea in self.ideas for text in (idea.title, *idea.chunks)),
            *(
                text
                for example in self.worked_examples
                for text in (example.prompt, *example.steps, example.answer, example.check)
                if text
            ),
            *(text for entry in self.misconceptions for text in (entry.mistake, entry.correction)),
            *self.connections,
        ]


class OverviewProvenance(StrictModel):
    writer_role: Literal["aivo-tutor"]
    writer_model_ref: Text
    prompt_version: Text
    verifier_role: Literal["aivo-reasoner"]
    verifier_model_ref: Text | None


class VerificationChecks(StrictModel):
    facts_match_lesson: bool
    level_fit: bool
    no_lesson_item_revealed: bool
    objective_aligned: bool

    @property
    def passed(self) -> bool:
        return all(self.model_dump().values())


class Verification(StrictModel):
    status: Literal["verified", "rejected", "not_run"]
    checks: VerificationChecks
    verdict_id: Text | None


class GeneratedOverviewExtension(OverviewContent):
    extension_id: Text
    lesson_content_hash: Digest
    level: OverviewLevel
    locale: Locale
    provenance: OverviewProvenance
    verification: Verification

    @model_validator(mode="after")
    def enforce_verification_receipt(self) -> GeneratedOverviewExtension:
        if self.verification.status == "verified" and not (
            self.verification.checks.passed
            and self.verification.verdict_id
            and self.provenance.verifier_model_ref
        ):
            raise ValueError("verified extensions require all checks and reviewer attribution")
        return self


class OverviewVerificationRequest(OverviewRequest):
    extension: GeneratedOverviewExtension

    @model_validator(mode="after")
    def validate_extension_scope(self) -> OverviewVerificationRequest:
        extension = self.extension
        if (
            extension.lesson_content_hash != self.lesson_content_hash
            or extension.level != self.level
            or extension.locale != self.locale
            or extension.verification.status != "not_run"
        ):
            raise ValueError("extension does not match the unverified lesson cell")
        return self
