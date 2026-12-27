# -*- coding: utf-8 -*-
"""
Idempotently merge 32 high-frequency Software Engineering term-definition questions
(aligned with the 16-chapter textbook & 100-point exam breakdown) into
`seed/software_engineering.json` (version 1.3.0 -> 1.4.0, total 728 -> 760 questions).

Also provides `--sync-dbs` to safely merge the new bank into existing local
`quiz-studio.db` instances without touching user sessions, wrong books, or settings.
"""
from __future__ import annotations

import json
import secrets
import sqlite3
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
SEED_PATH = ROOT / "seed" / "software_engineering.json"

sys.path.insert(0, str(ROOT / "scripts"))
from extract_seed_data import compute_content_hash  # noqa: E402

BANK_KEY = "term_defs_bank"
BANK_META = {
    "key": BANK_KEY,
    "name": "高频名词解释专项库（32 题）",
    "description": "按 16 章教材与 100 分考纲权重补充的高频名词解释，覆盖过程模型、需求与 UML、设计、测试、维护与项目管理",
    "sourceType": "seed",
}

# 32 curated term definitions (zero overlap with existing 9: 软件工程、模块、黑盒测试、完善性维护、对象、软件危机、内聚、继承、结构化设计)
TERM_DEFS: list[dict[str, Any]] = [
    {
        "no": "T01",
        "chapter": "第 1 章 从程序到软件",
        "stem": "解释软件生命周期。",
        "answer": "软件生命周期是指软件从定义、开发、运行维护直到最终废弃所经历的完整过程，通常划分为软件定义、软件开发和运行维护三个时期。",
        "points": [
            ("定义到废弃的完整过程", ["定义", "开发", "维护", "废弃", "完整过程"], 1.5),
            ("划分为软件定义、开发和运行维护三个时期", ["软件定义", "软件开发", "运行维护", "三个时期"], 1.5),
        ],
        "explanation": "作答抓住“从定义到废弃的全过程”以及“定义、开发、运行维护三个时期”。定义时期含问题定义、可行性研究和需求分析。",
    },
    {
        "no": "T02",
        "chapter": "第 2 章 软件工程概述",
        "stem": "解释计算机辅助软件工程（CASE）。",
        "answer": "计算机辅助软件工程（CASE）是指利用软件工具和集成环境辅助软件生命周期各阶段的分析、设计、编码、测试与管理活动，以提升开发效率与质量，但不能完全替代工程师。",
        "points": [
            ("利用软件工具和环境辅助生命周期各阶段活动", ["工具", "环境", "辅助", "生命周期", "分析", "设计", "测试"], 1.5),
            ("提升效率与质量，仅起辅助作用不能完全替代开发人员", ["效率", "质量", "辅助", "替代"], 1.5),
        ],
        "explanation": "2404 课堂测验高频点：CASE 工具只能辅助软件工程活动，不能完全替代开发人员做核心分析与设计决策。",
    },
    {
        "no": "T03",
        "chapter": "第 3 章 软件过程模型和开发方法",
        "stem": "解释瀑布模型。",
        "answer": "瀑布模型是将软件生命周期划分为顺序相连的若干阶段的过程模型，上一阶段完成后必须经过评审才能进入下一阶段；适合需求提前明确且基本冻结的项目。",
        "points": [
            ("分阶段顺序推进且每阶段末必须评审", ["阶段", "顺序", "评审", "下一阶段"], 1.5),
            ("适合需求提前明确且基本冻结的项目", ["需求", "明确", "冻结", "项目"], 1.5),
        ],
        "explanation": "关键词：顺序推进、文档驱动、阶段评审；缺点是对需求变更适应性差，项目后期才能见到可运行软件。",
    },
    {
        "no": "T04",
        "chapter": "第 3 章 软件过程模型和开发方法",
        "stem": "解释快速原型模型。",
        "answer": "快速原型模型是在开发初期快速构造一个可运行的简易软件样品供用户试用和反馈，通过迭代修改澄清模糊需求后再开发正式系统的过程模型。",
        "points": [
            ("快速构造可运行原型供用户试用反馈", ["快速", "原型", "样品", "试用", "反馈"], 1.5),
            ("用于澄清模糊需求并指导正式系统开发", ["模糊需求", "澄清", "迭代", "正式系统"], 1.5),
        ],
        "explanation": "考题看到“用户描述不清操作界面/需求模糊”时，首选快速原型模型或原型法获取需求。",
    },
    {
        "no": "T05",
        "chapter": "第 3 章 软件过程模型和开发方法",
        "stem": "解释增量模型。",
        "answer": "增量模型是将软件系统划分为若干相对独立的增量版本，先交付核心可用功能，再分批次逐步集成并交付后续新功能的过程模型。",
        "points": [
            ("将软件划分为多个增量版本分批交付", ["增量", "分批", "交付", "版本"], 1.5),
            ("优先交付核心功能并逐步集成扩展", ["核心", "逐步", "集成", "后续"], 1.5),
        ],
        "explanation": "特点：尽早交付可用核心版本、分散风险；缺点是若前期架构与接口规划不足，后续增量容易破坏整体结构。",
    },
    {
        "no": "T06",
        "chapter": "第 3 章 软件过程模型和开发方法",
        "stem": "解释螺旋模型。",
        "answer": "螺旋模型是将瀑布模型与快速原型相结合并引入风险分析的迭代过程模型，每轮迭代依次经历制定计划、风险分析、实施工程和客户评估四个象限。",
        "points": [
            ("结合原型与瀑布并强调风险分析的迭代模型", ["风险分析", "原型", "瀑布", "迭代"], 1.5),
            ("包含制定计划、风险分析、实施工程和客户评估四个象限", ["计划", "风险", "工程", "评估", "象限"], 1.5),
        ],
        "explanation": "看到“大型项目、新技术不确定、每轮迭代先做风险评估”直接选螺旋模型。",
    },
    {
        "no": "T07",
        "chapter": "第 3 章 软件过程模型和开发方法",
        "stem": "解释敏捷开发方法。",
        "answer": "敏捷开发是以人为本、迭代循序渐进的轻量级软件开发方法，强调个体互动、可工作的软件、客户合作和快速响应需求变化，代表方法有 Scrum 和极限编程（XP）。",
        "points": [
            ("以人为本、短周期迭代和快速响应需求变化", ["以人为本", "迭代", "需求变化", "轻量"], 1.5),
            ("强调个体互动、可工作软件和客户合作，如 Scrum/XP", ["个体", "可工作", "客户合作", "Scrum", "XP"], 1.5),
        ],
        "explanation": "敏捷并非“拒绝一切文档”，而是“可工作的软件高于详尽的文档”，强调精简必要文档、高频交付。",
    },
    {
        "no": "T08",
        "chapter": "第 4 章 软件需求工程基础",
        "stem": "解释功能需求与非功能需求。",
        "answer": "功能需求规定系统必须提供的具体业务行为和操作（做什么）；非功能需求规定系统运行时的质量属性与约束条件，如性能、并发量、安全性、可靠性和易用性（做得多好）。",
        "points": [
            ("功能需求描述系统要完成的具体业务行为", ["功能需求", "业务", "行为", "做什么", "操作"], 1.5),
            ("非功能需求描述性能、安全、可靠性等质量属性与约束", ["非功能需求", "性能", "安全", "可靠", "质量", "约束"], 1.5),
        ],
        "explanation": "举例：提交报修单属于功能需求；“50 并发下 95% 查询响应不超过 2 秒”属于可验证的非功能需求。",
    },
    {
        "no": "T09",
        "chapter": "第 5 章 获取软件需求",
        "stem": "解释可行性研究。",
        "answer": "可行性研究是在项目立项初期用最小代价在最短时间内分析问题是否有可行解的活动，主要从技术、经济、操作和法律四个方面评估并产出《可行性研究报告》。",
        "points": [
            ("立项初期用最小代价判断问题能否解决、是否值得开发", ["立项", "代价", "可行", "评估", "问题"], 1.5),
            ("涵盖技术、经济、操作和法律四个可行性维度", ["技术", "经济", "操作", "法律", "报告"], 1.5),
        ],
        "explanation": "四大可行性（技术、经济、操作、法律）是选择与填空超高频考点。",
    },
    {
        "no": "T10",
        "chapter": "第 5 章 获取软件需求",
        "stem": "解释用例（Use Case）与参与者（Actor）。",
        "answer": "参与者是位于系统边界之外、与系统交互的用户角色或外部系统；用例是系统向参与者提供的一项完整、可见且有业务价值的功能交互序列。",
        "points": [
            ("参与者位于系统边界之外，代表交互角色或外部系统", ["参与者", "边界", "外部", "角色", "交互"], 1.5),
            ("用例是系统提供的完整可见业务功能序列", ["用例", "功能", "业务", "价值", "序列"], 1.5),
        ],
        "explanation": "用例图中小人符号代表参与者（角色），大框代表系统边界，框内椭圆代表用例。",
    },
    {
        "no": "T11",
        "chapter": "第 5 章 获取软件需求",
        "stem": "解释用例图中的包含（include）与扩展（extend）关系。",
        "answer": "包含（include）表示基础用例每次执行都必须调用被包含的公共子用例，箭头由基础用例指向被包含用例；扩展（extend）表示满足特定条件时才触发的可选额外行为，箭头由扩展用例指向基础用例。",
        "points": [
            ("包含是必执行的子步骤，箭头从基础用例指向被包含用例", ["包含", "include", "必须", "基础用例", "指向"], 1.5),
            ("扩展是条件满足才触发的可选行为，箭头从扩展用例指向基础用例", ["扩展", "extend", "条件", "可选", "基础用例"], 1.5),
        ],
        "explanation": "考场头号易错点：include 箭头指向必做子步骤，extend 箭头反过来指向主干基础用例。",
    },
    {
        "no": "T12",
        "chapter": "第 6 章 分析软件需求",
        "stem": "解释软件需求规格说明书（SRS）。",
        "answer": "软件需求规格说明书（SRS）是需求分析阶段经评审确认后形成的正式文档，完整、清晰、可验证地描述系统的功能与非功能需求，是后续设计、编码、确认测试和验收的共同依据。",
        "points": [
            ("需求分析阶段正式文档，描述功能与非功能需求", ["需求分析", "文档", "功能", "非功能", "可验证"], 1.5),
            ("作为后续设计、编码、确认测试与验收的共同依据", ["设计", "编码", "确认测试", "验收", "依据"], 1.5),
        ],
        "explanation": "记住缩写 SRS 对应《软件需求规格说明书》，它也是确认测试（验收测试）的核心依据。",
    },
    {
        "no": "T13",
        "chapter": "第 6 章 分析软件需求",
        "stem": "解释数据流图（DFD）与数据字典（DD）。",
        "answer": "数据流图（DFD）是以图形方式描绘信息在系统中流动和变换过程的逻辑模型，由外部实体、加工、数据流和数据存储组成；数据字典（DD）是对 DFD 中全部数据流、数据存储和数据项的精确定义集合。",
        "points": [
            ("DFD 描述数据流动与变换，含外部实体、加工、数据流和存储四元素", ["数据流图", "DFD", "外部实体", "加工", "数据流", "数据存储"], 1.5),
            ("数据字典对 DFD 中所有数据元素给出精确定义", ["数据字典", "DD", "定义", "精确", "集合"], 1.5),
        ],
        "explanation": "DFD 与 DD 共同构成结构化需求分析的核心逻辑模型；画分层 DFD 时必须保证父子图边界数据流平衡。",
    },
    {
        "no": "T14",
        "chapter": "第 6 章 分析软件需求",
        "stem": "解释 UML 顺序图与状态图。",
        "answer": "顺序图（时序图）属于 UML 交互图，按时间先后顺序描述多个对象之间消息传递的动态过程；状态图用于描述单个对象在生命周期内受事件驱动而发生的状态变迁及触发动作。",
        "points": [
            ("顺序图按时间先后描述对象间消息交互过程", ["顺序图", "时序", "时间", "对象", "消息"], 1.5),
            ("状态图描述单个对象在事件驱动下的状态变迁", ["状态图", "事件", "状态", "变迁", "动作"], 1.5),
        ],
        "explanation": "2404 必考区分：看“消息交互的时间先后”选顺序图；看“门禁卡/订单在事件下的状态切换”选状态图。",
    },
    {
        "no": "T15",
        "chapter": "第 7 章 软件设计基础",
        "stem": "解释耦合（Coupling）。",
        "answer": "耦合是衡量软件结构中不同模块之间互相依赖和互连紧密程度的定性指标；耦合程度越低，模块独立性越强，设计时应追求低耦合（数据耦合最低，内容耦合最高）。",
        "points": [
            ("衡量不同模块之间互相依赖或互连的紧密程度", ["模块之间", "依赖", "互连", "紧密程度"], 1.5),
            ("耦合越低模块独立性越强，应追求低耦合", ["越低", "独立性", "低耦合", "数据耦合", "内容耦合"], 1.5),
        ],
        "explanation": "6 种耦合从低到高记忆口诀：数标控外公内（数据 < 标记 < 控制 < 外部 < 公共 < 内容）。",
    },
    {
        "no": "T16",
        "chapter": "第 7 章 软件设计基础",
        "stem": "解释模块独立性。",
        "answer": "模块独立性是指软件中每个模块只完成单一相对独立的子功能，且与其他模块的接口简单、依赖极少，通常由“高内聚、低耦合”两个定性标准共同衡量。",
        "points": [
            ("每个模块专注单一职责且接口简单、相互依赖少", ["单一", "子功能", "接口", "依赖"], 1.5),
            ("用高内聚、低耦合两个标准衡量", ["高内聚", "低耦合", "内聚", "耦合"], 1.5),
        ],
        "explanation": "模块独立性越高，系统越容易并行开发、定位故障和后期维护修改。",
    },
    {
        "no": "T17",
        "chapter": "第 7 章 软件设计基础",
        "stem": "解释封装（信息隐藏）与多态。",
        "answer": "封装是将对象的数据属性与操作方法捆绑在一起，隐藏内部实现细节并仅对外提供公开访问接口；多态是指不同类的对象对同一消息或接口调用能够在运行时做出各自不同的响应。",
        "points": [
            ("封装捆绑数据与操作，隐藏内部细节只暴露公开接口", ["封装", "隐藏", "细节", "接口", "数据"], 1.5),
            ("多态指同一消息或接口调用在运行时做出不同响应", ["多态", "同一消息", "接口调用", "不同", "运行时", "响应"], 1.5),
        ],
        "explanation": "封装、继承、多态并称面向对象三大特征；封装直接体现信息隐藏原则。",
    },
    {
        "no": "T18",
        "chapter": "第 7 章 软件设计基础",
        "stem": "解释面向对象中的类（Class）以及聚合与组合的区别。",
        "answer": "类是对具有相同属性和操作的对象的抽象模板。聚合与组合都表示整体与部分的关系：聚合是弱拥有关系（空心菱形），部分可脱离整体独立存在；组合是强拥有关系（实心菱形），部分与整体生命周期一致、同生共死。",
        "points": [
            ("类是具有相同属性和操作的对象的抽象模板", ["类", "属性", "操作", "对象", "抽象", "模板"], 1.0),
            ("聚合用空心菱形表示弱拥有，部分可独立存在", ["聚合", "空心菱形", "独立", "弱拥有"], 1.0),
            ("组合用实心菱形表示强拥有，生命周期一致同生共死", ["组合", "实心菱形", "生命周期", "同生共死", "强拥有"], 1.0),
        ],
        "explanation": "经典记忆：班级与学生是聚合（班散人还在）；订单与订单明细是组合（删单明细亡）。",
    },
    {
        "no": "T19",
        "chapter": "第 8 章 软件体系结构设计",
        "stem": "解释软件体系结构。",
        "answer": "软件体系结构是软件系统的高层抽象组织结构，描述系统的主要软件构件、构件之间的连接件（交互方式）以及它们所遵循的拓扑结构和约束原则。",
        "points": [
            ("系统的高层组织结构与蓝图", ["高层", "组织结构", "抽象", "结构"], 1.5),
            ("由构件、连接件及其交互约束组成", ["构件", "连接件", "交互", "约束"], 1.5),
        ],
        "explanation": "常见体系结构风格有分层、管道-过滤器、仓库（数据中心）和事件驱动四种。",
    },
    {
        "no": "T20",
        "chapter": "第 8 章 软件体系结构设计",
        "stem": "解释软件复用（软件重用）。",
        "answer": "软件复用是指将已有的、经过验证的软件制品（如代码、类构件、设计模型、测试用例和文档等）不作修改或稍作修改，重复用于构造新软件系统，以提高开发效率与质量、降低成本。",
        "points": [
            ("将已有软件构件或制品重复用于新软件系统开发", ["已有", "构件", "制品", "重复", "新软件系统"], 1.5),
            ("目的是提高软件质量与开发效率、降低成本", ["质量", "效率", "降低成本", "复用"], 1.5),
        ],
        "explanation": "类构件的三种重用方式为：实例重用、继承重用和多态重用。",
    },
    {
        "no": "T21",
        "chapter": "第 8 章 软件体系结构设计",
        "stem": "解释 UML 部署图。",
        "answer": "UML 部署图用于描述软件系统运行时的物理硬件拓扑结构以及软件构件在各硬件节点上的分配部署情况，由表示物理设备的三维节点立方体、内部构件和通信协议连线构成。",
        "points": [
            ("描述软件运行时的物理硬件拓扑与构件部署分配", ["物理", "硬件", "拓扑", "部署", "构件"], 1.5),
            ("由节点立方体、软件制品和通信连接线组成", ["节点", "立方体", "通信", "协议", "连线"], 1.5),
        ],
        "explanation": "教材 8.2.2 重点标注内容：画部署图时记住“3D 盒画硬件节点、盒内放软件构件、实线标通信协议”。",
    },
    {
        "no": "T22",
        "chapter": "第 10 章 软件详细设计",
        "stem": "解释过程设计语言（PDL）。",
        "answer": "过程设计语言（PDL，又称伪码）是一种用于软件详细设计阶段描述模块内部算法逻辑的半形式化文本语言，外层采用严格的程序设计控制结构关键字，内层使用自然语言表达处理步骤。",
        "points": [
            ("用于详细设计描述模块算法逻辑的伪码语言", ["详细设计", "算法", "伪码", "语言"], 1.5),
            ("外层用严格控制结构关键字、内层用自然语言描述", ["控制结构", "自然语言", "文本", "关键字"], 1.5),
        ],
        "explanation": "2404 必考坑点：PDL 属于文本/语言类详细设计工具，不属于图形化设计工具！",
    },
    {
        "no": "T23",
        "chapter": "第 12 章 编写代码",
        "stem": "解释程序调试（排错）。",
        "answer": "程序调试（排错）是在软件测试发现程序存在错误症状之后，通过蛮干法、回溯法或原因排除法等手段，诊断定位错误的根本原因与具体代码位置并加以改正的过程。",
        "points": [
            ("在测试发现错误症状后诊断定位错误的根因与位置", ["测试", "错误", "定位", "原因", "位置"], 1.5),
            ("并加以改正的过程", ["改正", "诊断", "排错", "回溯"], 1.5),
        ],
        "explanation": "核心区分：软件测试的目的是“发现错误”，程序调试的目的是“定位并改正错误”。",
    },
    {
        "no": "T24",
        "chapter": "第 13 章 软件测试",
        "stem": "解释白盒测试（结构测试）。",
        "answer": "白盒测试（又称结构测试或玻璃盒测试）是把程序视为透明盒子，依据程序内部源代码和逻辑控制结构设计测试用例，通过语句、判定、条件、路径等逻辑覆盖检验内部路径是否正确执行。",
        "points": [
            ("依据程序内部代码与逻辑控制结构设计测试用例", ["内部", "代码", "逻辑控制", "透明"], 1.5),
            ("通过逻辑覆盖检验内部执行路径", ["覆盖", "路径", "语句", "判定", "条件"], 1.5),
        ],
        "explanation": "与黑盒测试（只看外部输入输出与规格）相对；常用于单元测试阶段。",
    },
    {
        "no": "T25",
        "chapter": "第 13 章 软件测试",
        "stem": "解释单元测试与集成测试。",
        "answer": "单元测试是针对软件最小可测单元（单个模块、函数或类）开展的测试，以白盒测试为主；集成测试是将通过单元测试的模块按设计结构逐步组装，重点验证模块之间接口和数据传递的测试。",
        "points": [
            ("单元测试测单个模块或函数，以白盒为主", ["单元测试", "单个模块", "函数", "白盒"], 1.5),
            ("集成测试组装模块并重点验证模块之间接口与数据传递", ["集成测试", "组装", "模块之间", "接口", "数据传递"], 1.5),
        ],
        "explanation": "V 模型对应关系：单元测试对应编码/详细设计，集成测试对应概要设计。",
    },
    {
        "no": "T26",
        "chapter": "第 13 章 软件测试",
        "stem": "解释存根模块（桩模块）与驱动模块。",
        "answer": "存根模块（桩模块，Stub）用于自顶向下集成测试，模拟尚未接入的下层被调用模块以返回预设结果；驱动模块（Driver）用于自底向上集成测试，模拟上层调用者向被测模块传递测试数据并接收输出。",
        "points": [
            ("存根/桩模块用于自顶向下集成，模拟下层被调用模块", ["存根", "桩", "自顶向下", "下层", "模拟"], 1.5),
            ("驱动模块用于自底向上集成，模拟上层调用者传入数据", ["驱动", "自底向上", "上层", "调用", "模拟"], 1.5),
        ],
        "explanation": "记忆口诀：顶下用桩（木桩撑下面），底上用驱（司机在上面开）。",
    },
    {
        "no": "T27",
        "chapter": "第 13 章 软件测试",
        "stem": "解释确认测试（含 α 测试与 β 测试）。",
        "answer": "确认测试是主要由用户参与、依据《软件需求规格说明书（SRS）》采用黑盒方法验证软件是否满足全部需求预期（验收）的测试；其中 α 测试由用户在开发场所受控环境下进行，β 测试由用户在真实使用环境下独立进行。",
        "points": [
            ("用户参与、依据 SRS 采用黑盒验证是否满足需求", ["用户", "SRS", "需求规格", "黑盒", "验收"], 1.5),
            ("α 测试在开发场所受控环境进行，β 测试在用户真实环境独立进行", ["α", "β", "开发", "真实", "环境"], 1.5),
        ],
        "explanation": "α 测试开发者在场记录；β 测试开发者不在场，由最终用户在现场公测反馈。",
    },
    {
        "no": "T28",
        "chapter": "第 13 章 软件测试",
        "stem": "解释回归测试。",
        "answer": "回归测试是指在修改程序代码、修复软件缺陷或集成新模块之后，重新执行原有受影响的测试用例，以确认本次修改没有引入新错误、没有破坏软件原有正常功能的测试活动。",
        "points": [
            ("在代码修改或修缺陷后重新运行原有测试用例", ["修改", "重新", "原有", "测试用例"], 1.5),
            ("防止引入新错误或破坏已有正常功能", ["新错误", "破坏", "原有", "正常功能"], 1.5),
        ],
        "explanation": "判断题高频坑：修复 Bug 后只测修改点而不重跑原有相关用例，不满足回归测试要求！",
    },
    {
        "no": "T29",
        "chapter": "第 13 章 软件测试",
        "stem": "解释 McCabe 环形复杂度（圈复杂度）。",
        "answer": "McCabe 环形复杂度（圈复杂度）是用图论定量度量程序控制流逻辑复杂度的指标，计算公式为 V(G)=E−N+2=P+1=区域数，其值等于白盒基本路径测试所需独立路径数量的上界。",
        "points": [
            ("定量衡量程序控制流逻辑复杂度，公式 E-N+2 或 P+1", ["逻辑复杂度", "控制流", "E", "N", "P+1", "区域"], 1.5),
            ("等于基本路径测试所需独立路径数的上界", ["独立路径", "基本路径", "上界", "定量"], 1.5),
        ],
        "explanation": "V(G)=1 表示程序中没有分支；环形复杂度越高，程序越难理解和测试。",
    },
    {
        "no": "T30",
        "chapter": "第 15 章 软件维护和演化",
        "stem": "解释软件维护与软件逻辑老化。",
        "answer": "软件维护是指软件交付使用后，为改正错误、适应环境变化、完善功能或预防未来问题而修改软件的活动；软件逻辑老化是指软件在长期多次打补丁修改过程中导致原有架构退化、可读性与可维护性持续下降的现象。",
        "points": [
            ("软件维护是交付后为改正错误、适应变化、完善功能或预防问题而修改软件的活动", ["交付", "修改", "改正", "适应", "完善", "预防"], 1.5),
            ("软件逻辑老化是长期多次修改导致架构退化、可维护性下降的现象", ["逻辑老化", "修改", "架构退化", "退化", "可维护性"], 1.5),
        ],
        "explanation": "软件不会像硬件一样物理磨损，其退化主要源于长期修改引发的“逻辑老化”。",
    },
    {
        "no": "T31",
        "chapter": "第 16 章 软件项目管理",
        "stem": "解释软件配置管理（SCM）与基线。",
        "answer": "软件配置管理（SCM）是在软件整个生命周期中标识、控制和追踪配置项演进变更的管理活动，包含版本管理、基线管理和变更控制三大核心；基线是指经过正式评审并冻结、作为后续开发受控基准的配置项版本。",
        "points": [
            ("SCM 管理软件配置项演进，核心含版本管理、基线管理和变更控制", ["配置管理", "SCM", "版本管理", "基线", "变更控制"], 1.5),
            ("基线是经正式评审冻结的受控配置项版本", ["基线", "正式评审", "冻结", "基准", "受控"], 1.5),
        ],
        "explanation": "基线一旦冻结，任何修改都必须走正式变更控制流程（第一步是提交变更申请）。",
    },
    {
        "no": "T32",
        "chapter": "第 16 章 软件项目管理",
        "stem": "解释关键路径（CPM）与甘特图。",
        "answer": "关键路径是工程网络图中从起点到终点总耗时最长的路径，决定了项目的最短总工期（关键路径上任务总时差为 0）；甘特图是用水平条形直观表示任务起止时间与并行关系的进度图，但难以直观表达任务依赖关系与关键路径。",
        "points": [
            ("关键路径是网络图中总工期最长的路径，决定项目最短工期", ["关键路径", "最长", "总工期", "时差"], 1.5),
            ("甘特图直观展示起止时间与并行，但不易表达依赖关系与关键路径", ["甘特图", "起止时间", "并行", "依赖", "关键路径"], 1.5),
        ],
        "explanation": "甘特图无法直接展示任务依赖关系和关键路径，是 2404 课堂测验原题高频考点。",
    },
]


def build_question_records() -> list[dict[str, Any]]:
    records: list[dict[str, Any]] = []
    for item in TERM_DEFS:
        scoring_points = [
            {"label": lbl, "keywords": kws, "weight": wt}
            for (lbl, kws, wt) in item["points"]
        ]
        chash = compute_content_hash(item["stem"], [], item["answer"])
        records.append({
            "bankKey": BANK_KEY,
            "externalNo": item["no"],
            "chapter": item["chapter"],
            "type": "term_definition",
            "subType": None,
            "difficulty": "easy",
            "defaultScore": 3,
            "stem": item["stem"],
            "options": [],
            "answer": item["answer"],
            "acceptedAliases": [],
            "scoringPoints": scoring_points,
            "explanation": item["explanation"],
            "explanationImages": [],
            "sourceRef": f"软件工程期末速查手册·必背名词解释专项（{item['no']}）",
            "tags": ["名词解释专项", "速查手册必背", item["chapter"].split()[0] + item["chapter"].split()[1]],
            "contentHash": chash,
        })
    return records


def merge_into_seed() -> dict[str, Any]:
    payload = json.loads(SEED_PATH.read_text(encoding="utf-8"))
    # Remove old entries from BANK_KEY if re-running (idempotent)
    payload["banks"] = [b for b in payload["banks"] if b["key"] != BANK_KEY]
    payload["banks"].append(BANK_META)

    existing_qs = [q for q in payload["questions"] if q.get("bankKey") != BANK_KEY]
    new_qs = build_question_records()

    # Double-check zero hash collision with existing questions
    existing_hashes = {q["contentHash"] for q in existing_qs}
    for q in new_qs:
        assert q["contentHash"] not in existing_hashes, f"Hash collision on {q['externalNo']}: {q['stem']}"

    payload["questions"] = existing_qs + new_qs
    payload["version"] = "1.4.0"
    total = len(payload["questions"])
    payload["course"]["description"] = (
        f"预置《软件工程》核心题库（共 {total} 题），整合课堂测验题库（150 题）、"
        "期末考核大纲题库（117 题，含往年 A 卷整理）、整合补充题库（421 题）、"
        "2403 课堂测验原版选项补充（40 题）与高频名词解释专项库（32 题）。"
    )
    SEED_PATH.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Updated seed JSON: version={payload['version']}, banks={len(payload['banks'])}, total={total}")
    return payload


def sync_to_sqlite(db_path: Path, payload: dict[str, Any]) -> None:
    if not db_path.exists():
        print(f"Skip missing DB: {db_path}")
        return
    conn = sqlite3.connect(str(db_path), timeout=10.0)
    conn.execute("PRAGMA busy_timeout = 5000;")
    cur = conn.cursor()
    course_id = "course-se-2026"
    row = cur.execute("SELECT id FROM courses WHERE id = ?", (course_id,)).fetchone()
    if not row:
        print(f"Skip DB without builtin course: {db_path}")
        conn.close()
        return

    now = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    bank_id = f"bank-se-{BANK_KEY}"

    with conn:
        cur.execute(
            "UPDATE courses SET description = ?, updated_at = ? WHERE id = ? AND is_builtin = 1",
            (payload["course"]["description"], now, course_id),
        )
        cur.execute(
            """
            INSERT OR IGNORE INTO question_banks (id, course_id, name, description, source_type, created_at)
            VALUES (?, ?, ?, ?, ?, ?)
            """,
            (bank_id, course_id, BANK_META["name"], BANK_META["description"], BANK_META["sourceType"], now),
        )
        existing_rows = cur.execute(
            "SELECT bank_id, external_no, content_hash FROM questions WHERE course_id = ?",
            (course_id,),
        ).fetchall()
        existing_hashes = {r[2] for r in existing_rows}
        existing_bank_nos = {f"{r[0]}::{r[1]}" for r in existing_rows}

        inserted = 0
        for q in payload["questions"]:
            if q["bankKey"] != BANK_KEY:
                continue
            key = f"{bank_id}::{q['externalNo']}"
            if q["contentHash"] in existing_hashes or key in existing_bank_nos:
                cur.execute(
                    """
                    UPDATE questions
                    SET scoring_points_json = ?, explanation = ?, answer_json = ?, updated_at = ?
                    WHERE course_id = ? AND bank_id = ? AND external_no = ?
                    """,
                    (
                        json.dumps(q["scoringPoints"], ensure_ascii=False),
                        q["explanation"],
                        json.dumps(q["answer"], ensure_ascii=False),
                        now,
                        course_id,
                        bank_id,
                        q["externalNo"],
                    ),
                )
                continue
            q_id = f"q-se-{BANK_KEY}-{q['externalNo'].lower()}-{secrets.token_hex(2)}"
            cur.execute(
                """
                INSERT INTO questions (
                  id, course_id, bank_id, external_no, chapter, type, sub_type, difficulty,
                  default_score, stem, options_json, answer_json, accepted_aliases_json,
                  scoring_points_json, explanation, explanation_images_json, source_ref,
                  tags_json, content_hash, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    q_id,
                    course_id,
                    bank_id,
                    q["externalNo"],
                    q["chapter"],
                    q["type"],
                    q["subType"],
                    q["difficulty"],
                    q["defaultScore"],
                    q["stem"],
                    json.dumps(q["options"], ensure_ascii=False),
                    json.dumps(q["answer"], ensure_ascii=False),
                    json.dumps(q["acceptedAliases"], ensure_ascii=False),
                    json.dumps(q["scoringPoints"], ensure_ascii=False),
                    q["explanation"],
                    json.dumps(q["explanationImages"], ensure_ascii=False),
                    q["sourceRef"],
                    json.dumps(q["tags"], ensure_ascii=False),
                    q["contentHash"],
                    now,
                    now,
                ),
            )
            inserted += 1

        cur.execute(
            "INSERT OR REPLACE INTO app_settings (key, value_json, updated_at) VALUES (?, ?, ?)",
            ("se_seed_version", json.dumps(payload["version"]), now),
        )

    total_q = cur.execute("SELECT COUNT(*) FROM questions WHERE deleted_at IS NULL").fetchone()[0]
    td_q = cur.execute("SELECT COUNT(*) FROM questions WHERE type='term_definition' AND deleted_at IS NULL").fetchone()[0]
    conn.close()
    print(f"Synced DB {db_path}: +{inserted} inserted -> total={total_q}, term_definition={td_q}")


if __name__ == "__main__":
    payload = merge_into_seed()
    if "--sync-dbs" in sys.argv:
        sync_to_sqlite(ROOT / "data" / "quiz-studio.db", payload)
        appdata_db = Path.home() / "AppData" / "Roaming" / "exam-studio" / "data" / "quiz-studio.db"
        sync_to_sqlite(appdata_db, payload)
