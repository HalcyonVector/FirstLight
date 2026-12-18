"""Tests for AI insight parsing/coercion (local models return messy shapes)."""

import json

from app.services.ai_service import _as_list, _as_text, _parse_insight, build_summary


def test_as_text_coerces_all_shapes():
    assert _as_text(None) is None
    assert _as_text("hi") == "hi"
    assert _as_text(["C++", "CMake"]) == "C++, CMake"
    assert _as_text({"lang": "py"}) == "lang: py"
    assert _as_text(42) == "42"


def test_as_list_coerces_all_shapes():
    assert _as_list(None) == []
    assert _as_list(["a", "b"]) == ["a", "b"]
    assert _as_list("a, b, c") == ["a", "b", "c"]
    assert _as_list(5) == ["5"]


def test_parse_insight_coerces_list_valued_string_field():
    # regression: qwen returned tech_stack as a list, which broke the TEXT insert
    raw = json.dumps(
        {
            "why_growing": "grows fast",
            "tech_stack": ["C++", "CMake", "Docker"],
            "competitors": ["a/b", "c/d"],
            "tags": ["cli", "ai"],
        }
    )
    out = _parse_insight(raw, "qwen2.5:7b", 123)
    assert out is not None
    assert out["tech_stack"] == "C++, CMake, Docker"       # list -> string
    assert out["competitors"] == '["a/b", "c/d"]'          # list -> json string
    assert out["tags"] == ["cli", "ai"]                    # stays a list
    assert out["model_used"] == "qwen2.5:7b"
    assert out["tokens_used"] == 123


def test_parse_insight_strips_markdown_fence():
    raw = "```json\n{\"verdict\": \"worth it\"}\n```"
    out = _parse_insight(raw, "m", 0)
    assert out is not None
    assert out["verdict"] == "worth it"


def test_parse_insight_rejects_invalid_json():
    assert _parse_insight("this is not json", "m", 0) is None


def test_parse_insight_rejects_non_object():
    assert _parse_insight("[1, 2, 3]", "m", 0) is None


def test_build_summary_combines_or_falls_back():
    assert build_summary({"verdict": "v", "why_growing": "w"}) == "w v"
    assert build_summary({"verdict": "v"}) == "v"
    assert build_summary({}) is None


# ---- Groq daily limits: move to the fallback model, then stop -------------
import asyncio

import httpx

from app.core.config import settings
from app.services import ai_service

DAILY_429 = (
    "Rate limit reached for model `openai/gpt-oss-120b` in organization `org` service tier `on_demand` "
    "on tokens per day (TPD): Limit 200000, Used 199500, Requested 1800."
)
OK_BODY = {"choices": [{"message": {"content": '{"verdict": "fine"}'}}], "usage": {"total_tokens": 900}}


def _fake_groq(monkeypatch, spent: set[str]):
    """Groq stand-in: models in `spent` answer with the daily-limit 429, others succeed."""
    calls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        model = json.loads(request.content)["model"]
        calls.append(model)
        if model in spent:
            return httpx.Response(429, text=DAILY_429)
        return httpx.Response(200, json=OK_BODY)

    real = httpx.AsyncClient
    monkeypatch.setattr(ai_service.httpx, "AsyncClient", lambda **kw: real(transport=httpx.MockTransport(handler), **kw))
    monkeypatch.setattr(settings, "AI_PROVIDER", "groq")
    monkeypatch.setattr(settings, "LLM_API_KEY", "test")
    monkeypatch.setattr(settings, "LLM_MODEL", "openai/gpt-oss-120b")
    monkeypatch.setattr(settings, "LLM_FALLBACK_MODEL", "openai/gpt-oss-20b")
    ai_service.reset_daily_limits()
    return calls


def test_recognises_daily_limit_message():
    assert ai_service.is_daily_limit(DAILY_429)
    assert not ai_service.is_daily_limit("Rate limit reached on tokens per minute (TPM): Limit 8000")


def test_daily_limit_moves_to_fallback_model(monkeypatch):
    calls = _fake_groq(monkeypatch, spent={"openai/gpt-oss-120b"})
    first = asyncio.run(ai_service.generate_repo_insight({"full_name": "a/b"}))
    second = asyncio.run(ai_service.generate_repo_insight({"full_name": "c/d"}))
    assert first["model_used"] == second["model_used"] == "openai/gpt-oss-20b"
    # The spent model is asked once, then skipped for the rest of the run.
    assert calls == ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "openai/gpt-oss-20b"]
    assert not ai_service.daily_limit_hit()


def test_stops_when_every_model_is_spent(monkeypatch):
    calls = _fake_groq(monkeypatch, spent={"openai/gpt-oss-120b", "openai/gpt-oss-20b"})
    assert asyncio.run(ai_service.generate_repo_insight({"full_name": "a/b"})) is None
    assert ai_service.daily_limit_hit()
    assert len(calls) == 2
