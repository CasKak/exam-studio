#!/usr/bin/env python3
"""
Idempotently optimize and supplement `seed/software_engineering.json` (v1.5.0 -> v1.6.0)
using `../软件工程期末复习/02_题库大全/`:

1. Replace text-only figure descriptions in existing stems & answers with real crisp SVG/PNG diagrams.
2. Supplement 50 deduplicated, textbook-verified questions (D01-D50) in a new 7th bank
   `supplement_02_bank` ("题库大全补全与图示大题专项").
3. Format all subjective answers cleanly: vertical indented circled numerals (① ② ③),
   repaired stray PDF line wraps, and structured Markdown decision tables.
4. Add bespoke 【记忆口诀】 mnemonics in explanations for 100% of short_answer questions
   and replace generic placeholder explanations.
"""
from __future__ import annotations

import json
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
SEED_PATH = ROOT / "seed" / "software_engineering.json"
DIAGRAM_DIR = ROOT / "seed" / "diagrams"

sys.path.insert(0, str(ROOT / "scripts"))
sys.path.insert(0, str(ROOT / "scripts" / "lib"))
from extract_seed_data import compute_content_hash  # noqa: E402
from memory_hooks_data import MEMORY_HOOK_UPGRADES  # noqa: E402
from supplement_02_data import EXISTING_SA_UPGRADES, SUPPLEMENT_02_QUESTIONS  # noqa: E402

IMG_LINE_RE = re.compile(r"^!\[[^\]]*\]\(/assets/diagrams/[^)]+\)$")
MNEMONIC_BLOCK_RE = re.compile(r"\n?【(?:记忆口诀|记忆钩子)】[^\n]*$")


def strip_embedded_imgs(text: str) -> str:
    lines = [ln for ln in (text or "").splitlines() if not IMG_LINE_RE.match(ln.strip())]
    return re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()


def heal_pdf_line_wraps(text: str) -> str:
    """Repair stray mid-sentence newlines from earlier PDF text extraction without breaking lists/tables/code."""
    if not text:
        return text
    parts = re.split(r"(```[\s\S]*?```)", text)
    fixed_parts = []
    for idx, part in enumerate(parts):
        if part.startswith("```") and part.endswith("```"):
            # Ensure clean blank-line separation around fenced code blocks
            if fixed_parts and fixed_parts[-1] and not fixed_parts[-1].endswith("\n"):
                fixed_parts[-1] += "\n\n"
            fixed_parts.append(part)
            continue
        lines = part.splitlines()
        merged: list[str] = []
        for raw in lines:
            s = raw.rstrip()
            st = s.strip()
            if not st:
                merged.append("")
                continue
            if not merged or merged[-1] == "":
                merged.append(s)
                continue
            prev = merged[-1].rstrip()
            prev_st = prev.strip()
            # Never join tables, images, list items, headings, or lines ending with sentence/list punctuation
            is_new_block = bool(
                st.startswith(("|", "![", "-", "•", "·", "【", "①", "②", "③", "④", "⑤", "⑥", "⑦", "⑧", "⑨", "⑩"))
                or re.match(r"^(?:\d+[\.．、\)）]|[（(]\d+[）)]|[一二三四五六七八九十]+、|规则\s*\d+|用例\s*\d+|步骤\s*\d+|路径\s*\d+)", st)
            )
            prev_is_special = bool(
                prev_st.startswith(("|", "!["))
                or prev_st.endswith(("。", "！", "？", "：", ":", "；", ";", "）", ")", "」", "”", ".", "!", "?"))
                or "→" in prev_st
                and "→" in st
                and len(prev_st) < 42
            )
            if not is_new_block and not prev_is_special:
                # Join stray mid-sentence PDF wrap cleanly
                sep = " " if (re.search(r"[A-Za-z0-9]$", prev) and re.match(r"^[A-Za-z0-9]", st)) else ""
                merged[-1] = prev + sep + st
            else:
                merged.append(s)
        chunk = "\n".join(merged).strip()
        if chunk:
            if fixed_parts and fixed_parts[-1].endswith("```"):
                fixed_parts.append("\n\n" + chunk)
            else:
                fixed_parts.append(chunk)
    return "".join(fixed_parts).strip()


def format_vertical_circled(text: str) -> str:
    """Ensure circled numerals ①②③... are vertically stacked with clean 3-space indentation."""
    if not text:
        return text
    parts = re.split(r"(```[\s\S]*?```)", text)
    out_parts = []
    for part in parts:
        if part.startswith("```") and part.endswith("```"):
            if out_parts and out_parts[-1] and not out_parts[-1].endswith("\n"):
                out_parts[-1] += "\n\n"
            out_parts.append(part)
            continue
        new_lines: list[str] = []
        for raw in part.splitlines():
            st = raw.strip()
            if not st:
                new_lines.append("")
                continue
            if st.startswith(("|", "![", "【记忆口诀】")):
                new_lines.append(raw)
                continue

            has_1 = bool(re.search(r"①(?![、，,和与至～\-）)])", st))
            has_2 = bool(re.search(r"②(?![、，,和与至～\-）)])", st))
            if has_1 and has_2:
                # Split before every circled numeral that starts a sub-item
                chunks = re.split(
                    r"(?<=[：:；;。！？\s])(?=[①②③④⑤⑥⑦⑧⑨⑩](?![、，,和与至～\-）)]))",
                    st,
                )
                if len(chunks) == 1:
                    # Also handle tight punctuation without space, e.g. `。②` or `：①`
                    chunks = re.split(
                        r"(?=[①②③④⑤⑥⑦⑧⑨⑩](?![、，,和与至～\-）)]))",
                        st,
                    )
                    chunks = [c.strip() for c in chunks if c.strip()]
                if len(chunks) >= 2:
                    first = chunks[0].strip()
                    has_parent = bool(first and not re.match(r"^[①②③④⑤⑥⑦⑧⑨⑩]", first))
                    if has_parent:
                        new_lines.append(first)
                        for sub in chunks[1:]:
                            sub_s = sub.strip()
                            if sub_s:
                                sub_s = re.sub(r"^([①②③④⑤⑥⑦⑧⑨⑩])\s*", r"\1 ", sub_s)
                                new_lines.append("   " + sub_s)
                    else:
                        for sub in chunks:
                            sub_s = sub.strip()
                            if sub_s:
                                sub_s = re.sub(r"^([①②③④⑤⑥⑦⑧⑨⑩])\s*", r"\1 ", sub_s)
                                new_lines.append(sub_s)
                    continue

            # Normalize standalone circled lines (add 3-space indent if preceded by a numbered heading!)
            m_cir = re.match(r"^([①②③④⑤⑥⑦⑧⑨⑩])\s*(.+)$", st)
            if m_cir:
                prev_nonempty = next((ln for ln in reversed(new_lines) if ln.strip()), "")
                under_parent = bool(
                    re.match(r"^(?:\d+[\.．、]|[一二三四五六七八九十]+、)", prev_nonempty.strip())
                    or prev_nonempty.startswith("   ")
                    or prev_nonempty.strip().endswith(("：", ":"))
                )
                prefix = "   " if under_parent else ""
                new_lines.append(f"{prefix}{m_cir.group(1)} {m_cir.group(2).strip()}")
                continue

            new_lines.append(raw)
        chunk = "\n".join(new_lines).strip()
        if chunk:
            if out_parts and out_parts[-1].endswith("```"):
                out_parts.append("\n\n" + chunk)
            else:
                out_parts.append(chunk)
    return re.sub(r"\n{3,}", "\n\n", "".join(out_parts)).strip()


def apply_existing_diagram_upgrades(q: dict[str, Any]) -> None:
    """Attach real crisp stem & answer diagrams to existing final_bank & integrated_bank questions."""
    key = f"{q['bankKey']}:{q['externalNo']}"

    # Helper to append diagrams cleanly to answer/stem & track explanationImages
    def set_stem_with_imgs(new_stem_text: str, stem_imgs: list[tuple[str, str]]):
        blocks = [new_stem_text.strip()]
        blocks.append("\n".join(f"![{cap}]({url})" for cap, url in stem_imgs))
        q["stem"] = "\n\n".join(blocks)

    def append_answer_imgs(ans_text: str, ans_imgs: list[tuple[str, str]]):
        base = strip_embedded_imgs(ans_text)
        img_md = "\n".join(f"![{cap}]({url})" for cap, url in ans_imgs)
        q["answer"] = f"{base}\n\n{img_md}"
        # Keep explanationImages synced with answer diagrams for metadata & exports (UI deduplicates!)
        urls = [url for _, url in ans_imgs]
        for u in q.get("explanationImages") or []:
            if u not in urls:
                urls.append(u)
        q["explanationImages"] = urls

    if key == "final_bank:024":
        set_stem_with_imgs(
            "观察下方父图与加工 2.1 的现有子图，判断这个数据流图分解是否平衡；若不平衡，请在子图中补齐缺失的边界数据流，并说明哪些接点需要依据业务定义确认。",
            [("父图与加工 2.1 现有子图", "/assets/diagrams/se_024_stem.svg")],
        )
        append_answer_imgs(
            q["answer"],
            [("分层数据流图的接口校对与子图补线参考图", "/assets/diagrams/se_024_1.png")],
        )

    elif key == "final_bank:025":
        set_stem_with_imgs(
            "社团提交场地预约申请，系统向场地管理员发送待审核申请，接收管理员的审核意见，最后把预约结果反馈给社团。"
            "某人分解顶层 DFD 后画出了下方子图（图中 D1 预约记录为内部数据存储，供两个加工读写）。\n"
            "请写出顶层图的全部边界数据流及方向，找出子图缺失的边界数据流，并说明 D1 是否需要出现在顶层图中。",
            [("社团场地预约系统现有不完整子图", "/assets/diagrams/se_025_stem.svg")],
        )
        append_answer_imgs(
            "1. 顶层图的四条边界数据流：\n"
            "   ① 社团 → 场地预约系统（预约申请）；\n"
            "   ② 场地预约系统 → 场地管理员（待审核申请）；\n"
            "   ③ 场地管理员 → 场地预约系统（审核意见）；\n"
            "   ④ 场地预约系统 → 社团（预约结果）。\n"
            "2. 子图缺失的边界流：缺少「审核意见」，应补画「场地管理员 → 1.2 记录审核并反馈（审核意见）」。\n"
            "3. 关于 D1：D1「预约记录」属于系统内部数据存储，顶层上下文图应省略，仅在分解子图中画出。",
            [("顶层上下文图与补齐边界流后的平衡子图", "/assets/diagrams/se_025_ans.svg")],
        )

    elif key == "final_bank:034":
        append_answer_imgs(
            "1. 实体及主键：\n"
            "   ① 院系（院系号为主键，名称）；\n"
            "   ② 课程（课程号为主键，名称）；\n"
            "   ③ 学生（学号为主键，姓名）。\n"
            "2. 联系及基数：\n"
            "   ① 院系 1 — 开设 — N（0..*）课程：每门课程恰好由一个院系开设，一个院系可开设零到多门课程；\n"
            "   ② 学生 M（0..*）— 选课 — N（0..*）课程：同一学生对同一门课程至多选一次；\n"
            "   ③ 最终成绩是「选课」联系的属性（若将选课转为关联实体，则以 `(学号, 课程号)` 为联合主键并保存最终成绩，学生、课程分别与选课形成一对多联系）。",
            [("院系—课程—学生 E-R 图", "/assets/diagrams/se_034_ans.svg")],
        )
        q["scoringPoints"] = [
            {"label": "三个实体及主键（院系号、课程号、学号）", "keywords": ["院系", "院系号", "课程", "课程号", "学生", "学号"], "weight": 2},
            {"label": "院系与课程为 1:N 开设联系", "keywords": ["开设", "1", "N", "零到多"], "weight": 2},
            {"label": "学生与课程为 M:N 选课联系且最终成绩归属选课", "keywords": ["选课", "M", "最终成绩", "联合主键"], "weight": 3},
        ]

    elif key == "final_bank:035":
        append_answer_imgs(
            "1. 状态与转换清单：\n"
            "   ① 初态 → 等待打印（创建打印任务）；\n"
            "   ② 等待打印 —[开始打印]→ 打印中；\n"
            "   ③ 等待打印 —[取消任务]→ 已取消 → 终态；\n"
            "   ④ 打印中 —[打印成功]→ 已完成 → 终态；\n"
            "   ⑤ 打印中 —[缺纸 / 提示补纸]→ 等待补纸；\n"
            "   ⑥ 等待补纸 —[补纸后恢复]→ 打印中。\n"
            "2. 状态转换图如下：",
            [("打印任务状态转换图", "/assets/diagrams/se_035_ans.svg")],
        )

    elif key == "final_bank:036":
        append_answer_imgs(
            q["answer"],
            [
                ("机票预订系统分解数据流图", "/assets/diagrams/se_036_1.png"),
                ("机票预订系统 E-R 图", "/assets/diagrams/se_036_2.png"),
            ],
        )

    elif key == "final_bank:041":
        set_stem_with_imgs(
            "下方普通 Petri 网的三个库所依次为「待装订」「空闲装订机」「装订中」，初始标记为 M0 = (2, 1, 0)。"
            "变迁「开始装订」每触发一次，从前两个库所各消耗 1 个托肯，并向第三个库所加入 1 个托肯。\n"
            "请判断该变迁能否立即触发？触发一次后标记是什么，能否紧接着再触发一次？",
            [("普通 Petri 网初始状态 M0 = (2, 1, 0)", "/assets/diagrams/se_041_stem.svg")],
        )
        append_answer_imgs(
            "1. 能否立即触发：可以触发一次（两个输入库所均至少有 1 个托肯，满足变迁激发条件）。\n"
            "2. 触发后标记：`M1 = (1, 0, 1)`。\n"
            "3. 能否紧接着再触发：不能，因为「空闲装订机」库所托肯数已减为 0，不满足再次激发条件。",
            [("触发一次「开始装订」后的状态 M1 = (1, 0, 1)", "/assets/diagrams/se_041_ans.svg")],
        )
        q["scoringPoints"] = [
            {"label": "判断可以立即触发一次", "keywords": ["可以触发", "激发"], "weight": 2},
            {"label": "触发后标记为 (1, 0, 1)", "keywords": ["1", "0", "标记"], "weight": 2},
            {"label": "因空闲装订机无托肯，不能紧接着再触发", "keywords": ["不能", "空闲装订机", "托肯"], "weight": 2},
        ]

    elif key == "final_bank:042":
        append_answer_imgs(
            "1. 有穷状态机五元组 `M = (J, K, T, S, F)`：\n"
            "   ① 状态集 `J = {待核验, 待确认, 已提交, 已取消}`；\n"
            "   ② 输入集 `K = {核验成功, 确认提交, 取消}`；\n"
            "   ③ 初态 `S = 待核验`，终态集 `F = {已提交, 已取消}`；\n"
            "   ④ 转换函数 `T`：待核验遇「核验成功→待确认、确认提交→待核验、取消→已取消」；待确认遇「核验成功→待确认、确认提交→已提交、取消→已取消」。\n"
            "2. 序列演算：\n"
            "   ① 第一组「核验成功、确认提交」：由待核验到待确认，再到已提交（终态）；\n"
            "   ② 第二组「确认提交、核验成功、取消」：先停在待核验，核验成功后到待确认，随后到已取消（终态）。",
            [("练习提交终端有穷状态机（FSM）转换图", "/assets/diagrams/se_042_ans.svg")],
        )
        q["scoringPoints"] = [
            {"label": "写出状态集 J、输入集 K、初态 S、终态集 F", "keywords": ["待核验", "待确认", "已提交", "已取消", "核验成功", "确认提交", "取消"], "weight": 3},
            {"label": "写出各状态转换函数 T", "keywords": ["转换函数", "待核验", "待确认"], "weight": 2},
            {"label": "正确演算两组输入序列最终分别到达已提交与已取消", "keywords": ["已提交", "已取消", "待确认"], "weight": 2},
        ]

    elif key == "final_bank:046":
        set_stem_with_imgs(
            "如下图所示，总控模块 M 分别直接调用 A 和 B，且只有 M 可以调用 B。现有设计由模块 A 中的判定来决定 B 是否执行，A 将判定结果返回给 M。\n"
            "请解释「作用域」和「控制域」的含义，指出原设计存在的问题，并给出一种调整设计的方法。",
            [("现有模块调用与判定位置示意图", "/assets/diagrams/se_046_stem.svg")],
        )
        append_answer_imgs(
            "1. 概念说明：\n"
            "   ① 控制域：模块 A 的控制域包括 A 本身以及所有直接或间接从属于 A 的下级模块（图中仅含 A）；\n"
            "   ② 作用域：模块 A 内某判定的作用域是所有受该判定结果影响的模块集合（图中至少包含 B）。\n"
            "2. 存在问题：B 位于 A 的控制域之外，导致判定作用域超出控制域，形成控制耦合。\n"
            "3. 调整方法：由 A 将判定所需的数据返回给总控模块 M，在 M 内完成判定并直接决定是否调用 B，使判定作用域落入 M 的控制域之内。",
            [("改进设计：判定上移至总控模块 M", "/assets/diagrams/se_046_ans.svg")],
        )

    elif key == "final_bank:047":
        set_stem_with_imgs(
            "观察下方软件结构图（以总控为第 1 层，图中 D 表示同一个共享模块），分别求该软件结构的深度、宽度、模块 A 的扇出及模块 D 的扇入。",
            [("软件模块结构图（总控—A/B—C/D/E）", "/assets/diagrams/se_047_stem.svg")],
        )

    elif key == "final_bank:048":
        append_answer_imgs(
            "1. 设计方法：采用面向数据流的**事务分析**方法。\n"
            "2. 模块控制关系：顶层协调模块负责接收并校验请求，再交由事务调度模块（事务中心）按请求类别分发至「查询空档」「新建预约」「取消预约」三个分支；三个分支统一调用共享的「预约数据访问模块」（提高扇入、降低耦合）。\n"
            "3. 三个处理分支的接口与返回结果：\n"
            "   ① `查询空档(场地编号, 日期)` → 返回可约时段列表（可能为空）；\n"
            "   ② `新建预约(用户编号, 场地编号, 日期, 时段)` → 空闲则登记并返回预约编号，已占用则返回时段占用提示；\n"
            "   ③ `取消预约(用户编号, 预约编号)` → 预约存在且属于该预约者时取消并释放时段，预约不存在或用户不匹配时返回对应失败结果。\n"
            "4. 降低耦合设计：模块间仅传递必要的业务参数（数据耦合），避免共享全局可变状态，并把数据库读写封装在统一数据访问模块中。",
            [("场地预约服务事务分析软件结构图", "/assets/diagrams/se_048_ans.svg")],
        )
        q["scoringPoints"] = [
            {"label": "选用事务分析并给出顶层协调与事务调度结构", "keywords": ["事务分析", "顶层协调", "事务调度", "数据访问"], "weight": 2},
            {"label": "三个处理分支接口与主要返回结果（查询空档、新建预约、取消预约）", "keywords": ["查询空档", "新建预约", "取消预约", "预约编号", "释放时段"], "weight": 3},
            {"label": "给出降低耦合的具体设计（数据耦合/统一数据访问封装）", "keywords": ["数据耦合", "耦合", "数据访问"], "weight": 2},
        ]

    elif key == "final_bank:052":
        set_stem_with_imgs(
            "根据下方程序控制流图（入口为结点 1，出口为结点 8，结点 2 和结点 5 均为二分判定结点），求其 McCabe 环形复杂度 V(G)，并分别用边和结点数公式、判定结点数公式复核。",
            [("8 结点 9 边程序控制流图", "/assets/diagrams/se_052_stem.svg")],
        )

    elif key == "final_bank:053":
        append_answer_imgs(
            "1. Jackson 数据结构层级关系：\n"
            "   ① 巡检报告 → 文件头、设备记录区、文件尾（三项依次出现，顺序结构）；\n"
            "   ② 设备记录区 → 设备记录 `*`（重复 0 次或多次，重复结构）；\n"
            "   ③ 设备记录 → 设备编号、结果（两项依次出现，顺序结构）；\n"
            "   ④ 结果 → 合格 `°` 或 不合格 `°`（二选一，选择结构）。\n"
            "2. 标准 Jackson 数据结构图如下：",
            [("巡检报告 Jackson 数据结构图", "/assets/diagrams/se_053_ans.svg")],
        )

    elif key == "final_bank:054":
        q["answer"] = (
            "以「已报名、已截止、有名额」为三个条件，化简后的判定表如下（`-` 表示该条件取值不影响动作）：\n\n"
            "| 条件 / 动作 | 规则 1 | 规则 2 | 规则 3 | 规则 4 |\n"
            "| --- | --- | --- | --- | --- |\n"
            "| 已报名 | 是 | 否 | 否 | 否 |\n"
            "| 已截止 | - | 是 | 否 | 否 |\n"
            "| 有名额 | - | - | 否 | 是 |\n"
            "| 返回原报名记录 | √ | | | |\n"
            "| 提示报名关闭 | | √ | | |\n"
            "| 登记候补 | | | √ | |\n"
            "| 正式登记 | | | | √ |\n\n"
            "说明：共 2×2×2 = 8 种原始条件组合；规则 1 合并了 4 列，规则 2 合并了 2 列，化简后共 4 条互斥完备规则。"
        )
        q["scoringPoints"] = [
            {"label": "明确三个条件（已报名、已截止、有名额）与无关条件记号 -", "keywords": ["已报名", "已截止", "有名额"], "weight": 1.4},
            {"label": "规则 1：已报名=是 → 返回原报名记录", "keywords": ["规则1", "返回原报名记录"], "weight": 1.4},
            {"label": "规则 2：未报名且已截止 → 提示报名关闭", "keywords": ["规则2", "提示报名关闭"], "weight": 1.4},
            {"label": "规则 3：未报名、未截止且无名额 → 登记候补", "keywords": ["规则3", "登记候补"], "weight": 1.4},
            {"label": "规则 4：未报名、未截止且有名额 → 正式登记", "keywords": ["规则4", "正式登记"], "weight": 1.4},
        ]

    elif key == "final_bank:063":
        append_answer_imgs(
            q["answer"],
            [("整条判定流图与 C 短路求值展开流图对比", "/assets/diagrams/se_063_ans.svg")],
        )

    elif key == "final_bank:077":
        append_answer_imgs(
            "1. 状态转移清单：\n"
            "   ① 初始 → 待取（创建取件单）；\n"
            "   ② 待取 —[提交取件码，早于截止时刻且码匹配 / 开柜]→ 已取件；\n"
            "   ③ 待取 —[输入错误码，早于截止时刻 / 提示错误]→ 待取（自转移）；\n"
            "   ④ 待取 —[到达截止时刻]→ 已过期；\n"
            "   ⑤ 已取件或已过期 —[再次收到取件码 / 拒绝开柜]→ 保持原状态。\n"
            "2. 覆盖截止时刻的检验序列：先在截止前提交错误码（预期提示错误且保持待取），到达截止时刻后再提交正确码（订单已过期，预期拒绝开柜）。",
            [("配送柜取件单 UML 状态图", "/assets/diagrams/se_077_ans.svg")],
        )

    elif key == "final_bank:081":
        append_answer_imgs(
            q["answer"],
            [
                ("学生选课系统用例图", "/assets/diagrams/se_081_1.png"),
                ("学生选课系统核心类图", "/assets/diagrams/se_081_2.png"),
            ],
        )

    elif key == "final_bank:082":
        append_answer_imgs(
            "1. 基本系统模型（0 层）：设施管理员 → 日报系统（查询日期）；日报系统 → 设施管理员（分校区用水日报）。\n"
            "2. 一级分解两个处理框：\n"
            "   ① 加工 1.1「查询用水记录」：接收查询日期，从内部「D1 用水档案」读取该日用水记录，向加工 1.2 传递「查询日期 + 该日记录」；\n"
            "   ② 加工 1.2「汇总并生成日报」：按校区累加当日用量，向设施管理员输出「分校区用水日报」。\n"
            "3. 对应对象服务：在日报统计对象中可定义服务 `按校区汇总(该日记录)`，输出每个校区的用水合计。",
            [("校园耗水日报系统 0 层与 1 层分解 DFD", "/assets/diagrams/se_082_ans.svg")],
        )
        q["scoringPoints"] = [
            {"label": "基本系统模型外部实体（设施管理员）及输入输出（查询日期、分校区用水日报）", "keywords": ["设施管理员", "查询日期", "分校区用水日报"], "weight": 2.5},
            {"label": "一级分解两个处理框及数据传递（查询用水记录、用水档案、汇总并生成日报）", "keywords": ["查询用水记录", "用水档案", "汇总并生成日报"], "weight": 2.5},
            {"label": "给出对应对象服务（按校区汇总）及输出合计", "keywords": ["按校区汇总", "用水合计"], "weight": 2},
        ]

    elif key == "final_bank:083":
        append_answer_imgs(
            "1. 共同前置路径：观众 → 登记页面（提交场次）→ 登记服务（申请登记）→ 场次名额对象（检查并尝试扣减 1 个名额）。\n"
            "2. 正常路径（尚有名额）：场次名额对象 ⇢ 登记服务（扣减成功）→ 登记服务自调用保存记录 ⇢ 登记页面（登记成功）⇢ 观众（显示成功）。结果：剩余名额减 1，新增 1 条登记记录。\n"
            "3. 满员分支（无名额）：场次名额对象 ⇢ 登记服务（满员）⇢ 登记页面（登记失败）⇢ 观众（显示满员）。结果：剩余名额仍为 0，无新增登记记录。",
            [("展馆线上活动登记 UML 顺序图", "/assets/diagrams/se_083_ans.svg")],
        )

    elif key == "final_bank:102":
        append_answer_imgs(
            "1. 关键路径与总工期：路径 `A → B → D → F` 总耗时 `3 + 4 + 5 + 2 = 14` 天（大于 `A → C → E → F` 的 11 天），故关键路径为 `A → B → D → F`，总工期 14 天。\n"
            "2. 作业 E 的时间参数与总时差：E 的最早开始时刻 `ES = 5`，最早结束时刻 `EF = 9`；紧后作业 F 最早在时刻 12 开始，故 E 最迟结束 `LF = 12`，总时差 `TF = 12 − 9 = 3` 天。\n"
            "3. E 单独延长 4 天的影响：延长量（4 天）超出总时差（3 天）1 天，E 于时刻 13 结束、F 于时刻 13 开始，新总工期顺延 1 天变为 **15 天**。",
            [("工程网络图与关键路径 A→B→D→F", "/assets/diagrams/se_102_ans.svg")],
        )

    elif key == "final_bank:A11":
        append_answer_imgs(q["answer"], [("售票系统数据流图参考示意", "/assets/diagrams/se_a11_1.png")])

    elif key == "final_bank:A12":
        append_answer_imgs(
            q["answer"],
            [
                ("伪码程序流程图", "/assets/diagrams/se_a12_1.png"),
                ("伪码 N-S 盒图", "/assets/diagrams/se_a12_2.png"),
            ],
        )

    elif key == "final_bank:A13":
        append_answer_imgs(q["answer"], [("银行存取款子系统数据流图", "/assets/diagrams/se_a13_1.png")])

    elif key == "final_bank:A14":
        append_answer_imgs(q["answer"], [("年级—班级—学生—班主任 UML 类图", "/assets/diagrams/se_a14_1.png")])

    elif key == "integrated_bank:N410":
        append_answer_imgs(q["answer"], [("结构化程序设计三种基本控制结构流程图", "/assets/diagrams/se_n410_ans.svg")])

    elif key == "integrated_bank:N413":
        append_answer_imgs(
            q["answer"],
            [
                ("原非结构化折半查找程序流程图", "/assets/diagrams/se_n413_ans1.svg"),
                ("改造后的结构化折半查找程序流程图", "/assets/diagrams/se_n413_ans2.svg"),
            ],
        )

    elif key == "integrated_bank:N414":
        append_answer_imgs(
            q["answer"],
            [
                ("超市销售管理系统 E-R 图与 UML 用例图", "/assets/diagrams/se_n414_er_uc.svg"),
                ("超市销售管理系统 UML 类图、时序图与活动图", "/assets/diagrams/se_n414_class_dyn.svg"),
            ],
        )

    elif key == "integrated_bank:N415":
        append_answer_imgs(
            q["answer"],
            [
                ("图书管理系统 E-R 图与 UML 用例图", "/assets/diagrams/se_n415_er_uc.svg"),
                ("图书管理系统 UML 类图与借书活动图", "/assets/diagrams/se_n415_class_act.svg"),
            ],
        )

    elif key == "integrated_bank:N417":
        append_answer_imgs(q["answer"], [("储户存折取款系统核心类图", "/assets/diagrams/se_n417_ans.svg")])

    elif key == "integrated_bank:N418":
        append_answer_imgs(
            q["answer"],
            [
                ("关键字匹配伪码程序流程图", "/assets/diagrams/se_n418_ans1.svg"),
                ("关键字匹配 13 结点程序控制流图（V(G)=5）", "/assets/diagrams/se_n418_ans2.svg"),
            ],
        )

    elif key == "integrated_bank:N420":
        append_answer_imgs(q["answer"], [("程序流程图与 4 条执行路径对照", "/assets/diagrams/se_n420_ans.svg")])


def apply_memory_hook(q: dict[str, Any]) -> None:
    key = f"{q['bankKey']}:{q['externalNo']}"
    cfg = EXISTING_SA_UPGRADES.get(key) if q["type"] == "short_answer" else MEMORY_HOOK_UPGRADES.get(key)
    if not cfg:
        return
    base_exp = cfg.get("explanation") or q.get("explanation") or ""
    # Strip any previous 【记忆口诀】 / 【记忆钩子】 block so this operation is 100% idempotent
    base_exp = MNEMONIC_BLOCK_RE.sub("", base_exp).strip()
    mnemonic = cfg["mnemonic"].strip()
    if base_exp:
        q["explanation"] = f"{base_exp}\n【记忆口诀】{mnemonic}"
    else:
        q["explanation"] = f"【记忆口诀】{mnemonic}"


def main() -> None:
    data = json.loads(SEED_PATH.read_text(encoding="utf-8"))

    # 1. Remove any prior supplement_02_bank (idempotent re-run)
    data["banks"] = [b for b in data["banks"] if b["key"] != "supplement_02_bank"]
    data["questions"] = [q for q in data["questions"] if q["bankKey"] != "supplement_02_bank"]

    # 2. Upgrade existing 808 questions: diagrams + vertical formatting + mnemonics/hooks
    for q in data["questions"]:
        apply_existing_diagram_upgrades(q)
        apply_memory_hook(q)

        # Repair stray PDF wraps & format vertical circled enumerations on subjective questions
        if q["type"] in ("term_definition", "short_answer", "comprehensive"):
            if isinstance(q["answer"], str):
                q["answer"] = format_vertical_circled(heal_pdf_line_wraps(q["answer"]))
            if isinstance(q.get("explanation"), str) and q["explanation"]:
                # Preserve the 【记忆口诀】 line cleanly at the end
                exp = q["explanation"]
                mn_m = MNEMONIC_BLOCK_RE.search(exp)
                mn_line = mn_m.group(0).strip() if mn_m else ""
                body = MNEMONIC_BLOCK_RE.sub("", exp).strip()
                body = format_vertical_circled(heal_pdf_line_wraps(body))
                q["explanation"] = f"{body}\n{mn_line}".strip() if mn_line else body
        # Also clean stray mid-sentence PDF wraps in final_bank stems (non-code)
        if q["bankKey"] == "final_bank" and isinstance(q.get("stem"), str):
            q["stem"] = heal_pdf_line_wraps(q["stem"])

        # Recompute contentHash deterministically
        q["contentHash"] = compute_content_hash(q["type"], q["stem"], q["answer"], q.get("options"))

    # 3. Append the new 7th bank: supplement_02_bank (50 questions D01-D50)
    data["banks"].append({
        "key": "supplement_02_bank",
        "name": "题库大全补全与图示大题专项（50 题）",
        "description": "从《02_题库大全》全面核验补全：含 19 道带高清题干/答案矢量图的综合与识图题、12 道《问答汇总》必背简答（全配记忆口诀）与 19 道往年样题/模拟卷高频客观题，全部去重并按 16 章教材目录编排。",
        "sourceType": "seed",
    })

    existing_hashes = {q["contentHash"] for q in data["questions"]}
    added = 0
    for item in SUPPLEMENT_02_QUESTIONS:
        q = dict(item)
        q["bankKey"] = "supplement_02_bank"
        apply_memory_hook(q)
        if q["type"] in ("term_definition", "short_answer", "comprehensive") and isinstance(q["answer"], str):
            q["answer"] = format_vertical_circled(q["answer"])
        h = compute_content_hash(q["type"], q["stem"], q["answer"], q.get("options"))
        if h in existing_hashes:
            raise ValueError(f"Duplicate contentHash detected for {q['externalNo']}: {q['stem'][:50]}")
        q["contentHash"] = h
        existing_hashes.add(h)
        data["questions"].append(q)
        added += 1

    # 4. Update metadata, version, course description, diagramManifest
    total_qs = len(data["questions"])
    all_diagram_files = sorted(
        p.name for p in DIAGRAM_DIR.iterdir() if p.is_file() and p.suffix.lower() in (".png", ".svg", ".jpg", ".jpeg", ".webp")
    )
    data["version"] = "1.7.0"
    data["course"]["description"] = (
        f"预置《软件工程》全量精校题库（共 {total_qs} 题 + {len(all_diagram_files)} 张高清图示），"
        "整合课堂测验题库（150 题）、期末考核大纲题库（117 题，含往年 A 卷整理）、整合补充题库（421 题）、"
        "2403 课堂测验原版选项补充（40 题）、高频名词解释大全（50 题）、高频必背简答专项库（30 题）"
        "与题库大全补全及图示大题专项（50 题）；全面补齐题干/答案矢量图、优化答案竖排缩进，并为全部名词解释、简答、填空、多选与综合题配备专属记忆口诀。"
    )
    data["diagramManifest"] = [f"/assets/diagrams/{fn}" for fn in all_diagram_files]

    # 5. Integrity audits before saving!
    referenced_imgs: set[str] = set()
    missing_imgs: list[str] = []
    img_re = re.compile(r"/assets/diagrams/[A-Za-z0-9._-]+\.(?:png|svg|jpg|jpeg|webp)")
    hook_required_types = ("short_answer", "term_definition", "fill_blank", "multiple_choice", "comprehensive")
    missing_hooks: list[str] = []
    inline_circled_left: list[str] = []

    for q in data["questions"]:
        blob = "\n".join([
            str(q.get("stem", "")),
            q["answer"] if isinstance(q["answer"], str) else "\n".join(str(x) for x in q["answer"]),
            str(q.get("explanation", "")),
            "\n".join(q.get("explanationImages") or []),
        ])
        for url in img_re.findall(blob):
            referenced_imgs.add(url)
            fname = url.split("/")[-1]
            if not (DIAGRAM_DIR / fname).exists():
                missing_imgs.append(f"{q['bankKey']}:{q['externalNo']} -> {url}")

        if q["type"] in hook_required_types and "【记忆口诀】" not in (q.get("explanation") or ""):
            missing_hooks.append(f"{q['bankKey']}:{q['externalNo']} ({q['type']})")

        if q["type"] in ("term_definition", "short_answer", "comprehensive"):
            ans_s = str(q["answer"] or "")
            for ln in ans_s.splitlines():
                st = ln.strip()
                if re.search(r"①(?![、，,和与至～\-）)])", st) and re.search(r"②(?![、，,和与至～\-）)])", st):
                    inline_circled_left.append(f"{q['bankKey']}:{q['externalNo']} -> {st[:60]}")

        # Verify Markdown round-trip safety: no line inside stem/answer/explanation starts with field marker
        for field_name in ("stem", "answer", "explanation"):
            val = q.get(field_name)
            if isinstance(val, str):
                for ln in val.splitlines():
                    if re.match(r"^(?:题干|题目|正确答案|参考答案|答案|同义答案|容错答案|同义词|得分点|评分要点|核心要点|详细解析|解析|配图|参考图|图片|来源|标签)[:：]", ln.strip()):
                        raise ValueError(f"Unsafe Markdown line prefix in {q['bankKey']}:{q['externalNo']}.{field_name}: {ln}")

    assert not missing_imgs, f"Missing diagram files: {missing_imgs}"
    assert not missing_hooks, f"Memory/mastery questions missing 【记忆口诀】: {missing_hooks}"
    assert not inline_circled_left, f"Remaining inline circled answers: {inline_circled_left}"

    # Verify unique externalNo per bank AND globally unique contentHash
    hashes = [q["contentHash"] for q in data["questions"]]
    assert len(hashes) == len(set(hashes)), "Duplicate contentHash found!"

    SEED_PATH.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    with_imgs = sum(
        1
        for q in data["questions"]
        if (q.get("explanationImages") or [])
        or "/assets/diagrams/" in str(q.get("stem", ""))
        or "/assets/diagrams/" in str(q.get("answer", ""))
        or "/assets/diagrams/" in str(q.get("explanation", ""))
    )
    hook_counts = {
        t: f"{sum(1 for q in data['questions'] if q['type'] == t and '【记忆口诀】' in (q.get('explanation') or ''))}/{sum(1 for q in data['questions'] if q['type'] == t)}"
        for t in hook_required_types
    }
    total_hooks = sum(1 for q in data["questions"] if "【记忆口诀】" in (q.get("explanation") or ""))
    print(f"SUCCESS: seed updated to v{data['version']}!")
    print(f"  Total banks: {len(data['banks'])}, Total questions: {total_qs} (+{added} new)")
    print(f"  By bankKey: {dict(Counter(q['bankKey'] for q in data['questions']))}")
    print(f"  By type: {dict(Counter(q['type'] for q in data['questions']))}")
    print(f"  Diagrams in seed/diagrams: {len(all_diagram_files)} | Referenced: {len(referenced_imgs)}")
    print(f"  Questions with diagrams (stem/answer/explanation): {with_imgs}")
    print(f"  Memory hooks 【记忆口诀】 total: {total_hooks} | By type: {hook_counts}")


if __name__ == "__main__":
    main()
