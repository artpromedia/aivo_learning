"""BX10 phase 2 review fix — ``zipJurisdiction.contentSource`` names a source
only when the ZIP tier's catalogue (or a jurisdiction_public district
version) actually supplied the served content. A break-mode preview at the
preview band, or a pacing week's unit, is NOT the ZIP tier's grade-level
catalogue: the adult-facing provenance then says null instead of claiming a
source the server did not use. The tier, status and standards provenance
still describe the learner's jurisdiction.
"""
from __future__ import annotations

import asyncio

from brain_svc.services.curriculum_resolver import (
    DM_HOLIDAY_PREP,
    DM_SCHOOL_SYNC,
    TIER_ZIP_JURISDICTION,
    resolve_curriculum_context,
)
from tests.test_bx08_break_target import PLAN, WEEKS, Catalogue, _calendar_db
from tests.test_bx10_zip_tier import FakeDB, _learner, _resolve, _va_jurisdiction, _zz_jurisdiction


def _resolve_break(db, on, jurisdiction):
    cat = Catalogue()
    ctx = asyncio.run(resolve_curriculum_context(
        db, "L1", "math", on_date=on, fetch_units=cat.fetch_units,
        validate_codes=cat.validate, fetch_jurisdiction=jurisdiction,
    ))
    return ctx, cat


def test_break_preview_is_not_claimed_as_the_zip_catalogue():
    ctx, cat = _resolve_break(_calendar_db(), "2026-12-22", _va_jurisdiction())
    assert ctx["deliveryMode"] == DM_HOLIDAY_PREP
    assert ctx["curriculumSourceTier"] == TIER_ZIP_JURISDICTION
    zj = ctx["zipJurisdiction"]
    assert zj["status"] == "resolved" and zj["provenance"] == "ccss_proxy_for_va"
    # The served standards are the grade-4 preview, not the ZIP tier's grade-3 units.
    assert ctx["standards"] == ["CCSS.Math.Content.4.NF.A.1", "CCSS.Math.Content.4.NF.A.2"]
    assert cat.unit_bands == ["4"]
    assert zj["contentSource"] is None
    assert ctx["provenance"]["zipJurisdiction"]["contentSource"] is None
    assert ctx["honesty"]["standardsStandIn"] is None


def test_pacing_week_content_is_not_claimed_as_the_zip_catalogue():
    db = _calendar_db(plan=PLAN, weeks=WEEKS)
    ctx, _cat = _resolve_break(db, "2026-12-15", _va_jurisdiction())
    assert ctx["deliveryMode"] == DM_SCHOOL_SYNC
    assert ctx["activeUnit"] == "Fractions"  # the pacing week's unit
    assert ctx["curriculumSourceTier"] == TIER_ZIP_JURISDICTION
    assert ctx["zipJurisdiction"]["contentSource"] is None
    assert ctx["honesty"]["standardsStandIn"] is None


def test_zip_catalogue_content_is_claimed_when_it_supplied_the_lesson():
    ctx, _u = _resolve(FakeDB(_learner()), _zz_jurisdiction())
    assert ctx["zipJurisdiction"]["contentSource"] == "state_standards"
    assert ctx["standards"] == ["ZZ.M.1.1", "ZZ.M.1.2", "ZZ.M.1.3"]
    assert ctx["honesty"]["state"] == "aligned"
    assert ctx["honesty"]["standardsStandIn"] is None
    va, _u = _resolve(FakeDB(_learner(grade_level="3", zip_code="22030")), _va_jurisdiction())
    assert va["zipJurisdiction"]["contentSource"] == "ccss_catalogue"
