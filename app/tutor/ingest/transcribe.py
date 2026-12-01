"""장 옮겨 적기(transcribe). 그 장 이미지 하나만 이미지 모델에 넘긴다."""

import re

from ..llm import LlmError, LlmNotConfigured, llm, model_name
from ..state import PageText
from .state import IngestError


# 장마다 이미지 하나만 넘기는데 'N번째 장'을 옮기라고 하자 '[2번째 장이 보이지 않습니다…]'가 문제 글에 들어갔다
_NOT_READ = re.compile(r"\[[^\]\n]*[가-힣][^\]\n]*\]|[^\n]*(보이지 않습니다|이미지가 없습니다)[^\n]*")  # 대괄호로 감싼 한글 설명 한 줄(예시 '[1, 2]'는 글이다)


def transcribe_messages(page: int) -> list[dict]:
    return [
        {
            "role": "user",
            "content": (
                f"이 이미지 한 장에 보이는 글만 그대로 옮겨 적어라(여러 장 가운데 {page}번째 장이라는 것은 참고만 한다). 문제를 지어내지 마라.\n"
                "제목이 보이면 ## 제약, ## 입력, ## 출력처럼 붙여라. 표는 마크다운 표로 옮겨라. 읽히지 않는 글자는 [?]로 둬라.\n"
                "글이 아닌 그림(도표, 격자 그림, 도식, 사진)은 그 자리에 [[FIGURE]] 한 줄만 적고 그림 안의 글은 옮기지 마라. "
                "figures에 같은 차례로 그 그림의 자리를 적어라: 이미지 너비와 높이를 각각 1000으로 본 정수 x0, y0(왼쪽 위), x1, y1(오른쪽 아래)로, 그림 테두리를 빠짐없이 감싸게. "
                "표는 그림이 아니다(마크다운 표로 옮겨라). 그림이 없으면 figures는 [].\n"
                '출력: {"readable": true, "text": "옮겨 적은 글", "figures": [{"x0": 0, "y0": 0, "x1": 0, "y1": 0}]}. 이미지가 비었거나 글을 읽을 수 없으면 {"readable": false, "text": "", "figures": []}(설명이나 사과를 적지 마라).\n'
                '좋은 답: {"readable": true, "text": "## 입력\\n첫 줄에 두 정수 a, b\\n[[FIGURE]]\\n위 그림처럼 놓여 있습니다.", "figures": [{"x0": 10, "y0": 300, "x1": 420, "y1": 640}]}\n'
                '나쁜 답: {"text": "이 문제는 두 수를 더하는 문제입니다. 예를 들어…"}(요약과 지어낸 예)'
            ),
        }
    ]


def transcribe_page(page_no: int, image: bytes) -> tuple[str, list[list[int] | None]]:
    """(옮긴 글, 그림 자리 [[x0, y0, x1, y1] 또는 None, …]). 글 속 [[FIGURE]] 줄과 같은 차례다(짝은 figures.mark_page가 맞춘다).
    자리는 0~1000 안으로 맞추고, 1%보다 작은 것은 잘못 짚은 것으로 보고 None으로 둔다(차례가 밀리지 않게)."""
    try:
        got = llm(model_name()).use(transcribe_messages(page_no), PageText, images=[image], task="ingest.transcribe")
    except LlmNotConfigured:
        raise
    except LlmError:
        raise IngestError(f"{page_no}번째 장을 읽지 못했어요. 다시 올리거나 그 장의 글을 직접 붙여 넣어 주세요.") from None
    if not got.readable or not got.text.strip() or _NOT_READ.fullmatch(got.text.strip()):  # 글 대신 모델의 설명 한 줄이면 못 읽은 것이다(다시 읽는다)
        raise IngestError(f"{page_no}번째 장을 읽지 못했어요. 다시 올리거나 그 장의 글을 직접 붙여 넣어 주세요.")
    boxes = got.figures if isinstance(got.figures, list) else []  # null·수 하나 같은 답은 그림이 없는 것으로(글은 그대로 쓴다)
    return got.text.strip(), [figure_box(box) for box in boxes]


def figure_box(box) -> list[int] | None:
    """그림 자리 하나 → [x0, y0, x1, y1](0~1000 안의 정수). {x0, y0, x1, y1}이나 수 넷의 목록을 받고, 수는 실수·글이어도 읽는다.
    읽을 수 없거나 한 변이 10(1%)보다 작으면 None(잘못 짚은 것. 그 자리의 그림 줄만 빠지고 차례는 밀리지 않는다)."""
    values = [box.get(key) for key in ("x0", "y0", "x1", "y1")] if isinstance(box, dict) else box if isinstance(box, list | tuple) and len(box) == 4 else None
    try:
        x0, y0, x1, y1 = (min(1000, max(0, round(float(value)))) for value in values or [])
    except (TypeError, ValueError, OverflowError):  # 글, 빈 값, 무한대
        return None
    return [x0, y0, x1, y1] if x1 - x0 >= 10 and y1 - y0 >= 10 else None
