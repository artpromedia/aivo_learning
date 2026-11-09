"""Acquisition connectors (CC-24) — the CLOSED set of ways bytes may arrive.

A connector turns ONE signed plan entry into a bounded sequence of
:class:`RequestSpec` objects and, for API connectors, reads the
continuation cursor out of a landed page. It never touches the network
itself: every request goes through the :class:`SafeFetcher` the downloader
hands it, under the entry's :class:`NetworkPolicy`, budgets and rate limit.

  * :mod:`http_bulk` — exact URLs of stable bulk exports / documents
    (authority downloads, Gutenberg-style e-texts, standards CSV/JSON);
  * :mod:`api_json` — a documented JSON API with cursor pagination
    (MediaWiki-style extracts); every PAGE is a raw object.

Adding a connector is a reviewed contract change: the registry below is
the allowlist the plan schema's ``connector.kind`` enum mirrors.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Any, Protocol

from aivo_ml.acquisition.connectors.api_json import ApiJsonConnector
from aivo_ml.acquisition.connectors.http_bulk import HttpBulkConnector


@dataclass(frozen=True)
class RequestSpec:
    """One bounded request the downloader will make on the connector's behalf."""

    object_ref: str
    url: str
    method: str = "GET"
    body: bytes | None = None
    body_content_type: str | None = None
    expected_sha256: str | None = None
    checksum_url: str | None = None
    signature: Mapping[str, Any] | None = None
    media_type_hint: str | None = None
    kind_hint: str | None = None
    declared_language: str | None = None
    structurally_important: bool = False
    parser_hints: Mapping[str, Any] = field(default_factory=dict)
    #: True when this request's bytes are the card's own retrieval evidence
    #: (assetUrl / sourceUrl / finalUrl) — divergence from the reviewed
    #: contentSha256 / etag is measured on these.
    is_card_asset: bool = False


class Connector(Protocol):
    kind: str
    version: str

    def validate_config(self, config: Mapping[str, Any]) -> list[str]: ...

    def initial_requests(
        self, config: Mapping[str, Any], card: Mapping[str, Any]
    ) -> list[RequestSpec]: ...

    def follow_up(
        self, config: Mapping[str, Any], landed: RequestSpec, payload: bytes, page_index: int
    ) -> tuple[RequestSpec | None, int]:
        """(next request or None, items counted on this page)."""
        ...


CONNECTORS: dict[str, Connector] = {
    HttpBulkConnector.kind: HttpBulkConnector(),
    ApiJsonConnector.kind: ApiJsonConnector(),
}

CONNECTOR_KINDS: tuple[str, ...] = tuple(sorted(CONNECTORS))


def connector_for(kind: str) -> Connector:
    try:
        return CONNECTORS[kind]
    except KeyError:
        raise ValueError(
            f"unknown connector kind {kind!r}; allowed: {', '.join(CONNECTOR_KINDS)}"
        ) from None


__all__ = [
    "CONNECTORS",
    "CONNECTOR_KINDS",
    "ApiJsonConnector",
    "Connector",
    "HttpBulkConnector",
    "RequestSpec",
    "connector_for",
]
