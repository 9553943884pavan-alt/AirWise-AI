"""Google GenAI adapter with 3-tier Free Tier routing, timeout, and circuit breaker."""

import asyncio
import json
import re
import time
from typing import Any

from google import genai
from google.genai import types
from pydantic import BaseModel, Field

from app.config import Settings


class GeminiActionRef(BaseModel):
    """Structured recommendation reference emitted by Gemini/Gemma."""

    recommendation_id: str
    why_now: str = Field(max_length=240)


class GeminiAssistantOutput(BaseModel):
    """Structured JSON schema enforced on Gemini Free Tier responses."""

    summary: str = Field(max_length=700)
    actions: list[GeminiActionRef] = Field(default_factory=list, max_length=5)
    caveats: list[str] = Field(default_factory=list, max_length=4)
    out_of_scope: bool = False


class GeminiCircuitOpenError(Exception):
    """Raised when the Gemini circuit breaker is open."""


class GeminiCircuitBreaker:
    """Simple in-process circuit breaker: opens for 60s after 2 consecutive failures."""

    def __init__(self, failure_threshold: int = 2, cooldown_seconds: float = 60.0) -> None:
        self.failure_threshold = failure_threshold
        self.cooldown_seconds = cooldown_seconds
        self.consecutive_failures = 0
        self.opened_until: float = 0.0

    def is_open(self) -> bool:
        if self.opened_until <= 0.0:
            return False
        if time.monotonic() >= self.opened_until:
            self.opened_until = 0.0
            self.consecutive_failures = 0
            return False
        return True

    def record_success(self) -> None:
        self.consecutive_failures = 0
        self.opened_until = 0.0

    def record_failure(self) -> None:
        self.consecutive_failures += 1
        if self.consecutive_failures >= self.failure_threshold:
            self.opened_until = time.monotonic() + self.cooldown_seconds

    def reset(self) -> None:
        self.consecutive_failures = 0
        self.opened_until = 0.0


def _extract_json_object(raw_text: str) -> dict[str, Any]:
    """Parse JSON from model text, handling optional markdown code fences."""
    cleaned = raw_text.strip()
    fence_match = re.search(r"```(?:json)?\s*(\{.*\})\s*```", cleaned, flags=re.DOTALL)
    if fence_match:
        cleaned = fence_match.group(1)
    else:
        obj_match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
        if obj_match:
            cleaned = obj_match.group(0)
    parsed = json.loads(cleaned)
    if not isinstance(parsed, dict):
        raise ValueError("Model response JSON is not an object")
    return parsed


class GeminiAssistantAdapter:
    """Async wrapper over google-genai SDK with structured output and Gemma fallback."""

    def __init__(
        self,
        settings: Settings,
        client: genai.Client | None = None,
        circuit_breaker: GeminiCircuitBreaker | None = None,
    ) -> None:
        self.settings = settings
        self._client = client
        self.circuit_breaker = circuit_breaker or GeminiCircuitBreaker()

    def _get_client(self) -> genai.Client:
        if self._client is None:
            self._client = genai.Client(api_key=self.settings.GEMINI_API_KEY)
        return self._client

    def select_primary_model(self, *, is_complex: bool) -> tuple[str, int]:
        """Route to smart Flash model for complex queries, else Flash-Lite."""
        if is_complex:
            return self.settings.GEMINI_SMART_MODEL, self.settings.GEMINI_SMART_MAX_OUTPUT_TOKENS
        return self.settings.GEMINI_MODEL, self.settings.GEMINI_MAX_OUTPUT_TOKENS

    async def _invoke_model(
        self,
        *,
        model_name: str,
        system_instruction: str,
        user_prompt: str,
        max_output_tokens: int,
        use_response_schema: bool,
    ) -> GeminiAssistantOutput:
        client = self._get_client()
        config_kwargs: dict[str, Any] = {
            "max_output_tokens": max_output_tokens,
            "temperature": 0.2,
        }
        effective_contents = user_prompt
        if use_response_schema:
            config_kwargs["system_instruction"] = system_instruction
            config_kwargs["response_mime_type"] = "application/json"
            config_kwargs["response_schema"] = GeminiAssistantOutput
        else:
            effective_contents = f"{system_instruction}\n\n{user_prompt}"

        config = types.GenerateContentConfig(**config_kwargs)

        def _sync_call() -> Any:
            return client.models.generate_content(
                model=model_name,
                contents=effective_contents,
                config=config,
            )

        response = await asyncio.wait_for(asyncio.to_thread(_sync_call), timeout=20.0)

        parsed_obj = getattr(response, "parsed", None)
        if isinstance(parsed_obj, GeminiAssistantOutput):
            return parsed_obj
        if isinstance(parsed_obj, dict):
            return GeminiAssistantOutput.model_validate(parsed_obj)

        text = getattr(response, "text", None)
        if not isinstance(text, str) or not text.strip():
            raise ValueError("Empty response text from Gemini model")
        return GeminiAssistantOutput.model_validate(_extract_json_object(text))

    async def generate_structured_guidance(
        self,
        *,
        system_instruction: str,
        user_prompt: str,
        is_complex: bool,
    ) -> GeminiAssistantOutput:
        """Call primary Gemini model, with ordered fallbacks before raising."""
        if not self.settings.GEMINI_API_KEY:
            raise ValueError("GEMINI_API_KEY is not configured")
        if self.circuit_breaker.is_open():
            raise GeminiCircuitOpenError("Gemini circuit breaker is open")

        primary_model, max_tokens = self.select_primary_model(is_complex=is_complex)
        attempts: list[tuple[str, int, bool, str]] = [
            (primary_model, max_tokens, True, user_prompt)
        ]
        if primary_model != self.settings.GEMINI_MODEL:
            attempts.append(
                (
                    self.settings.GEMINI_MODEL,
                    self.settings.GEMINI_MAX_OUTPUT_TOKENS,
                    True,
                    user_prompt,
                )
            )
        if self.settings.GEMINI_FALLBACK_MODEL:
            fallback_prompt = (
                f"{user_prompt}\n\n"
                "Return ONLY a valid JSON object matching keys: "
                '{"summary": str, "actions": [{"recommendation_id": str, "why_now": str}], '
                '"caveats": [str], "out_of_scope": bool}.'
            )
            attempts.append(
                (
                    self.settings.GEMINI_FALLBACK_MODEL,
                    self.settings.GEMINI_MAX_OUTPUT_TOKENS,
                    False,
                    fallback_prompt,
                )
            )

        last_exc: Exception | None = None
        for model_name, tok_limit, use_schema, prompt_text in attempts:
            try:
                result = await self._invoke_model(
                    model_name=model_name,
                    system_instruction=system_instruction,
                    user_prompt=prompt_text,
                    max_output_tokens=tok_limit,
                    use_response_schema=use_schema,
                )
                self.circuit_breaker.record_success()
                return result
            except Exception as exc:
                last_exc = exc

        self.circuit_breaker.record_failure()
        if last_exc is not None:
            raise last_exc
        raise RuntimeError("Gemini invocation failed without exception")
