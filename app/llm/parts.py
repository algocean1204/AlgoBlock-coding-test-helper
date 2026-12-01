"""메시지에 이미지를 붙인다. 공급자 폴더는 서로를 부르지 않는다."""

import base64
import os


def _b64(image) -> str:
    if isinstance(image, str):
        return image
    return base64.b64encode(image).decode("ascii")


# 이미지 형식은 파일 이름이 아니라 앞 바이트로 가린다(모델은 적어 보낸 형식과 실제가 다르면 거절한다). 모르는 것은 png로 둔다
_MAGIC = ((b"\x89PNG", "image/png"), (b"\xff\xd8\xff", "image/jpeg"), (b"GIF8", "image/gif"))


def media_type(image) -> str:
    head = base64.b64decode(image[:24]) if isinstance(image, str) else bytes(image[:16])
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "image/webp"
    return next((kind for magic, kind in _MAGIC if head.startswith(magic)), "image/png")


def responses_input(messages: list[dict], images=None) -> list[dict]:
    rows = []
    for message in messages:
        rows.append(
            {
                "role": message.get("role") or "user",
                "content": [{"type": "input_text", "text": message.get("content") or ""}],
            }
        )
    if images and rows:
        for image in images:
            rows[-1]["content"].append(
                {"type": "input_image", "image_url": f"data:{media_type(image)};base64,{_b64(image)}"}
            )
    return rows


def cache_split(text: str, at: int | None) -> list[dict] | None:
    """캐시 경계에서 글을 두 블록으로 나눈다. 앞 블록에 cache_control을 붙인다(Anthropic 모양)."""
    if not at or at >= len(text):
        return None
    mark = {"type": "ephemeral"}
    ttl = os.environ.get("ALGOBLOCK_LLM_CACHE_TTL", "").strip()
    if ttl == "1h":
        mark["ttl"] = "1h"
    return [{"type": "text", "text": text[:at], "cache_control": mark}, {"type": "text", "text": text[at:]}]
