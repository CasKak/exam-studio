"""
Build, audit, deduplicate, and merge the new Software Engineering question bank from
`docs/12.27/软件工程整合/软件工程整合/` into `seed/software_engineering.json`.

- Preserves the existing 267 built-in questions (150 class_quiz + 117 final_bank) 100% untouched.
- Applies verified textbook corrections (Zhang Haifan 6th Edition & standard SE theory).
- Removes exact and semantic duplicates against both existing 267 questions and across new sources.
- Maps all new items into the 16-chapter textbook TOC used by ExamStudio v1.0.1+.
- Generates structured scoringPoints for all subjective items and clean explanations for every item.
"""
from __future__ import annotations

import hashlib
import html
import json
import os
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Any

import pymupdf
from docx import Document

ROOT = Path(__file__).resolve().parents[1]
SOURCE_DIR = ROOT / "docs" / "12.27" / "软件工程整合" / "软件工程整合"
SEED_PATH = ROOT / "seed" / "software_engineering.json"

# Import verified helpers from extract_seed_data.py
sys.path.insert(0, str(ROOT / "scripts"))
from extract_seed_data import build_scoring_points, compute_content_hash  # noqa: E402

VALID_CHAPTERS = [
    "第 1 章 从程序到软件",
    "第 2 章 软件工程概述",
    "第 3 章 软件过程模型和开发方法",
    "第 4 章 软件需求工程基础",
    "第 5 章 获取软件需求",
    "第 6 章 分析软件需求",
    "第 7 章 软件设计基础",
    "第 8 章 软件体系结构设计",
    "第 9 章 用户界面设计",
    "第 10 章 软件详细设计",
    "第 11 章 软件实现基础",
    "第 12 章 编写代码",
    "第 13 章 软件测试",
    "第 14 章 软件部署",
    "第 15 章 软件维护和演化",
    "第 16 章 软件项目管理",
]


def clean_ws(s: str) -> str:
    s = s.replace("\u3000", " ").replace("\xa0", " ")
    s = re.sub(r"[ \t]+", " ", s)
    return s.strip()


def normalize_options_inline(text: str) -> tuple[str, list[dict[str, str]]]:
    text = text.replace("\r", "\n")
    patched = re.sub(r"(?<![A-Za-z])([A-G])([、\.．\)）])", r" \1\2", text)
    pat = re.compile(r"(?:^|[\s。；,;：:（）()？?°])([A-G])[\.．、，,）\)\s]\s*")
    matches = list(pat.finditer(patched))
    seq = []
    expected_ord = ord("A")
    for m in matches:
        ch = m.group(1)
        if ord(ch) == expected_ord:
            seq.append(m)
            expected_ord += 1
        elif ch == "A" and not seq:
            seq.append(m)
            expected_ord = ord("B")
    if len(seq) < 3:
        pat2 = re.compile(r"(?<![A-Za-z])([A-G])(?=[、\.．\u4e00-\u9fff])")
        seq = []
        expected_ord = ord("A")
        for m in pat2.finditer(patched):
            ch = m.group(1)
            if ord(ch) == expected_ord:
                seq.append(m)
                expected_ord += 1
            elif ch == "A" and not seq:
                seq.append(m)
                expected_ord = ord("B")
    if len(seq) < 2:
        return clean_ws(text), []

    stem = clean_ws(patched[: seq[0].start(1)])
    opts = []
    for i, m in enumerate(seq):
        key = m.group(1)
        val_start = m.end(1)
        while val_start < len(patched) and patched[val_start] in ".．、，,)）:： ":
            val_start += 1
        val_end = seq[i + 1].start(1) if i + 1 < len(seq) else len(patched)
        val = clean_ws(patched[val_start:val_end]).rstrip("、，,。；;")
        val = re.sub(rf"^{key}[、\.．]\s*", "", val)
        opts.append({"key": key, "text": val})
    return stem, opts


# ============================================================
# PARSERS FOR ALL 8 NEW SOURCES
# ============================================================
def parse_mock1() -> list[dict[str, Any]]:
    doc = Document(SOURCE_DIR / "软件工程-模拟题.docx")
    raw_lines = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
    full = "\n".join(raw_lines)
    full = re.sub(r"\[\s*\n\s*答案\]", "[答案]", full)
    full = re.sub(r"\n答案\]:", "\n[答案]:", full)
    lines = full.splitlines()

    blocks = []
    cur_block = []
    section = "single_choice"
    i = 0
    while i < len(lines):
        ln = lines[i]
        if ln == "《软件工程》模拟题" or ln in ("一.", "单选题"):
            i += 1
            continue
        if ln == "判断题":
            section = "true_false"
            i += 1
            continue
        if ln == "问答题":
            section = "short_answer"
            i += 1
            continue
        if ln in ("二.", "三."):
            lookahead = " ".join(lines[i : i + 5])
            if "判断题" in lookahead:
                section = "true_false"
                i += 1
                continue
            if "问答题" in lookahead:
                section = "short_answer"
                i += 1
                continue

        if ln.startswith("[答案]:"):
            ans_text = ln[len("[答案]:"):].strip()
            if section == "short_answer":
                j = i + 1
                while j < len(lines):
                    nxt = lines[j]
                    if re.match(r"^\d+\s*$", nxt) and j + 1 < len(lines) and lines[j + 1].startswith("."):
                        break
                    if re.match(r"^\d+\.\S", nxt) and not re.match(r"^\(\d+\)", nxt):
                        break
                    ans_text += "\n" + nxt
                    j += 1
                blocks.append((section, list(cur_block), ans_text.strip()))
                cur_block = []
                i = j
                continue
            else:
                blocks.append((section, list(cur_block), ans_text.strip()))
                cur_block = []
                i += 1
                continue
        else:
            cur_block.append(ln)
            i += 1

    items: list[dict[str, Any]] = []
    q_idx = {"single_choice": 0, "true_false": 0, "short_answer": 0}
    for sec, blines, ans in blocks:
        cleaned_lines = [
            bl for bl in blines
            if bl not in ("二.", "三.", "判断题", "问答题", "单选题", "[")
            and not re.fullmatch(r"\d{1,2}", bl)
        ]
        if not cleaned_lines:
            continue
        q_idx[sec] += 1
        num = q_idx[sec]
        if sec == "single_choice":
            stem_parts, opt_lines = [], []
            in_opts = False
            for cl in cleaned_lines:
                if re.match(r"^[A-D]\.", cl):
                    in_opts = True
                    opt_lines.append(cl)
                elif in_opts:
                    opt_lines[-1] += cl
                else:
                    stem_parts.append(cl)
            stem = re.sub(r"^\d*[\.．、]\s*", "", clean_ws("".join(stem_parts)))
            stem = stem.replace("()", "（ ）").replace("（)", "（ ）").replace("(）", "（ ）")
            options = []
            for ol in opt_lines:
                m = re.match(r"^([A-D])\.\s*(.+)$", ol)
                if m:
                    options.append({"key": m.group(1), "text": m.group(2).strip().rstrip("?")})
            items.append({
                "source": "软件工程-模拟题",
                "sourceNo": f"M1-SC-{num:02d}",
                "type": "single_choice",
                "stem": stem,
                "options": options,
                "answer": ans.strip().upper()[:1],
            })
        elif sec == "true_false":
            stem = re.sub(r"^\d*[\.．、]\s*", "", clean_ws("".join(cleaned_lines)))
            ans_val = "A" if ans.strip().upper().startswith(("T", "√", "对", "正")) else "B"
            items.append({
                "source": "软件工程-模拟题",
                "sourceNo": f"M1-TF-{num:02d}",
                "type": "true_false",
                "stem": stem,
                "options": [{"key": "A", "text": "对"}, {"key": "B", "text": "错"}],
                "answer": ans_val,
            })
        else:
            stem = re.sub(r"^\d*[\.．、]\s*", "", clean_ws("".join(cleaned_lines)))
            ans_clean = re.sub(r"\n?\s*(?:问答题|\d+|\[)\s*\n?", "", ans).strip()
            ans_clean = re.sub(r"\s*\n\s*", "", ans_clean)
            items.append({
                "source": "软件工程-模拟题",
                "sourceNo": f"M1-SA-{num:02d}",
                "type": "short_answer",
                "stem": stem,
                "options": [],
                "answer": ans_clean,
            })
    return items


def parse_html_bank() -> list[dict[str, Any]]:
    raw = (SOURCE_DIR / "软件工程-题库(1)(2).doc").read_bytes()
    txt = ""
    for enc in ("utf-8", "gb18030", "gbk"):
        try:
            txt = raw.decode(enc)
            break
        except Exception:
            pass
    m = re.search(r"<body[^>]*>(.*)</body>", txt, re.S | re.I)
    body = m.group(1) if m else txt
    body = re.sub(r"</p\s*>|<br\s*/?>", "\n", body, flags=re.I)
    body = re.sub(r"<[^>]+>", "", body)
    body = html.unescape(body)
    lines = [re.sub(r"\s+", " ", ln).strip() for ln in body.splitlines() if ln.strip()]

    groups: list[tuple[int, list[str]]] = []
    for ln in lines:
        if ln == "软件工程-题库":
            continue
        qm = re.match(r"^(\d+)[、\.．]\s*(.+)$", ln)
        if qm and int(qm.group(1)) == (groups[-1][0] + 1 if groups else 1):
            groups.append((int(qm.group(1)), [qm.group(2)]))
        elif groups:
            groups[-1][1].append(ln)

    items: list[dict[str, Any]] = []
    for num, glines in groups:
        if 1 <= num <= 7:
            stem_line = glines[0]
            ans_m = re.search(r"[（(]\s*([A-D])\s*[）)]", stem_line)
            ans = ans_m.group(1) if ans_m else ""
            stem = re.sub(r"[（(]\s*[A-D]\s*[）)]", "（ ）", stem_line)
            options = []
            for ol in glines[1:]:
                om = re.match(r"^([A-D])[、\.．]\s*(.+)$", ol)
                if om:
                    options.append({"key": om.group(1), "text": om.group(2).strip()})
            items.append({
                "source": "软件工程-题库",
                "sourceNo": f"HB-{num:02d}",
                "type": "single_choice",
                "stem": stem,
                "options": options,
                "answer": ans,
            })
        elif num == 9:
            items.append({
                "source": "软件工程-题库",
                "sourceNo": "HB-09",
                "type": "fill_blank",
                "stem": "软件工程的出现主要是由于______。",
                "options": [],
                "answer": ["软件危机"],
                "acceptedAliases": [["软件危机"]],
            })
        elif num == 10:
            items.append({
                "source": "软件工程-题库",
                "sourceNo": "HB-10",
                "type": "fill_blank",
                "stem": "结构化分析方法的基本思想是______和______。",
                "options": [],
                "answer": ["分解", "抽象"],
                "acceptedAliases": [["分解", "自顶向下分解", "逐步分解"], ["抽象"]],
            })
        elif num == 11:
            items.append({
                "source": "软件工程-题库",
                "sourceNo": "HB-11",
                "type": "short_answer",
                "stem": "假设会员年龄的输入范围为 12～60，请根据黑盒测试中的等价类划分技术设计有效等价类和无效等价类。",
                "options": [],
                "answer": "有效等价类：12 ≤ 年龄 ≤ 60；\n无效等价类：年龄 < 12 和 年龄 > 60。",
            })
        elif num in (13, 14):
            full = "\n".join(glines)
            stem_part, ans_part = full.split("【答案】", 1)
            items.append({
                "source": "软件工程-题库",
                "sourceNo": f"HB-{num:02d}",
                "type": "comprehensive",
                "subType": "系统分析题",
                "stem": stem_part.strip(),
                "options": [],
                "answer": ans_part.strip(),
            })
        elif 15 <= num <= 22:
            full = "\n".join(glines)
            stem_part, ans_part = full.split("【答案】", 1)
            ans_part = ans_part.strip()
            is_true = ans_part.startswith(("√", "正确", "对"))
            expl = re.sub(r"^[√×X]\s*(?:正确|错误)[。．.]?\s*", "", ans_part).strip()
            items.append({
                "source": "软件工程-题库",
                "sourceNo": f"HB-{num:02d}",
                "type": "true_false",
                "stem": stem_part.strip(),
                "options": [{"key": "A", "text": "对"}, {"key": "B", "text": "错"}],
                "answer": "A" if is_true else "B",
                "explanation": expl,
            })
        elif num >= 23:
            full = "\n".join(glines)
            stem_part, ans_part = full.split("【答案】", 1)
            items.append({
                "source": "软件工程-题库",
                "sourceNo": f"HB-{num:02d}",
                "type": "short_answer",
                "stem": stem_part.strip(),
                "options": [],
                "answer": ans_part.strip(),
            })
    return items


def parse_quiz_summary() -> list[dict[str, Any]]:
    doc = Document(SOURCE_DIR / "软工小测汇总.docx")
    lines = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
    items: list[dict[str, Any]] = []
    cur_sec = ""
    cur_ch = ""
    buf: list[str] = []

    def flush_block(ch: str, sec: str, blines: list[str]):
        if not blines:
            return
        text = " ".join(blines)
        if sec == "single_choice":
            m_ans = re.search(r"正确答案\s*[:：]\s*([A-D])", text)
            if not m_ans:
                return
            ans = m_ans.group(1)
            qbody = re.sub(r"^\d+[、\.．]\s*", "", text[: m_ans.start()].strip())
            qbody = (
                qbody.replace("()°A", "（ ） A、")
                .replace("A程序B、数据逻辑C、产品D、物理产品", "A、程序 B、数据 C、逻辑产品 D、物理产品")
                .replace("C尽早", "C、尽早")
                .replace("D对软件", "D、对软件")
                .replace("A能让", "A、能让")
                .replace("A瀑布", "A、瀑布")
                .replace("A确定", "A、确定")
                .replace("A技术", "A、技术")
                .replace("C给出", "C、给出")
                .replace("A增量", "A、增量")
                .replace("B专家", "B、专家")
                .replace("C喷泉", "C、喷泉")
                .replace("D变换", "D、变换")
                .replace("A软件", "A、软件")
                .replace("B用户", "B、用户")
                .replace("C软件", "C、软件")
                .replace("D软件", "D、软件")
                .replace("A数据结构B数据流C结构化数据系统D对象", "A、数据结构 B、数据流 C、结构化数据系统 D、对象")
                .replace("A给出软件解决方案B给出系统模块结构C定义模块算法D定义需求并建立系统模型", "A、给出软件解决方案 B、给出系统模块结构 C、定义模块算法 D、定义需求并建立系统模型")
            )
            stem, opts = normalize_options_inline(qbody)
            stem = stem.replace("()", "（ ）").rstrip("°")
            items.append({
                "source": "软工小测汇总",
                "sourceNo": f"QS-{len(items)+1:02d}",
                "sourceChapterHint": ch,
                "type": "single_choice",
                "stem": stem,
                "options": opts,
                "answer": ans,
            })
        elif sec == "true_false":
            m_ans = re.search(r"正确答案\s*[:：]\s*(正确|错误|对|错)", text)
            if not m_ans:
                return
            ans = "A" if m_ans.group(1) in ("正确", "对") else "B"
            stem = re.sub(r"^\d+[、\.．]?\s*", "", text[: m_ans.start()].strip())
            if len(stem) < 4:
                return
            items.append({
                "source": "软工小测汇总",
                "sourceNo": f"QS-{len(items)+1:02d}",
                "sourceChapterHint": ch,
                "type": "true_false",
                "stem": stem,
                "options": [{"key": "A", "text": "对"}, {"key": "B", "text": "错"}],
                "answer": ans,
            })
        elif sec == "short_answer":
            m_ans = re.search(r"正确答案\s*[:：]\s*(.+)$", text)
            if not m_ans:
                return
            ans = re.sub(r"解析\s*[:：]?\s*$", "", m_ans.group(1)).strip().rstrip("·")
            stem = re.sub(r"^\d+[、\.．]\s*", "", text[: m_ans.start()].strip())
            if ans in ("正确", "错误") or len(stem) < 5:
                return
            items.append({
                "source": "软工小测汇总",
                "sourceNo": f"QS-{len(items)+1:02d}",
                "sourceChapterHint": ch,
                "type": "short_answer",
                "stem": stem,
                "options": [],
                "answer": ans,
            })

    for ln in lines:
        if re.match(r"^第[一二三四五六七八九十]+章", ln):
            flush_block(cur_ch, cur_sec, buf)
            buf = []
            cur_ch = ln
            continue
        if "单选题" in ln and ln.startswith(("一、", "二、", "三、")):
            flush_block(cur_ch, cur_sec, buf)
            buf = []
            cur_sec = "single_choice"
            continue
        if "判断题" in ln and ln.startswith(("一、", "二、", "三、")):
            flush_block(cur_ch, cur_sec, buf)
            buf = []
            cur_sec = "true_false"
            continue
        if "简答题" in ln and ln.startswith(("一、", "二、", "三、")):
            flush_block(cur_ch, cur_sec, buf)
            buf = []
            cur_sec = "short_answer"
            continue
        buf.append(ln)
        if "正确答案" in ln:
            flush_block(cur_ch, cur_sec, buf)
            buf = []
    flush_block(cur_ch, cur_sec, buf)
    return items


def parse_pdf_quizzes() -> list[dict[str, Any]]:
    doc = pymupdf.open(SOURCE_DIR / "软件工程.pdf")
    full_lines: list[str] = []
    for pno in range(2, 26):
        page_txt = doc[pno - 1].get_text("text")
        plines = [l.strip() for l in page_txt.splitlines() if l.strip()]
        if plines and plines[0] == str(pno):
            plines = plines[1:]
        for l in plines:
            if l == "课后习题":
                break
            full_lines.append(l)
        if "课后习题" in page_txt:
            break

    items: list[dict[str, Any]] = []
    cur_section_title = ""
    cur_qtype = ""

    i = 0
    while i < len(full_lines):
        ln = full_lines[i]
        m_sec = re.match(r"^第[\d\.\-]+\s*节小测", ln)
        if m_sec:
            cur_section_title = ln
            cur_qtype = "multiple_choice" if ln.startswith("第7.1-7.2") else ""
            i += 1
            continue
        if re.match(r"^[一二三四五]?[\.、]?\s*单选题", ln):
            cur_qtype = "single_choice"
            i += 1
            continue
        if re.match(r"^[一二三四五]?[\.、]?\s*多选题", ln):
            cur_qtype = "multiple_choice"
            i += 1
            continue
        if re.match(r"^[一二三四五]?[\.、]?\s*判断题", ln):
            cur_qtype = "true_false"
            i += 1
            continue
        if re.match(r"^[一二三四五]?[\.、]?\s*填空题", ln):
            cur_qtype = "fill_blank"
            i += 1
            continue

        if cur_qtype in ("single_choice", "multiple_choice"):
            if ln.startswith("（还有一些考"):
                i += 1
                continue
            block = [ln]
            j = i + 1
            while j < len(full_lines):
                nxt = full_lines[j]
                if re.match(r"^(第[\d\.\-]+\s*节小测|[一二三四五]?[\.、]?\s*(单选题|多选题|判断题|填空题))", nxt):
                    break
                joined_so_far = "\n".join(block)
                has_opts = bool(re.search(r"A[、\.．]", joined_so_far)) and bool(re.search(r"B[、\.．]", joined_so_far))
                if has_opts and (
                    re.match(r"^\d+[\.．、。 ]+\S", nxt)
                    or re.match(r"^(审查小组最好由下述组成|软件维护过程包括)", nxt)
                ):
                    break
                block.append(nxt)
                j += 1
            text = " ".join(block)
            if cur_qtype == "single_choice":
                ans_m = re.search(r"[（(]\s*([A-E])\s*[）)]", text)
                if ans_m:
                    ans = ans_m.group(1)
                    clean_text = text[: ans_m.start()] + "（ ）" + text[ans_m.end() :]
                    clean_text = re.sub(r"^\d+[\.．、。 ]*", "", clean_text).strip()
                    stem, opts = normalize_options_inline(clean_text)
                    if len(opts) >= 4:
                        items.append({
                            "source": f"软件工程章节小测（{cur_section_title}）",
                            "sourceNo": f"PDF-SC-{len(items)+1:03d}",
                            "sourceSection": cur_section_title,
                            "type": "single_choice",
                            "stem": stem,
                            "options": opts,
                            "answer": ans,
                        })
            else:
                ans_m = re.search(r"[（(]\s*([A-G]{2,7})\s*[）)]", text)
                if not ans_m:
                    ans_m = re.search(r"[:：]\s*([A-G]{2,7})\s+(?=A[、\.．])", text)
                if ans_m:
                    ans_str = ans_m.group(1)
                    if text[ans_m.start()] in "（(":
                        clean_text = text[: ans_m.start()] + "（ ）" + text[ans_m.end() :]
                    else:
                        clean_text = text[: ans_m.start()] + "：（ ） " + text[ans_m.end() :]
                    clean_text = re.sub(r"^\d+[\.．、。 ]*", "", clean_text).strip()
                    clean_text = clean_text.replace("E 评价维护活动", "E、评价维护活动")
                    stem, opts = normalize_options_inline(clean_text)
                    if len(opts) >= 3:
                        items.append({
                            "source": f"软件工程章节小测（{cur_section_title}）",
                            "sourceNo": f"PDF-MC-{len(items)+1:03d}",
                            "sourceSection": cur_section_title,
                            "type": "multiple_choice",
                            "stem": stem,
                            "options": opts,
                            "answer": sorted(set(ans_str)),
                        })
            i = j
            continue

        elif cur_qtype == "true_false":
            block = [ln]
            j = i + 1
            while j < len(full_lines):
                joined = "".join(block)
                if re.search(r"[（(]\s*[√×]\s*[）)]\s*[。．.]?$", joined) or re.search(r"[。．.](对|错)$", joined):
                    break
                nxt = full_lines[j]
                if re.match(r"^(第[\d\.\-]+\s*节小测|[一二三四五]?[\.、]?\s*(单选题|多选题|判断题|填空题))", nxt):
                    break
                if re.match(r"^\d+[\.．、。 ]+\S", nxt) and (
                    "√" in joined or "×" in joined or joined.endswith(("对", "错")) or "深度优先的结合方法是沿软件结构" in joined
                ):
                    break
                block.append(nxt)
                j += 1
            text = clean_ws("".join(block))
            ans = None
            m_sym = re.search(r"[（(]\s*([√×])\s*[）)]\s*[。．.]?$", text)
            if m_sym:
                ans = "A" if m_sym.group(1) == "√" else "B"
                stem = text[: m_sym.start()].strip()
            else:
                m_cn = re.search(r"([。．.）)])\s*(对|错)$", text)
                if m_cn:
                    ans = "A" if m_cn.group(2) == "对" else "B"
                    stem = text[: m_cn.start() + 1].strip()
                elif "以下说法（" in text or "以上说法（" in text:
                    m_in = re.search(r"[（(]\s*([√×])\s*[）)]", text)
                    if m_in:
                        ans = "A" if m_in.group(1) == "√" else "B"
                        stem = re.sub(r"以[上下]说法[（(]\s*[√×]\s*[）)][。．.]?", "", text).strip()
                elif "深度优先的结合方法是沿软件结构水平地移动" in text:
                    ans = "B"
                    stem = text
                else:
                    stem = text
            if ans:
                stem = re.sub(r"^\d+[\.．、。 ]*", "", stem).strip()
                if len(stem) >= 6:
                    items.append({
                        "source": f"软件工程章节小测（{cur_section_title}）",
                        "sourceNo": f"PDF-TF-{len(items)+1:03d}",
                        "sourceSection": cur_section_title,
                        "type": "true_false",
                        "stem": stem,
                        "options": [{"key": "A", "text": "对"}, {"key": "B", "text": "错"}],
                        "answer": ans,
                    })
            i = j
            continue
        else:
            if cur_section_title.startswith("第2.3-2.6") and re.search(r"[（(]\s*[√×]\s*[）)]", ln):
                block = [ln]
                j = i + 1
                while not re.search(r"[（(]\s*[√×]\s*[）)]$", "".join(block)) and j < len(full_lines):
                    block.append(full_lines[j])
                    j += 1
                t = clean_ws("".join(block))
                m_sym = re.search(r"[（(]\s*([√×])\s*[）)]", t)
                if m_sym:
                    stem = re.sub(r"^\d+[\.．、 ]*", "", t[: m_sym.start()].strip())
                    items.append({
                        "source": f"软件工程章节小测（{cur_section_title}）",
                        "sourceNo": f"PDF-TF-{len(items)+1:03d}",
                        "sourceSection": cur_section_title,
                        "type": "true_false",
                        "stem": stem,
                        "options": [{"key": "A", "text": "对"}, {"key": "B", "text": "错"}],
                        "answer": "A" if m_sym.group(1) == "√" else "B",
                    })
                i = j
                continue
            i += 1
    return items


def parse_curated_papers() -> list[dict[str, Any]]:
    """Curated, verbatim-verified items from 模拟试卷(含答案), 模拟题, 软工(3), 综合应用例题, 作业题."""
    items: list[dict[str, Any]] = []

    # --- 软件工程模拟试卷(含答案).docx ---
    src = "软件工程模拟试卷（含答案）"
    mp_sc = [
        (1, "在软件生产的程序系统时代，由于软件规模扩大和软件复杂性提高等原因导致了（ ）。",
         ["软件危机", "软件工程", "程序设计革命", "结构化程序设计"], "A"),
        (2, "瀑布模型的主要特点之一是（ ）。",
         ["推迟实现", "成功率极高", "容易失败", "过程迭代"], "A"),
        (3, "可行性研究阶段的主要任务包括（ ）。",
         ["分析和澄清问题定义", "导出系统的逻辑模型", "制定粗略的进度、建议和计划", "以上全是"], "D"),
        (4, "软件需求分析的任务是准确地定义出要开发的软件系统是（ ）。",
         ["如何做？", "怎么做？", "做什么？", "不做什么？"], "C"),
        (5, "面向对象分析是对系统进行（ ）的一种方法。",
         ["需求建模", "程序设计", "设计评审", "测试验收"], "A"),
        (6, "数据字典是软件需求分析阶段的重要工具之一，其基本功能是（ ）。",
         ["数据库设计", "数据通信", "数据定义", "数据维护"], "C"),
        (7, "使用实体-联系图（ER 图）建立的概念性数据模型中包含 3 种互相关联的信息：（ ）。",
         ["数据对象，属性，方法", "数据对象，属性，联系", "数据表，属性，联系", "数据表，实体，联系"], "B"),
        (8, "模块的内聚性最高的是（ ）。",
         ["逻辑内聚", "时间内聚", "偶然内聚", "功能内聚"], "D"),
        (9, "在软件工程中，描绘软件结构的图形工具不包括（ ）。",
         ["层次图", "HIPO 图", "PAD 图", "H 图"], "C"),
        (10, "提高程序可读性的手段包括（ ）。",
         ["使用三种标准控制结构", "采用有实际意义的变量名", "给程序加注释", "以上都是"], "D"),
        (11, "结构化设计又称为（ ）。",
         ["概要设计", "面向数据流的设计", "面向对象设计", "详细设计"], "B"),
        (12, "在结构化设计方法中全面指导模块划分的最重要的原则是（ ）。",
         ["程序模块化", "模块高内聚", "模块低耦合", "模块独立性"], "D"),
        (13, "为了提高软件的可维护性，在编码阶段应注意（ ）。",
         ["保存测试用例和数据", "提高模块的独立性", "文档的副作用", "养成好的程序设计风格"], "D"),
        (14, "下列属于维护阶段的文档是（ ）。",
         ["软件规格说明", "用户操作手册", "软件问题报告", "软件测试分析报告"], "C"),
        (15, "软件测试中，黑盒法是通过分析程序的（ ）来设计测试用例的。",
         ["应用范围", "内部逻辑", "功能", "输入数据"], "C"),
        (16, "为了满足用户在使用过程中对软件提出的新的功能与性能要求，需要对原来的软件的功能进行修改或扩充。这种维护的维护类型是（ ）。",
         ["改正性维护", "适应性维护", "完善性维护", "预防性维护"], "C"),
        (17, "软件调试技术包括（ ）。",
         ["边界值分析", "演绎法", "循环覆盖", "集成测试"], "B"),
        (18, "在整个软件维护阶段所花费的全部工作中，哪种维护所占比例最大？（ ）",
         ["改正性维护", "适应性维护", "完善性维护", "预防性维护"], "C"),
        (19, "汽车有一个发动机。汽车和发动机之间的关系是（ ）。",
         ["继承关系", "聚合关系", "分类关系", "主从关系"], "B"),
        (20, "面向对象分析的独到之处在于（ ）。",
         ["将数据和操作结合在一起而不是分离", "仅考虑数据结构", "数据和操作分别独立考虑", "仅考虑操作过程"], "A"),
    ]
    for no, stem, opts, ans in mp_sc:
        items.append({
            "source": src, "sourceNo": f"MP-SC-{no:02d}", "type": "single_choice",
            "stem": stem, "options": [{"key": "ABCD"[k], "text": v} for k, v in enumerate(opts)], "answer": ans,
        })

    mp_fb = [
        (3, "______是为了获得高质量软件所需要完成的一系列任务的框架。", ["软件过程"], [["软件过程"]]),
        (4, "可行性研究阶段主要使用到的图形工具包括______和数据流图。", ["系统流程图"], [["系统流程图"]]),
        (7, "在不影响程序正确性和效率的前提下，有效编排和合理组织程序的基本原则，统称为______。", ["编码风格"], [["编码风格", "程序设计风格"]]),
        (8, "逆向工程与______是目前预防性维护采用的主要技术。", ["再工程"], [["再工程", "重构工程", "软件再工程", "正向工程"]]),
        (9, "详细设计通常以结构化程序设计技术为逻辑基础，因为从软件工程观点看，______是软件最重要的质量标准之一。", ["可读性"], [["可读性", "可理解性", "易读性"]]),
        (10, "软件测试过程中不可能做到穷举测试，所以精心设计______是保证达到测试目的所必需的。", ["测试用例"], [["测试用例", "测试方案"]]),
    ]
    for no, stem, ans, aliases in mp_fb:
        items.append({
            "source": src, "sourceNo": f"MP-FB-{no:02d}", "type": "fill_blank",
            "stem": stem, "options": [], "answer": ans, "acceptedAliases": aliases,
        })

    mp_tf = [
        (1, "面向数据流的设计方法（Jackson 方法）是进行详细设计的形式化方法。", "B"),
        (2, "缺乏有力的方法学的指导和有效的开发工具的支持，这往往是产生软件危机的原因之一。", "A"),
        (3, "PDL 经常表现为一种“混杂”的形式，它不允许自然语言与某种结构化程序设计语言（如 Pascal、C）的语法结构交织在一起。", "B"),
        (5, "可行性研究是软件定义时期的最后一个阶段，其基本任务是准确回答“系统必须做什么”这个问题。", "B"),
        (6, "软件维护的副作用指由于维护或在维护过程中其他一些不期望的行为引入的错误。", "A"),
        (7, "若测试过程没有发现任何错误，就说明被测软件没有潜在错误。", "B"),
        (8, "采用信息隐藏原理指导模块设计可以支持模块的并行开发，减少软件测试和软件维护的工作量。", "A"),
        (9, "通过分析程序内部的逻辑与执行路线来设计测试用例，进行测试的方法，称为黑盒法。", "B"),
        (10, "对象之间的通信仅通过消息传递机制。", "A"),
        (11, "过程式程序设计语言的基本机制包括：消息传送、数据类型的定义、多态、子程序、控制结构。", "B"),
        (12, "投资回收期就是指累计的经济效益等于最初的投资所需要的时间。", "A"),
        (13, "完成测试工作后，为了缩短源程序的长度应删去源程序中的注释。", "B"),
        (14, "软件生命周期中，维护的工作量最小，编码的工作量最大。", "B"),
        # Audited fix: original key mistakenly marked √; program quality depends primarily on design, not ONLY language/code!
        (15, "程序的可靠性、可维护性和效率通常只由程序设计语言、源代码的质量和语言的实现机制决定的。", "B",
         "已核验勘误：原模拟卷答案误标为“对”。软件的可靠性、可维护性和效率首先取决于需求质量与软件总体/详细设计质量（如架构、模块独立性、算法与数据结构），并非“只由”程序设计语言、源代码和语言实现机制决定。"),
    ]
    for row in mp_tf:
        no, stem, ans = row[0], row[1], row[2]
        item: dict[str, Any] = {
            "source": src, "sourceNo": f"MP-TF-{no:02d}", "type": "true_false",
            "stem": stem, "options": [{"key": "A", "text": "对"}, {"key": "B", "text": "错"}], "answer": ans,
        }
        if len(row) > 3:
            item["explanation"] = row[3]
        items.append(item)

    mp_td = [
        (1, "解释软件危机。", "软件危机是指在计算机软件的开发和维护过程中所遇到的一系列严重的问题，主要包含如何开发软件以满足日益增长的需求以及如何维护数量不断膨胀的已有软件两个方面。"),
        (2, "解释结构化设计。", "结构化设计又称面向数据流的设计，是以需求分析阶段产生的数据流图（DFD）为基础，按变换分析或事务分析等映射步骤导出软件体系结构（层次图或结构图）的系统化设计方法。"),
        (4, "解释内聚。", "内聚是模块功能强度的定性度量，指一个模块内部各个元素彼此结合的紧密程度；内聚程度越高，模块独立性越强。"),
        (5, "解释继承。", "继承是面向对象方法中的核心机制，指子类（派生类）自动共享并直接获得父类（基类）已定义的数据（属性）和操作（方法），而不必重复定义，且可在子类中扩展或重写特性。"),
    ]
    for no, stem, ans in mp_td:
        items.append({"source": src, "sourceNo": f"MP-TD-{no:02d}", "type": "term_definition", "stem": stem, "options": [], "answer": ans})

    mp_sa = [
        (1, "简述软件生命周期的构成。",
         "软件生命周期由软件定义、软件开发和运行维护 3 个时期组成：\n"
         "1. 软件定义时期划分为 3 个阶段：问题定义、可行性研究、需求分析；\n"
         "2. 软件开发时期通常由 4 个阶段组成：总体设计、详细设计、编码和单元测试、综合测试；\n"
         "3. 运行维护时期只包括软件维护阶段，使软件持久地满足用户需要。"),
        (2, "面向数据结构的设计方法与面向数据流的设计方法有什么不同？",
         "1. 出发点不同：面向数据流的设计方法以数据流图（DFD）为出发点；面向数据结构的设计方法（如 Jackson 方法、Warnier 方法）以模块的输入数据结构和输出数据结构为出发点。\n"
         "2. 设计目的不同：面向数据流的设计方法根据数据流图类型（变换流/事务流）按映射规则导出软件总体结构；面向数据结构的设计方法按规则由数据结构导出程序处理过程结构。\n"
         "3. 应用阶段不同：面向数据流的设计方法主要用于总体设计（概要设计）阶段；面向数据结构的设计方法主要用于详细设计阶段。"),
        (3, "请说明结构化程序设计中的三种基本控制结构及其共同特点。",
         "结构化程序设计的三种基本控制结构为：\n"
         "1. 顺序结构：语句或处理框按先后次序依次执行；\n"
         "2. 选择结构（分支结构，如 IF-THEN-ELSE）：根据判定条件真假选择执行对应分支之一；\n"
         "3. 循环结构（重复结构，如 WHILE-DO 或 DO-UNTIL）：在循环条件满足时重复执行循环体。\n"
         "4. 共同特点：每种控制结构都只有一个入口和一个出口（单入口、单出口），允许嵌套组合，避免随意跳转的 GOTO 语句。"),
    ]
    for no, stem, ans in mp_sa:
        items.append({"source": src, "sourceNo": f"MP-SA-{no:02d}", "type": "short_answer", "stem": stem, "options": [], "answer": ans})

    items.append({
        "source": src, "sourceNo": "MP-CP-02", "type": "comprehensive", "subType": "系统设计题",
        "stem": (
            "某航空公司规定，乘客可免费托运不超过 20 公斤的行李。当行李重量超过 20 公斤时，"
            "对头等舱的乘客超重部分每公斤收费 4 元，其它舱的乘客收费 6 元。"
            "对残疾乘客超重部分在舱位相同的情况下收费减半。\n"
            "要求：列出分支条件与条件组合，并用化简后的判定表描述计算行李托运费算法的处理过程。"
        ),
        "options": [],
        "answer": (
            "1. 分支条件与组合：共有 3 个二值条件（行李重量 w≤20kg、是否头等舱、是否残疾乘客），共有 2×2×2 = 8 种条件组合。\n"
            "2. 化简规则：当 w≤20kg 为真时，无论舱位与是否残疾均免费，4 列合并为 1 列，化简后共 5 列规则。\n"
            "3. 收费公式映射：头等舱且残疾收 (w-20)×2 元；头等舱非残疾收 (w-20)×4 元；其它舱且残疾收 (w-20)×3 元；其它舱非残疾收 (w-20)×6 元。\n\n"
            "| 条件 / 动作 | 规则 1 (合并4列) | 规则 2 | 规则 3 | 规则 4 | 规则 5 |\n"
            "| --- | --- | --- | --- | --- | --- |\n"
            "| 行李重量 w ≤ 20kg | T | F | F | F | F |\n"
            "| 是否头等舱 | - | T | T | F | F |\n"
            "| 是否残疾乘客 | - | T | F | T | F |\n"
            "| 免费（0 元） | √ | | | | |\n"
            "| 收费 (w-20)×2 元 | | √ | | | |\n"
            "| 收费 (w-20)×4 元 | | | √ | | |\n"
            "| 收费 (w-20)×3 元 | | | | √ | |\n"
            "| 收费 (w-20)×6 元 | | | | | √ |"
        ),
    })

    # --- 软件工程模拟题.docx ---
    src2 = "软件工程模拟题"
    m2_sc = [
        (1, "软件需求分析的任务不包括（ ）。", ["问题分析", "信息域分析", "结构化设计", "数据词典"], "C"),
        (2, "在需求分析过程中，分析员要从用户那里解决的最重要的问题是（ ）。",
         ["要求软件做什么", "要给软件提供哪些信息", "要求软件工作效率如何", "要求软件具有什么样的结构"], "A",
         "已核验勘误：原卷末答案表将第 2、3 题答案误互换，题干内标注与教材均确认需求分析首要解决“要求软件做什么”（A）。"),
        (3, "进行需求分析有多种描述工具，但不包括（ ）。", ["数据流图", "判定表", "PAD 图", "数据字典"], "C",
         "已核验勘误：PAD 图（问题分析图）是详细设计阶段的过程设计工具，不属于需求分析描述工具，故正确答案为 C。"),
        (4, "软件测试的目的是（ ）。", ["评价软件的质量", "发现软件的错误", "找出软件中的所有错误", "证明软件是正确的"], "B"),
        (5, "关于快速建立渐进原型（RCP 法）的论述不正确的是（ ）。",
         ["RCP 法建立的原型反映了系统的某些主要特征", "RCP 法采用循环渐进的开发方式，对系统模型作连续精化",
          "RCP 法建立需求规格原型，当需求说明一旦确定原型被废弃", "RCP 法也称为追加（add-on）型的原型化方法"], "C"),
        (6, "面向对象的开发方法的工作模型是（ ）。", ["瀑布模型", "喷泉模型", "智能模型", "循环模型"], "B"),
        (7, "白盒法又称为逻辑覆盖法，主要用于（ ）。", ["功能测试", "系统测试", "α 测试", "单元测试"], "D"),
        (8, "结构化分析方法（SA 法）使用的主要描述工具有（ ）。", ["数据库", "模块结构图", "PAD 图", "分层的 DFD 图（数据流图）"], "D"),
        (10, "软件工程管理的对象是（ ）。", ["软件开发人员", "软件工程项目", "软件开发过程", "软件开发速度"], "B"),
        (11, "软件测试的主要特点是（ ）。", ["软件测试的开销大", "软件测试要依靠工具", "软件能够进行“穷举”测试", "软件测试要依靠人工"], "A"),
        (12, "CMM 表示（ ）。", ["软件过程成熟度模型", "软件过程工业化控制", "国际软件质量认证", "软件统一性标准"], "A"),
        (13, "在 UML 提供的图中，（ ）用于描述系统与外部系统及用户之间的交互。", ["用例图", "类图", "对象图", "部署图"], "A"),
        (14, "在软件详细设计过程中不采用的工具是（ ）。", ["判定表", "IPO 图", "PDL", "DFD 图"], "D"),
        (15, "UML 中，包图是一种（ ）。", ["集合", "数据结构", "分组机制", "对系统的动态描述"], "C"),
    ]
    for row in m2_sc:
        no, stem, opts, ans = row[0], row[1], row[2], row[3]
        item = {
            "source": src2, "sourceNo": f"M2-SC-{no:02d}", "type": "single_choice",
            "stem": stem, "options": [{"key": "ABCD"[k], "text": v} for k, v in enumerate(opts)], "answer": ans,
        }
        if len(row) > 4:
            item["explanation"] = row[4]
        items.append(item)

    m2_fb = [
        (1, "软件工程的三要素是______、______、______。", ["方法", "工具", "过程"], [["方法"], ["工具"], ["过程"]]),
        (2, "结构化方法的指导思想是______。", ["自顶向下、逐步求精"], [["自顶向下、逐步求精", "自顶向下逐步求精", "自顶向下，逐步求精"]]),
        (3, "软件的______用来分析程序的内部结构；软件的______被用来证实软件功能的正确性和可操作性。",
         ["白盒测试", "黑盒测试"], [["白盒测试", "白盒法", "结构测试"], ["黑盒测试", "黑盒法", "功能测试"]]),
        (4, "______用于描述模块之间联系的紧密程度；______用于描述模块内部联系的紧密程度。",
         ["耦合性", "内聚性"], [["耦合性", "耦合", "耦合度"], ["内聚性", "内聚", "内聚度"]]),
        (6, "包含风险分析的软件工程模型是______。", ["螺旋模型"], [["螺旋模型"]]),
    ]
    for no, stem, ans, aliases in m2_fb:
        items.append({"source": src2, "sourceNo": f"M2-FB-{no:02d}", "type": "fill_blank", "stem": stem, "options": [], "answer": ans, "acceptedAliases": aliases})

    m2_tf = [
        (1, "UML 是一种建模语言，是一种标准的表示，是一种方法。", "B"),
        (3, "判定表的优点是容易转换为计算机实现，缺点是不能够描述组合条件。", "B"),
        (4, "划分模块可以降低软件的复杂度和工作量，所以应该将模块分得越小越好。", "B"),
        (5, "用于需求分析的软件工具，应该能够保证需求的正确性，即验证需求的一致性、完整性、现实性和有效性。", "A"),
        (6, "用面向对象方法开发的软件系统，可维护性好。", "A"),
        (7, "加工小说明是对系统流程图中的加工进行说明。", "B"),
        (8, "结构化程序设计方法是一种面向数据和过程的设计方法，数据和过程封装为相互独立的两个部分。", "B"),
        (9, "CMM 是指导软件开发的一种面向对象的新技术。", "B"),
        (10, "软件工程管理是对软件项目的开发管理，是对整个软件生存期的所有活动进行管理。", "A"),
    ]
    for no, stem, ans in m2_tf:
        items.append({"source": src2, "sourceNo": f"M2-TF-{no:02d}", "type": "true_false", "stem": stem, "options": [{"key": "A", "text": "对"}, {"key": "B", "text": "错"}], "answer": ans})

    items.extend([
        {
            "source": src2, "sourceNo": "M2-SA-02", "type": "short_answer",
            "stem": "UML 中的交互图有两种，分别是顺序图和协作图（通信图），请分析两者之间的主要差别和各自的优缺点。",
            "options": [],
            "answer": (
                "1. 主要差别：顺序图强调对象间消息交互的时间顺序，按时间轴纵深布图；协作图（UML 2.x 称通信图）强调交互的语境及参与交互对象之间的结构组织与链接关系，按空间拓扑布图。\n"
                "2. 顺序图优缺点：能直观清晰地展示消息的先后时序关系和生命线，但对象较多时水平方向占用空间较大。\n"
                "3. 协作图优缺点：增加对象和展示对象静态连接较方便、分支较少，但消息较多时难以直观看出消息的先后顺序。"
            ),
        },
        {
            "source": src2, "sourceNo": "M2-SA-03", "type": "short_answer",
            "stem": "什么是软件复用（软件重用）？",
            "options": [],
            "answer": "软件复用（软件重用）是指将已有的软件成分（可复用构件，如代码、设计结果、分析模型、文档等）不作修改或稍作改动，多次重复用于构造新的软件系统，以达到提高软件质量与开发效率、降低开发和维护成本的目的。",
        },
        {
            "source": src2, "sourceNo": "M2-CP-01", "type": "comprehensive", "subType": "系统设计题",
            "stem": (
                "问题描述：储户用存折取款，首先填写取款单，根据“账卡”中的信息检验取款单与存折，"
                "如有问题，将问题反馈给储户，否则，登录“储户存款数据库”，修改相应数据，并更新“账卡”，"
                "同时发出付款通知，出纳向储户付款。\n"
                "请确定系统的候选类，并给出最重要的 2～3 个类的描述（含属性与操作）。"
            ),
            "options": [],
            "answer": (
                "1. 系统主要候选类：储户、存折、取款单、账卡、储户存款数据库（账户记录）、出纳（付款处理）。\n"
                "2. 储户类：属性包括账号、用户名、密码；操作包括填写取款单()、查询存款()、领取现金()。\n"
                "3. 账卡类：属性包括账号、用户名、密码、当前余额；操作包括验证账号()、验证密码()、校验取款单与存折()、更新账卡()、返回错误信息()。\n"
                "4. 取款单类：属性包括单号、账号、取款金额、日期；操作包括核对信息()、生成付款通知()。"
            ),
        },
        {
            "source": src2, "sourceNo": "M2-CP-02", "type": "comprehensive", "subType": "系统测试题",
            "stem": (
                "某三角形判定程序输入三条边长 A、B、C，依次判断：\n"
                "（1）输入的三条边是否能够构成三角形；\n"
                "（2）在构成三角形的前提下是否为等腰三角形；\n"
                "（3）在构成三角形的前提下是否为等边三角形。\n"
                "请用黑盒测试的等价类划分技术，分别写出上述三种情形的有效等价类和无效等价类（需给出具体条件表达式）。"
            ),
            "options": [],
            "answer": (
                "1. 构成三角形条件：有效等价类为三边均为正数且任意两边之和大于第三边（A>0, B>0, C>0 且 A+B>C, B+C>A, A+C>B，如 (3,4,5)）；"
                "无效等价类为任一边非正（A≤0 或 B≤0 或 C≤0）或不满足三角不等式（A+B≤C 或 B+C≤A 或 A+C≤B，如 (1,2,3)、(0,4,5)）。\n"
                "2. 等腰三角形条件：有效等价类为构成三角形且至少有两条边相等（A=B 或 B=C 或 A=C，如 (5,5,8)）；"
                "无效等价类为三条边互不相等（A≠B 且 B≠C 且 A≠C，如 (3,4,5)）或不构成三角形。\n"
                "3. 等边三角形条件：有效等价类为构成三角形且三条边全部相等（A=B=C，如 (6,6,6)）；"
                "无效等价类为至少存在一对边不相等（A≠B 或 B≠C 或 A≠C，如 (5,5,8)）或不构成三角形。"
            ),
        },
    ])

    # --- 软工(3).doc ---
    src3 = "软工复习卷(3)"
    rg3_sc = [
        (1, "需求分析阶段的任务是确定（ ）。", ["软件开发方法", "软件开发工具", "软件开发量", "软件系统的功能"], "D"),
        (2, "软件设计中，划分模块的一个准则是（ ）。", ["低内聚低耦合", "低内聚高耦合", "高内聚低耦合", "高内聚高耦合"], "C"),
        (3, "程序的三种基本控制结构的共同特点是（ ）。", ["只能用来描述简单程序", "不能嵌套使用", "单入口，单出口", "仅用于自动控制系统"], "C"),
        (5, "JSP 方法是一种面向（ ）的设计方法。", ["控制结构", "对象", "数据流", "数据结构"], "D"),
        (7, "软件测试管理包括测试过程管理、配置管理以及（ ）。", ["测试评审管理", "测试用例管理", "测试计划管理", "测试实施管理"], "A"),
        (8, "下列不属于测试文档的是（ ）。", ["测试计划", "测试用例", "程序流程图", "测试报告"], "C"),
        (11, "下列不属于面向对象技术的基本特征的是（ ）。", ["封装性", "模块性", "多态性", "继承性"], "B"),
        (13, "软件工程管理是对软件项目的开发管理，即对整个软件（ ）的一切活动的管理。", ["软件项目", "生存周期", "软件开发计划", "软件开发"], "B"),
    ]
    for no, stem, opts, ans in rg3_sc:
        items.append({"source": src3, "sourceNo": f"RG3-SC-{no:02d}", "type": "single_choice", "stem": stem,
                      "options": [{"key": "ABCD"[k], "text": v} for k, v in enumerate(opts)], "answer": ans})

    items.extend([
        {
            "source": src3, "sourceNo": "RG3-FB-01", "type": "fill_blank",
            "stem": "将下面的关系按继承关系、聚集关系或普通关联进行分类：小汽车——红旗轿车属于______；小汽车——驾驶员属于______；班级——学生属于______。",
            "options": [], "answer": ["继承关系", "普通关联", "聚集关系"],
            "acceptedAliases": [["继承关系", "继承", "泛化", "泛化关系"], ["普通关联", "关联", "关联关系"], ["聚集关系", "聚集", "聚合", "聚合关系"]],
        },
        {
            "source": src3, "sourceNo": "RG3-FB-02", "type": "fill_blank",
            "stem": "将下列各项归类为“类”或“类的实例”：（1）老师属于______；（2）我的老师属于______。",
            "options": [], "answer": ["类", "类的实例"],
            "acceptedAliases": [["类", "对象类"], ["类的实例", "实例", "对象"]],
        },
        {
            "source": src3, "sourceNo": "RG3-SA-06", "type": "short_answer",
            "stem": "面向对象设计中，设计简单的类应注意哪几方面？",
            "options": [],
            "answer": (
                "1. 避免包含过多的属性（精简类的状态数据）；\n"
                "2. 有明确的定义（职责单一，分配给每个类的任务应该简单明确）；\n"
                "3. 尽量简化对象之间的合作关系（降低类间交互复杂度）；\n"
                "4. 不要提供太多的服务（控制方法数量，保持协议简洁）。"
            ),
        },
    ])

    # --- 综合应用例题 & 作业题 & PDF 习题2 ---
    items.extend([
        {
            "source": "综合应用例题", "sourceNo": "EX-CP-01", "type": "comprehensive", "subType": "系统测试题",
            "stem": (
                "有下列伪码程序：\n\n"
                "```text\nSTART\nINPUT (M, N)\nIF M >= 10\n  THEN X := 10\n  ELSE X := 1\nENDIF\nIF N >= 20\n  THEN Y := 20\n  ELSE Y := 2\nENDIF\nPRINT (X, Y)\nSTOP\n```\n\n"
                "请为该程序分别设计满足语句覆盖和路径覆盖的测试用例（给出输入及预期输出）。"
            ),
            "options": [],
            "answer": (
                "1. 语句覆盖测试用例（2 组即可覆盖全部 4 条赋值语句）：\n"
                "   - 用例 1：M=10, N=20 → 预期输出 X=10, Y=20（两判定均取真）；\n"
                "   - 用例 2：M=9, N=19 → 预期输出 X=1, Y=2（两判定均取假）。\n"
                "2. 路径覆盖测试用例（共 4 条路径，需 4 组用例）：\n"
                "   - 路径 1（真→真）：M=10, N=20 → X=10, Y=20；\n"
                "   - 路径 2（真→假）：M=10, N=19 → X=10, Y=2；\n"
                "   - 路径 3（假→真）：M=9, N=20 → X=1, Y=20；\n"
                "   - 路径 4（假→假）：M=9, N=19 → X=1, Y=2。"
            ),
        },
        {
            "source": "软件工程作业（第3/5/6/7章）", "sourceNo": "HW-CP-01", "type": "comprehensive", "subType": "系统设计题",
            "stem": (
                "研究下面的伪码程序：\n\n"
                "```text\nLOOP: SET I TO (START + FINISH) / 2\nIF TABLE(I) = ITEM GOTO FOUND\nIF TABLE(I) < ITEM SET START TO (I + 1)\nIF TABLE(I) > ITEM SET FINISH TO (I - 1)\nIF (FINISH - START) > 1 GOTO LOOP\nIF TABLE(START) = ITEM GOTO FOUND\nIF TABLE(FINISH) = ITEM GOTO FOUND\nSET FLAG TO 0\nGOTO DONE\nFOUND: SET FLAG TO 1\nDONE: EXIT\n```\n\n"
                "要求：\n（1）判断该程序是否为结构化程序，并说明理由；\n（2）若为非结构化程序，改写为等价的结构化伪码程序；\n（3）说明此程序的功能及其隐含前提条件。"
            ),
            "options": [],
            "answer": (
                "1. 判断及理由：不是结构化程序，因为程序中使用了多处 GOTO 无条件跳转语句（GOTO FOUND、GOTO LOOP、GOTO DONE），破坏了单入口单出口控制结构。\n"
                "2. 结构化伪码改造：引入标志变量 FLAG 初始置 0，用 DO...WHILE (FINISH - START) > 1 AND FLAG = 0 循环替代 GOTO LOOP；循环内用 IF-ELSE IF-ELSE 分支更新 FLAG、START 或 FINISH；循环结束后若 FLAG=0 且 TABLE(START)=ITEM 或 TABLE(FINISH)=ITEM 则置 FLAG=1。\n"
                "3. 功能与前提条件：功能为折半查找（二分查找）算法，在数组 TABLE 中查找给定元素 ITEM；隐含前提条件是数组 TABLE 中的元素必须已按升序排列。"
            ),
        },
        {
            "source": "软件工程作业（第3/5/6/7章）", "sourceNo": "HW-CP-02", "type": "comprehensive", "subType": "系统设计题",
            "stem": (
                "研究下面给出的伪码程序：\n\n"
                "```text\nINPUT N\nINPUT KEYWORD(S) FOR TOPIC\nI = 0\nMATCH = 0\nDO WHILE I <= T\n  I = I + 1\n  IF WORD = KEYWORD\n    THEN MATCH = MATCH + 1\n    STORE IN BUFFER\n  END\n  IF MATCH = N\n    THEN GOTO OUTPUT\n  END\nEND\nIF N = 0\n  THEN PRINT \"NO MATCH\"\nOUTPUT: ELSE CALL SUBROUTINE TO PRINT BUFFER INFORMATION\nEND\n```\n\n"
                "要求：\n（1）计算该程序的环形复杂度 V(G)；\n（2）判断它是结构化的还是非结构化的，并说明理由；\n（3）把它改造成仅用顺序、选择、循环 3 种基本控制结构的结构化伪码程序。"
            ),
            "options": [],
            "answer": (
                "1. 环形复杂度：程序流图中共有 4 个判定节点（I <= T、WORD = KEYWORD、MATCH = N、N = 0），由 McCabe 公式 V(G) = P + 1 = 4 + 1 = 5（等价于 V(G) = E - N + 2 = 5）。\n"
                "2. 结构化判断与理由：是非结构化程序，因为通过 GOTO OUTPUT 从循环内部直接跳入后续 IF-ELSE 的 ELSE 分支，使“打印缓冲区信息”存在两个入口，违背单入口单出口原则。\n"
                "3. 结构化改造：将循环条件改为 DO WHILE (I <= T) AND (MATCH < N)，删除循环内的 GOTO OUTPUT 判定；循环结束后根据 MATCH = 0（或 N = 0）通过标准 IF-THEN-ELSE 输出无匹配或调用子程序打印缓冲区信息。"
            ),
        },
        {
            "source": "软件工程习题（第2章）", "sourceNo": "PDF-CP-01", "type": "comprehensive", "subType": "系统分析题",
            "stem": (
                "北京某高校可用的电话号码有以下几类：校内电话号码由 4 位数字组成，第 1 位数字不是 0；"
                "校外电话又分为本市电话和外地电话两类，拨校外电话需先拨 0，若是本市电话则再接着拨 8 位数字（第 1 位不是 0），"
                "若是外地电话则拨 3 位区码再拨 8 位电话号码（第 1 位不是 0）。\n"
                "请用数据字典的定义符号（=、+、[ | ]、m{...}n）定义上述电话号码。"
            ),
            "options": [],
            "answer": (
                "1. 电话号码 = [校内电话号码 | 校外电话号码]\n"
                "2. 校内电话号码 = 非零数字 + 3 位数字\n"
                "3. 校外电话号码 = [本市号码 | 外地号码]，其中 本市号码 = 数字零 + 8 位数字，外地号码 = 数字零 + 3 位区码 + 8 位数字\n"
                "4. 基础定义：3 位区码 = 3{数字}3，3 位数字 = 3{数字}3，8 位数字 = 非零数字 + 7 位数字，7 位数字 = 7{数字}7，非零数字 = [1|2|3|4|5|6|7|8|9]，数字零 = 0，数字 = [0|1|2|3|4|5|6|7|8|9]"
            ),
        },
    ])
    return items


# ============================================================
# AUDITED DROPS, FIXES, AND CHAPTER CLASSIFIER
# ============================================================
DROP_SOURCE_NOS = {
    # Ambiguous / flawed internet questions or arbitrary textbook ordering questions
    "M1-SC-70", "M1-SC-89", "PDF-SC-158", "PDF-SC-159", "PDF-SC-160", "PDF-SC-162",
    "M1-TF-01", "M1-TF-23",
    # Duplicates of existing 267 questions
    "QS-09", "QS-12", "QS-14", "QS-15", "QS-16", "QS-20", "QS-26", "QS-27",
    "M1-SC-11", "QS-04", "M1-SC-37", "PDF-TF-134",
    "HB-23", "HB-26", "HB-29",
    # Exact/semantic duplicates across new sources (keeping the cleaner/richer version)
    "M1-SC-07", "M1-SC-52", "M1-SC-56",  # keep MP-SC-08
    "M1-SC-13",  # keep MP-SC-06
    "M1-SC-20",  # keep MP-SC-12
    "M1-SC-23",  # keep MP-SC-13
    "M1-SC-25",  # keep M1-SC-21
    "M1-SC-64",  # keep M2-SC-04
    "M1-SC-74",  # keep M2-SC-06
    "M1-SC-76",  # keep MP-SC-17
    "M1-SC-79", "HB-07",  # keep MP-SC-18
    "M1-SC-80",  # keep M1-SC-71
    "M1-SC-87",  # keep MP-SC-16
    "M1-SC-88",  # keep MP-SC-14
    "QS-06",     # keep HB-05
    "M1-TF-03",  # keep M2-TF-01
    "PDF-TF-122",  # keep MP-TF-07
    "PDF-TF-074",  # keep M2-TF-04
    "PDF-TF-114",  # keep MP-TF-09
    "M1-SA-05", "M1-SA-06",  # keep MP-SA-01, HB-31
}


def apply_verified_fixes(items: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], list[str]]:
    out: list[dict[str, Any]] = []
    fix_log: list[str] = []

    for q in items:
        sno = q["sourceNo"]
        if sno in DROP_SOURCE_NOS:
            continue

        # Verified answer & content fixes
        if sno == "M1-SC-02":
            q["answer"] = "A"
            q["explanation"] = "已核验勘误：原题库答案误标为 C（泛化）。在 UML 类图中，聚合（Aggregation）和组合（Composition）都是关联（Association）关系的特殊形式，用于描述“整体—部分”关系，而非泛化（继承）关系，故正确答案为 A。"
            fix_log.append("M1-SC-02: C -> A (聚合是特殊的关联)")

        elif sno == "M1-SC-06":
            q["stem"] = "面向数据流的设计方法把（ ）映射成软件结构。"
            q["answer"] = "D"
            q["explanation"] = "已核验勘误：原题干误写为“软件结果”且原答案误标为 A。据张海藩《软件工程导论》（第 6 版）第 5 章原文，面向数据流的设计方法把“信息流”（变换流或事务流）映射成软件结构，故正确答案为 D。"
            fix_log.append("M1-SC-06: A -> D (信息流，张海藩教材原文)")

        elif sno == "M1-SC-40":
            for o in q["options"]:
                if o["text"] == "Control":
                    o["text"] = "C 语言"
            fix_log.append("M1-SC-40: OCR fix Control -> C 语言")

        elif sno == "M1-SC-43":
            for o in q["options"]:
                if o["text"] == "Control":
                    o["text"] = "C 语言"
            fix_log.append("M1-SC-43: OCR fix Control -> C 语言")

        elif sno == "M1-SC-62":
            for o in q["options"]:
                if o["text"].lower() == "hasa":
                    o["text"] = "has-a"
                elif o["text"] == "一般具体":
                    o["text"] = "一般—具体"

        elif sno == "M1-SC-66":
            q["stem"] = "软件成分重用可以划分为三个级别（ ）。"
            for o in q["options"]:
                o["text"] = o["text"].replace("需求重用个", "需求重用")

        elif sno == "M1-SC-82":
            for o in q["options"]:
                o["text"] = o["text"].replace("方法重用个", "方法重用")

        elif sno == "M1-SC-86":
            q["stem"] = "关于白盒测试的逻辑覆盖标准，下列说法错误的是（ ）。"
            for o in q["options"]:
                if o["key"] == "D":
                    o["text"] = "满足条件组合覆盖标准的测试用例，必然同时满足判定/条件覆盖标准"
            q["explanation"] = "判定/条件覆盖同时要求满足判定覆盖与条件覆盖两个标准，因此必然达到条件覆盖标准（但不一定达到更强的条件组合覆盖），故选项 C 说法错误。注：原题选项 D 表述过宽（条件组合覆盖不一定涵盖全部执行路径），已按教材逻辑覆盖包含关系规范修正。"
            fix_log.append("M1-SC-86: 修正题干错别字与选项 D 严谨性，确保 C 唯一错误")

        elif sno == "PDF-SC-036":
            q["stem"] = "在常规教学管理模型中（每门课程由一名教师主讲，一名教师可讲授多门课程），教师与课程属于（ ）联系。"

        elif sno == "PDF-TF-012":
            q["stem"] = "系统分析员必须和用户密切配合，充分交流信息，以得出经过用户确认的系统逻辑模型。通常用数据流图、数据字典和简要的算法表示系统的逻辑模型。"

        elif sno == "PDF-TF-031":
            q["stem"] = "在可行性研究过程中，应该考虑经济方面的可行性。分析员应该估计余下的每个可能的系统的开发成本和运行费用，并且估计相对于现有的系统而言这个系统可以节省的开支或可以增加的收入。"
            fix_log.append("PDF-TF-031: 补全跨页截断的题干前半句")

        elif sno == "PDF-TF-045":
            q["stem"] = q["stem"].replace("若个属性", "若干个属性")

        elif sno == "PDF-TF-070":
            q["stem"] = q["stem"].replace("逐细化", "逐步细化")

        elif sno == "PDF-TF-081":
            q["stem"] = q["stem"].replace("结构图图中", "结构图中")

        elif sno == "PDF-TF-082":
            q["stem"] = "一个模块的规模不宜过大，最好能在一页纸内写完。"

        elif sno == "PDF-TF-090":
            q["stem"] = "系统响应时间相对于平均响应时间的偏差（易变性）很重要：即使系统响应时间较长，响应时间易变性低也有助于用户建立起稳定的工作节奏。"

        elif sno == "PDF-TF-101":
            q["answer"] = "B"
            q["explanation"] = "已核验勘误：原 PDF 章节小测误标为“√”。据张海藩《软件工程导论》（第 6 版）第 6 章原文，程序流程图的三大缺点之一正是“程序流程图不易表示数据结构”，因此该说法错误（选错）。"
            fix_log.append("PDF-TF-101: A -> B (程序流程图不易表示数据结构，张海藩教材原文)")

        elif sno == "PDF-TF-153":
            # Split glued Q24 and Q25 cleanly into two independent true/false items
            q1 = dict(q)
            q1["sourceNo"] = "PDF-TF-153A"
            q1["stem"] = "蛮干法可能是寻找软件错误原因的最低效的方法，仅当所有其他方法都失败了的情况下才应该使用；它通过印出内存内容、激活运行跟踪、在程序中到处写输出语句来寻找错误线索。"
            q1["answer"] = "A"
            q2 = dict(q)
            q2["sourceNo"] = "PDF-TF-153B"
            q2["stem"] = "调试过程总会有以下两种结果之一：① 找到了问题的原因并把问题改正和排除掉了；② 没找出问题的原因，此时调试人员可以猜想一个原因并设计测试用例验证假设，重复直至找到原因并改正错误。"
            q2["answer"] = "A"
            out.extend([q1, q2])
            fix_log.append("PDF-TF-153: 拆分为两条独立判断题（蛮干法 + 调试过程两种结果）")
            continue

        elif sno == "PDF-MC-113":
            for o in q["options"]:
                o["text"] = o["text"].replace("模 块化", "模块化")

        elif sno == "PDF-MC-142":
            q["stem"] = q["stem"].replace("下述个问题", "下述几个问题")

        elif sno == "PDF-MC-166":
            for o in q["options"]:
                o["text"] = o["text"].replace("保护维护记录", "保存维护记录")

        elif sno == "M1-TF-12":
            q["stem"] = "功能需求取决于开发的软件类型、系统类型和软件未来的用户。"

        elif sno == "M1-TF-30":
            q["stem"] = "在软件实现阶段，可以利用 CASE 环境或程序自动生成工具来自动生成一部分程序。"

        elif sno == "M1-SA-01":
            q["answer"] = (
                "衡量模块独立性的两个定性标准是耦合性和内聚性：\n"
                "1. 耦合性：衡量软件结构内不同模块之间互连程度的紧密性。耦合性越低，模块独立性越强。耦合从低到高分为：无直接耦合、数据耦合、标记耦合、控制耦合、公共环境耦合、内容耦合。\n"
                "2. 内聚性：衡量一个模块内部各个元素彼此结合的紧密程度（功能强度）。内聚性越高，模块独立性越强。内聚从低到高分为：偶然内聚、逻辑内聚、时间内聚、过程内聚、通信内聚、顺序内聚、功能内聚。"
            )
            fix_log.append("M1-SA-01: 清理 OCR 杂字符并补全 7 级内聚中的“过程内聚”")

        elif sno == "M1-SA-02":
            q["answer"] = (
                "1. 软件工程的目标：付出较低的开发成本；达到要求的软件功能；取得较好的软件性能；开发的软件易于移植；需要较低的维护费用；能按时完成开发任务并及时交付使用；开发的软件可靠性高。\n"
                "2. 面临的主要问题：软件开发与维护费用高、软件可靠性与质量保障难、软件维护工作量大、软件生产率偏低、软件重用程度不足。"
            )

        elif sno == "M1-SA-03":
            q["answer"] = (
                "1. 提高软件开发过程的能见度，便于管理与监控；\n"
                "2. 提高开发效率，减少沟通偏差；\n"
                "3. 作为开发人员阶段工作成果和阶段结束的评审标志；\n"
                "4. 记录开发过程的有关信息，便于软件使用与后期维护；\n"
                "5. 提供软件运行、维护和用户培训所需资料；\n"
                "6. 便于用户了解软件的功能与性能。"
            )

        elif sno == "M1-SA-04":
            q["answer"] = "1. 模块独立性强（高内聚、低耦合）；\n2. 具有高度可塑性（易于适配和扩展）；\n3. 接口清晰、简明、可靠。"

        out.append(q)

    return out, fix_log


def classify_16_chapter(q: dict[str, Any]) -> str:
    """Map every question accurately into the 16-chapter textbook TOC."""
    stem = q["stem"]
    ans_txt = q["answer"] if isinstance(q["answer"], str) else " ".join(str(x) for x in q["answer"])
    opts_txt = " ".join(o["text"] for o in q.get("options", []))
    sec = q.get("sourceSection", "")
    text = f"{stem} {opts_txt} {ans_txt}"

    # Direct high-precision hints from section titles & keywords
    if any(k in stem for k in ["维护", "逆向工程", "再工程", "代码重构", "可维护性", "可理解性", "可移植性", "Swanson"]):
        return "第 15 章 软件维护和演化"
    if any(k in stem for k in ["基线", "配置管理", "配置项", "甘特图", "Gantt", "CMM", "COCOMO", "成本估算", "项目管理", "项目开发计划", "开发小组", "软件工程管理", "估算不可靠", "团队人数", "软件风险"]):
        return "第 16 章 软件项目管理"
    if any(k in stem for k in ["人机界面", "用户界面", "系统响应时间", "帮助设施"]):
        return "第 9 章 用户界面设计"
    if any(k in stem for k in ["测试", "调试", "白盒", "黑盒", "等价类", "边界值", "覆盖", "因果图", "蛮干法", "回溯", "归纳法", "演绎法", "对分查找法", "错误推测", "存根", "可靠性", "可用性", "代码审查", "代码检查", "审查小组"]):
        return "第 13 章 软件测试"
    if any(k in stem for k in ["编码", "源程序", "高级语言", "汇编语言", "程序设计语言", "全局变量", "注释", "可读性", "CASE 环境", "科学工程计算", "PASCAL", "语句写在同一行", "利用括号", "硬件特点"]):
        return "第 12 章 编写代码"
    if any(k in stem for k in ["详细设计", "结构化程序设计", "结构程序设计", "基本控制结构", "程序流程图", "N-S", "盒图", "PAD", "PDL", "判定表", "判定树", "环形复杂度", "McCabe", "Halstead", "Jackson", "JSP", "Warnier", "逻辑数据结构", "重复出现的数据", "行李", "折半查找"]):
        return "第 10 章 软件详细设计"
    if any(k in stem for k in ["体系结构", "架构", "总体设计", "概要设计", "层次图", "HIPO", "结构图", "扇入", "扇出", "深度", "宽度", "面向数据流", "结构化设计", "SD 方法"]):
        return "第 8 章 软件体系结构设计"
    if any(k in stem for k in ["内聚", "耦合", "模块独立", "模块化", "信息隐藏", "局部化", "抽象", "逐步求精", "设计简单的类", "软构件", "类构件", "软件重用", "软件复用", "类库", "单重继承", "接口设计", "继承", "封装", "多态", "面向对象设计"]):
        return "第 7 章 软件设计基础"
    if any(k in stem for k in ["数据流图", "DFD", "数据字典", "实体-联系", "ER ", "E-R", "范式", "状态图", "初态", "终态", "中间状态", "事件", "用例图", "类图", "对象图", "顺序图", "协作图", "活动图", "包图", "UML", "面向对象分析", "分析类", "调研记录", "加工小说明", "电话号码", "交互图", "数据对象", "数据存储", "结构化分析", "SA ", "聚合", "继承关系", "类的实例", "汽车", "IDEF0", "模型是对现实"]):
        return "第 6 章 分析软件需求"
    if any(k in stem for k in ["需求获取", "领域工程", "领域需求", "访谈", "问卷", "原型"]):
        if "模型" not in stem:
            return "第 5 章 获取软件需求"
    if any(k in stem for k in ["可行性", "投资回收期", "系统流程图", "需求分析", "需求规格", "功能需求", "性能需求", "出错处理", "可靠性需求", "机场雷达", "需求活动", "需求评审", "需求信息"]):
        return "第 4 章 软件需求工程基础"
    if any(k in stem for k in ["瀑布", "螺旋", "增量", "喷泉", "快速原型", "RCP", "RUP", "构件组装", "过程模型", "软件过程", "生命周期", "生存周期", "传统方法学", "面向对象开发方法", "面向对象技术", "工作模型"]):
        return "第 3 章 软件过程模型和开发方法"
    if any(k in stem for k in ["软件危机", "软件工程", "文档在软件工程", "问题定义", "本质特性"]):
        return "第 2 章 软件工程概述"
    if any(k in stem for k in ["软件是一种", "软件是(", "软件产品", "软件同其他事物", "开发软件就是编写程序", "Word"]):
        return "第 1 章 从程序到软件"

    # Section fallback from 软件工程.pdf
    if sec.startswith(("第1.1", "第1.2")):
        return "第 2 章 软件工程概述"
    if sec.startswith(("第1.3", "第1.4")):
        return "第 3 章 软件过程模型和开发方法"
    if sec.startswith(("第2.", "第3.1", "第3.2")):
        return "第 4 章 软件需求工程基础"
    if sec.startswith(("第3.3", "第3.5")):
        return "第 6 章 分析软件需求"
    if sec.startswith("第5."):
        return "第 7 章 软件设计基础"
    if sec.startswith("第6."):
        return "第 10 章 软件详细设计"
    if sec.startswith("第7."):
        return "第 13 章 软件测试"
    if sec.startswith("第8."):
        return "第 15 章 软件维护和演化"

    if any(k in text for k in ["面向对象", "对象", "类"]):
        return "第 7 章 软件设计基础"
    return "第 2 章 软件工程概述"


def generate_explanation(q: dict[str, Any]) -> str:
    """Return existing verified explanation or generate a crisp, textbook-accurate explanation."""
    if q.get("explanation") and len(q["explanation"].strip()) >= 12:
        return q["explanation"].strip()

    qtype = q["type"]
    ans = q["answer"]
    stem = q["stem"]
    opts = {o["key"]: o["text"] for o in q.get("options", [])}

    if qtype == "single_choice":
        ans_text = opts.get(str(ans), "")
        return f"本题正确答案为 {ans}（{ans_text}）。请结合《软件工程导论》对应章节概念辨析各选项含义，避免混淆相近阶段或术语。"
    if qtype == "multiple_choice":
        ans_keys = ans if isinstance(ans, list) else list(str(ans))
        picked = "、".join(f"{k}.{opts.get(k, '')}" for k in ans_keys)
        return f"本题正确答案为 {''.join(ans_keys)}，具体包括：{picked}。"
    if qtype == "true_false":
        verdict = "正确" if ans == "A" else "错误"
        if ans == "A":
            return f"该表述{verdict}，符合《软件工程导论》教材中的基本概念与工程规范。"
        return f"该表述{verdict}，题干在关键概念、所属阶段或适用范围上存在偏差或以偏概全，复习时请对照教材原定义加以区分。"
    if qtype == "fill_blank":
        ans_list = ans if isinstance(ans, list) else [str(ans)]
        return f"标准参考答案为：{'；'.join(ans_list)}。作答时注意使用规范的软件工程专业术语。"
    if qtype == "term_definition":
        return "名词解释作答要点：先给出准确的核心定义（属概念+本质特征），再补充关键组成、作用或与其他概念的区分。"
    if qtype == "short_answer":
        return "简答题作答要点：建议按得分要点分条列举，准确写出核心专业术语并做简要展开说明。"
    return "综合应用题作答要点：严格紧扣题干业务约束，规范写出核心模型元素、逻辑分支、计算公式或测试用例及预期结果。"


def infer_difficulty(q: dict[str, Any]) -> str:
    qtype = q["type"]
    if qtype == "comprehensive":
        return "hard"
    if qtype in ("multiple_choice", "short_answer"):
        return "medium"
    if qtype == "term_definition":
        return "easy"
    if len(q["stem"]) > 65 or any(k in q["stem"] for k in ["McCabe", "CMM", "范式", "RCP", "IDEF0", "JSP", "HIPO", "覆盖"]):
        return "medium"
    return "easy"


def default_score_for(qtype: str) -> int:
    return {
        "single_choice": 1,
        "multiple_choice": 2,
        "true_false": 1,
        "fill_blank": 1,
        "term_definition": 3,
        "short_answer": 5,
        "comprehensive": 7,
    }[qtype]


def main() -> None:
    assert SEED_PATH.exists(), f"Missing seed file: {SEED_PATH}"
    seed = json.load(open(SEED_PATH, encoding="utf-8"))

    # Keep ONLY original class_quiz (150) and final_bank (117) so script is 100% idempotent
    base_questions = [q for q in seed["questions"] if q["bankKey"] in ("class_quiz", "final_bank")]
    assert len(base_questions) == 267, f"Expected 267 base questions, got {len(base_questions)}"
    base_hashes = {q["contentHash"] for q in base_questions}

    # Parse all 8 new sources
    raw_new: list[dict[str, Any]] = []
    for fn in (parse_curated_papers, parse_html_bank, parse_pdf_quizzes, parse_mock1, parse_quiz_summary):
        raw_new.extend(fn())

    cleaned, fix_log = apply_verified_fixes(raw_new)

    # Final exact-hash + normalized-stem deduplication guard
    seen_hashes = set(base_hashes)
    final_new: list[dict[str, Any]] = []
    type_order = {
        "single_choice": 1,
        "multiple_choice": 2,
        "true_false": 3,
        "fill_blank": 4,
        "term_definition": 5,
        "short_answer": 6,
        "comprehensive": 7,
    }
    cleaned.sort(key=lambda x: (type_order[x["type"]], VALID_CHAPTERS.index(classify_16_chapter(x)), x["sourceNo"]))

    ext_idx = 0
    for q in cleaned:
        qtype = q["type"]
        stem = clean_ws(q["stem"])
        options = q.get("options", [])
        answer = q["answer"]
        if qtype == "multiple_choice":
            answer = sorted(set(answer))
        ch = compute_content_hash(qtype, stem, answer, options)
        if ch in seen_hashes:
            continue
        seen_hashes.add(ch)

        ext_idx += 1
        ext_no = f"N{ext_idx:03d}"
        chapter = classify_16_chapter(q)
        assert chapter in VALID_CHAPTERS, f"Invalid chapter {chapter}"
        dscore = default_score_for(qtype)
        explanation = generate_explanation(q)
        accepted_aliases = q.get("acceptedAliases", [])
        if qtype == "fill_blank" and not accepted_aliases:
            accepted_aliases = [[a] for a in (answer if isinstance(answer, list) else [str(answer)])]

        scoring_points = []
        if qtype in ("term_definition", "short_answer", "comprehensive"):
            if q["sourceNo"] == "M2-CP-02":
                scoring_points = [
                    {
                        "label": "① 构成三角形的有效等价类（三边>0且两边之和>第三边）与无效等价类",
                        "keywords": ["有效等价类", "无效等价类", "A+B>C", "A<=0/A≤0", "A+B<=C/A+B≤C"],
                        "weight": 2.5,
                    },
                    {
                        "label": "② 等腰三角形的有效等价类（至少两边相等）与无效等价类（三边互不相等）",
                        "keywords": ["等腰三角形", "有效等价类", "无效等价类", "A!=B/A≠B"],
                        "weight": 2.25,
                    },
                    {
                        "label": "③ 等边三角形的有效等价类（三边相等）与无效等价类（至少一对边不等）",
                        "keywords": ["等边三角形", "有效等价类", "无效等价类", "A=B=C", "不相等"],
                        "weight": 2.25,
                    },
                ]
            else:
                scoring_points = build_scoring_points(str(answer), explanation, dscore)
            w_sum = round(sum(float(p["weight"]) for p in scoring_points), 2)
            assert abs(w_sum - dscore) < 1e-6, f"Weight sum mismatch {ext_no}: {w_sum} != {dscore}"

        tags = ["整合题库", q["source"].split("（")[0]]
        if q.get("subType"):
            tags.append(q["subType"])
        if "已核验勘误" in explanation:
            tags.append("已核验勘误")

        final_new.append({
            "bankKey": "integrated_bank",
            "externalNo": ext_no,
            "chapter": chapter,
            "type": qtype,
            "subType": q.get("subType"),
            "difficulty": infer_difficulty(q),
            "defaultScore": dscore,
            "stem": stem,
            "options": options,
            "answer": answer,
            "acceptedAliases": accepted_aliases,
            "scoringPoints": scoring_points,
            "explanation": explanation,
            "explanationImages": [],
            "sourceRef": f"《{q['source']}》",
            "tags": tags,
            "contentHash": ch,
        })

    # Strict validation checks across ALL questions
    all_questions = base_questions + final_new
    assert len({q["contentHash"] for q in all_questions}) == len(all_questions), "Duplicate contentHash detected!"
    for q in final_new:
        assert len(q["stem"]) >= 4, f"Short stem in {q['externalNo']}"
        assert q["answer"], f"Empty answer in {q['externalNo']}"
        assert len(q["explanation"]) >= 10, f"Short explanation in {q['externalNo']}"
        if q["type"] == "single_choice":
            keys = [o["key"] for o in q["options"]]
            assert len(keys) >= 4 and q["answer"] in keys, f"Invalid SC {q['externalNo']}"
        elif q["type"] == "multiple_choice":
            keys = {o["key"] for o in q["options"]}
            assert len(keys) >= 3 and len(q["answer"]) >= 2 and set(q["answer"]).issubset(keys), f"Invalid MC {q['externalNo']}"
        elif q["type"] == "true_false":
            assert q["answer"] in ("A", "B")
        elif q["type"] == "fill_blank":
            assert isinstance(q["answer"], list) and len(q["answer"]) >= 1

    new_count = len(final_new)
    total_count = len(all_questions)
    by_type_new = Counter(q["type"] for q in final_new)
    by_type_all = Counter(q["type"] for q in all_questions)

    base_banks = [b for b in seed["banks"] if b["key"] in ("class_quiz", "final_bank")]
    base_banks.append({
        "key": "integrated_bank",
        "name": f"软件工程整合补充题库（{new_count} 题）",
        "description": (
            f"整合模拟试卷、章节小测与历年复习题库并经严格去重与教材核验："
            f"含单选 {by_type_new['single_choice']}、多选 {by_type_new['multiple_choice']}、"
            f"判断 {by_type_new['true_false']}、填空 {by_type_new['fill_blank']}、"
            f"名词解释 {by_type_new['term_definition']}、简答 {by_type_new['short_answer']}、"
            f"综合应用 {by_type_new['comprehensive']} 题。"
        ),
        "sourceType": "seed",
    })

    updated_seed = {
        "version": "1.2.0",
        "course": {
            **seed["course"],
            "description": (
                f"预置《软件工程》核心题库（共 {total_count} 题），整合课堂测验题库（150 题）、"
                f"期末考核大纲题库（117 题，含 14 道往年 A 卷与 10 张高清矢量参考图）"
                f"与整合补充题库（{new_count} 题，覆盖多选/单选/判断/填空/主观大题，全部经教材核验去重）。"
            ),
        },
        "banks": base_banks,
        "diagramManifest": seed.get("diagramManifest", []),
        "questions": all_questions,
    }

    tmp_path = SEED_PATH.with_suffix(".json.tmp")
    tmp_path.write_text(json.dumps(updated_seed, ensure_ascii=False, indent=2), encoding="utf-8")
    os.replace(tmp_path, SEED_PATH)

    print(f"[OK] Raw new candidates parsed: {len(raw_new)}")
    print(f"[OK] Audited & deduplicated new questions added: {new_count}")
    print(f"[OK] Total built-in questions in seed: {total_count} (267 original + {new_count} new)")
    print(f"[OK] New questions by type: {dict(by_type_new)}")
    print(f"[OK] Total questions by type: {dict(by_type_all)}")
    print(f"[OK] New questions by chapter:")
    for ch in VALID_CHAPTERS:
        c = sum(1 for q in final_new if q["chapter"] == ch)
        if c:
            print(f"     {ch}: {c}")
    print(f"[OK] Applied {len(fix_log)} verified corrections/cleanups:")
    for msg in fix_log:
        print(f"     - {msg}")


if __name__ == "__main__":
    main()
