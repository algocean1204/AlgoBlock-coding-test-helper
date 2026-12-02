"""표 다시 읽기(vote_tables). 표가 있는 장은 그 장의 표만 두 번 더 읽어(모델 2회) 처음 읽은 표와 칸마다 다수결로 정한다.

장 전체를 한 번 읽으면 같은 숫자가 길게 이어지는 배열에서 개수를 틀린다([7, 7, 7, 1, 5, 5, 1, 1] → [7, 7, 7, 1, 1, 5, 5, 1]).
표만 옮기고 원소 개수를 세게 하면 같은 장에서도 틀리지 않았다. 세 번 읽은 값이 모두 다른 칸은 확인이 필요한 곳으로 알린다."""

import re
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from contextvars import copy_context
from dataclasses import dataclass

from ..llm import LlmError, llm, model_name

READS = 2  # 처음 읽은 표와 함께 셋이 되게
SEPARATOR = re.compile(r"^:?-+:?$")  # 구분 줄의 칸(화면 서버의 표 읽기와 같은 꼴)


@dataclass
class TableRow:
    cells: list[str]


@dataclass
class ReadTable:
    rows: list[TableRow]


@dataclass
class PageTables:
    tables: list[ReadTable]


def table_messages() -> list[dict]:
    return [
        {
            "role": "user",
            "content": (
                "이 이미지에 있는 표만 위에서부터 차례로 옮겨라. 표 밖의 글은 옮기지 마라.\n"
                "칸의 글은 한 글자도 바꾸지 말고 그대로 옮겨라. 숫자 배열은 원소를 하나씩 그대로 옮기고, 원소 개수를 세어 이미지와 같은지 확인하라.\n"
                "표마다 첫 줄은 머리 줄이다. 줄마다 칸을 왼쪽부터 적어라.\n"
                '출력: {"tables": [{"rows": [{"cells": ["머리 칸", "머리 칸"]}, {"cells": ["칸", "칸"]}]}]}. 표가 없으면 {"tables": []}'
            ),
        }
    ]


def _cells(line: str) -> list[str]:
    inner = line.strip()
    inner = inner[1:] if inner.startswith("|") else inner
    inner = inner[:-1] if inner.endswith("|") else inner
    return [cell.strip() for cell in inner.split("|")]


def md_tables(text: str) -> list[tuple[int, int, list[list[str]]]]:
    """마크다운 표마다 (첫 줄 번호, 끝 줄 번호 + 1, 칸 목록). 둘째 줄이 구분 줄(| --- |)인 것만 표다(|x| ≤ 1,000 같은 줄은 표가 아니다). 구분 줄은 칸 목록에서 뺀다."""
    lines, found, at = text.split("\n"), [], 0
    while at < len(lines):
        if not lines[at].strip().startswith("|"):
            at += 1
            continue
        end = at
        while end < len(lines) and lines[end].strip().startswith("|"):
            end += 1
        rows = [cells for cells in (_cells(line) for line in lines[at:end]) if not _separator(cells)]
        if end - at >= 3 and _separator(_cells(lines[at + 1])) and len(rows) >= 2:  # 머리 줄만 있는 것은 표로 보지 않는다
            found.append((at, end, rows))
        at = end
    return found


def _separator(cells: list[str]) -> bool:
    return all(SEPARATOR.match(cell) for cell in cells)


def _key(cell: str) -> str:
    return "".join(cell.split())  # 칸 안의 띄어쓰기 차이는 같은 값으로 본다


def vote(base: list[list[str]], reads: list[list[list[str]]]) -> tuple[list[list[str]], list[tuple[int, int, list[str]]]]:
    """처음 읽은 표(base)와 다시 읽은 표들로 칸마다 다수결. (정한 표, [(줄, 칸, 서로 다른 값들)]).
    모양(줄마다 칸 수)이 같은 것끼리만 견준다. 가장 많은 모양이 둘 이상이 아니면 처음 읽은 표를 그대로 둔다."""
    shape = lambda table: tuple(len(row) for row in table)  # noqa: E731
    groups = Counter(shape(table) for table in [base, *reads] if table)
    if not groups:
        return base, []
    best = max(groups, key=lambda s: (groups[s], s == shape(base)))
    same = [table for table in [base, *reads] if table and shape(table) == best]
    if len(same) < 2:
        return base, [(-1, -1, ["표 모양이 읽을 때마다 달라요"])] if reads else []
    out, doubts = [], []
    for i, row in enumerate(same[0]):
        kept = []
        for j in range(len(row)):
            values = [table[i][j] for table in same]
            counts = Counter(_key(value) for value in values)
            winner, count = counts.most_common(1)[0]
            if count < 2:
                doubts.append((i, j, list(dict.fromkeys(values))))
            kept.append(next(value for value in values if _key(value) == winner))  # 이긴 값 가운데 처음 읽은 꼴(같은 모양이면 base가 먼저다)
        out.append(kept)
    return out, doubts


def _row_line(cells: list[str]) -> str:
    return "| " + " | ".join(cells) + " |"


def vote_tables(page_no: int, image: bytes, text: str) -> tuple[str, list[dict]]:
    """그 장의 표를 다시 읽어 다수결로 정한 글과 확인이 필요한 곳 [{where, page, note}]. 표가 없으면 그대로(모델 0회).
    다시 읽기가 실패하면 그 읽기만 빼고 남은 것으로 정한다. 표 수가 다르거나 머리 줄이 다른 다시 읽기는 그 표와 견주지 않는다(다른 표로 덮지 않게).
    다시 읽은 것이 있는데 견줄 것이 하나도 없으면 처음 표를 두고 알린다."""
    found = md_tables(text)
    if not found:
        return text, []
    def read_once():
        try:
            got = llm(model_name()).use(table_messages(), PageTables, images=[image], task="ingest.tables")
        except LlmError:
            return None
        tables = [[[cell for cell in row.cells] for row in table.rows] for table in got.tables]
        return None if any("|" in cell for table in tables for row in table for cell in row) else tables  # 칸 속 |는 마크다운 표로 적을 수 없다

    contexts = [copy_context() for _ in range(READS)]  # 모델 연결(use_llm)은 문맥 변수에 있다: 스레드마다 지금 문맥을 따로 넘긴다
    with ThreadPoolExecutor(READS) as pool:  # 두 번을 함께 부른다(한 번에 몇 초씩 걸린다)
        reads = [read for read in pool.map(lambda context: context.run(read_once), contexts) if read is not None]
    lines, doubts = text.split("\n"), []
    for k in range(len(found) - 1, -1, -1):  # 뒤의 표부터 바꿔 앞 표의 줄 번호가 밀리지 않게
        start, end, rows = found[k]
        head = [_key(cell) for cell in rows[0]]
        mine = [read[k] for read in reads if len(read) == len(found) and read[k] and [_key(cell) for cell in read[k][0]] == head]
        voted, odd = vote(rows, mine)
        if reads and not mine:
            odd = [(-1, -1, ["다시 읽을 때마다 표 수나 머리 줄이 달라요"])]
        where = f"{page_no}번째 장 표{f' {k + 1}' if len(found) > 1 else ''}"
        doubts[:0] = [{"where": where, "page": page_no - 1,
                       "note": values[0] if i < 0 else f"{'머리 줄' if i == 0 else f'{i}번째 줄'} {j + 1}번째 칸을 읽을 때마다 다르게 읽었어요: " + " / ".join(v[:60] for v in values)}
                      for i, j, values in odd]  # 뒤 표부터 돌므로 앞에 끼운다(표 순서, 칸 순서 그대로)
        if voted is not rows:
            separator = lines[start + 1]
            lines[start:end] = [_row_line(voted[0]), separator, *(_row_line(row) for row in voted[1:])]
    return "\n".join(lines), doubts
