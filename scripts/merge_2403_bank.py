"""
Audit, clean, deduplicate, and merge the 2403 Software Engineering quiz bank
(`docs/12.27/2403/软件工程2403题库（150题）.docx`) into `seed/software_engineering.json`.

Findings from 1-to-1 cross-audit against existing 688 questions:
- All 150 stems in 2403 map 1-to-1 to the 150 stems in `class_quiz` (2404 课堂测验).
- All 40 true/false and 40 fill-in-the-blank items are 100% identical in stem & answer
  (after fixing OCR glitches in 2403 #2, #7, #36) -> deduplicated.
- Among the 70 single-choice items, 30 share essentially identical option sets -> deduplicated.
- The remaining 40 single-choice items preserve authentic original Chaoxing `{A...#B...#C...#D...}`
  options & distractors that differ substantially from `class_quiz` (e.g. #47 伪代码 vs 数据流图,
  #49 建立基线 vs 变更控制, #50 边界值分析 vs 等价类划分, #52 开源协作+迭代开发 vs 敏捷开发,
  #81 拒绝一切文档 vs 强调完备文档先行, #84 程序流程图 vs 等价类风格, #102 判定表 vs 程序流程图).

This script:
- Preserves all existing 688 questions (class_quiz 150 + final_bank 117 + integrated_bank 421)
  100% untouched (idempotent on re-run).
- Adds a 4th built-in bank `quiz_2403` containing the 40 cleaned, textbook-verified
  authentic-option single-choice items (total = 728 questions, seed version 1.3.0).
"""
from __future__ import annotations

import json
import re
import sys
from collections import Counter
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any

from docx import Document

ROOT = Path(__file__).resolve().parents[1]
DOCX_PATH = ROOT / "docs" / "12.27" / "2403" / "软件工程2403题库（150题）.docx"
SEED_PATH = ROOT / "seed" / "software_engineering.json"

sys.path.insert(0, str(ROOT / "scripts"))
from extract_seed_data import compute_content_hash  # noqa: E402

# OCR & punctuation cleanup for stems in 2403 docx (preserving exact meaning)
STEM_CLEANUP: dict[int, str] = {
    55: "校园日志处理系统流程：接收日志→过滤日志→解析日志→存储日志，每一步组件可以独立替换，适合架构是",
    58: "代码评审发现判定函数 400 行，阈值数字硬编码写在代码，应当",
    69: "识别“第三方读卡器接口文档缺失”可能造成项目延期，评估概率和影响，制定备选方案属于",
    104: "软件配置管理英文缩写",
}

# Explicit 16-chapter TOC overrides where 2403 option emphasis clarifies chapter placement
CHAPTER_OVERRIDES: dict[int, str] = {
    58: "第 12 章 编写代码",
    82: "第 13 章 软件测试",
}

# Tailored explanations for items where 2403's authentic answer/distractor differs notably
CUSTOM_EXPLANATIONS: dict[int, str] = {
    45: "2403 原题选项要点：模块化软件设计通过“分而治之”将复杂系统拆分为相对独立的模块，最主要目标是降低软件复杂度，提升代码可读性与后期可维护性。",
    46: "2403 原题选项要点：分层架构规定上层仅通过接口调用下层服务，使得单层实现修改不会扩散到其他层，模块便于替换和复用。",
    47: "2403 原题选项要点：程序流程图、判定表和 N-S 盒图均属于图形/表格化的详细设计工具；伪代码（PDL）属于文本/语言描述工具，不属于图形化工具。",
    49: "2403 原题选项要点：配置项经正式评审通过并冻结版本（如 V2.0）即建立基线（Baseline），此后任何修改都必须走正式变更控制流程。",
    50: "2403 原题选项要点：只关注输入卡号与输出结果、不看内部代码逻辑属于黑盒测试；选项中仅边界值分析为黑盒测试方法，其余语句覆盖、基本路径测试、条件组合覆盖均为白盒测试方法。",
    51: "2403 原题选项要点：多组估算差异巨大时，应首先核对各组的假设条件、工作范围与估算依据，找出差异根源后再协调校准，而不是盲目取平均或最大保守值。",
    52: "2403 原题选项要点：校园开源社团共同维护代码、经评审测试合并并按每 3 周周期发布新版本，典型特征是开源协作结合短周期迭代开发。",
    53: "2403 原题选项要点：可验证（可测试）的需求必须具备明确、可量化的检验指标，如“单条报修提交响应时间小于 2 秒”；美观大方、扩展性良好等表述均缺乏客观量化标准。",
    56: "2403 原题选项要点：远距离、强光环境下的展示界面应采用大字号、醒目颜色标识关键结果，并将次要信息默认折叠以降低视觉噪声。",
    58: "2403 原题选项要点：过长函数（400 行）和魔数硬编码严重降低可读性与可维护性，应在代码评审阶段及时重构拆分函数并提取常量，再提交测试。",
    59: "2403 原题选项要点：绕过变更控制直接在线上修改冻结版本，会导致缺少影响评估、文档与测试用例不同步以及版本无法追溯等严重配置管理风险。",
    61: "2403 原题选项要点：立项可行性研究通常包括技术可行性、经济可行性、操作（运行）可行性与法律/社会可行性，不包含“销售可行性”。",
    62: "2403 原题选项要点：UML 时序图（顺序图）专门按时间先后顺序描述对象之间消息传递的交互过程。",
    64: "2403 原题选项要点：模块独立性由内聚和耦合共同衡量，独立性越高意味着模块内部联系越紧密（高内聚）、模块之间依赖越少（低耦合）。",
    73: "2403 原题选项要点：需求工程包含需求获取、需求分析、需求规格说明、需求验证与需求管理；单元测试属于软件测试阶段，不属于需求工程活动。",
    76: "2403 原题选项要点：软件配置管理（SCM）核心工作包括版本管理、基线管理、变更控制和配置审计，严禁随意直接修改正式基线版本。",
    77: "2403 原题选项要点：增量模型将软件划分为若干增量构件，分阶段逐步交付可用的软件版本。",
    78: "2403 原题选项要点：UML 用例图由参与者（Actor）、用例（Use Case）以及它们之间的关系（关联、包含、扩展、泛化）构成。",
    81: "2403 原题选项要点：敏捷开发强调“可工作软件高于详尽文档”，强调精简必要文档，但并非“拒绝一切文档”。",
    82: "2403 原题选项要点：McCabe 环形复杂度（圈复杂度）用于度量程序控制流的逻辑复杂度，并确定白盒基本路径测试所需独立路径数量的上界。",
    83: "2403 原题选项要点：回归测试在代码修改或缺陷修复后执行，主要目的是保证已有业务功能没有被改动破坏或引入新缺陷。",
    84: "2403 原题选项要点：分层架构、管道-过滤器、事件驱动架构均属于软件体系结构风格；程序流程图是详细设计阶段的过程描述工具，不是体系结构风格。",
    86: "2403 原题选项要点：原型模型通过快速构建可运行原型与用户反复确认，最适合用户需求模糊不清、难以一次性表述完整的项目场景。",
    87: "2403 原题选项要点：螺旋模型的四个象限为制定计划（确定目标与方案）、风险分析、实施工程（开发验证）和客户评估，不包含单独的“代码性能调优”象限。",
    89: "2403 原题选项要点：软件逻辑老化（退化）并非硬件损坏引起，而是软件经过多次修改和迭代后原有架构逐渐混乱、维护成本不断上升所致。",
    90: "2403 原题选项要点：甘特图以横向条形图直观展示项目各任务的起止时间、进度安排与并行关系，但不易直接展示任务间依赖关系与关键路径。",
    94: "2403 原题选项要点：非功能需求描述系统的性能、并发量、可靠性、安全性等质量属性，“系统并发支持 200 用户”属于典型的性能/并发非功能需求。",
    95: "2403 原题选项要点：功能需求描述系统必须完成的业务操作，“支持学生提交报修工单”属于功能需求，其余响应时间、7×24 运行、数据保存年限均为非功能需求。",
    100: "2403 原题选项要点：集成测试将已通过单元测试的模块组装起来，重点检验模块之间的接口交互和数据传递是否正确。",
    101: "2403 原题选项要点：单元测试针对软件最小可测单元开展，主要测试对象是独立模块、函数或类。",
    102: "2403 原题选项要点：判定表用于描述复杂多条件组合对应的动作规则，属于详细设计工具；用例图、状态图、时序图属于 UML 需求/行为建模图。",
    106: "2403 原题选项要点：瀑布模型各阶段顺序推进且文档先行，一旦前期需求发生变更，后期返工和需求变更代价非常高。",
    107: "2403 原题选项要点：增量模型虽能分批交付，但如果前期缺少良好的整体架构设计，随着增量不断叠加，后期极易出现结构混乱和集成困难。",
    108: "2403 原题选项要点：黑盒测试把被测程序视为不透明的盒子，只依据规格说明书关注输入数据、业务功能和输出结果，不关注程序内部源代码逻辑。",
}


def norm(s: str) -> str:
    return re.sub(r"[\s，。、；：？！,.?!（）()【】\[\]“”\"'‘’—\-_]", "", s).lower()


def parse_2403_docx() -> list[tuple[int, str, list[str], str]]:
    doc = Document(DOCX_PATH)
    lines = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
    items: list[tuple[int, str, list[str], str]] = []
    i = 0
    while i < len(lines):
        m = re.match(r"^(\d+)\.\s*（(判断题|单选题|填空题)）(.*)", lines[i])
        if m:
            no = int(m.group(1))
            qtype = m.group(2)
            rest = re.sub(r"^\d+\.\s*（(判断题|单选题|填空题)）", "", m.group(3).strip()).strip()
            block = [rest]
            i += 1
            ans = ""
            while (
                i < len(lines)
                and not re.match(r"^(\d+)\.\s*（(判断题|单选题|填空题)）", lines[i])
                and not re.match(r"^[一二三]、", lines[i])
            ):
                if lines[i].startswith("答案："):
                    am = re.match(r"答案：([^\s　]+)", lines[i])
                    if am:
                        ans = am.group(1).strip()
                else:
                    block.append(lines[i])
                i += 1
            items.append((no, qtype, block, ans))
        else:
            i += 1
    assert len(items) == 150, f"Expected 150 items in 2403 docx, got {len(items)}"
    return items


def extract_brace_options(block: list[str], no: int) -> list[dict[str, str]]:
    brace_lines = [b for b in block if b.startswith("{") and "}" in b]
    assert brace_lines, f"Missing brace options in 2403 #{no}"
    brace = brace_lines[0]
    inner = brace[brace.find("{") + 1 : brace.rfind("}")]
    opts: list[dict[str, str]] = []
    for part in inner.split("#"):
        pm = re.match(r"^([A-D])[\.．、\s]*(.*)", part.strip())
        assert pm, f"Malformed option part in 2403 #{no}: {part}"
        opts.append({"key": pm.group(1), "text": pm.group(2).strip()})
    assert len(opts) == 4, f"Expected 4 options in 2403 #{no}, got {len(opts)}"
    return opts


def main() -> None:
    seed = json.loads(SEED_PATH.read_text(encoding="utf-8"))

    # Keep all non-quiz_2403 questions strictly untouched (idempotent re-run)
    base_questions = [q for q in seed["questions"] if q["bankKey"] != "quiz_2403"]
    assert len(base_questions) == 688, f"Expected 688 base questions, got {len(base_questions)}"
    class_quiz = [q for q in base_questions if q["bankKey"] == "class_quiz"]
    existing_hashes = {q["contentHash"] for q in base_questions}

    raw_items = parse_2403_docx()
    new_questions: list[dict[str, Any]] = []
    seq_no = 0

    for no, qtype, block, ans in raw_items:
        if qtype != "单选题":
            # Audited: all 40 true/false and 40 fill-blank are 100% identical to class_quiz
            continue

        raw_stem = STEM_CLEANUP.get(no, block[0]).strip()
        best = max(class_quiz, key=lambda q: SequenceMatcher(None, norm(raw_stem), norm(q["stem"])).ratio())
        b_opts = extract_brace_options(block, no)
        s_opts = {o["key"]: o["text"] for o in best["options"]}
        b_map = {o["key"]: o["text"] for o in b_opts}

        # Check option-set distinctness (order-independent) + answer wording distinctness
        b_norms = sorted(norm(o["text"]) for o in b_opts)
        s_norms = sorted(norm(v) for v in s_opts.values())
        avg_sim = sum(max(SequenceMatcher(None, bv, sv).ratio() for sv in s_norms) for bv in b_norms) / len(b_norms)
        ans_sim = SequenceMatcher(None, norm(b_map[ans]), norm(s_opts[best["answer"]])).ratio()

        if not (avg_sim < 0.72 or ans_sim < 0.70):
            continue

        # Clean stem using class_quiz polished stem where identical in meaning, or explicit cleanup
        stem = STEM_CLEANUP.get(no, best["stem"])
        chapter = CHAPTER_OVERRIDES.get(no, best["chapter"])
        content_hash = compute_content_hash("single_choice", stem, ans, b_opts)
        assert content_hash not in existing_hashes, f"Unexpected hash collision on 2403 #{no}"
        existing_hashes.add(content_hash)

        seq_no += 1
        explanation = CUSTOM_EXPLANATIONS.get(no) or (
            f"2403 原题选项要点：{best['explanation']}"
            if best.get("explanation")
            else f"正确答案为 {ans}（{b_map[ans]}）。"
        )
        tags = list(dict.fromkeys(["2403原题选项", *(best.get("tags") or [])]))

        new_questions.append(
            {
                "bankKey": "quiz_2403",
                "externalNo": f"C{seq_no:03d}",
                "chapter": chapter,
                "type": "single_choice",
                "subType": None,
                "difficulty": best.get("difficulty", "easy"),
                "defaultScore": 1,
                "stem": stem,
                "options": b_opts,
                "answer": ans,
                "acceptedAliases": [],
                "scoringPoints": [],
                "explanation": explanation,
                "explanationImages": [],
                "sourceRef": f"2403 课堂测验题库（150 题）第 {no} 题（原版选项）",
                "tags": tags,
                "contentHash": content_hash,
            }
        )

    assert len(new_questions) == 40, f"Expected 40 distinct 2403 single-choice items, got {len(new_questions)}"

    # Update banks metadata
    banks = [b for b in seed["banks"] if b["key"] != "quiz_2403"]
    banks.append(
        {
            "key": "quiz_2403",
            "name": "2403 课堂测验原版选项补充（40 题）",
            "description": (
                "经与 2404 课堂测验 150 题逐题核验去重（110 题完全重复已过滤），保留 2403 题库中 40 道具有不同原始选项与干扰项的高价值单选题，"
                "已修复 OCR 错字并按 16 章教材目录归类。"
            ),
            "sourceType": "seed",
        }
    )

    total = len(base_questions) + len(new_questions)
    seed["version"] = "1.3.0"
    seed["course"]["description"] = (
        f"预置《软件工程》核心题库（共 {total} 题），整合课堂测验题库（150 题）、期末考核大纲题库（117 题，含 14 道往年 A 卷与 10 张高清矢量参考图）、"
        f"整合补充题库（421 题）与 2403 原版选项补充题库（{len(new_questions)} 题，经去重与 OCR 校正），并内置按 16 章考纲 100 分权重设计的精编模拟卷。"
    )
    seed["banks"] = banks
    seed["questions"] = base_questions + new_questions

    SEED_PATH.write_text(json.dumps(seed, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    ch_dist = Counter(q["chapter"] for q in new_questions)
    print(f"Merged quiz_2403 successfully! New items: {len(new_questions)}, Total seed questions: {total}")
    for ch, cnt in sorted(ch_dist.items(), key=lambda x: int(x[0].split()[1])):
        print(f"  {ch}: +{cnt}")


if __name__ == "__main__":
    main()
