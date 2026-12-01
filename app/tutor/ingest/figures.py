"""그림 자리(mark_page, number). 장을 읽을 때 모델이 적은 [[FIGURE]] 줄을 장마다 고유한 표시로 바꾸고, 장을 이은 뒤 차례대로 번호를 매긴다.

장마다 같은 표시를 쓰면 장을 이을 때 앞 장 끝과 겹친 줄로 보고 지울 수 있다. 그래서 [[FIGURE 장.k]]로 두었다가 이은 뒤에 ![그림 N](fig:N)로 바꾼다.
그림 파일은 화면이 원본 이미지에서 그 자리를 잘라 만든다(엔진은 이미지를 다루지 않는다)."""

import re

MARK = "[[FIGURE]]"
PAGE_MARK = re.compile(r"\[\[FIGURE (\d+)\.(\d+)\]\]")
FIG_LINE = re.compile(r"!\[[^\]\n]*\]\(fig:(\d+)\)")  # 문제 글 속 그림 줄(화면·서버가 같은 꼴을 쓴다)


def mark_page(index: int, text: str, boxes: list) -> tuple[str, list[dict]]:
    """[[FIGURE]] 줄을 차례로 [[FIGURE index.k]]로 바꾼다. 자리가 없는(None이거나 모자란) 줄은 지우고, 줄이 모자란 자리는 장 끝에 붙인다.
    다른 글과 한 줄에 적힌 표시는 제 줄로 떼어 본다(차례가 밀리지 않게). (바꾼 글, [{page, k, box}])."""
    split = []
    for line in text.split("\n"):
        if MARK not in line or line.strip() == MARK:
            split.append(line)
            continue
        pieces = [piece.strip() for piece in line.split(MARK)]
        for at, piece in enumerate(pieces):
            split += [piece] if piece else []
            split += [MARK] if at < len(pieces) - 1 else []
    lines, kept, k = [], [], 0
    for line in split:
        if line.strip() != MARK:
            lines.append(line)
            continue
        box = boxes[k] if k < len(boxes) else None
        k += 1
        if box is not None:
            lines.append(f"[[FIGURE {index}.{k}]]")
            kept.append({"page": index, "k": k, "box": box})
    for extra in range(k, len(boxes)):  # 글에 자리를 적지 않은 그림은 장 끝에 둔다(빠뜨리지 않게)
        if boxes[extra] is not None:
            lines += ["", f"[[FIGURE {index}.{extra + 1}]]"]
            kept.append({"page": index, "k": extra + 1, "box": boxes[extra]})
    return "\n".join(lines), kept


def number(body: str, page_figures: list[dict]) -> tuple[str, list[dict]]:
    """이은 글의 [[FIGURE 장.k]]를 나온 차례대로 ![그림 N](fig:N)로 바꾼다. (바꾼 글, [{n, page, box}]). 모르는 표시는 지운다.
    입력 글에 이미 그림 줄이 있으면(수정 화면에서 다시 읽기 등) 그 가장 큰 번호 다음부터 매긴다."""
    known = {(f["page"], f["k"]): f["box"] for f in page_figures}
    start, figures = max(map(int, FIG_LINE.findall(body)), default=0), []

    def swap(found: re.Match) -> str:
        key = (int(found[1]), int(found[2]))
        if key not in known:
            return ""
        figures.append({"n": start + len(figures) + 1, "page": key[0], "box": known.pop(key)})
        return f"![그림 {figures[-1]['n']}](fig:{figures[-1]['n']})"

    return PAGE_MARK.sub(swap, body), figures
