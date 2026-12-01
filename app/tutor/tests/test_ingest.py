"""A1 문항 읽기. OCR은 바꿔 끼운다(실제 tesseract 확인은 TS 문서에 기록)."""

import io
import unittest
from unittest.mock import patch

from . import fakes
from ..ingest import IngestError, extract, extract_with_note
from ..ingest import ocr as ocr_tool
from ..ingest.ocr import ocr_ok, run_ocr
from ..ingest.text import join_text
from ..llm import FakeLlm, LlmNotConfigured, LlmTimeout, use_llm

GOOD_OCR = "## 입력 첫 줄에 두 정수 a와 b가 공백으로 주어진다"
SECOND_OCR = "## 출력 두 정수 a와 b의 합을 한 줄에 출력한다"  # 앞 장과 겹치지 않는 둘째 장(겹치면 merge가 뺀다)


def text_pdf(words: str) -> bytes:
    stream = f"BT /F1 12 Tf 72 720 Td ({words}) Tj ET".encode()
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        b"<< /Length %d >>\nstream\n" % len(stream) + stream + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    out, offsets = b"%PDF-1.4\n", []
    for number, body in enumerate(objects, 1):
        offsets.append(len(out))
        out += b"%d 0 obj\n" % number + body + b"\nendobj\n"
    xref = len(out)
    out += b"xref\n0 %d\n0000000000 65535 f \n" % (len(objects) + 1) + b"".join(b"%010d 00000 n \n" % o for o in offsets)
    return out + b"trailer\n<< /Size %d /Root 1 0 R >>\nstartxref\n%d\n%%%%EOF\n" % (len(objects) + 1, xref)


def blank_pdf() -> bytes:
    from pypdf import PdfWriter

    writer = PdfWriter()
    writer.add_blank_page(612, 792)
    out = io.BytesIO()
    writer.write(out)
    return out.getvalue()


def run(text, files, scripts=None, ocr_texts=None):
    fake = FakeLlm(scripts or {})
    with use_llm(fake), patch.object(ocr_tool, "run_ocr", side_effect=list(ocr_texts or [])):
        return extract(text, files), fake


def run_note(text, files, scripts, ocr_texts=()):
    """(본문, tesseract로 읽은 장이 있는가, 가짜 모델, tesseract를 부른 장들)."""
    fake = FakeLlm(scripts)
    with use_llm(fake), patch.object(ocr_tool, "run_ocr", side_effect=list(ocr_texts)) as ocr:
        body, used = extract_with_note(text, files)
    return body, used, fake, [call.args[0] for call in ocr.call_args_list]


class TextTest(unittest.TestCase):
    def test_split_capture_overlap_is_kept_once(self):
        from ..ingest.text import drop_overlap

        top = "## 제한사항\n- n은 1 이상입니다.\n\n| 입력 | 결과 |\n|---|---|\n| [1, 2] | 3 |"
        bottom = "| 입력 | 결과 |\n| --- | --- |\n|  [1, 2] | 3 |\n| [4] | 4 |"
        self.assertEqual(drop_overlap(top, bottom), (top, "| [4] | 4 |"))  # 겹친 표 머리와 첫 줄은 한 번만
        self.assertEqual(drop_overlap("## 문제\n첫 문단", "## 입출력 예\n둘째"), ("## 문제\n첫 문단", "## 입출력 예\n둘째"))
        cut = "앞 문단\n상자는 1초에 하나씩 벨트에 오릅"  # 앞 장이 줄 가운데서 잘렸다
        self.assertEqual(drop_overlap(cut, "상자는 1초에 하나씩 벨트에 오릅니다.\n뒤 문단"), ("앞 문단", "상자는 1초에 하나씩 벨트에 오릅니다.\n뒤 문단"))
        # 글자 읽기가 겹친 줄을 장마다 조금 다르게 읽었다. 거의 같으면 같은 줄이다
        page1 = "앞 문단\n벨트에 오른 상자는 정확히 travel초 뒤에 내립니다.\n매초 먼저 그 시각에 내릴 상자가 내립니다."
        page2 = "벨트에 오른 상자는 정확히 trave1초 뒤에 내립니다.\n매초 먼저 그 시각에 내릴 상자가 내립니다,\n새 문단"
        self.assertEqual(drop_overlap(page1, page2), (page1, "새 문단"))
        self.assertEqual(drop_overlap("앞\n1 2 3", "1 2 4\n뒤"), ("앞\n1 2 3", "1 2 4\n뒤"))  # 우연히 비슷한 짧은 줄은 겹침이 아니다
        a, b = "앞\n2번 앱(카카오 뮤직)을 오른쪽으로 한 칸 움직이면 아래와 같이 됩니다.\n[[FIGURE 2.2]]", "3번 앱(카카오 페이)을 오른쪽으로 한 칸 움직이면 아래와 같이 됩니다.\n[[FIGURE 3.1]]\n뒤"
        self.assertEqual(drop_overlap(a, b), (a, b))  # 수만 다른 비슷한 줄과 그 뒤 그림은 겹침이 아니다
        self.assertEqual(drop_overlap("앞\n[[FIGURE 0.1]]", "[[FIGURE 1.1]]\n뒤"), ("앞\n[[FIGURE 0.1]]", "[[FIGURE 1.1]]\n뒤"))  # 장 끝과 장 처음의 다른 그림
        self.assertEqual(run(None, [("a.png", b"1"), ("b.png", b"2")], {"ingest.transcribe": [{"readable": True, "text": top}, {"readable": True, "text": bottom}]})[0], top + "\n\n| [4] | 4 |")

    def test_pdf_control_characters_become_spaces(self):
        from ..ingest.text import tidy

        self.assertEqual(tidy("출석부의\u0001단골  이름\n    들여쓰기\t탭"), "출석부의 단골 이름\n    들여쓰기\t탭")

    def test_join_order_and_encodings(self):
        docs = [("a.md", "﻿## 입력\n두 수".encode("utf-8")), ("b.txt", "## 출력\n합".encode("cp949")), ("c.txt", b"  ")]
        self.assertEqual(join_text(" 문제 ", docs), "문제\n\n## 입력\n두 수\n\n## 출력\n합")
        with self.assertRaises(IngestError) as caught:
            join_text("", [("bad.txt", b"\xff\xff\xff")])
        self.assertIn("bad.txt", str(caught.exception))

    def test_text_and_pdf_need_no_model(self):
        body, fake = run("문제", [("p.pdf", text_pdf("Sum two numbers")), ("a.md", "## 출력".encode())])
        self.assertEqual(body, "문제\n\nSum two numbers\n\n## 출력")
        self.assertEqual(fake.calls, [])

    def test_rejections(self):
        cases = [
            ([("scan.pdf", blank_pdf())], "scan.pdf에서 글을"),
            ([("broken.pdf", b"not a pdf")], "broken.pdf 파일을"),
            ([("a.docx", b"x")], "a.docx"),
            ([(f"{n}.png", b"x") for n in range(21)], "20장"),
            ([("a.txt", b"  ")], "비었어요"),
        ]
        for files, message in cases:
            with self.subTest(message=message):
                with self.assertRaises(IngestError) as caught:
                    run("", files)
                self.assertIn(message, str(caught.exception))
                self.assertEqual(caught.exception.code, "ingest_failed")


class OcrTest(unittest.TestCase):
    def test_trust_rule_edges(self):
        self.assertFalse(ocr_ok("가" * 19))
        self.assertTrue(ocr_ok("가 " * 20))
        self.assertTrue(ocr_ok("가" * 18 + "□□"))
        self.assertFalse(ocr_ok("가" * 17 + "□□□"))

    def test_missing_tesseract_is_empty(self):
        with patch("subprocess.run", side_effect=FileNotFoundError):
            self.assertEqual(run_ocr(b"img"), "")

    def test_model_reads_images_and_skips_tesseract(self):
        body, used, fake, ocr = run_note("글", [("a.png", b"one"), ("B.PNG", b"two")], {"ingest.transcribe": [{"readable": True, "text": "## 입력\n두 수"}, {"readable": True, "text": "## 출력\n합"}]})
        self.assertEqual((body, used, ocr), ("글\n\n## 입력\n두 수\n\n## 출력\n합", False, []))
        self.assertEqual([call["images"] for call in fake.calls], [[b"one"], [b"two"]])
        self.assertIn("지어내지", fakes.prompt(fake, "ingest.transcribe"))
        self.assertIn('출력: {"readable": true, "text"', fakes.prompt(fake, "ingest.transcribe"))

    def test_no_model_reads_with_tesseract(self):
        body, used, fake, ocr = run_note("", [("a.png", b"one"), ("b.png", b"two")], {"ingest.transcribe": [LlmNotConfigured("없음")] * 2}, [GOOD_OCR, SECOND_OCR])
        self.assertEqual((body, used, ocr), (f"{GOOD_OCR}\n\n{SECOND_OCR}", True, [b"one", b"two"]))
        with self.assertRaises(LlmNotConfigured):  # tesseract도 못 믿으면 연결 안내
            run_note("", [("a.png", b"img")], {"ingest.transcribe": [LlmNotConfigured("없음")]}, [""])

    def test_model_failure_falls_back_to_tesseract_then_fails_with_the_page(self):
        """AI가 있는데 한 장이 tesseract로 읽혀 글이 깨졌고 안내는 'AI를 연결하면…'이었다. 실패한 장은 한 번 더 읽고, 두 번 실패해야 tesseract(표시 ai_failed)."""
        for reply in (LlmTimeout("늦음"), {"readable": True, "text": "  "}, {"readable": True, "text": "[2번째 장이 보이지 않습니다. 제공된 이미지는 1장뿐입니다.]"},
                      {"readable": True, "text": "이미지가 없습니다."},
                      {"readable": False, "text": "죄송하지만 첨부된 그림을 확인할 수 없어요. 문제 글을 직접 붙여 주시겠어요?"},  # 읽지 못했다는 답은 글이 무엇이든 문제 글로 쓰지 않는다
                      {"text": "죄송하지만 첨부된 그림을 확인할 수 없어요. 문제 글을 직접 붙여 주시겠어요?"}):  # readable이 빠진 답은 읽었다고 짐작하지 않는다(형식 실패)
            body, used, fake, ocr = run_note("", [("a.png", b"one"), ("b.png", b"two")], {"ingest.transcribe": [{"readable": True, "text": "첫 장"}, reply, {"readable": True, "text": "둘째 장"}]})
            self.assertEqual((body, used, ocr, len(fake.calls)), ("첫 장\n\n둘째 장", False, [], 3))  # 둘째 읽기에서 읽었다
            body, used, _, ocr = run_note("", [("a.png", b"one"), ("b.png", b"two")], {"ingest.transcribe": [{"readable": True, "text": "첫 장"}, reply, reply]}, [GOOD_OCR])
            self.assertEqual((body, used, ocr), (f"첫 장\n\n{GOOD_OCR}", "ai_failed", [b"two"]))
            with self.assertRaises(IngestError) as caught:
                run_note("", [("a.png", b"one"), ("b.png", b"two")], {"ingest.transcribe": [{"readable": True, "text": "첫 장"}, reply, reply]}, [""])
            self.assertIn("2번째", str(caught.exception))


class OutlineTest(unittest.TestCase):
    """구획 나누기: 모델은 줄 구간만 짚고, 검사와 읽기는 모델 없이 한다. 읽기 파서는 부르는 쪽이 준다(여기서는 받은 조각을 남기는 가짜)."""

    LINES = ["메뉴", "합 구하기", "배열 numbers의 합을 반환한다.", "예를 들어 numbers가 [1, 2]이면 3을 반환한다.", "numbers | result", "[4] | 4", "댓글"]

    def setUp(self):
        import json
        from types import SimpleNamespace

        self.seen = []
        self.read = SimpleNamespace(table=lambda part: self.seen.append(("table", part)) or {"names": [], "cases": [], "skipped": 0},
                                    samples=lambda part: self.seen.append(("samples", part)) or {"names": [], "cases": [], "skipped": 0}, value=json.loads)

    def ask(self, *replies):
        from ..ingest import outline

        fake = FakeLlm({"ingest.outline": list(replies)})
        with use_llm(fake):
            return outline.ask(self.LINES, self.read), [call["params"]["model"] for call in fake.calls]

    def test_spans_cases_and_noise_are_checked_without_model(self):
        said = [{"line": 4, "args": ["[1, 2]"], "expected": "3"}, {"line": 4, "args": ["[9]"], "expected": "3"}, {"line": 4, "args": ["[1,"], "expected": "3"}]
        got, models = self.ask({"problem": True, "title": 2, "body": [[3, 4]], "table": [5, 6], "samples": [{"in": None, "out": [7, 7]}], "cases": said,
                                "noise": [[1, 1]], "mode": "function", "names": ["numbers"], "many": False})
        self.assertEqual(models, ["claude/claude-haiku-5-5"])
        self.assertEqual((got["title"], got["noise"]), (2, [[1, 1]]))
        self.assertEqual(got["function"], {"names": ["numbers"], "cases": [{"input": "[[1, 2]]", "expected": "3"}], "skipped": 0})  # 줄에 없는 값·못 읽는 값은 버린다
        self.assertEqual(self.seen, [("table", "numbers | result\n[4] | 4"), ("samples", "예제 출력 1\n댓글")])  # 표·예제 구간은 규칙 파서가 읽는다
        line4 = {"problem": True, "mode": "function", "cases": [{"line": 4, "args": ["[1, 2]"], "expected": "3"}]}
        for names in (["made_up_arg"], ["numbers", "made_up_arg"], ["numbers", 3], ["<img src=x onerror=alert(1)>"], ["__import__('os')"], ["number"], "numbers"):
            self.assertEqual(self.ask({**line4, "names": names})[0]["function"]["names"], [], names)  # 글에 낱말로 없거나 식별자가 아닌 이름이 하나라도 있으면 비운다

    def test_bad_reply_tries_middle_once_then_rules_only(self):
        for bad in ({"problem": True, "body": [[0, 2]], "mode": "function"}, {"problem": True, "body": [[2, 4]], "noise": [[4, 5]], "mode": "function"},
                    {"problem": True, "body": [[2, 9]], "mode": "function"}, {"problem": True, "mode": "both"}, {"problem": True, "title": 1, "noise": [[1, 1]], "mode": "function"},
                    {"problem": True, "samples": [{"in": [2, 3]}], "mode": "program"}, {"mode": "function"},
                    {"problem": True, "noise": [[1, 5]], "mode": "program"}):  # 잡음이 60%를 넘으면 답을 버린다
            self.assertEqual(self.ask(bad, bad), (None, ["claude/claude-haiku-5-5", "claude/claude-sonnet-5-5"]), bad)
        got, models = self.ask(LlmTimeout("늦음"), {"problem": False, "mode": "function"})
        self.assertEqual((got["problem"], models), (False, ["claude/claude-haiku-5-5", "claude/claude-sonnet-5-5"]))
        self.assertEqual(self.ask(LlmNotConfigured("없음")), (None, ["claude/claude-haiku-5-5"]))

    def test_normalize_keeps_superscripts(self):
        from ..ingest.outline import normalize

        self.assertEqual(normalize("１ ≤ N ≤ 10⁵\r\na b​\rc　d −3"), "1 ≤ N ≤ 10⁵\na b\nc d -3")


TABLE_PAGE = "## 입출력 예\n\n| board | result |\n| --- | --- |\n| [[4, 4, 4, 0, 2, 2, 0, 0]] | 3 |\n| [[1, 1]] | 1 |"


def table_reply(*rows):
    return {"tables": [{"rows": [{"cells": list(row)} for row in rows]}]}


class TableVoteTest(unittest.TestCase):
    """표가 있는 장은 표만 두 번 더 읽어(ingest.tables) 처음 읽은 표와 칸마다 다수결로 정한다."""

    def test_parse_tables_skips_separator_and_lone_header(self):
        from ..ingest.tables import md_tables

        found = md_tables("글\n| a | b |\n|:---|---:|\n| 1 | 2 |\n\n| 머리만 |\n\n|x|y|\n|-|:-:|\n|3|4|")
        self.assertEqual([(start, end, rows) for start, end, rows in found], [(1, 4, [["a", "b"], ["1", "2"]]), (7, 10, [["x", "y"], ["3", "4"]])])
        self.assertEqual(md_tables("## 제한사항\n|x| ≤ 1,000\n|y| ≤ 1,000\n| 머리 |\n|---|"), [])  # 구분 줄이 둘째 줄이 아니면 표가 아니다

    def test_majority_fixes_a_misread_cell_and_keeps_the_first_form(self):
        from ..ingest.tables import vote

        base = [["board", "result"], ["[4, 4, 4, 0, 0, 2, 2, 0]", "3"]]
        right = [["board", "result"], ["[4,4,4,0,2,2,0,0]", "3"]]
        self.assertEqual(vote(base, [right, right]), ([["board", "result"], ["[4,4,4,0,2,2,0,0]", "3"]], []))
        self.assertEqual(vote(right, [base, right])[0][1][0], "[4,4,4,0,2,2,0,0]")  # 띄어쓰기만 다른 값은 같은 값이다(이긴 값은 처음 읽은 꼴)

    def test_three_different_values_are_doubts(self):
        from ..ingest.tables import vote

        rows, doubts = vote([["a"], ["1"]], [[["a"], ["2"]], [["a"], ["3"]]])
        self.assertEqual((rows, doubts), ([["a"], ["1"]], [(1, 0, ["1", "2", "3"])]))

    def test_shape_mismatch_uses_the_agreeing_reads(self):
        from ..ingest.tables import vote

        half = [["a", "b", "result"], ["5", "10"]]  # 처음 읽기는 한 줄의 칸을 빠뜨렸다
        full = [["a", "b", "result"], ["5", "5", "10"]]
        self.assertEqual(vote(half, [full, full]), (full, []))
        self.assertEqual(vote(half, [full])[0], half)  # 모양이 같은 것이 둘이 안 되면 처음 표를 그대로
        self.assertEqual(vote(half, [full])[1], [(-1, -1, ["표 모양이 읽을 때마다 달라요"])])
        self.assertEqual(vote(half, []), (half, []))  # 다시 읽기를 못 했으면 알릴 것도 없다

    def test_page_with_table_is_reread_and_fixed(self):
        read = {"readable": True, "text": TABLE_PAGE.replace("[[4, 4, 4, 0, 2, 2, 0, 0]]", "[[4, 4, 4, 0, 0, 2, 2, 0]]")}
        good = table_reply(("board", "result"), ("[[4, 4, 4, 0, 2, 2, 0, 0]]", "3"), ("[[1, 1]]", "1"))
        body, fake = run(None, [("a.png", b"1")], {"ingest.transcribe": [read], "ingest.tables": [good, good]})
        self.assertIn("| [[4, 4, 4, 0, 2, 2, 0, 0]] | 3 |", body)
        self.assertEqual([c["task"] for c in fake.calls], ["ingest.transcribe", "ingest.tables", "ingest.tables"])
        self.assertIn("원소 개수", fakes.prompt(fake, "ingest.tables"))
        self.assertEqual(fake.calls[1]["images"], [b"1"])  # 그 장 이미지 하나만

    def test_each_table_is_voted_with_the_same_table(self):
        from ..ingest.tables import vote_tables

        text = "| a | b |\n|:--|--:|\n| 1 | 2 |\n글 사이\n| x | result |\n| --- | --- |\n| [1, 1, 0] | 2 |"
        first = {"tables": table_reply(("a", "b"), ("1", "2"))["tables"] + table_reply(("x", "result"), ("[1, 0, 1]", "2"))["tables"]}
        second = {"tables": table_reply(("a", "b"), ("7", "2"))["tables"] + table_reply(("x", "result"), ("[1, 1, 1]", "2"))["tables"]}
        with use_llm(FakeLlm({"ingest.tables": [first, second]})):
            out, doubts = vote_tables(3, b"1", text)
        self.assertEqual(out, text)  # 표 1은 1이 둘(구분 줄 |:--|도 그대로), 표 2는 셋 다 달라 처음 값
        self.assertEqual([(d["where"], d["page"]) for d in doubts], [("3번째 장 표 2", 2)])
        self.assertIn("[1, 1, 0] / ", doubts[0]["note"])

    def test_reread_with_other_tables_does_not_replace_the_example(self):
        from ..ingest.tables import vote_tables

        other = table_reply(("cmd", "desc"), ("push", "넣기"))["tables"]
        reply = {"tables": other + table_reply(("board", "result"), ("[[9]]", "9"), ("[[8]]", "8"))["tables"]}  # 처음 글에 없는 표까지 읽었다
        with use_llm(FakeLlm({"ingest.tables": [reply, reply]})):
            out, doubts = vote_tables(1, b"1", TABLE_PAGE)
        self.assertEqual(out, TABLE_PAGE)
        self.assertEqual([d["note"] for d in doubts], ["다시 읽을 때마다 표 수나 머리 줄이 달라요"])
        renamed = table_reply(("n", "result"), ("[[9]]", "9"), ("[[8]]", "8"))  # 머리 줄이 다른 표와도 견주지 않는다
        with use_llm(FakeLlm({"ingest.tables": [renamed, renamed]})):
            self.assertEqual(vote_tables(1, b"1", TABLE_PAGE)[0], TABLE_PAGE)

    def test_page_without_table_is_not_reread(self):
        body, fake = run(None, [("a.png", b"1")], {"ingest.transcribe": [{"readable": True, "text": "## 입력\n두 수"}]})
        self.assertEqual((body, [c["task"] for c in fake.calls]), ("## 입력\n두 수", ["ingest.transcribe"]))

    def test_failed_rereads_keep_the_first_table(self):
        body, fake = run(None, [("a.png", b"1")], {"ingest.transcribe": [{"readable": True, "text": TABLE_PAGE}], "ingest.tables": [LlmTimeout("늦음")] * 2})
        self.assertEqual(body, TABLE_PAGE)

    def test_doubts_carry_the_page_and_reread_replaces_them(self):
        from ..ingest.graph import read_pages, reread

        other = lambda cell: table_reply(("board", "result"), (cell, "3"), ("[[1, 1]]", "1"))  # noqa: E731
        scripts = {"ingest.transcribe": [{"readable": True, "text": "첫 장"}, {"readable": True, "text": TABLE_PAGE}, {"readable": True, "text": TABLE_PAGE}],
                   "ingest.tables": [other("[[9]]"), other("[[8]]"), table_reply(("board", "result"), ("[[4, 4, 4, 0, 2, 2, 0, 0]]", "3"), ("[[1, 1]]", "1"))] * 1 + [table_reply(("board", "result"), ("[[4, 4, 4, 0, 2, 2, 0, 0]]", "3"), ("[[1, 1]]", "1"))]}
        with use_llm(FakeLlm(scripts)), patch.object(ocr_tool, "run_ocr", side_effect=[]):
            done = read_pages(None, [("a.png", b"1"), ("b.png", b"2")])
            [doubt] = done["table_doubts"]  # 두 번은 함께 불러 어느 쪽이 [[9]]인지는 정해지지 않는다
            self.assertEqual((doubt["where"], doubt["page"]), ("2번째 장 표", 1))
            self.assertTrue(doubt["note"].startswith("1번째 줄 1번째 칸을 읽을 때마다 다르게 읽었어요: [[4, 4, 4, 0, 2, 2, 0, 0]] / "), doubt)
            self.assertEqual(set(doubt["note"].split(": ", 1)[1].split(" / ")), {"[[4, 4, 4, 0, 2, 2, 0, 0]]", "[[9]]", "[[8]]"})
            reread(done, 1)
        self.assertEqual(done["table_doubts"], [])  # 다시 읽은 장은 새 결과로 바꾼다

    def test_reread_keeps_other_pages_doubts(self):
        from ..ingest.graph import read_pages, reread

        bad = lambda cell: table_reply(("board", "result"), (cell, "3"), ("[[1, 1]]", "1"))  # noqa: E731
        good = table_reply(("board", "result"), ("[[4, 4, 4, 0, 2, 2, 0, 0]]", "3"), ("[[1, 1]]", "1"))
        scripts = {"ingest.transcribe": [{"readable": True, "text": TABLE_PAGE}] * 3, "ingest.tables": [bad("[[9]]"), bad("[[8]]"), bad("[[7]]"), bad("[[6]]"), good, good]}
        with use_llm(FakeLlm(scripts)), patch.object(ocr_tool, "run_ocr", side_effect=[]):
            done = read_pages(None, [("a.png", b"1"), ("b.png", b"2")])
            self.assertEqual([d["page"] for d in done["table_doubts"]], [0, 1])
            reread(done, 1)
        self.assertEqual([d["page"] for d in done["table_doubts"]], [0])


def box(x0, y0, x1, y1):
    return {"x0": x0, "y0": y0, "x1": x1, "y1": y1}


class FigureTest(unittest.TestCase):
    """그림: 장을 읽을 때 [[FIGURE]] 줄과 자리를 받아 장마다 고유한 표시로 두고, 이은 뒤 ![그림 n](fig:n)로 번호를 매긴다."""

    def test_mark_page_keeps_order_drops_bad_boxes_and_appends_missing_lines(self):
        from ..ingest.figures import mark_page

        text, kept = mark_page(2, "가\n[[FIGURE]]\n나\n [[FIGURE]] \n다", [[1, 2, 30, 40], None, [5, 5, 50, 50]])
        self.assertEqual(text, "가\n[[FIGURE 2.1]]\n나\n다\n\n[[FIGURE 2.3]]")  # 자리가 없는 둘째 줄은 지우고, 줄이 없는 셋째 자리는 장 끝에
        self.assertEqual(kept, [{"page": 2, "k": 1, "box": [1, 2, 30, 40]}, {"page": 2, "k": 3, "box": [5, 5, 50, 50]}])
        self.assertEqual(mark_page(0, "[[FIGURE]]", []), ("", []))  # 자리 없는 표시는 남기지 않는다
        text, kept = mark_page(1, "앞 글 [[FIGURE]] 뒤 글\n[[FIGURE]]", [[1, 1, 50, 50], [2, 2, 60, 60]])  # 다른 글과 한 줄에 적힌 표시는 제 줄로
        self.assertEqual((text, [f["k"] for f in kept]), ("앞 글\n[[FIGURE 1.1]]\n뒤 글\n[[FIGURE 1.2]]", [1, 2]))

    def test_broken_figure_answers_keep_the_text(self):
        from ..ingest.graph import read_pages

        for figures in (None, 3, "없음", [[0, 0, 1e400, 50]], [{"x0": float("nan"), "y0": 0, "x1": 9, "y1": 9}]):
            reply = {"readable": True, "text": "두 수를 더한다\n[[FIGURE]]\n끝", "figures": figures}
            with use_llm(FakeLlm({"ingest.transcribe": [reply]})), patch.object(ocr_tool, "run_ocr", side_effect=[]):
                done = read_pages(None, [("a.png", b"1")])
            self.assertEqual((done["body"], done["figures"]), ("두 수를 더한다\n끝", []), figures)

    def test_figure_box_reads_loose_shapes(self):
        from ..ingest.transcribe import figure_box

        self.assertEqual([figure_box(box) for box in ({"x0": 10.6, "y0": "20", "x1": 500, "y1": 1200.0}, [0, 0, 300, 300], (5, 5, 9, 9), {"x0": 1},
                                                      ["a", 0, 1, 2], [1, 2, 3], None, "10,10,90,90")],
                         [[11, 20, 500, 1000], [0, 0, 300, 300], None, None, None, None, None, None])

    def test_number_renumbers_in_body_order_and_drops_unknown_marks(self):
        from ..ingest.figures import number

        body, figures = number("[[FIGURE 1.1]]\n글\n[[FIGURE 0.2]]\n[[FIGURE 3.1]]", [{"page": 0, "k": 2, "box": [0, 0, 9, 9]}, {"page": 1, "k": 1, "box": [1, 1, 8, 8]}])
        self.assertEqual(body, "![그림 1](fig:1)\n글\n![그림 2](fig:2)\n")
        again, more = number("![그림 3](fig:3)\n저장된 글\n[[FIGURE 0.1]]", [{"page": 0, "k": 1, "box": [0, 0, 9, 9]}])  # 이미 있는 그림 줄 다음 번호부터
        self.assertEqual((again, [f["n"] for f in more]), ("![그림 3](fig:3)\n저장된 글\n![그림 4](fig:4)", [4]))
        self.assertEqual(figures, [{"n": 1, "page": 1, "box": [1, 1, 8, 8]}, {"n": 2, "page": 0, "box": [0, 0, 9, 9]}])

    def test_transcribe_clamps_boxes_and_tiny_boxes_keep_their_place(self):
        reply = {"readable": True, "text": "앞\n[[FIGURE]]\n가운데\n[[FIGURE]]\n뒤", "figures": [box(-5, 3, 2000, 400), box(10, 10, 15, 15)]}
        fake = FakeLlm({"ingest.transcribe": [reply]})
        with use_llm(fake), patch.object(ocr_tool, "run_ocr", side_effect=[]):
            from ..ingest.graph import read_pages

            done = read_pages(None, [("a.png", b"1")])
        self.assertEqual(done["body"], "앞\n![그림 1](fig:1)\n가운데\n뒤")  # 1%보다 작은 둘째 자리는 그 줄만 빠진다
        self.assertEqual(done["figures"], [{"n": 1, "page": 0, "box": [0, 3, 1000, 400]}])
        self.assertIn("[[FIGURE]]", fakes.prompt(fake, "ingest.transcribe"))

    def test_figure_in_the_overlap_of_two_captures_is_kept_once(self):
        first = {"readable": True, "text": "맨 앞 문장입니다\n아래 그림과 같습니다\n[[FIGURE]]\n그림 아래 글입니다", "figures": [box(0, 600, 500, 1000)]}
        second = {"readable": True, "text": "아래 그림과 같습니다\n[[FIGURE]]\n그림 아래 글입니다\n새 글입니다\n[[FIGURE]]", "figures": [box(0, 0, 500, 300), box(0, 500, 400, 900)]}
        with use_llm(FakeLlm({"ingest.transcribe": [first, second]})), patch.object(ocr_tool, "run_ocr", side_effect=[]):
            from ..ingest.graph import read_pages

            done = read_pages(None, [("a.png", b"1"), ("b.png", b"2")])
        self.assertEqual(done["body"], "맨 앞 문장입니다\n아래 그림과 같습니다\n![그림 1](fig:1)\n그림 아래 글입니다\n\n새 글입니다\n![그림 2](fig:2)")
        self.assertEqual([(f["n"], f["page"]) for f in done["figures"]], [(1, 0), (2, 1)])

    def test_reread_replaces_that_page_figures_and_renumbers(self):
        from ..ingest.graph import read_pages, reread

        replies = [{"readable": True, "text": "첫 장\n[[FIGURE]]", "figures": [box(0, 0, 100, 100)]},
                   {"readable": True, "text": "둘째 장\n[[FIGURE]]", "figures": [box(0, 0, 200, 200)]},
                   {"readable": True, "text": "[[FIGURE]]\n첫 장 다시\n[[FIGURE]]", "figures": [box(0, 0, 300, 300), box(0, 400, 300, 700)]}]
        with use_llm(FakeLlm({"ingest.transcribe": replies})), patch.object(ocr_tool, "run_ocr", side_effect=[]):
            done = read_pages(None, [("a.png", b"1"), ("b.png", b"2")])
            reread(done, 0)
        self.assertEqual(done["body"], "![그림 1](fig:1)\n첫 장 다시\n![그림 2](fig:2)\n\n둘째 장\n![그림 3](fig:3)")
        self.assertEqual([(f["n"], f["page"], f["box"][2]) for f in done["figures"]], [(1, 0, 300), (2, 0, 300), (3, 1, 200)])

    def test_ocr_check_ignores_figure_marks(self):
        from ..ingest.check import ocr_doubts

        with patch.object(ocr_tool, "ocr_ok", return_value=True):
            done = {"pages": [b"1"], "parts": ["값은 7이다\n[[FIGURE 0.3]]"], "ocr_text": {0: "값은 7이다 5"}}
            self.assertEqual(ocr_doubts(done), [])  # 표시의 0·3을 AI만 읽은 수로 보지 않는다
