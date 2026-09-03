"""Reference-graph records (CC-25) — standards as graph nodes + the edges
the SOURCE states, written apart from training text.

Node identity is ``<authorityId>@<authorityVersion>#<code>``: the same
code in two editions is two nodes, and nothing is merged across
authorities. Edges are only ever ``parent_of`` (from the stated parent
code) and ``cross_reference`` (from the stated official cross-references,
targeting ``external#<code>`` when the source names no authority) —
``official`` is always true because no edge is inferred here; crosswalk
candidates are CC-26's separately reviewed output.

A duplicated code inside one authority/version is reported (review
queue) and the later node is suffixed ``~dupN`` so both stay visible.
"""

from __future__ import annotations

from collections.abc import Sequence

from .provenance import stable_id
from .schemas import CurriculumStandard, ReferenceGraphEdge, ReferenceGraphNode

REFERENCE_GRAPH_VERSION = "1.0.0"


def node_id(authority_id: str, authority_version: str, code: str) -> str:
    return f"{authority_id}@{authority_version}#{code}"


def build_graph(
    standards: Sequence[CurriculumStandard], derived_version_id: str
) -> tuple[list[ReferenceGraphNode], list[ReferenceGraphEdge], list[str]]:
    nodes: list[ReferenceGraphNode] = []
    edges: list[ReferenceGraphEdge] = []
    issues: list[str] = []
    seen: dict[str, int] = {}
    for standard in standards:
        env = standard.envelope
        base = node_id(env.authority_id, env.authority_version, standard.code)
        seen[base] = seen.get(base, 0) + 1
        this_id = base if seen[base] == 1 else f"{base}~dup{seen[base]}"
        if seen[base] > 1:
            issues.append(f"duplicate-standard-code:{base}:{env.unit_id}")
        nodes.append(
            ReferenceGraphNode(
                node_id=this_id,
                node_kind="standard",
                authority_id=env.authority_id,
                authority_version=env.authority_version,
                code=standard.code,
                label=standard.label,
                hierarchy_path=standard.hierarchy_path,
                grade_or_phase=standard.grade_or_phase,
                subject_or_domain=standard.subject_or_domain,
                strand=standard.strand,
                objective_text=standard.objective_text,
                notes=standard.notes,
                effective_from=standard.effective_from,
                effective_until=standard.effective_until,
                unit_id=env.unit_id,
                source_card_id=env.source_card_id,
                source_card_version=env.source_card_version,
                raw_object_sha256=env.raw_object_sha256,
                locator=env.locator,
                licence_classification=env.licence.classification,
                language=env.language.detected,
                pipeline_version=env.pipeline_version,
                derived_version_id=derived_version_id,
            )
        )
        if standard.parent_code:
            parent = node_id(env.authority_id, env.authority_version, standard.parent_code)
            edges.append(
                ReferenceGraphEdge(
                    edge_id=stable_id("ne", "parent_of", parent, this_id, env.unit_id),
                    edge_kind="parent_of",
                    from_node_id=parent,
                    to_node_id=this_id,
                    official=True,
                    relation="parent_of",
                    note=None,
                    evidence_unit_id=env.unit_id,
                    derived_version_id=derived_version_id,
                )
            )
        for ref in standard.cross_references:
            target = (
                node_id(ref.target_authority_id, "*", ref.target_code)
                if ref.target_authority_id
                else f"external#{ref.target_code}"
            )
            edges.append(
                ReferenceGraphEdge(
                    edge_id=stable_id(
                        "ne", "cross_reference", this_id, target, env.unit_id, ref.relation
                    ),
                    edge_kind="cross_reference",
                    from_node_id=this_id,
                    to_node_id=target,
                    official=True,
                    relation=ref.relation,
                    note=ref.note,
                    evidence_unit_id=env.unit_id,
                    derived_version_id=derived_version_id,
                )
            )
    return nodes, edges, issues
