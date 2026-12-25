"""
Extract lossless Software Engineering seed dataset (267 questions + 10 HD PNG reference diagrams)
from the read-only source directory `../软件工程期末复习/`.

Outputs:
  - exam-studio/seed/software_engineering.json
  - exam-studio/seed/diagrams/*.png
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import tempfile
from pathlib import Path
from typing import Any

import pymupdf

ROOT = Path(__file__).resolve().parents[1]
SOURCE_ROOT = ROOT.parent / "软件工程期末复习"
QUIZ_DIR = SOURCE_ROOT / "02_专项自测" / "class_quiz"
PDF_PATH = SOURCE_ROOT / "02_专项自测" / "软件工程期末题库.pdf"
SEED_DIR = ROOT / "seed"
DIAGRAM_DIR = SEED_DIR / "diagrams"

# Verified corrections & references for classroom quiz items
QUIZ_CORRECTIONS = {
    33: "编码能否实现通常归入技术可行性。课程大纲还列出经济、操作、社会和法律可行性，分类数与题干有出入。",
    73: "确认测试依据软件需求规格说明书。空后已有“规格说明书”，按本卷填“软件需求”，与第 36 题的文档全称一致。",
    92: "参考答案为“法律”，涉及软件许可、版权等限制。课程大纲还列出社会可行性，本题按测验参考答案给出的四项作答。",
    107: "题干强调风险驱动，空内填“风险”。教材第 1 章把一轮展开为先确定目标、方案和约束，再分析风险，不能将“首要”理解成严格的时间顺序。",
    142: "按程序结构可分方法、类、协作类簇和系统四层。教材第 12 章按测试阶段分单元、集成、确认，两种分类的依据不同。",
}

QUIZ_REFS = {
    40: "配套笔记第 5 章「耦合」",
    52: "配套笔记第 5 章「内容耦合」",
    56: "配套笔记第 13 章「基线」",
    71: "配套笔记第 9 章「行为者」",
    92: "考核大纲第 2 章、章节小测第 2 章第 4 题",
    99: "配套笔记第 13 章「Gantt 图」",
    107: "配套笔记第 1 章「螺旋模型」",
    108: "配套笔记第 6 章「环形复杂度」",
    142: "配套笔记第 12 章、卷末资料 5",
    145: "卷末资料 4，图 1-2",
    21: "卷末资料 4，图 1-2",
    101: "卷末资料 4，图 1-2",
}

QUIZ_HARD_IDS = {40, 56, 71, 92, 107, 108, 142, 145}
QUIZ_MEDIUM_IDS = {
    2, 3, 4, 8, 9, 10, 13, 15, 18, 21, 24, 27, 28, 29, 30, 33, 35, 36, 37,
    41, 43, 47, 49, 51, 60, 63, 67, 68, 70, 73, 78, 84, 89, 99, 101, 103,
    111, 115, 116, 119, 125, 127, 128, 135, 138, 140, 146,
}

# Accepted synonym aliases for classroom quiz fill-in-the-blank items (Q71-Q110)
QUIZ_FILL_ALIASES: dict[int, list[str]] = {
    71: ["角色", "参与者", "行为者", "Actor"],
    72: ["回归", "回归测试"],
    73: ["软件需求", "需求", "软件需求规格说明书", "需求规格说明书"],
    74: ["静态", "静态测试"],
    75: ["数据", "数据耦合"],
    76: ["高", "高内聚"],
    77: ["扩展", "extend", "扩展关系"],
    78: ["评审", "技术评审", "复审", "审查"],
    79: ["边界值分析", "边界值", "边界值分析法", "边界值法"],
    80: ["集成", "集成测试", "组装", "组装测试"],
    81: ["需求规格", "软件需求规格", "需求", "SRS"],
    82: ["静态", "静态模型"],
    83: ["风险", "风险分析"],
    84: ["变更控制", "变更管理"],
    85: ["基线", "Baseline"],
    86: ["状态", "状态图", "状态转换图", "状态机"],
    87: ["多态", "多态性"],
    88: ["可行性研究", "可行性分析"],
    89: ["边界", "边界值", "边界点"],
    90: ["获取", "需求获取"],
    91: ["完善性", "完善性维护"],
    92: ["法律", "法律可行性"],
    93: ["纠错性", "改正性", "改正性维护", "纠错性维护"],
    94: ["详细", "详细设计"],
    95: ["低", "低耦合", "松散"],
    96: ["圈", "环形", "圈复杂度", "环形复杂度", "McCabe"],
    97: ["包含", "include", "包含关系"],
    98: ["增量版本", "增量", "可运行增量", "增量包"],
    99: ["依赖", "依赖关系", "先后依赖", "逻辑依赖"],
    100: ["适应性", "适应性维护"],
    101: ["概要", "总体", "概要设计", "总体设计"],
    102: ["系统", "系统测试"],
    103: ["预防性", "预防性维护"],
    104: ["顺序", "时序", "顺序图", "时序图"],
    105: ["总体", "总体设计"],
    106: ["封装", "封装性", "信息隐藏"],
    107: ["风险", "风险分析"],
    108: ["分支", "判定", "判定节点", "条件分支", "判断"],
    109: ["功能", "功能内聚"],
    110: ["需求规格", "软件需求规格", "需求"],
}


def _to_half_width(text: str) -> str:
    out = []
    for ch in text:
        code = ord(ch)
        if 0xFF01 <= code <= 0xFF5E:
            out.append(chr(code - 0xFEE0))
        elif code == 0x3000:
            out.append(" ")
        else:
            out.append(ch)
    return "".join(out)


def _normalize_for_hash(text: str) -> str:
    s = _to_half_width(text or "")
    for src, dst in (("？", "?"), ("！", "!"), ("，", ","), ("。", "."), ("：", ":"), ("；", ";"), ("（", "("), ("）", ")"), ("“", '"'), ("”", '"'), ("‘", "'"), ("’", "'")):
        s = s.replace(src, dst)
    return re.sub(r"\s+", "", s).lower()


def compute_content_hash(qtype: str, stem: str, answer: Any, options: list[dict[str, str]] | None = None) -> str:
    norm_stem = _normalize_for_hash(stem)
    ans_str = json.dumps(answer, ensure_ascii=False, separators=(",", ":")) if not isinstance(answer, str) else answer
    norm_ans = _normalize_for_hash(ans_str)
    opt_part = ""
    if qtype in ("single_choice", "multiple_choice") and options:
        parts = sorted(f"{o['key'].strip().upper()}:{_normalize_for_hash(o['text'])}" for o in options)
        opt_part = "|" + ";".join(parts)
    payload = f"{qtype}|{norm_stem}|{norm_ans}{opt_part}"
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()[:24]


QUIZ_CHAPTER_OVERRIDES: dict[int, str] = {
    38: "第 5 章 总体设计",
    72: "第 7 章 实现",
    115: "第 7 章 实现",
    129: "第 7 章 实现",
    149: "第 7 章 实现",
}


def classify_se_chapter(stem: str, explanation: str, q_num: int | None = None) -> str:
    if q_num is not None and q_num in QUIZ_CHAPTER_OVERRIDES:
        return QUIZ_CHAPTER_OVERRIDES[q_num]

    text = f"{stem} {explanation}"
    rules = [
        ("第 13 章 软件项目管理", ["基线", "配置管理", "变更控制", "甘特图", "Gantt", "风险管理", "工作量", "进度", "项目管理", "质量保证", "SQA", "里程碑", "版本控制", "代码审查", "评审"]),
        ("第 8 章 维护", ["维护", "改正性", "纠错性", "适应性", "完善性", "预防性", "可维护性", "老化", "文档维护"]),
        ("第 7 章 实现", ["单元测试", "集成测试", "系统测试", "确认测试", "回归测试", "测试用例", "黑盒", "白盒", "等价类", "边界值", "V模型", "V 模型", "测试", "调试", "Alpha", "Beta", "驱动模块", "桩模块", "部署", "代码可读性", "编码"]),
        ("第 10 章 面向对象分析", ["用例图", "参与者", "行为者", "角色", "包含关系", "扩展关系", "顺序图", "时序图", "状态图", "活动图", "UML", "对象模型", "动态模型"]),
        ("第 9 章 面向对象方法学引论", ["面向对象", "封装", "继承", "多态", "类图", "聚合", "组合", "泛化", "对象", "消息"]),
        ("第 6 章 详细设计", ["详细设计", "环形复杂度", "圈复杂度", "McCabe", "流程图", "N-S", "PAD", "伪代码", "算法", "判定表", "结构化程序"]),
        ("第 5 章 总体设计", ["总体设计", "概要设计", "内聚", "耦合", "模块独立", "信息隐藏", "扇入", "扇出", "分层架构", "体系结构", "架构", "模块化"]),
        ("第 3 章 需求分析", ["需求", "SRS", "规格说明", "E-R", "实体", "数据字典", "原型法", "功能需求", "非功能需求"]),
        ("第 2 章 可行性研究", ["可行性", "数据流图", "DFD", "成本", "效益", "立项", "投资回收"]),
        ("第 1 章 软件工程学概述", ["瀑布", "原型模型", "增量模型", "螺旋模型", "敏捷", "生存周期", "生命周期", "软件危机", "软件工程", "过程模型", "迭代"]),
    ]
    # Stem-first classification with disambiguation of 测试用例 vs UML 用例
    if "维护" in stem:
        return "第 8 章 维护"
    if any(k in stem for k in ["基线", "配置管理", "变更控制", "甘特图", "风险管理", "版本混乱"]):
        return "第 13 章 软件项目管理"
    if "可行性" in stem:
        return "第 2 章 可行性研究"
    if any(k in stem for k in ["体系结构", "分层架构", "内聚", "耦合", "概要设计", "总体设计", "模块化"]):
        return "第 5 章 总体设计"
    if any(k in stem for k in ["测试用例", "回归测试", "白盒测试", "黑盒测试", "等价类", "边界值", "V模型", "V 模型", "部署", "测试", "回归"]):
        return "第 7 章 实现"
    if any(k in stem for k in ["用例图", "顺序图", "时序图", "状态图", "活动图", "类图", "UML"]) or re.search(r"(?<!测试)用例", stem):
        return "第 10 章 面向对象分析"
    if any(k in stem for k in ["封装", "继承", "多态", "面向对象"]):
        return "第 9 章 面向对象方法学引论"
    if any(k in stem for k in ["环形复杂度", "圈复杂度", "详细设计", "流程图", "N-S"]):
        return "第 6 章 详细设计"
    if "需求" in stem:
        return "第 3 章 需求分析"
    if any(k in stem for k in ["瀑布", "增量", "螺旋", "敏捷", "原型", "生命周期", "生存周期", "软件危机", "老化"]):
        return "第 1 章 软件工程学概述"
    for chapter, kws in rules:
        if any(k in text for k in kws):
            return chapter
    return "第 1 章 软件工程学概述"


def extract_class_quiz() -> list[dict[str, Any]]:
    src = QUIZ_DIR / "原始证据"
    questions_lines = (src / "questions.txt").read_text("utf-8").splitlines()
    answers_lines = (src / "platform_answers.txt").read_text("utf-8").splitlines()
    notes_lines = (QUIZ_DIR / "scripts" / "notes.txt").read_text("utf-8").splitlines()

    assert len(questions_lines) == 150, f"Expected 150 quiz lines, got {len(questions_lines)}"
    assert len(answers_lines) == 150
    assert len(notes_lines) == 150

    items: list[dict[str, Any]] = []
    for idx, (q_line, ans_raw, note_raw) in enumerate(zip(questions_lines, answers_lines, notes_lines), start=1):
        parts = q_line.split("|")
        num = int(parts[0])
        assert num == idx
        stem = parts[1].strip()
        raw_opts = [p.strip() for p in parts[2:]]
        explanation = QUIZ_CORRECTIONS.get(idx, note_raw.strip())
        source_ref = f"《课堂测验》第 {idx} 题" + (f" · {QUIZ_REFS[idx]}" if idx in QUIZ_REFS else "")

        if idx in QUIZ_HARD_IDS:
            difficulty = "hard"
        elif idx in QUIZ_MEDIUM_IDS:
            difficulty = "medium"
        else:
            difficulty = "easy"

        if idx <= 70:
            qtype = "single_choice"
            assert len(raw_opts) == 4
            options = [{"key": "ABCD"[i], "text": raw_opts[i]} for i in range(4)]
            answer: Any = ans_raw.strip().upper()
            accepted_aliases: list[list[str]] = []
            default_score = 1
        elif idx <= 110:
            qtype = "fill_blank"
            assert len(raw_opts) == 0
            options = []
            ans_clean = ans_raw.strip()
            answer = [ans_clean]
            aliases = QUIZ_FILL_ALIASES.get(idx, [ans_clean])
            if ans_clean not in aliases:
                aliases = [ans_clean, *aliases]
            accepted_aliases = [aliases]
            default_score = 1
        else:
            qtype = "true_false"
            assert len(raw_opts) == 2
            options = [{"key": "A", "text": "对"}, {"key": "B", "text": "错"}]
            answer = "A" if ans_raw.strip().upper() in ("A", "对", "正确", "TRUE") else "B"
            accepted_aliases = []
            default_score = 1

        chapter = classify_se_chapter(stem, explanation, q_num=idx)
        tags = ["课堂测验"]

        items.append({
            "bankKey": "class_quiz",
            "externalNo": f"Q{idx:03d}",
            "chapter": chapter,
            "type": qtype,
            "subType": None,
            "difficulty": difficulty,
            "defaultScore": default_score,
            "stem": stem,
            "options": options,
            "answer": answer,
            "acceptedAliases": accepted_aliases,
            "scoringPoints": [],
            "explanation": explanation,
            "explanationImages": [],
            "sourceRef": source_ref,
            "tags": tags,
            "contentHash": compute_content_hash(qtype, stem, answer, options),
        })

    assert len(items) == 150
    return items


# Domain terms / stop words for building rich, clean subjective scoring points
STOP_WORDS = {
    "可以", "能够", "需要", "应该", "以及", "或者", "如果", "因为", "所以", "但是", "然后", "进行",
    "通过", "实现", "用于", "属于", "包括", "主要", "一般", "通常", "相关", "对应", "根据", "按照",
    "其中", "同时", "分别", "每个", "各个", "所有", "不同", "之间", "之上", "之下", "时候", "阶段",
    "过程", "方法", "系统", "软件", "用户", "人员", "数据", "信息", "功能", "问题", "结果", "情况",
    "要求", "条件", "目标", "作用", "方面", "内容", "方式", "步骤", "部分", "一个", "两个", "三个",
    "以上", "以下", "形成", "建立", "完成", "确定", "明确", "提供", "保证", "确保", "提高", "降低",
    "避免", "防止", "便于", "帮助", "支持", "采用", "使用", "给出", "写出", "画出", "列出", "说明",
    "表示", "反映", "描述", "体现", "检查", "核对", "确认", "验证", "记录", "保存", "生成", "输出",
    "输入", "接收", "返回", "读取", "更新", "写入", "处理", "执行", "运行", "控制", "管理",
}

DOMAIN_TERMS = [
    "软件危机", "软件工程", "生存周期", "生命周期", "瀑布模型", "快速原型", "原型模型", "增量模型", "螺旋模型", "敏捷开发",
    "可行性研究", "技术可行性", "经济可行性", "操作可行性", "社会可行性", "法律可行性", "净现值", "投资回收期", "纯收入", "折现率",
    "数据流图", "DFD", "分层数据流图", "父图", "子图", "不平衡", "平衡", "外部实体", "加工", "数据存储", "数据流", "数据字典", "IPO",
    "需求分析", "需求获取", "需求规格说明书", "SRS", "需求验证", "一致性", "完整性", "现实性", "有效性", "可验证性", "功能需求", "非功能需求",
    "E-R图", "E-R", "实体", "属性", "联系", "主键", "基数", "一对多", "多对多", "一对一", "状态转换图", "层次方框图", "Warnier",
    "形式化", "非形式化", "有穷状态机", "Petri网", "Z语言", "二义性", "不一致性", "不完整性", "数学",
    "总体设计", "概要设计", "模块化", "抽象", "逐步求精", "信息隐藏", "局部化", "模块独立", "耦合", "内聚", "数据耦合", "控制耦合",
    "公共环境耦合", "内容耦合", "功能内聚", "顺序内聚", "通信内聚", "过程内聚", "时间内聚", "逻辑内聚", "偶然内聚", "扇入", "扇出",
    "变换流", "事务流", "HIPO", "层次图", "结构图", "体系结构",
    "详细设计", "结构化程序设计", "顺序", "选择", "循环", "程序流程图", "N-S图", "N-S", "PAD图", "判定表", "判定树", "PDL", "伪代码",
    "环形复杂度", "圈复杂度", "McCabe", "流图", "独立路径",
    "编码", "软件测试", "单元测试", "集成测试", "确认测试", "系统测试", "验收测试", "回归测试", "Alpha测试", "Beta测试",
    "黑盒测试", "白盒测试", "静态测试", "动态测试", "逻辑覆盖", "语句覆盖", "判定覆盖", "分支覆盖", "条件覆盖", "判定/条件覆盖",
    "条件组合覆盖", "路径覆盖", "等价类划分", "有效等价类", "无效等价类", "边界值分析", "错误推测", "驱动模块", "桩模块",
    "自顶向下", "自底向上", "调试", "缺陷", "测试用例", "预期输出", "预期结果", "短路求值",
    "软件维护", "改正性维护", "纠错性维护", "适应性维护", "完善性维护", "预防性维护", "可维护性", "可理解性", "可测试性", "可修改性",
    "逆向工程", "再工程", "文档", "配置",
    "面向对象", "对象", "类", "实例", "封装", "继承", "多态", "消息", "重载", "UML", "用例图", "用例", "参与者", "行为者",
    "包含", "扩展", "泛化", "类图", "关联", "聚合", "组合", "依赖", "多重性", "对象图", "顺序图", "时序图", "协作图", "状态图", "活动图",
    "构件图", "部署图", "边界类", "控制类", "实体类", "对象模型", "动态模型", "功能模型", "问题域", "人机交互", "任务管理", "数据管理",
    "项目管理", "工作量估算", "代码行", "功能点", "COCOMO", "进度安排", "甘特图", "Gantt", "工程网络", "PERT", "关键路径", "机动时间",
    "软件质量保证", "SQA", "技术评审", "代码审查", "软件配置管理", "SCM", "基线", "配置项", "变更请求", "变更控制", "版本控制", "配置审计", "状态报告",
    "风险管理", "风险识别", "风险评估", "风险驾驭", "风险监控", "能力成熟度", "CMM",
    "0..1", "5..10", "20..40", "A[10]", "A[11]", "MAX", "D1",
]
# Deterministic sort: longest first, then lexicographical tie-break (fixes #34)
DOMAIN_TERMS_SORTED = sorted(set(DOMAIN_TERMS), key=lambda t: (-len(t), t))

# Verified structured scoring rules for historical A-paper rubrics & special structural items (fixes #17, #18)
VERIFIED_SCORING_POINTS_OVERRIDES: dict[str, list[dict[str, Any]]] = {
    "A06": [
        {"label": "① 关注大型程序的构造", "keywords": ["大型程序/规模", "构造"], "weight": 1.0},
        {"label": "② 核心课题是控制复杂性", "keywords": ["控制复杂性/复杂性"], "weight": 1.0},
        {"label": "③ 软件经常变化", "keywords": ["经常变化/变化"], "weight": 1.0},
        {"label": "④ 开发效率重要", "keywords": ["开发效率/效率"], "weight": 1.0},
        {"label": "⑤ 团队合作关键", "keywords": ["团队合作/协作"], "weight": 1.0},
        {"label": "⑥ 软件应有效支持用户", "keywords": ["支持用户/用户"], "weight": 0.5},
        {"label": "⑦ 工程师的领域知识会影响产品", "keywords": ["领域知识/领域", "工程师"], "weight": 0.5},
    ],
    "A09": [
        {"label": "① 确定各模块的算法", "keywords": ["算法", "模块"], "weight": 2.0},
        {"label": "② 确定各模块的数据结构", "keywords": ["数据结构", "模块"], "weight": 1.0},
        {"label": "③ 确定模块接口细节", "keywords": ["接口细节", "接口"], "weight": 1.0},
        {"label": "④ 编写过程设计说明书", "keywords": ["过程设计说明书", "设计说明书"], "weight": 1.0},
        {"label": "⑤ 设计各模块的测试用例", "keywords": ["测试用例", "测试"], "weight": 1.0},
    ],
    "A11": [
        {"label": "数据源点为乘客", "keywords": ["数据源点", "乘客"], "weight": 1.0},
        {"label": "数据终点为乘客", "keywords": ["数据终点", "乘客"], "weight": 1.0},
        {"label": "主要加工：受理、收款、登记", "keywords": ["加工", "受理", "收款", "登记"], "weight": 1.0},
        {"label": "主要数据流：购票请求、接受请求、拒绝请求、车费、已收款信息、车票", "keywords": ["数据流", "购票请求", "接受请求", "拒绝请求", "车费", "车票"], "weight": 2.0},
        {"label": "数据存储：车次表、售票记录", "keywords": ["数据存储", "车次表", "售票记录"], "weight": 2.0},
    ],
    "A12": [
        {"label": "程序流程图：初始化 N 并判断循环条件 N <= 10，条件为真比较 A[N] 与 A[N+1]", "keywords": ["初始化", "N<=10", "A[N]", "A[N+1]", "比较"], "weight": 2.0},
        {"label": "程序流程图：内层两分支分别赋值 MAX，N 自增前汇合，外层条件为假结束", "keywords": ["分支", "赋值", "自增", "汇合", "结束"], "weight": 2.0},
        {"label": "N-S 图：前测循环框内包含内层选择结构与 N 自增", "keywords": ["N-S", "选择", "前测循环", "自增"], "weight": 3.0},
    ],
    "A13": [
        {"label": "外部实体（储户）与数据存储（D1 账户信息）", "keywords": ["外部实体", "储户", "数据存储", "D1", "账户信息"], "weight": 2.0},
        {"label": "五个加工：记录存款、打印存单、记录取款、计算利息、打印利息清单", "keywords": ["加工", "记录存款", "打印存单", "记录取款", "计算利息", "打印利息清单"], "weight": 3.0},
        {"label": "存款与取款数据流向（存款单→存单、取款单→读写D1→利息清单）", "keywords": ["存款单", "存单", "取款单", "利息清单", "D1"], "weight": 2.0},
    ],
    "A14": [
        {"label": "识别五个核心类：年级、班级、学生、班主任、副班主任", "keywords": ["年级", "班级", "学生", "班主任", "副班主任"], "weight": 4.0},
        {"label": "年级-班级（1 对 5..10）与班级-学生（1 对 20..40）多重性", "keywords": ["5..10", "20..40", "年级", "班级", "学生"], "weight": 1.5},
        {"label": "班级-班主任（1 对 1）与班级-副班主任（1 对 0..1）多重性", "keywords": ["0..1", "班主任", "副班主任"], "weight": 1.5},
    ],
    "022": [
        {"label": "活动报名单定义式（= 与 + 组合活动编号、报名人学号）", "keywords": ["活动报名单=", "活动编号", "报名人学号", "+"], "weight": 2.0},
        {"label": "联系方式二选一表达式 [手机号 | 电子邮箱]", "keywords": ["[手机号|电子邮箱]", "手机号", "电子邮箱"], "weight": 1.5},
        {"label": "参与者信息重复表达式 1{参与者信息}6 与可选 (备注)", "keywords": ["1{参与者信息}6", "(备注)", "参与者信息"], "weight": 2.0},
        {"label": "独立定义：参与者信息 = 参与者学号 + 姓名", "keywords": ["参与者信息=", "参与者学号", "姓名"], "weight": 1.5},
    ],
    "024": [
        {"label": "判断结论：分解不平衡", "keywords": ["不平衡", "分解"], "weight": 1.4},
        {"label": "子图须从父加工外部接入 a，并向外部接口输出 b、c", "keywords": ["外部接入", "外部接口", "输出", "子图"], "weight": 1.4},
        {"label": "a1、a2 保留为子图内部数据流", "keywords": ["a1", "a2", "内部流", "保留"], "weight": 1.4},
        {"label": "示意接法：a 接入 2.1.1，2.1.2 输出 b，2.1.3 输出 c", "keywords": ["2.1.1", "2.1.2", "2.1.3", "接入"], "weight": 1.4},
        {"label": "具体接点需以各子加工的业务定义为准", "keywords": ["子加工", "定义", "端点"], "weight": 1.4},
    ],
    "035": [
        {"label": "初态进入等待打印，开始打印转打印中，取消任务转已取消", "keywords": ["初态", "等待打印", "开始打印", "打印中", "取消任务", "已取消"], "weight": 2.5},
        {"label": "打印中打印成功转已完成，缺纸/提示补纸转等待补纸", "keywords": ["打印成功", "已完成", "缺纸", "提示补纸", "等待补纸"], "weight": 2.5},
        {"label": "等待补纸补纸后恢复回打印中，已完成与已取消到达终态", "keywords": ["补纸后恢复", "打印中", "终态"], "weight": 2.0},
    ],
    "063": [
        {"label": "整条判定的四条基本路径（真/真、真/假、假/真、假/假）", "keywords": ["真/真", "真/假", "假/真", "假/假"], "weight": 1.5},
        {"label": "基本路径输入与预期返回：真/真→6、真/假→3", "keywords": ["(2,0,3)", "6", "(2,0,0)", "3"], "weight": 1.5},
        {"label": "基本路径输入与预期返回：假/真→6、假/假→3", "keywords": ["(0,2,3)", "6", "(0,2,0)", "3"], "weight": 1.5},
        {"label": "短路补测路径 1（a<=0 且 b<0，c>0）：如 (0, -1, 3) 预期返回 4", "keywords": ["短路", "(0,-1,3)", "4"], "weight": 1.25},
        {"label": "短路补测路径 2（a<=0 且 b<0，c<=0）：如 (0, -1, 0) 预期返回 1", "keywords": ["短路", "(0,-1,0)", "1"], "weight": 1.25},
    ],
}


def extract_keywords_from_clause(clause: str) -> list[str]:
    found: list[str] = []
    # 1. Exact domain terms present in clause
    for term in DOMAIN_TERMS_SORTED:
        if term.lower() in clause.lower():
            if not any(term.lower() in existing.lower() for existing in found):
                found.append(term)
        if len(found) >= 6:
            break

    # 2. Extract quoted terms「...」 / “...” / 《...》 / numbers with units
    for m in re.finditer(r"[“「《]([^”」》]{2,14})[”」》]", clause):
        tok = m.group(1).strip()
        if tok and tok not in found and tok not in STOP_WORDS:
            found.append(tok)

    # 3. Extract explicit key numbers/formulas/identifiers (e.g., 0.43, 5..10, 0..1, D1, N <= 10)
    for m in re.finditer(r"(?:\d+\.\.\d+|\d+\.\d+|A\[\d+\]|D\d+|1\s*对\s*多|多\s*对\s*多)", clause):
        tok = m.group(0).strip()
        if tok not in found:
            found.append(tok)

    # 4. Fallback: split by Chinese function words/particles to extract clean concept phrases (no broken slices!)
    if len(found) < 4:
        clean_clause = re.sub(r"[|*_`]", " ", clause)
        # Split on punctuation AND structural particles while preserving negation prefixes (不/非/无/未)
        split_pat = r"[，。；：、（）()【】\[\]\s/]+|(?:分别|两端|是指|指的是|包括|包含|以及|或者|并且|同时|可以|能够|需要|必须|应该|用于|属于|通过|按照|根据|其中|之间|之内|之外|然后|接着|最后|首先|其次|如果|若|当|则|并|与|和|及|把|将|由|从|向|对|在|为|是|有|的|了|着|过|地|得|来|去|可|应|须|各|每|该|其|这|那|所|以|而|但|却|仍|也|都|才|就|再|更|最|写|画)"
        segments = re.split(split_pat, clean_clause)
        for seg in segments:
            seg = seg.strip(" -—·~")
            if 2 <= len(seg) <= 10 and seg not in STOP_WORDS and not re.fullmatch(r"[\d\s.,-]+", seg):
                if not any(seg.lower() in f.lower() or f.lower() in seg.lower() for f in found):
                    found.append(seg)
            if len(found) >= 6:
                break

    # Deduplicate while preserving order
    dedup: list[str] = []
    seen = set()
    for k in found:
        kl = k.strip().lower()
        if kl and kl not in seen and len(kl) >= 2:
            seen.add(kl)
            dedup.append(k.strip())
        elif kl in ("a", "b", "c", "1", "0") and kl not in seen:
            # Keep meaningful single-letter identifiers only if explicitly domain-listed
            pass
    return dedup[:6]


def build_scoring_points(answer: str, explanation: str, default_score: int, external_no: str = "") -> list[dict[str, Any]]:
    if external_no in VERIFIED_SCORING_POINTS_OVERRIDES:
        # Deep copy to avoid accidental mutation
        return [
            {"label": p["label"], "keywords": list(p["keywords"]), "weight": float(p["weight"])}
            for p in VERIFIED_SCORING_POINTS_OVERRIDES[external_no]
        ]

    # Split answer into meaningful scoring clauses
    raw_lines = [ln.strip() for ln in answer.splitlines() if ln.strip()]

    clauses: list[str] = []
    for ln in raw_lines:
        # Skip markdown table header separators
        if re.match(r"^\|?[-:\s|]+\|?$", ln):
            continue
        # Clean markdown table data lines into prose
        if ln.startswith("|") and ln.endswith("|"):
            cells = [c.strip() for c in ln.strip("|").split("|") if c.strip()]
            if cells:
                clauses.append("：".join(cells))
            continue
        if re.match(r"^(?:\d+[.、)）]|[（(]\d+[)）]|[-•①②③④⑤⑥⑦⑧⑨])\s*", ln):
            clauses.append(re.sub(r"^(?:\d+[.、)）]|[（(]\d+[)）]|[-•])\s*", "", ln).strip())
        else:
            parts = [p.strip() for p in re.split(r"[。；]", ln) if p.strip()]
            if len(parts) > 1:
                clauses.extend(parts)
            else:
                clauses.append(ln)

    filtered = [c for c in clauses if len(c) >= 4]
    if not filtered:
        filtered = [answer.strip()]

    while len(filtered) > 6:
        best_i = min(range(len(filtered) - 1), key=lambda i: len(filtered[i]) + len(filtered[i + 1]))
        filtered[best_i] = f"{filtered[best_i]}；{filtered[best_i + 1]}"
        filtered.pop(best_i + 1)

    points: list[dict[str, Any]] = []
    n = len(filtered)
    base_weight = round(default_score / n, 2) if n else float(default_score)
    for idx, clause in enumerate(filtered):
        label = clause if len(clause) <= 46 else clause[:44] + "…"
        kws = extract_keywords_from_clause(clause)
        if not kws:
            fallback_tok = re.sub(r"[|*_`]", "", clause).strip()[:10]
            kws = [fallback_tok] if fallback_tok else [clause[:8]]
        # Absorb rounding remainder on the final scoring point so sum(weights) == default_score exactly
        if idx == n - 1:
            used = sum(p["weight"] for p in points)
            weight = round(default_score - used, 2)
        else:
            weight = base_weight
        points.append({
            "label": label,
            "keywords": kws,
            "weight": weight,
        })

    return points


def join_chinese_lines(lines: list[tuple[float, float, str]]) -> str:
    """Join wrapped PDF lines smartly into readable paragraphs while preserving lists, formulas, transitions, code, and tables."""
    if not lines:
        return ""
    # Flatten multi-line blocks into individual structured lines when they contain formulas (=) or transitions (→)
    expanded: list[tuple[float, float, str, bool]] = []
    for x, y, text in lines:
        raw_sublines = [ln.strip() for ln in text.splitlines() if ln.strip()]
        if len(raw_sublines) > 1 and any(("=" in ln or "→" in ln) for ln in raw_sublines):
            for idx_s, sub in enumerate(raw_sublines):
                expanded.append((x, y + idx_s * 14.0, sub, True))
        else:
            expanded.append((x, y, text.strip(), False))

    out_paras: list[str] = []
    cur = ""
    prev_y = None
    prev_structural = False
    for x, y, s, force_struct in expanded:
        if not s:
            continue
        is_list_start = bool(re.match(r"^(?:\d+[.、)）]|[（(]\d+[)）]|[-•①②③④⑤⑥⑦⑧⑨])\s*", s))
        is_formula_or_transition = force_struct or ("→" in s) or bool(re.match(r"^[^=]{2,20}\s*=", s))
        is_large_gap = prev_y is not None and (y - prev_y) > 22.0
        if not cur:
            cur = s
        elif (
            is_list_start
            or is_formula_or_transition
            or prev_structural
            or is_large_gap
            or (cur.endswith(("。", "？", "！", "：")) and (y - (prev_y or y)) > 17.5)
        ):
            out_paras.append(cur)
            cur = s
        else:
            if re.search(r"[A-Za-z0-9]$", cur) and re.match(r"^[A-Za-z0-9]", s):
                cur += " " + s
            else:
                cur += s
        prev_y = y
        prev_structural = is_formula_or_transition
    if cur:
        out_paras.append(cur)
    return "\n".join(out_paras)


def extract_pdf_diagrams(doc: pymupdf.Document, staging_dir: Path) -> dict[str, Any]:
    """Crop all 10 reference diagrams at 2.5x zoom into staging_dir and return exclusion zones + manifest."""
    staging_dir.mkdir(parents=True, exist_ok=True)

    diagrams_by_qid: dict[str, list[str]] = {}
    exclusion_by_page: dict[int, list[tuple[float, float]]] = {}
    manifest: list[dict[str, Any]] = []
    counter: dict[str, int] = {}

    for pno in range(16, 61):
        page = doc[pno]
        blocks = sorted(page.get_text("blocks"), key=lambda b: b[1])
        drawings = page.get_drawings()
        for b in blocks:
            txt = b[4].strip()
            m = re.match(r"^(\d{3}|A\d{2})\s+参考图\s*·\s*(.+)", txt)
            if not m:
                continue
            qid = m.group(1)
            caption = m.group(2).strip()
            frames = [
                d["rect"]
                for d in drawings
                if abs(d["rect"].x0 - 48.1) < 2.5
                and abs(d["rect"].x1 - 547.1) < 2.5
                and d["rect"].y0 >= b[3] - 3
                and d["rect"].y0 <= b[3] + 24
                and d["rect"].height > 55
            ]
            assert frames, f"Missing frame rect for diagram P{pno+1} {qid} {caption}"
            frame = max(frames, key=lambda r: r.height)

            clip = pymupdf.Rect(
                max(0, 42.0),
                max(0, b[1] - 6.0),
                min(page.rect.width, 553.0),
                min(page.rect.height, frame.y1 + 6.0),
            )
            counter[qid] = counter.get(qid, 0) + 1
            idx = counter[qid]
            filename = f"se_{qid.lower()}_{idx}.png"
            out_file = staging_dir / filename
            pix = page.get_pixmap(matrix=pymupdf.Matrix(2.5, 2.5), clip=clip, alpha=False)
            pix.save(str(out_file))

            sha = hashlib.sha256(out_file.read_bytes()).hexdigest()
            manifest.append({"filename": filename, "externalNo": qid, "page": pno + 1, "sha256": sha})
            diagrams_by_qid.setdefault(qid, []).append(f"/assets/diagrams/{filename}")
            exclusion_by_page.setdefault(pno, []).append((b[1] - 4.0, frame.y1 + 6.0))

    total_imgs = sum(len(v) for v in diagrams_by_qid.values())
    assert total_imgs == 10, f"Expected 10 diagrams, extracted {total_imgs}"
    return {"by_qid": diagrams_by_qid, "exclusions": exclusion_by_page, "manifest": manifest}


def extract_pdf_questions(staging_diagram_dir: Path) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    doc = pymupdf.open(str(PDF_PATH))
    diag_info = extract_pdf_diagrams(doc, staging_diagram_dir)
    diagrams_by_qid: dict[str, list[str]] = diag_info["by_qid"]
    exclusions: dict[int, list[tuple[float, float]]] = diag_info["exclusions"]
    manifest: list[dict[str, Any]] = diag_info["manifest"]

    # Collect ordered text events across pages 17..61 (indices 16..60)
    # Using block-level inspection for code blocks & tables, and line-level for options/fields
    events: list[dict[str, Any]] = []
    for pno in range(16, 61):
        page = doc[pno]
        excl = exclusions.get(pno, [])
        blocks = sorted(page.get_text("blocks"), key=lambda b: (round(b[1], 1), round(b[0], 1)))
        for b in blocks:
            x0, y0, x1, y1, raw_txt, *_ = b
            # Skip running header and footer
            if y0 < 45.0 or y1 > 800.0:
                continue
            # Skip anything inside diagram frames
            if any(y0 >= ey0 and y1 <= ey1 for ey0, ey1 in excl):
                continue
            txt = raw_txt.strip()
            if not txt:
                continue
            events.append({
                "page": pno + 1,
                "x0": x0,
                "y0": y0,
                "x1": x1,
                "y1": y1,
                "text": txt,
            })

    # Parse into structured raw question buckets
    current_chapter = ""
    raw_questions: list[dict[str, Any]] = []
    cur_q: dict[str, Any] | None = None
    cur_section = ""  # 'stem' | 'answer' | 'explanation' | 'source'

    q_header_re = re.compile(
        r"^(\d{3}|A\d{2})\s+(单选题|多选题|判断题|填空题|名词解释|简答题|系统分析题|系统设计题|系统测试题)\s*·\s*(容易|一般|较难)(.*)$"
    )
    chap_re = re.compile(r"^(第\s*\d+\s*章\s*.+|往年\s*A\s*卷整理题)$")

    for ev in events:
        txt = ev["text"]
        x0 = ev["x0"]
        y0 = ev["y0"]
        first_line = txt.splitlines()[0].strip()

        # Chapter header (x0 around 47.5)
        if x0 < 52.0 and chap_re.match(first_line):
            current_chapter = re.sub(r"\s+", " ", first_line).strip()
            continue

        # Ignore chapter subtitle or part banner at x0 < 52
        if x0 < 52.0:
            continue

        # Question header
        mh = q_header_re.match(first_line)
        if mh:
            if cur_q:
                raw_questions.append(cur_q)
            cur_q = {
                "chapter": current_chapter,
                "externalNo": mh.group(1),
                "cnType": mh.group(2),
                "cnDiff": mh.group(3),
                "metaRest": mh.group(4).strip(),
                "stemEvents": [],
                "answerEvents": [],
                "explanationEvents": [],
                "sourceEvents": [],
            }
            cur_section = "stem"
            continue

        if not cur_q:
            continue

        # Detect section switches (x0 around 58.5)
        if x0 < 65.0 and txt.startswith("题目"):
            cur_section = "stem"
            rest = re.sub(r"^题目\s*", "", txt, count=1).strip()
            if rest:
                cur_q["stemEvents"].append({**ev, "text": rest})
            continue

        if x0 < 65.0 and txt.startswith("参考答案"):
            cur_section = "answer"
            rest = re.sub(r"^参考答案\s*", "", txt, count=1).strip()
            if rest:
                cur_q["answerEvents"].append({**ev, "text": rest, "x0": 111.5})
            continue

        if x0 < 65.0 and txt.startswith("解析"):
            cur_section = "explanation"
            rest = re.sub(r"^解析\s*", "", txt, count=1).strip()
            if rest:
                cur_q["explanationEvents"].append({**ev, "text": rest, "x0": 111.5})
            continue

        if x0 < 65.0 and txt.startswith("来源"):
            cur_section = "source"
            rest = re.sub(r"^来源\s*", "", txt, count=1).strip()
            if rest:
                cur_q["sourceEvents"].append({**ev, "text": rest, "x0": 111.5})
            continue

        if cur_section == "stem":
            cur_q["stemEvents"].append(ev)
        elif cur_section == "answer":
            cur_q["answerEvents"].append(ev)
        elif cur_section == "explanation":
            cur_q["explanationEvents"].append(ev)
        elif cur_section == "source":
            cur_q["sourceEvents"].append(ev)

    if cur_q:
        raw_questions.append(cur_q)

    assert len(raw_questions) == 117, f"Expected 117 PDF questions, got {len(raw_questions)}"

    type_map = {
        "单选题": ("single_choice", None, 1),
        "多选题": ("multiple_choice", None, 2),
        "判断题": ("true_false", None, 1),
        "填空题": ("fill_blank", None, 2),
        "名词解释": ("term_definition", None, 3),
        "简答题": ("short_answer", None, 6),
        "系统分析题": ("comprehensive", "系统分析题", 7),
        "系统设计题": ("comprehensive", "系统设计题", 7),
        "系统测试题": ("comprehensive", "系统测试题", 7),
    }
    diff_map = {"容易": "easy", "一般": "medium", "较难": "hard"}

    parsed_items: list[dict[str, Any]] = []
    for rq in raw_questions:
        qtype, sub_type, fallback_score = type_map[rq["cnType"]]
        difficulty = diff_map[rq["cnDiff"]]
        score_m = re.search(r"(\d+)\s*分", rq["metaRest"])
        default_score = int(score_m.group(1)) if score_m else fallback_score

        # Parse stem & options (preserving pseudocode blocks!)
        stem_prose_lines: list[tuple[float, float, str]] = []
        code_blocks: list[str] = []
        options: list[dict[str, str]] = []
        opt_re = re.compile(r"^([A-D])\s+(.+)$")

        for ev in rq["stemEvents"]:
            t = ev["text"]
            x0 = ev["x0"]
            y0 = ev["y0"]
            if qtype == "single_choice" and x0 >= 68.0:
                lines_in_block = [ln.strip() for ln in t.splitlines() if ln.strip()]
                if all(opt_re.match(ln) for ln in lines_in_block):
                    for ln in lines_in_block:
                        om = opt_re.match(ln)
                        assert om
                        options.append({"key": om.group(1), "text": om.group(2).strip()})
                    continue
                # Multi-line single option (e.g. long option wrapped onto next line)
                if lines_in_block and opt_re.match(lines_in_block[0]):
                    cur_opt: dict[str, str] | None = None
                    for ln in lines_in_block:
                        om = opt_re.match(ln)
                        if om:
                            if cur_opt:
                                options.append(cur_opt)
                            cur_opt = {"key": om.group(1), "text": om.group(2).strip()}
                        elif cur_opt:
                            cur_opt["text"] += ln
                    if cur_opt:
                        options.append(cur_opt)
                    continue
                if options and not opt_re.match(lines_in_block[0]):
                    # Continuation line of previous option
                    options[-1]["text"] += "".join(lines_in_block)
                    continue

            # Detect pseudocode block inside stem (indented at x0 >= 68 and multi-line or code-like)
            if x0 >= 68.0 and qtype != "single_choice":
                # Keep exact lines/indentation inside code block
                code_blocks.append(t)
                continue

            stem_prose_lines.append((x0, y0, t))

        stem = join_chinese_lines(stem_prose_lines)
        if code_blocks:
            joined_code = "\n".join(code_blocks)
            stem = f"{stem}\n\n```text\n{joined_code}\n```"

        # Parse answer (handle table blocks at x0 >= 118 cleanly)
        ans_prose: list[tuple[float, float, str]] = []
        table_rows: list[list[str]] = []
        for ev in rq["answerEvents"]:
            if ev["x0"] >= 118.0 and "\n" in ev["text"]:
                cells = [c.strip() for c in ev["text"].splitlines() if c.strip()]
                if len(cells) >= 2:
                    table_rows.append(cells)
                    continue
            ans_prose.append((ev["x0"], ev["y0"], ev["text"]))

        answer_text = join_chinese_lines(ans_prose)
        if table_rows:
            cols = max(len(r) for r in table_rows)
            md_table = []
            for r_idx, r in enumerate(table_rows):
                padded = r + [""] * (cols - len(r))
                md_table.append("| " + " | ".join(padded) + " |")
                if r_idx == 0:
                    md_table.append("| " + " | ".join(["---"] * cols) + " |")
            answer_text = (answer_text + "\n\n" if answer_text else "") + "\n".join(md_table)

        explanation = join_chinese_lines([(e["x0"], e["y0"], e["text"]) for e in rq["explanationEvents"]])
        source_ref = join_chinese_lines([(e["x0"], e["y0"], e["text"]) for e in rq["sourceEvents"]])

        accepted_aliases: list[list[str]] = []
        scoring_points: list[dict[str, Any]] = []
        final_answer: Any = answer_text

        if qtype == "single_choice":
            # Sort options A, B, C, D in case 2-column extraction reordered any
            options.sort(key=lambda o: o["key"])
            assert len(options) == 4, f"Question {rq['externalNo']} options count={len(options)}: {options}"
            m_ans = re.match(r"^([A-D])\b", answer_text.strip())
            assert m_ans, f"Cannot parse choice answer for {rq['externalNo']}: {answer_text}"
            final_answer = m_ans.group(1)
        elif qtype == "true_false":
            options = [{"key": "A", "text": "对"}, {"key": "B", "text": "错"}]
            if answer_text.strip() in ("正确", "对", "A", "T", "true"):
                final_answer = "A"
            elif answer_text.strip() in ("错误", "错", "B", "F", "false"):
                final_answer = "B"
            else:
                raise AssertionError(f"Unknown TF answer for {rq['externalNo']}: {answer_text}")
        elif qtype == "fill_blank":
            # Special verified overrides for multi-blank PDF items
            if rq["externalNo"] == "078":
                final_answer = ["类与对象层", "结构层", "属性层"]
                accepted_aliases = [
                    ["类与对象层", "类-&-对象层", "类与对象", "对象层"],
                    ["结构层", "结构"],
                    ["属性层", "属性"],
                ]
            elif rq["externalNo"] == "098":
                final_answer = ["可重复级", "已管理级", "已管理级"]
                accepted_aliases = [
                    ["可重复级", "重复级"],
                    ["已管理级", "管理级"],
                    ["已管理级", "第4级", "第四级", "已管理级（第4级）", "已管理级(第4级)", "4级"],
                ]
            else:
                blank_count = max(1, len(re.findall(r"_{2,}", stem)))
                if blank_count == 1:
                    m_alt = re.match(r"^([^（(]+)[（(]或([^）)]+)[）)]$", answer_text.strip().rstrip("。"))
                    if m_alt:
                        p1 = m_alt.group(1).strip()
                        p2 = m_alt.group(2).strip()
                        final_answer = [p1]
                        accepted_aliases = [[p1, p2]]
                    else:
                        parts = [p.strip().rstrip("。") for p in re.split(r"[、/或]", answer_text.strip()) if p.strip()]
                        final_answer = [parts[0]]
                        accepted_aliases = [parts]
                else:
                    parts = [p.strip().rstrip("。") for p in re.split(r"[；;、，,]", answer_text.strip()) if p.strip()]
                    final_answer = parts[:blank_count] if len(parts) >= blank_count else [answer_text.strip().rstrip("。")]
                    accepted_aliases = [[p] for p in final_answer]
        else:
            # Subjective question: build structured scoringPoints
            scoring_points = build_scoring_points(answer_text, explanation, default_score, external_no=rq["externalNo"])

        tags = ["期末题库"]
        if sub_type:
            tags.append(sub_type)
        if rq["externalNo"].startswith("A"):
            tags.append("往年A卷")
        if "据答案还原" in rq["metaRest"]:
            tags.append("据答案还原")
        # Extract parentheses tag source e.g. （小测、教材笔记）
        tag_m = re.search(r"（([^）]+)）", rq["metaRest"])
        if tag_m:
            for t in re.split(r"[、，,]", tag_m.group(1)):
                tt = t.strip()
                if tt and tt not in tags:
                    tags.append(tt)

        parsed_items.append({
            "bankKey": "final_bank",
            "externalNo": rq["externalNo"],
            "chapter": rq["chapter"],
            "type": qtype,
            "subType": sub_type,
            "difficulty": difficulty,
            "defaultScore": default_score,
            "stem": stem,
            "options": options,
            "answer": final_answer,
            "acceptedAliases": accepted_aliases,
            "scoringPoints": scoring_points,
            "explanation": explanation,
            "explanationImages": diagrams_by_qid.get(rq["externalNo"], []),
            "sourceRef": source_ref,
            "tags": tags,
            "contentHash": compute_content_hash(qtype, stem, final_answer, options),
        })

    assert len(parsed_items) == 117
    return parsed_items, manifest


def main() -> None:
    SEED_DIR.mkdir(parents=True, exist_ok=True)
    DIAGRAM_DIR.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix="exam_studio_seed_") as tmp_str:
        staging_diagram_dir = Path(tmp_str) / "diagrams"
        quiz_items = extract_class_quiz()
        pdf_items, diagram_manifest = extract_pdf_questions(staging_diagram_dir)
        all_items = quiz_items + pdf_items

        # Strict validation assertions before publishing any artifact
        assert len(all_items) == 267, f"Expected 267 total questions, got {len(all_items)}"
        subj_count = 0
        img_refs = 0
        for q in all_items:
            assert q["stem"] and len(q["stem"].strip()) >= 4, f"Empty/short stem in {q['externalNo']}"
            assert q["answer"], f"Empty answer in {q['externalNo']}"
            assert q["explanation"] and len(q["explanation"].strip()) >= 8, f"Empty explanation in {q['externalNo']}"
            if q["type"] in ("term_definition", "short_answer", "comprehensive"):
                subj_count += 1
                assert len(q["scoringPoints"]) >= 1, f"Missing scoringPoints in {q['externalNo']}"
                w_sum = round(sum(float(p["weight"]) for p in q["scoringPoints"]), 2)
                assert abs(w_sum - float(q["defaultScore"])) < 1e-6, (
                    f"Weight sum mismatch in {q['externalNo']}: {w_sum} != {q['defaultScore']}"
                )
            for img in q["explanationImages"]:
                img_file = staging_diagram_dir / Path(img).name
                assert img_file.exists() and img_file.stat().st_size > 2000, f"Missing/tiny diagram {img_file}"
                img_refs += 1

        assert subj_count == 68, f"Expected 68 subjective questions, got {subj_count}"
        assert img_refs == 10, f"Expected 10 diagram image bindings, got {img_refs}"

        # Publish only manifest-listed diagrams atomically (never deleting unrelated files)
        for entry in diagram_manifest:
            src_img = staging_diagram_dir / entry["filename"]
            dst_img = DIAGRAM_DIR / entry["filename"]
            tmp_img = DIAGRAM_DIR / f".{entry['filename']}.tmp"
            shutil.copy2(src_img, tmp_img)
            os.replace(tmp_img, dst_img)

        payload = {
            "version": "1.1.0",
            "course": {
                "code": "SE-2026",
                "name": "软件工程",
                "description": "预置《软件工程》核心题库，整合课堂测验题库（150 题）与期末考核大纲题库（117 题，含 14 道往年 A 卷整理题与 10 张高清矢量参考图）。",
                "color": "#2563EB",
                "isBuiltin": True,
            },
            "banks": [
                {
                    "key": "class_quiz",
                    "name": "课堂测验题库（150 题）",
                    "description": "课堂测验全卷整理版：70 道单选、40 道填空、40 道判断，附同义容错与逐题解析。",
                    "sourceType": "seed",
                },
                {
                    "key": "final_bank",
                    "name": "软件工程期末题库（117 题）",
                    "description": "按课程考核大纲 13 章及往年 A 卷编排，含 68 道主观大题（名词解释/简答/系统分析/设计/测试）与 10 张高清参考图。",
                    "sourceType": "seed",
                },
            ],
            "diagramManifest": diagram_manifest,
            "questions": all_items,
        }

        out_path = SEED_DIR / "software_engineering.json"
        tmp_json = SEED_DIR / ".software_engineering.json.tmp"
        tmp_json.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(tmp_json, out_path)

    # Summary report
    by_type: dict[str, int] = {}
    for q in all_items:
        by_type[q["type"]] = by_type.get(q["type"], 0) + 1
    print(f"[OK] Extracted {len(all_items)} questions (150 quiz + 117 final) -> {out_path}")
    print(f"[OK] Subjective questions with exact scoringPoints sum: {subj_count}")
    print(f"[OK] Reference diagrams staged & published via manifest: {img_refs} -> {DIAGRAM_DIR}")
    print(f"[OK] Breakdown by type: {by_type}")


if __name__ == "__main__":
    main()
