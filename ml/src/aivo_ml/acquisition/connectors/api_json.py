"""``api_json`` connector — documented JSON APIs with cursor pagination (CC-24).

Config shape (inside the signed plan entry, validated fail-closed):

    {
      "endpoint": "https://host/w/api.php",    # exact; NetworkPolicy decides
      "method": "GET",
      "query": {"action": "query", "prop": "extracts", ...},   # STATIC, signed
      "itemsPath": "query.pages",              # dot path; list length or object key count
      "cursorPath": "continue.excontinue",     # dot path into the page for the next cursor
      "cursorParam": "excontinue",             # query parameter carrying the cursor
      "maxPages": 20,                          # hard page bound (also budget-bounded)
      "mediaType": "application/json",
      "kindHint": "api-page", "declaredLanguage": "en", "parserHints": {}
    }

Every PAGE the API returns is landed as its own raw object (content-
addressed bytes as served). The parser version records how items and the
cursor were read, so a later normalization can reproduce the reading.
The cursor is the ONLY thing taken from a response and it is only ever
placed in the named query parameter — a response can never redirect the
connector to another endpoint, host or path.
"""

from __future__ import annotations

import json
import re
from collections.abc import Mapping
from typing import TYPE_CHECKING, Any
from urllib.parse import urlencode, urlsplit, urlunsplit

if TYPE_CHECKING:
    from aivo_ml.acquisition.connectors import RequestSpec

API_JSON_VERSION = "1.0.0"
API_JSON_PARSER_VERSION = "api-json-cursor@1.0.0"
MAX_PAGES_HARD_CAP = 10_000
MAX_CURSOR_LENGTH = 512

_PATH_RE = re.compile(r"^[A-Za-z0-9_][A-Za-z0-9_.-]{0,255}$")
_PARAM_RE = re.compile(r"^[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}$")
#: Closed cursor charset (MediaWiki-style ``20|Foo`` / ``!abc`` tokens included);
#: no slashes, and ``..`` is refused separately — a cursor only ever lands in
#: ONE query parameter, but it is still never allowed to look like a path.
_CURSOR_RE = re.compile(r"^[A-Za-z0-9!|_.:@+=-]{1,512}$")
_LANG_RE = re.compile(r"^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$")


def _walk(payload: Any, path: str) -> Any:
    node = payload
    for part in path.split("."):
        if isinstance(node, Mapping):
            node = node.get(part)
        elif isinstance(node, list) and part.isdigit() and int(part) < len(node):
            node = node[int(part)]
        else:
            return None
    return node


class ApiJsonConnector:
    kind = "api_json"
    version = API_JSON_VERSION
    parser_version = API_JSON_PARSER_VERSION

    def validate_config(self, config: Mapping[str, Any]) -> list[str]:
        issues: list[str] = []
        if not isinstance(config, Mapping):
            return ["config:not-an-object"]
        allowed = {
            "endpoint",
            "method",
            "query",
            "itemsPath",
            "cursorPath",
            "cursorParam",
            "maxPages",
            "mediaType",
            "kindHint",
            "declaredLanguage",
            "parserHints",
        }
        for key in config:
            if key not in allowed:
                issues.append(f"config.{key}:unknown-field")
        endpoint = str(config.get("endpoint", ""))
        if not endpoint.startswith(("https://", "http://")):
            issues.append("config.endpoint:must-be-absolute-http(s)")
        elif urlsplit(endpoint).query:
            issues.append("config.endpoint:query-must-live-in-config.query")
        if config.get("method", "GET") != "GET":
            issues.append("config.method:only-GET")
        query = config.get("query", {})
        if not isinstance(query, Mapping):
            issues.append("config.query:not-an-object")
        else:
            for key, value in query.items():
                if not _PARAM_RE.match(str(key)):
                    issues.append(f"config.query.{key}:invalid-name")
                if not isinstance(value, (str, int)) or isinstance(value, bool):
                    issues.append(f"config.query.{key}:must-be-string-or-integer")
        if not _PATH_RE.match(str(config.get("itemsPath", ""))):
            issues.append("config.itemsPath:invalid")
        has_cursor_path = "cursorPath" in config
        has_cursor_param = "cursorParam" in config
        if has_cursor_path != has_cursor_param:
            issues.append("config.cursorPath-and-cursorParam:must-be-set-together")
        if has_cursor_path and not _PATH_RE.match(str(config.get("cursorPath", ""))):
            issues.append("config.cursorPath:invalid")
        if has_cursor_param:
            param = str(config.get("cursorParam", ""))
            if not _PARAM_RE.match(param):
                issues.append("config.cursorParam:invalid")
            elif isinstance(query, Mapping) and param in query:
                issues.append("config.cursorParam:must-not-be-a-static-query-key")
        max_pages = config.get("maxPages", 1)
        if (
            not isinstance(max_pages, int)
            or isinstance(max_pages, bool)
            or not 1 <= max_pages <= MAX_PAGES_HARD_CAP
        ):
            issues.append(f"config.maxPages:out-of-range(1..{MAX_PAGES_HARD_CAP})")
        if "declaredLanguage" in config and not _LANG_RE.match(str(config["declaredLanguage"])):
            issues.append("config.declaredLanguage:invalid")
        if "parserHints" in config and not isinstance(config["parserHints"], Mapping):
            issues.append("config.parserHints:not-an-object")
        return issues

    def _page_request(
        self, config: Mapping[str, Any], page_index: int, cursor: str | None
    ) -> RequestSpec:
        from aivo_ml.acquisition.connectors import RequestSpec

        params: dict[str, str] = {
            str(k): str(v) for k, v in sorted((config.get("query") or {}).items())
        }
        if cursor is not None:
            params[str(config["cursorParam"])] = cursor
        parts = urlsplit(str(config["endpoint"]))
        url = urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(params), ""))
        return RequestSpec(
            object_ref=f"page-{page_index:05d}",
            url=url,
            method="GET",
            media_type_hint=config.get("mediaType", "application/json"),
            kind_hint=config.get("kindHint", "api-page"),
            declared_language=config.get("declaredLanguage"),
            parser_hints={
                **dict(config.get("parserHints") or {}),
                "parserVersion": API_JSON_PARSER_VERSION,
                "itemsPath": config.get("itemsPath"),
                "pageIndex": page_index,
            },
            is_card_asset=False,
        )

    def initial_requests(
        self, config: Mapping[str, Any], card: Mapping[str, Any]
    ) -> list[RequestSpec]:
        return [self._page_request(config, 0, None)]

    def follow_up(
        self, config: Mapping[str, Any], landed: RequestSpec, payload: bytes, page_index: int
    ) -> tuple[RequestSpec | None, int]:
        try:
            doc = json.loads(payload.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise ValueError(f"api-page-unparseable:{type(exc).__name__}") from None
        items = _walk(doc, str(config["itemsPath"]))
        if isinstance(items, (list, Mapping)):
            count = len(items)
        elif items is None:
            count = 0
        else:
            raise ValueError("api-page-items-not-a-collection")
        if "cursorPath" not in config:
            return None, count
        if page_index + 1 >= int(config.get("maxPages", 1)):
            return None, count
        cursor = _walk(doc, str(config["cursorPath"]))
        if cursor is None or cursor == "":
            return None, count
        cursor_text = str(cursor)
        if (
            len(cursor_text) > MAX_CURSOR_LENGTH
            or ".." in cursor_text
            or not _CURSOR_RE.match(cursor_text)
        ):
            raise ValueError("api-page-cursor-unsafe")
        return self._page_request(config, page_index + 1, cursor_text), count
