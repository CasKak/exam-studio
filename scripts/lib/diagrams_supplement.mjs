import {
  COLORS,
  actor,
  arrow,
  box,
  circleProc,
  dataStore,
  diamond,
  ellipseNode,
  entityNode,
  labelPill,
  lineSeg,
  multiText,
  parallelogram,
  processNode,
  stateFinal,
  stateInit,
  svgDoc,
  terminator,
  umlClass,
} from './svg_primitives.mjs';

export function buildSupplementQuestionDiagrams() {
  const out = {};

  // D01 STEM 1 — ICU 患者监护系统待补全 0 层数据流图
  out['se_d01_stem_dfd0.svg'] = svgDoc(
    740,
    255,
    '题干附图（1） · 患者监护系统 0 层数据流图（补全空白处 ①②）',
    `
    ${entityNode(56, 26, 114, 46, '①（ ？）', { fill: COLORS.amberFill, stroke: COLORS.amberStroke, dash: '5,3', textColor: COLORS.amberText })}
    ${entityNode(56, 104, 114, 46, '时钟')}
    ${entityNode(56, 182, 114, 46, '护士')}

    ${circleProc(370, 127, 54, 'ICU 监护\n系统', { fill: COLORS.nodeFill })}

    ${entityNode(570, 104, 114, 46, '②（ ？）', { fill: COLORS.amberFill, stroke: COLORS.amberStroke, dash: '5,3', textColor: COLORS.amberText })}

    ${arrow('M 170 49 L 320 105')}
    ${labelPill(246, 62, '生理信号')}
    ${arrow('M 170 127 L 314 127')}
    ${labelPill(242, 114, '日期、时间')}
    ${arrow('M 170 205 L 320 149')}
    ${labelPill(258, 198, '要求报告')}

    ${arrow('M 424 127 L 568 127')}
    ${labelPill(496, 108, '警告信息')}
    ${labelPill(496, 144, '病情报告')}
    `,
    'dd01s0',
  );

  // D01 STEM 2 — ICU 患者监护系统待补全 1 层数据流图
  out['se_d01_stem_dfd1.svg'] = svgDoc(
    820,
    315,
    '题干附图（2） · 患者监护系统 1 层数据流图（补全空白处 ①～⑦）',
    `
    <!-- Top row -->
    ${entityNode(24, 34, 88, 44, '① ？', { fill: COLORS.amberFill, stroke: COLORS.amberStroke, dash: '5,3', textColor: COLORS.amberText })}
    ${processNode(184, 28, 112, 56, '1\n② ？', { fill: COLORS.amberFill, stroke: COLORS.amberStroke, dash: '5,3', textColor: COLORS.amberText })}
    ${processNode(364, 28, 112, 56, '2\n分析信号')}
    ${processNode(544, 28, 112, 56, '3 产生警告\n信息')}
    ${entityNode(720, 34, 76, 44, '护士')}

    <!-- D1 -->
    ${dataStore(342, 118, 152, 34, '患者安全范围', 'D1')}

    <!-- Bottom row -->
    ${entityNode(24, 186, 88, 44, '时钟')}
    ${processNode(184, 180, 112, 56, '4 定时取样\n生理信号')}
    ${processNode(364, 180, 112, 56, '5\n⑤ ？', { fill: COLORS.amberFill, stroke: COLORS.amberStroke, dash: '5,3', textColor: COLORS.amberText })}
    ${processNode(544, 180, 112, 56, '6 产生病情\n报告')}
    ${entityNode(720, 186, 76, 44, '护士')}

    <!-- D2 -->
    ${dataStore(420, 264, 148, 34, '⑦ ？', 'D2', { fill: COLORS.amberFill, stroke: COLORS.amberStroke, textColor: COLORS.amberText })}

    <!-- Top arrows -->
    ${arrow('M 112 56 L 182 56')}
    ${labelPill(147, 42, '生理信号', { size: 11 })}
    ${arrow('M 296 56 L 362 56')}
    ${labelPill(329, 42, '生理信号', { size: 11 })}
    ${arrow('M 476 56 L 542 56')}
    ${labelPill(509, 42, '危急病人信息', { size: 10.5 })}
    ${arrow('M 656 56 L 718 56')}
    ${labelPill(687, 42, '③ ？', { size: 11, fill: COLORS.amberText, weight: 700 })}

    <!-- 1 -> 4 -->
    ${arrow('M 240 84 L 240 178')}
    ${labelPill(206, 130, '④ ？', { size: 11, fill: COLORS.amberText, weight: 700 })}

    <!-- D1 -> 2 -->
    ${arrow('M 418 118 L 418 86')}

    <!-- Bottom arrows -->
    ${arrow('M 112 208 L 182 208')}
    ${labelPill(147, 194, '日期时间', { size: 11 })}
    ${arrow('M 296 208 L 362 208')}
    ${labelPill(329, 186, '定时的\n生理信号', { size: 10 })}
    ${arrow('M 720 208 L 658 208')}
    ${labelPill(689, 194, '要求报告', { size: 11 })}

    <!-- 5 -> D2 -> 6 -->
    ${arrow('M 444 236 L 444 262')}
    ${labelPill(408, 250, '日志数据', { size: 10.5 })}
    ${arrow('M 548 264 L 548 238')}
    ${labelPill(512, 250, '日志数据', { size: 10.5 })}

    <!-- 6 -> 护士 (⑥ ?) -->
    ${arrow('M 622 180 L 736 80')}
    ${labelPill(694, 136, '⑥ ？', { size: 11, fill: COLORS.amberText, weight: 700 })}
    `,
    'dd01s1',
  );

  // D01 ANS 1 — 补全后的 0 层数据流图
  out['se_d01_ans_dfd0.svg'] = svgDoc(
    740,
    255,
    '参考答案图示（1） · 补全后的 0 层数据流图（红字为补全内容）',
    `
    ${entityNode(56, 26, 114, 46, '病人', { fill: COLORS.redFill, stroke: COLORS.redStroke, textColor: COLORS.redText })}
    ${entityNode(56, 104, 114, 46, '时钟')}
    ${entityNode(56, 182, 114, 46, '护士')}

    ${circleProc(370, 127, 54, 'ICU 监护\n系统', { fill: COLORS.nodeFill })}

    ${entityNode(570, 104, 114, 46, '护士', { fill: COLORS.redFill, stroke: COLORS.redStroke, textColor: COLORS.redText })}

    ${arrow('M 170 49 L 320 105')}
    ${labelPill(246, 62, '生理信号')}
    ${arrow('M 170 127 L 314 127')}
    ${labelPill(242, 114, '日期、时间')}
    ${arrow('M 170 205 L 320 149')}
    ${labelPill(258, 198, '要求报告')}

    ${arrow('M 424 127 L 568 127')}
    ${labelPill(496, 108, '警告信息')}
    ${labelPill(496, 144, '病情报告')}
    `,
    'dd01a0',
  );

  // D01 ANS 2 — 补全后的 1 层 DFD + 红色虚线变换流界
  out['se_d01_ans_dfd1.svg'] = svgDoc(
    840,
    330,
    '参考答案图示（2） · 补全后的 1 层数据流图与变换流界（红字为补全项，红虚线为流界）',
    `
    <!-- Transform boundary dashed lines -->
    <path d="M 326 14 L 326 300" fill="none" stroke="${COLORS.redStroke}" stroke-width="2" stroke-dasharray="7,4"/>
    <path d="M 514 14 L 514 300" fill="none" stroke="${COLORS.redStroke}" stroke-width="2" stroke-dasharray="7,4"/>
    ${labelPill(180, 18, '← 输入流（传入）→', { size: 11.5, fill: COLORS.redText, weight: 700 })}
    ${labelPill(420, 18, '← 变换中心 →', { size: 11.5, fill: COLORS.redText, weight: 700 })}
    ${labelPill(675, 18, '← 输出流（传出）→', { size: 11.5, fill: COLORS.redText, weight: 700 })}

    <!-- Top row -->
    ${entityNode(24, 46, 84, 42, '病人', { fill: COLORS.redFill, stroke: COLORS.redStroke, textColor: COLORS.redText })}
    ${processNode(182, 42, 112, 50, '1 接收\n生理信号', { fill: COLORS.redFill, stroke: COLORS.redStroke, textColor: COLORS.redText })}
    ${processNode(364, 42, 112, 50, '2 分析信号')}
    ${processNode(554, 42, 112, 50, '3 产生警告\n信息')}
    ${entityNode(738, 46, 76, 42, '护士')}

    <!-- D1 -->
    ${dataStore(344, 126, 152, 34, '患者安全范围', 'D1')}

    <!-- Bottom row -->
    ${entityNode(24, 192, 84, 42, '时钟')}
    ${processNode(182, 188, 112, 50, '4 定时取样\n生理信号')}
    ${processNode(364, 188, 112, 50, '5 更新\n患者日志', { fill: COLORS.redFill, stroke: COLORS.redStroke, textColor: COLORS.redText })}
    ${processNode(554, 188, 112, 50, '6 产生病情\n报告')}
    ${entityNode(738, 192, 76, 42, '护士')}

    <!-- D2 -->
    ${dataStore(426, 272, 148, 34, '患者日志', 'D2', { fill: COLORS.redFill, stroke: COLORS.redStroke, textColor: COLORS.redText })}

    <!-- Arrows -->
    ${arrow('M 108 67 L 180 67')}
    ${labelPill(144, 54, '生理信号', { size: 10.5 })}
    ${arrow('M 294 67 L 362 67')}
    ${labelPill(328, 54, '生理信号', { size: 10.5 })}
    ${arrow('M 476 67 L 552 67')}
    ${labelPill(514, 54, '危急病人信息', { size: 10.5 })}
    ${arrow('M 666 67 L 736 67', { stroke: COLORS.redStroke, marker: 'url(#arr-red)' })}
    ${labelPill(701, 54, '警告信息', { size: 10.5, fill: COLORS.redText, weight: 700 })}

    ${arrow('M 238 92 L 238 186', { stroke: COLORS.redStroke, marker: 'url(#arr-red)' })}
    ${labelPill(200, 138, '生理信号', { size: 10.5, fill: COLORS.redText, weight: 700 })}
    ${arrow('M 420 126 L 420 94')}

    ${arrow('M 108 213 L 180 213')}
    ${labelPill(144, 200, '日期时间', { size: 10.5 })}
    ${arrow('M 294 213 L 362 213')}
    ${labelPill(328, 200, '定时的信号', { size: 10 })}
    ${arrow('M 738 213 L 668 213')}
    ${labelPill(703, 200, '要求报告', { size: 10.5 })}

    ${arrow('M 448 238 L 448 270')}
    ${labelPill(408, 256, '日志数据', { size: 10.5 })}
    ${arrow('M 562 272 L 562 240')}
    ${labelPill(526, 256, '日志数据', { size: 10.5 })}

    ${arrow('M 610 188 L 750 90', { stroke: COLORS.redStroke, marker: 'url(#arr-red)' })}
    ${labelPill(686, 142, '病情报告', { size: 10.5, fill: COLORS.redText, weight: 700 })}
    `,
    'dd01a1',
  );

  // D01 ANS 3 — 变换分析导出软件结构层次图
  out['se_d01_ans_struct.svg'] = svgDoc(
    780,
    255,
    '参考答案图示（3） · 变换分析导出的患者监护系统软件结构图',
    `
    ${box(306, 20, 168, 40, '患者监护系统', { fill: COLORS.nodeFill })}

    ${box(88, 96, 146, 38, '输入端模块', { fill: COLORS.tealFill, stroke: COLORS.tealStroke })}
    ${box(316, 96, 148, 38, '变换中心模块', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${box(544, 96, 146, 38, '输出端模块', { fill: COLORS.greenFill, stroke: COLORS.greenStroke })}

    ${box(34, 178, 114, 46, '接收生理信号', { fill: '#FFFFFF', size: 11.5 })}
    ${box(164, 178, 114, 46, '定时取样\n生理信号', { fill: '#FFFFFF', size: 11.5 })}
    ${box(294, 178, 92, 46, '分析信号', { fill: '#FFFFFF', size: 11.5 })}
    ${box(402, 178, 108, 46, '更新患者日志', { fill: '#FFFFFF', size: 11.5 })}
    ${box(526, 178, 108, 46, '产生警告信息', { fill: '#FFFFFF', size: 11.5 })}
    ${box(650, 178, 108, 46, '产生病情报告', { fill: '#FFFFFF', size: 11.5 })}

    <!-- Level 1->2 -->
    ${lineSeg(390, 60, 390, 78)}
    ${lineSeg(161, 78, 617, 78)}
    ${arrow('M 161 78 L 161 94')}
    ${arrow('M 390 78 L 390 94')}
    ${arrow('M 617 78 L 617 94')}

    <!-- Level 2->3 -->
    ${lineSeg(161, 134, 161, 156)}
    ${lineSeg(91, 156, 221, 156)}
    ${arrow('M 91 156 L 91 176')}
    ${arrow('M 221 156 L 221 176')}

    ${lineSeg(390, 134, 390, 156)}
    ${lineSeg(340, 156, 456, 156)}
    ${arrow('M 340 156 L 340 176')}
    ${arrow('M 456 156 L 456 176')}

    ${lineSeg(617, 134, 617, 156)}
    ${lineSeg(580, 156, 704, 156)}
    ${arrow('M 580 156 L 580 176')}
    ${arrow('M 704 156 L 704 176')}
    `,
    'dd01a2',
  );

  // D02 ANS — 医院病房监护系统第一层数据流图（模拟题 五.3）
  out['se_d02_ans.svg'] = svgDoc(
    780,
    340,
    '参考答案图示 · 医院病房监护系统第一层数据流图（DFD）',
    `
    ${entityNode(32, 62, 84, 42, '病员')}
    ${entityNode(32, 166, 84, 42, '护士')}
    ${entityNode(32, 260, 84, 42, '护士')}

    ${circleProc(330, 56, 36, '1\n局部监视')}
    ${circleProc(442, 158, 38, '3\n中央监视')}
    ${circleProc(320, 248, 36, '2\n生成报告')}
    ${circleProc(654, 248, 36, '4\n更新日志')}

    ${dataStore(572, 40, 166, 34, '病员极限', 'D1')}
    ${dataStore(420, 294, 164, 32, '病员日志', 'D2')}

    <!-- 病员 -> 局部监视 -> 中央监视 -->
    ${arrow('M 116 80 L 292 60')}
    ${labelPill(200, 58, '病症信号', { size: 11 })}
    ${arrow('M 358 80 L 414 132')}
    ${labelPill(362, 114, '病员数据', { size: 11 })}

    <!-- 病员极限 -> 中央监视 -->
    ${arrow('M 618 74 L 474 138')}
    ${labelPill(592, 112, '生理信号极限值', { size: 11 })}

    <!-- 中央监视 -> 护士 (报警) -->
    ${arrow('M 404 162 L 118 182')}
    ${labelPill(242, 160, '报警通知', { size: 11, fill: COLORS.redText, weight: 700 })}

    <!-- 中央监视 -> 生成报告 (紧急报告) -->
    ${arrow('M 414 184 L 348 224')}
    ${labelPill(406, 214, '紧急报告', { size: 10.5 })}

    <!-- 中央监视 -> 更新日志 (格式化病员数据) -->
    ${arrow('M 474 176 L 622 232')}
    ${labelPill(586, 190, '格式化病员数据', { size: 10.5 })}

    <!-- 护士(要求报告) -> 生成报告 -> 护士(病症报告) -->
    ${arrow('M 116 280 L 284 256')}
    ${labelPill(196, 282, '要求报告', { size: 11 })}
    ${arrow('M 288 232 L 118 194')}
    ${labelPill(204, 224, '病症报告', { size: 11 })}

    <!-- 更新日志 -> D2 -> 生成报告 -->
    ${arrow('M 628 274 L 586 306')}
    ${labelPill(632, 300, '日志数据', { size: 10.5 })}
    ${arrow('M 420 306 L 350 272')}
    ${labelPill(366, 302, '日志数据', { size: 10.5 })}
    `,
    'dd02',
  );

  // D03 ANS — 教材征订系统第一层数据流图（综合例题 一.2）
  out['se_d03_ans.svg'] = svgDoc(
    740,
    295,
    '参考答案图示 · 教材征订系统第一层数据流图（DFD）',
    `
    ${entityNode(38, 60, 102, 44, '学生')}
    ${entityNode(598, 60, 102, 44, '书店')}

    ${circleProc(368, 82, 42, 'P1\n教材科')}
    ${dataStore(292, 154, 152, 32, '教材库存', 'F1')}
    ${circleProc(368, 244, 38, 'P2\n会计科', { fill: COLORS.tealFill, stroke: COLORS.tealStroke })}

    <!-- 学生 <-> 教材科 -->
    ${arrow('M 140 72 L 324 72')}
    ${labelPill(232, 58, '订书单')}
    ${arrow('M 326 94 L 142 94')}
    ${labelPill(232, 108, '发书（教材）')}

    <!-- 教材科 <-> 书店 -->
    ${arrow('M 410 72 L 596 72')}
    ${labelPill(502, 58, '购书订单')}
    ${arrow('M 598 94 L 412 94')}
    ${labelPill(502, 108, '发书（教材）')}

    <!-- 教材科 <-> F1 教材库存 -->
    ${arrow('M 354 124 L 354 152')}
    ${arrow('M 382 154 L 382 126')}
    ${labelPill(446, 138, '查/更新库存', { size: 10.5, fill: COLORS.muted })}

    <!-- 教材科 -> 会计科 -->
    ${arrow('M 330 104 L 222 174 L 330 232')}
    ${labelPill(208, 174, '收款通知 /\n付款申请', { size: 10.5 })}

    <!-- 学生 <-> 会计科 & 会计科 <-> 书店 -->
    ${arrow('M 89 104 Q 108 244 328 244')}
    ${labelPill(154, 232, '购书款 / 收据', { size: 11 })}
    ${arrow('M 406 244 Q 626 244 649 106')}
    ${labelPill(580, 232, '应付款通知 / 购书款', { size: 11 })}
    `,
    'dd03',
  );

  // D04 ANS — IF p THEN WHILE q DO f ELSE BLOCK g n 三合一图（流程图 + N-S + PAD）
  out['se_d04_flow_ns_pad.svg'] = svgDoc(
    840,
    315,
    '参考答案图示 · 程序流程图（左）、N-S 盒图（中）与 PAD 图（右）',
    `
    <!-- Left: Flowchart -->
    ${multiText(142, 22, '① 程序流程图', { size: 12.5, weight: 700, fill: COLORS.tealText })}
    ${terminator(134, 48, 72, 24, 'START', { size: 11 })}
    ${diamond(134, 96, 36, 18, 'p', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${diamond(76, 152, 34, 18, 'q', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${box(50, 198, 52, 26, 'f', { fill: COLORS.nodeFill })}
    ${box(196, 126, 52, 26, 'g', { fill: COLORS.nodeFill })}
    ${box(196, 176, 52, 26, 'n', { fill: COLORS.nodeFill })}
    ${terminator(134, 272, 72, 24, 'STOP', { size: 11 })}

    ${arrow('M 134 60 L 134 77')}
    ${arrow('M 98 96 L 76 96 L 76 133')}
    ${labelPill(80, 86, 'T', { size: 10.5, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 170 96 L 222 96 L 222 124')}
    ${labelPill(196, 86, 'F', { size: 10.5, fill: COLORS.redText, weight: 700 })}

    ${arrow('M 76 170 L 76 196')}
    ${labelPill(88, 182, 'T', { size: 10.5, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 50 211 L 26 211 L 26 122 L 74 122')}
    ${arrow('M 110 152 L 134 152 L 134 258')}
    ${labelPill(124, 142, 'F', { size: 10.5, fill: COLORS.redText, weight: 700 })}

    ${arrow('M 222 152 L 222 174')}
    ${arrow('M 222 202 L 222 246 L 136 246')}

    ${lineSeg(282, 16, 282, 294, { stroke: COLORS.frameStroke, dash: '5,4' })}

    <!-- Middle: N-S Box Diagram -->
    ${multiText(426, 22, '② N-S 盒图（无控制流箭头）', { size: 12.5, weight: 700, fill: COLORS.tealText })}
    <g transform="translate(308, 62)">
      <rect x="0" y="0" width="236" height="192" fill="#FFFFFF" stroke="${COLORS.line}" stroke-width="1.6"/>
      <!-- IF p triangle header -->
      <line x1="0" y1="54" x2="236" y2="54" stroke="${COLORS.line}" stroke-width="1.4"/>
      <line x1="0" y1="0" x2="118" y2="54" stroke="${COLORS.line}" stroke-width="1.3"/>
      <line x1="236" y1="0" x2="118" y2="54" stroke="${COLORS.line}" stroke-width="1.3"/>
      ${multiText(118, 20, 'p', { size: 13, weight: 700 })}
      ${multiText(24, 40, 'T', { size: 12, weight: 700, fill: COLORS.tealText })}
      ${multiText(212, 40, 'F', { size: 12, weight: 700, fill: COLORS.redText })}
      <!-- Middle vertical split -->
      <line x1="118" y1="54" x2="118" y2="192" stroke="${COLORS.line}" stroke-width="1.4"/>
      <!-- Left: WHILE q DO f (L-shaped loop box) -->
      <rect x="0" y="54" width="118" height="138" fill="${COLORS.amberFill}" stroke="none" opacity="0.45"/>
      ${multiText(59, 74, 'WHILE q', { size: 12, weight: 700 })}
      <rect x="26" y="92" width="92" height="100" fill="${COLORS.nodeFill}" stroke="${COLORS.line}" stroke-width="1.3"/>
      ${multiText(72, 142, 'f', { size: 14, weight: 700 })}
      <!-- Right: g then n -->
      <line x1="118" y1="123" x2="236" y2="123" stroke="${COLORS.line}" stroke-width="1.3"/>
      ${multiText(177, 88, 'g', { size: 14, weight: 700 })}
      ${multiText(177, 158, 'n', { size: 14, weight: 700 })}
    </g>

    ${lineSeg(572, 16, 572, 294, { stroke: COLORS.frameStroke, dash: '5,4' })}

    <!-- Right: PAD Diagram -->
    ${multiText(704, 22, '③ PAD 图（二维树状）', { size: 12.5, weight: 700, fill: COLORS.tealText })}
    <g transform="translate(592, 58)">
      <!-- Main vertical trunk -->
      ${lineSeg(12, 10, 12, 224, { sw: 1.8 })}
      <!-- IF p notched box -->
      <polygon points="12,56 76,56 62,86 76,116 12,116" fill="${COLORS.amberFill}" stroke="${COLORS.line}" stroke-width="1.5"/>
      ${multiText(38, 86, 'p', { size: 13, weight: 700 })}
      <!-- T branch to WHILE q -->
      ${lineSeg(76, 56, 106, 56)}
      ${multiText(90, 44, 'T', { size: 11, weight: 700, fill: COLORS.tealText })}
      <!-- WHILE q double-right-line box -->
      <rect x="106" y="38" width="66" height="36" fill="${COLORS.nodeFill}" stroke="${COLORS.line}" stroke-width="1.5"/>
      <line x1="164" y1="38" x2="164" y2="74" stroke="${COLORS.line}" stroke-width="1.3"/>
      ${multiText(135, 56, 'while q', { size: 11.5, weight: 700 })}
      <!-- while body f -->
      ${lineSeg(172, 56, 192, 56)}
      ${lineSeg(192, 26, 192, 86, { sw: 1.6 })}
      ${box(192, 40, 38, 32, 'f', { fill: '#FFFFFF' })}

      <!-- F branch to g then n -->
      ${lineSeg(76, 116, 110, 116)}
      ${multiText(90, 130, 'F', { size: 11, weight: 700, fill: COLORS.redText })}
      ${lineSeg(110, 106, 110, 214, { sw: 1.6 })}
      ${box(110, 114, 58, 34, 'g', { fill: '#FFFFFF' })}
      ${box(110, 168, 58, 34, 'n', { fill: '#FFFFFF' })}
    </g>
    `,
    'dd04',
  );

  // D05 STEM — 经典白盒测试程序流程图（带结点 1-7 与路径段 s,a,b,c,d,e）
  out['se_d05_stem.svg'] = svgDoc(
    740,
    330,
    '题干附图 · 白盒逻辑覆盖程序流程图（含结点编号 1～7 与路径段标号 s, a, b, c, d, e）',
    `
    ${terminator(280, 26, 94, 28, '入口 (1)')}
    ${diamond(280, 104, 104, 28, 'A > 1 AND B = 0\n(结点 2 / a)', { fill: COLORS.amberFill, stroke: COLORS.amberStroke, size: 11.5 })}
    ${box(476, 86, 112, 36, 'X = X / A\n(结点 4)', { fill: COLORS.nodeFill })}

    ${diamond(280, 208, 104, 28, 'A = 2 OR X > 1\n(结点 5 / b)', { fill: COLORS.amberFill, stroke: COLORS.amberStroke, size: 11.5 })}
    ${box(476, 190, 112, 36, 'X = X + 1\n(结点 6)', { fill: COLORS.nodeFill })}

    ${terminator(280, 296, 94, 28, '返回 (7)')}

    <!-- Arrows & path edge labels -->
    ${arrow('M 280 40 L 280 75')}
    ${labelPill(296, 56, 's', { size: 12, weight: 700, fill: COLORS.tealText })}

    <!-- 2 -> 4 (T, c) -> 5 -->
    ${arrow('M 384 104 L 474 104')}
    ${labelPill(428, 90, 'T (c)', { size: 11.5, weight: 700, fill: COLORS.tealText })}
    ${arrow('M 532 122 L 532 154 L 281 154')}

    <!-- 2 -> 5 (F, b) -->
    ${arrow('M 280 132 L 280 179')}
    ${labelPill(260, 152, 'F', { size: 11.5, weight: 700, fill: COLORS.redText })}

    <!-- 5 -> 6 (T, e) -> 7 -->
    ${arrow('M 384 208 L 474 208')}
    ${labelPill(428, 194, 'T (e)', { size: 11.5, weight: 700, fill: COLORS.tealText })}
    ${arrow('M 532 226 L 532 260 L 281 260')}

    <!-- 5 -> 7 (F, d) -->
    ${arrow('M 280 236 L 280 281')}
    ${labelPill(258, 256, 'F (d)', { size: 11.5, weight: 700, fill: COLORS.redText })}

    <!-- Side path legend -->
    ${box(26, 78, 134, 152, '', { fill: '#FFFFFF', stroke: COLORS.frameStroke, rx: 8 })}
    ${multiText(38, 102, '4 条可执行路径：', { size: 11.5, weight: 700, fill: COLORS.line, anchor: 'start' })}
    ${multiText(38, 158, '• sacbed (T, T)\n• sacbd  (T, F)\n• sabed  (F, T)\n• sabd   (F, F)', { size: 11.5, fill: COLORS.muted, anchor: 'start', lineH: 22 })}
    `,
    'dd05s',
  );

  // D06 ANS — PROCEDURE EX(A, B) 程序流程图
  out['se_d06_ans.svg'] = svgDoc(
    740,
    315,
    '参考答案图示 · PROCEDURE EX(A, B) 程序流程图（按题干伪码 X := A×B 与 X := A−3）',
    `
    ${terminator(250, 26, 86, 26, '开始')}
    ${diamond(250, 94, 96, 24, '(A = 3) OR (B > 1)', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${box(432, 78, 104, 32, 'X := A × B', { fill: COLORS.nodeFill })}

    ${diamond(250, 192, 98, 24, '(A > 2) AND (B = 0)', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${box(432, 176, 104, 32, 'X := A − 3', { fill: COLORS.nodeFill })}

    ${terminator(250, 280, 86, 26, '结束')}

    ${arrow('M 250 39 L 250 69')}
    ${arrow('M 346 94 L 430 94')}
    ${labelPill(388, 82, 'T', { size: 11.5, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 484 110 L 484 142 L 252 142 L 252 166')}
    ${arrow('M 250 118 L 250 166')}
    ${labelPill(234, 140, 'F', { size: 11.5, fill: COLORS.redText, weight: 700 })}

    ${arrow('M 348 192 L 430 192')}
    ${labelPill(388, 180, 'T', { size: 11.5, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 484 208 L 484 244 L 252 244 L 252 266')}
    ${arrow('M 250 216 L 250 266')}
    ${labelPill(234, 240, 'F', { size: 11.5, fill: COLORS.redText, weight: 700 })}

    ${box(564, 56, 152, 198, '', { fill: '#FFFFFF', stroke: COLORS.frameStroke, rx: 8 })}
    ${multiText(576, 78, '4 条路径对照：', { size: 11.5, weight: 700, fill: COLORS.tealText, anchor: 'start' })}
    ${multiText(576, 154, '• P1(T,T): A=3, B=0\n• P2(T,F): A=3, B=1\n• P3(F,T): A=4, B=0\n• P4(F,F): A=2, B=1\n\n语句覆盖: P1 即可\n判定/边覆盖: P1+P4', { size: 11, fill: COLORS.text, anchor: 'start', lineH: 19 })}
    `,
    'dd06',
  );

  // D07 ANS — 工资计算子系统数据流图（综合例题 一.6）
  out['se_d07_ans.svg'] = svgDoc(
    790,
    275,
    '参考答案图示 · 工资计算子系统数据流图（DFD）',
    `
    ${entityNode(24, 52, 108, 44, '水电费、缺勤\n与基本工资', { size: 11 })}
    ${entityNode(24, 174, 108, 44, '职工出勤情况', { size: 11 })}

    ${circleProc(224, 74, 34, '1\n计算扣除')}
    ${circleProc(224, 196, 34, '2\n计算奖金')}
    ${circleProc(392, 136, 38, '3\n计算工资\n总额')}
    ${circleProc(572, 74, 34, '4\n计算税金')}
    ${circleProc(572, 196, 36, '5\n生成工资表')}

    ${entityNode(676, 174, 90, 44, '职工 / 财务', { size: 11.5 })}

    ${arrow('M 132 74 L 188 74')}
    ${arrow('M 132 196 L 188 196')}
    ${arrow('M 256 88 L 356 122')}
    ${labelPill(306, 90, '扣除额', { size: 11 })}
    ${arrow('M 256 182 L 356 150')}
    ${labelPill(306, 182, '奖金', { size: 11 })}

    ${arrow('M 426 120 L 538 82')}
    ${labelPill(480, 86, '工资总额', { size: 11 })}
    ${arrow('M 426 152 L 536 188')}
    ${labelPill(472, 186, '职工工资信息', { size: 10.5 })}
    ${arrow('M 572 108 L 572 158')}
    ${labelPill(602, 134, '税金', { size: 11 })}
    ${arrow('M 608 196 L 674 196')}
    ${labelPill(641, 180, '工资表', { size: 11, weight: 700, fill: COLORS.tealText })}
    `,
    'dd07',
  );

  // D08 ANS — 储蓄所存款业务数据流图（综合例题 一.7）
  out['se_d08_ans.svg'] = svgDoc(
    780,
    265,
    '参考答案图示 · 储蓄所存款业务数据流图（DFD）',
    `
    ${entityNode(32, 92, 82, 46, '储户')}
    ${circleProc(270, 115, 36, '1\n查对')}
    ${circleProc(508, 115, 36, '2\n存款处理')}
    ${dataStore(312, 206, 152, 34, '储户账', 'D1')}
    ${entityNode(652, 92, 94, 46, '现金库')}

    <!-- 储户 -> 查对 -->
    ${arrow('M 114 106 L 232 106')}
    ${labelPill(173, 90, '存款单、存折、存款', { size: 10.5 })}

    <!-- 查对 -> 储户 (不合格) -->
    ${arrow('M 234 128 L 116 128', { stroke: COLORS.redStroke, marker: 'url(#arr-red)' })}
    ${labelPill(175, 146, '不合格的存款单', { size: 10.5, fill: COLORS.redText })}

    <!-- 查对 -> 存款处理 (合格) -->
    ${arrow('M 306 115 L 470 115')}
    ${labelPill(388, 98, '合格存款单、存折、存款', { size: 10.5 })}

    <!-- 查对 <- 储户账 (查对) & 存款处理 -> 储户账 (修改) -->
    ${arrow('M 342 206 L 288 148')}
    ${labelPill(274, 184, '查询储户账', { size: 10.5 })}
    ${arrow('M 488 146 L 424 204')}
    ${labelPill(492, 184, '修改储户账', { size: 10.5 })}

    <!-- 存款处理 -> 储户 (交还存折) -->
    ${arrow('M 508 79 L 508 32 L 73 32 L 73 90', { stroke: COLORS.tealStroke, marker: 'url(#arr-teal)' })}
    ${labelPill(292, 22, '更新后的存折（交还储户）', { size: 11, fill: COLORS.tealText, weight: 600 })}

    <!-- 存款处理 -> 现金库 -->
    ${arrow('M 544 115 L 650 115')}
    ${labelPill(597, 98, '存款（现金）', { size: 11 })}
    `,
    'dd08',
  );

  // D09 ANS — 教师申报科研成果过程数据流图（综合例题 一.8）
  out['se_d09_ans.svg'] = svgDoc(
    780,
    275,
    '参考答案图示 · 教师申报科研成果过程数据流图（DFD）',
    `
    ${entityNode(30, 114, 84, 46, '教师')}
    ${circleProc(254, 137, 36, '1\n审核')}
    ${circleProc(514, 137, 36, '2\n分类')}
    ${dataStore(300, 28, 166, 34, '科研管理条例', 'D1')}
    ${dataStore(432, 220, 148, 34, '科研档案', 'D2')}
    ${entityNode(654, 114, 92, 46, '科研处')}

    ${arrow('M 114 137 L 216 137')}
    ${labelPill(165, 118, '申报表、\n科研材料', { size: 10.5 })}

    ${arrow('M 290 137 L 476 137')}
    ${labelPill(383, 120, '审核后的申报表与材料', { size: 10.5 })}

    ${arrow('M 340 62 L 266 102')}
    ${arrow('M 426 62 L 500 102')}
    ${labelPill(383, 76, '审核与分类依据', { size: 10.5, fill: COLORS.muted })}

    <!-- 分类 <-> D2 科研档案 -->
    ${arrow('M 498 171 L 498 218')}
    ${labelPill(458, 196, '存储成果', { size: 10.5 })}
    ${arrow('M 530 220 L 530 173')}
    ${labelPill(572, 196, '参考档案', { size: 10.5 })}

    <!-- 分类 -> 科研处 -->
    ${arrow('M 550 137 L 652 137')}
    ${labelPill(601, 118, '科研成果\n（备案）', { size: 10.5, fill: COLORS.tealText, weight: 600 })}
    `,
    'dd09',
  );

  // D10 ANS — 报社报刊征订管理系统对象模型（UML 类图）
  out['se_d10_ans.svg'] = svgDoc(
    780,
    315,
    '参考答案图示 · 报社报刊征订管理系统对象模型（UML 类图）',
    `
    ${umlClass(36, 26, 152, '报社', ['- 社名, 地址'], ['+ 分类统计订阅信息()']).svg}
    ${umlClass(314, 26, 156, '刊物', ['- 刊物代码, 名称', '- 定价'], ['+ 发行()']).svg}
    ${umlClass(36, 186, 152, '发行站', ['- 站号, 名称'], ['+ 收集登记订单()', '+ 打印收款凭证()']).svg}
    ${umlClass(314, 172, 166, '订单', ['- 代码, 名称, 订期', '- 单价, 份数'], ['+ 计算金额()']).svg}
    ${umlClass(584, 186, 156, '订户', ['- 编号, 姓名', '- 联系方式'], ['+ 填写订单()']).svg}

    <!-- 报社 -> 刊物 (发行 1 : 1..*) -->
    ${lineSeg(188, 68, 314, 68)}
    ${labelPill(251, 54, '发行', { size: 11 })}
    ${labelPill(204, 80, '1', { size: 10.5 })}
    ${labelPill(294, 80, '1..*', { size: 10.5 })}

    <!-- 报社 ◇- 发行站 (聚合 1 : 1..*) -->
    ${arrow('M 112 106 L 112 186', { marker: '', markerStart: 'url(#dia-open)' })}
    ${labelPill(140, 146, '下属 1..*', { size: 10.5 })}

    <!-- 发行站 - 订单 (收集 1 : 1..*) -->
    ${lineSeg(188, 232, 314, 232)}
    ${labelPill(251, 218, '收集登记', { size: 11 })}
    ${labelPill(204, 246, '1', { size: 10.5 })}
    ${labelPill(294, 246, '1..*', { size: 10.5 })}

    <!-- 刊物 - 订单 (征订 1 : 0..*) -->
    ${lineSeg(392, 122, 392, 172)}
    ${labelPill(424, 146, '征订 1:0..*', { size: 10.5 })}

    <!-- 订户 - 订单 (填写 1 : 1..*) -->
    ${lineSeg(480, 232, 584, 232)}
    ${labelPill(532, 218, '填写', { size: 11 })}
    ${labelPill(498, 246, '1..*', { size: 10.5 })}
    ${labelPill(568, 246, '1', { size: 10.5 })}
    `,
    'dd10',
  );

  // D11 ANS — 医院病房监护系统 UML 用例图（综合例题 二.2）
  out['se_d11_ans.svg'] = svgDoc(
    780,
    330,
    '参考答案图示 · 医院病房监护系统 UML 用例图',
    `
    ${box(176, 22, 428, 286, '', { fill: '#FFFFFF', stroke: COLORS.line, rx: 8 })}
    ${multiText(390, 42, '医院病房监护系统', { size: 13, weight: 700, fill: COLORS.line })}

    <!-- Left Actors -->
    ${actor(84, 96, '值班护士')}
    ${actor(84, 238, '值班医生')}
    <!-- Right Actors -->
    ${actor(696, 96, '病人 /\n病症监视器', { size: 11 })}
    ${actor(696, 238, '标准病症\n信号库', { size: 11 })}

    <!-- Use cases -->
    ${ellipseNode(282, 92, 66, 24, '中央监护', { fill: COLORS.nodeFill })}
    ${ellipseNode(494, 92, 68, 24, '病症信号监护', { fill: COLORS.nodeFill })}
    ${ellipseNode(282, 182, 66, 24, '打印病情报告', { fill: COLORS.nodeFill })}
    ${ellipseNode(494, 182, 68, 24, '异常报警处理', { fill: COLORS.redFill, stroke: COLORS.redStroke, textColor: COLORS.redText })}
    ${ellipseNode(282, 266, 66, 24, '病历管理更新', { fill: COLORS.nodeFill })}
    ${ellipseNode(494, 266, 68, 24, '提供安全标准', { fill: COLORS.tealFill, stroke: COLORS.tealStroke })}

    <!-- Actor links -->
    ${lineSeg(102, 94, 216, 92)}
    ${lineSeg(102, 106, 224, 174)}
    ${lineSeg(102, 236, 222, 192)}
    ${lineSeg(102, 246, 216, 266)}
    ${lineSeg(678, 94, 562, 92)}
    ${lineSeg(678, 240, 562, 266)}

    <!-- <<include>> / <<extend>> relations -->
    ${arrow('M 348 92 L 424 92', { dash: '5,3', marker: 'url(#open)' })}
    ${labelPill(386, 76, '«include»', { size: 10.5, fill: COLORS.tealText })}

    ${arrow('M 494 158 L 494 118', { dash: '5,3', marker: 'url(#open)' })}
    ${labelPill(538, 138, '«extend»', { size: 10.5, fill: COLORS.redText })}

    ${arrow('M 282 206 L 282 240', { dash: '5,3', marker: 'url(#open)' })}
    ${labelPill(242, 224, '«include»', { size: 10.5, fill: COLORS.tealText })}

    ${arrow('M 494 206 L 494 240', { dash: '5,3', marker: 'url(#open)' })}
    ${labelPill(538, 224, '«include»', { size: 10.5, fill: COLORS.tealText })}

    ${arrow('M 426 182 L 350 182', { dash: '5,3', marker: 'url(#open)' })}
    ${labelPill(388, 168, '«include»', { size: 10.5, fill: COLORS.tealText })}
    `,
    'dd11',
  );

  // D12 STEM — 零售商场系统 UML 用例图（识别行为者 Actor）
  out['se_d12_stem.svg'] = svgDoc(
    740,
    295,
    '题干附图 · 请识别下列 UML 用例图中的所有行为者（参与者 / Actor）',
    `
    ${box(208, 22, 324, 250, '', { fill: '#FFFFFF', stroke: COLORS.line, rx: 6 })}
    ${multiText(370, 40, '商场 POS 销售系统', { size: 12, weight: 700, fill: COLORS.muted })}

    <!-- 4 Actors -->
    ${actor(96, 76, 'Bank network', { size: 12 })}
    ${actor(96, 206, 'Manager', { size: 12 })}
    ${actor(644, 76, 'Clerk', { size: 12 })}
    ${actor(644, 206, 'Customer', { size: 12 })}

    <!-- 5 Use cases -->
    ${ellipseNode(296, 86, 62, 24, 'Authorize\npurchase', { fill: COLORS.nodeFill, size: 11.5 })}
    ${ellipseNode(444, 72, 66, 22, 'Log onto\nregister', { fill: COLORS.nodeFill, size: 11.5 })}
    ${ellipseNode(444, 146, 66, 22, 'Sell goods', { fill: COLORS.nodeFill, size: 11.5 })}
    ${ellipseNode(296, 222, 62, 22, 'Open store', { fill: COLORS.nodeFill, size: 11.5 })}
    ${ellipseNode(444, 222, 66, 22, 'Restock\ninventory', { fill: COLORS.nodeFill, size: 11.5 })}

    <!-- Links -->
    ${lineSeg(116, 76, 234, 84)}
    ${lineSeg(116, 212, 234, 222)}
    ${lineSeg(624, 74, 510, 72)}
    ${lineSeg(624, 84, 506, 140)}
    ${lineSeg(624, 92, 506, 216)}
    ${lineSeg(624, 200, 506, 154)}
    `,
    'dd12s',
  );

  // D13 ANS — 银行储蓄系统 UML 用例图（综合例题 二.4）
  out['se_d13_ans.svg'] = svgDoc(
    780,
    350,
    '参考答案图示 · 银行储蓄系统 UML 用例图（含 «include» 与 «extend» 关系）',
    `
    ${box(176, 20, 428, 310, '', { fill: '#FFFFFF', stroke: COLORS.line, rx: 8 })}
    ${multiText(390, 38, '银行储蓄系统', { size: 13, weight: 700, fill: COLORS.line })}

    ${actor(84, 166, '业务员')}
    ${actor(696, 178, '储户')}

    <!-- Primary use cases -->
    ${ellipseNode(262, 100, 52, 24, '存款', { fill: COLORS.nodeFill, weight: 700 })}
    ${ellipseNode(262, 236, 52, 24, '取款', { fill: COLORS.nodeFill, weight: 700 })}

    <!-- Sub use cases -->
    ${ellipseNode(494, 68, 72, 19, '输入存款信息', { fill: COLORS.tealFill, stroke: COLORS.tealStroke, size: 11.5 })}
    ${ellipseNode(494, 116, 72, 19, '打印存款单', { fill: COLORS.tealFill, stroke: COLORS.tealStroke, size: 11.5 })}

    ${ellipseNode(494, 168, 72, 19, '输入取款信息', { fill: COLORS.tealFill, stroke: COLORS.tealStroke, size: 11.5 })}
    ${ellipseNode(494, 212, 72, 19, '核对密码(可选)', { fill: COLORS.amberFill, stroke: COLORS.amberStroke, size: 11 })}
    ${ellipseNode(494, 256, 72, 19, '计算利息与打印清单', { fill: COLORS.tealFill, stroke: COLORS.tealStroke, size: 11 })}
    ${ellipseNode(494, 302, 72, 19, '检查余额/提醒注销', { fill: COLORS.amberFill, stroke: COLORS.amberStroke, size: 11 })}

    <!-- Actor associations -->
    ${lineSeg(102, 156, 210, 102)}
    ${lineSeg(102, 176, 210, 234)}
    ${lineSeg(678, 174, 566, 116)}
    ${lineSeg(678, 186, 566, 256)}
    ${lineSeg(678, 194, 566, 302)}

    <!-- <<include>> (base -> included) -->
    ${arrow('M 314 92 L 420 72', { dash: '5,3', marker: 'url(#open-teal)', stroke: COLORS.tealStroke })}
    ${arrow('M 314 106 L 420 116', { dash: '5,3', marker: 'url(#open-teal)', stroke: COLORS.tealStroke })}
    ${labelPill(368, 76, '«include»', { size: 10, fill: COLORS.tealText })}

    ${arrow('M 312 224 L 420 172', { dash: '5,3', marker: 'url(#open-teal)', stroke: COLORS.tealStroke })}
    ${arrow('M 314 242 L 420 256', { dash: '5,3', marker: 'url(#open-teal)', stroke: COLORS.tealStroke })}
    ${labelPill(366, 186, '«include»', { size: 10, fill: COLORS.tealText })}
    ${labelPill(366, 256, '«include»', { size: 10, fill: COLORS.tealText })}

    <!-- <<extend>> (extension -> base) -->
    ${arrow('M 422 214 L 316 232', { dash: '5,3', marker: 'url(#open)', stroke: COLORS.amberStroke })}
    ${labelPill(368, 224, '«extend»', { size: 10, fill: COLORS.amberText })}
    ${arrow('M 422 298 L 306 250', { dash: '5,3', marker: 'url(#open)', stroke: COLORS.amberStroke })}
    ${labelPill(358, 286, '«extend»', { size: 10, fill: COLORS.amberText })}
    `,
    'dd13',
  );

  // D14 ANS — 学生选课系统 UML 顺序图（综合例题 二.5 动态模型）
  out['se_d14_ans.svg'] = svgDoc(
    780,
    330,
    '参考答案图示 · 学生成功注册后选课 UML 顺序图（动态模型）',
    `
    ${box(50, 22, 108, 36, ':注册学生', { fill: COLORS.nodeFill, rx: 4 })}
    ${box(242, 22, 114, 36, ':选课系统', { fill: COLORS.nodeFill, rx: 4 })}
    ${box(436, 22, 108, 36, ':课程/班次', { fill: COLORS.nodeFill, rx: 4 })}
    ${box(626, 22, 108, 36, ':教师', { fill: COLORS.nodeFill, rx: 4 })}

    ${lineSeg(104, 58, 104, 304, { dash: '5,4', stroke: COLORS.muted })}
    ${lineSeg(299, 58, 299, 304, { dash: '5,4', stroke: COLORS.muted })}
    ${lineSeg(490, 58, 490, 304, { dash: '5,4', stroke: COLORS.muted })}
    ${lineSeg(680, 58, 680, 304, { dash: '5,4', stroke: COLORS.muted })}

    <!-- Activation bars -->
    <rect x="294" y="84" width="10" height="196" fill="${COLORS.tealFill}" stroke="${COLORS.tealStroke}" stroke-width="1.2"/>
    <rect x="485" y="118" width="10" height="126" fill="${COLORS.tealFill}" stroke="${COLORS.tealStroke}" stroke-width="1.2"/>
    <rect x="675" y="150" width="10" height="54" fill="${COLORS.tealFill}" stroke="${COLORS.tealStroke}" stroke-width="1.2"/>

    <!-- Messages -->
    ${arrow('M 104 92 L 292 92')}
    ${labelPill(198, 79, '1. 提交选课请求（选课名）', { size: 11.5 })}

    ${arrow('M 304 126 L 483 126')}
    ${labelPill(392, 112, '2. 查询可选班次(时间/地点/余量)', { size: 10.5 })}

    ${arrow('M 495 158 L 673 158')}
    ${labelPill(584, 145, '3. 核查教师开课安排', { size: 11 })}

    ${arrow('M 675 196 L 497 196', { dash: '5,3', stroke: COLORS.tealStroke, marker: 'url(#arr-teal)' })}
    ${labelPill(586, 184, '4. 返回教师开课时间/状态', { size: 11, fill: COLORS.tealText })}

    ${arrow('M 485 234 L 306 234', { dash: '5,3', stroke: COLORS.tealStroke, marker: 'url(#arr-teal)' })}
    ${labelPill(395, 222, '5. 返回容量校验与选课是否可行', { size: 11, fill: COLORS.tealText })}

    ${arrow('M 294 272 L 106 272', { dash: '5,3', stroke: COLORS.tealStroke, marker: 'url(#arr-teal)' })}
    ${labelPill(200, 260, '6. 返回选课成功/满员结果', { size: 11.5, fill: COLORS.tealText, weight: 700 })}
    `,
    'dd14',
  );

  // D15 ANS 1 — 银行储蓄系统软件结构图（作业 Ch5 Q3(1)）
  out['se_d15_bank.svg'] = svgDoc(
    780,
    255,
    '参考答案图示（1） · 银行储蓄系统软件结构图（面向数据流设计）',
    `
    ${box(316, 20, 148, 38, '银行储蓄系统', { fill: COLORS.nodeFill })}

    ${box(88, 94, 136, 36, '接收信息', { fill: COLORS.tealFill, stroke: COLORS.tealStroke })}
    ${box(322, 94, 136, 36, '处理信息', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${box(560, 94, 136, 36, '打印处理', { fill: COLORS.greenFill, stroke: COLORS.greenStroke })}

    ${box(34, 178, 98, 44, '录入存款单', { fill: '#FFFFFF', size: 11.5 })}
    ${box(148, 178, 98, 44, '录入取款单', { fill: '#FFFFFF', size: 11.5 })}

    ${box(262, 178, 86, 44, '记录存款\n信息', { fill: '#FFFFFF', size: 11 })}
    ${box(360, 178, 86, 44, '记录取款\n信息', { fill: '#FFFFFF', size: 11 })}
    ${box(458, 178, 76, 44, '计算利息', { fill: '#FFFFFF', size: 11 })}

    ${box(550, 178, 94, 44, '打印存款单', { fill: '#FFFFFF', size: 11.5 })}
    ${box(660, 178, 94, 44, '打印利息\n清单', { fill: '#FFFFFF', size: 11.5 })}

    ${lineSeg(390, 58, 390, 76)}
    ${lineSeg(156, 76, 628, 76)}
    ${arrow('M 156 76 L 156 92')}
    ${arrow('M 390 76 L 390 92')}
    ${arrow('M 628 76 L 628 92')}

    ${lineSeg(156, 130, 156, 154)}
    ${lineSeg(83, 154, 197, 154)}
    ${arrow('M 83 154 L 83 176')}
    ${arrow('M 197 154 L 197 176')}

    ${lineSeg(390, 130, 390, 154)}
    ${lineSeg(305, 154, 496, 154)}
    ${arrow('M 305 154 L 305 176')}
    ${arrow('M 403 154 L 403 176')}
    ${arrow('M 496 154 L 496 176')}

    ${lineSeg(628, 130, 628, 154)}
    ${lineSeg(597, 154, 707, 154)}
    ${arrow('M 597 154 L 597 176')}
    ${arrow('M 707 154 L 707 176')}
    `,
    'dd15a',
  );

  // D15 ANS 2 — 机票预订系统软件结构图（作业 Ch5 Q3(2)）
  out['se_d15_flight.svg'] = svgDoc(
    780,
    255,
    '参考答案图示（2） · 机票预订系统软件结构图（面向数据流设计）',
    `
    ${box(316, 20, 148, 38, '机票预订系统', { fill: COLORS.nodeFill })}

    ${box(98, 94, 136, 36, '接收订票', { fill: COLORS.tealFill, stroke: COLORS.tealStroke })}
    ${box(322, 94, 136, 36, '处理订票', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${box(550, 94, 136, 36, '打印订票', { fill: COLORS.greenFill, stroke: COLORS.greenStroke })}

    ${box(34, 178, 110, 44, '录入旅客信息', { fill: '#FFFFFF', size: 11.5 })}
    ${box(160, 178, 126, 44, '录入取票通知、\n账单与票款', { fill: '#FFFFFF', size: 11 })}

    ${box(306, 178, 90, 44, '安排航班', { fill: '#FFFFFF', size: 11.5 })}
    ${box(412, 178, 90, 44, '核验交款', { fill: '#FFFFFF', size: 11.5 })}

    ${box(522, 178, 114, 44, '打印取票通知、\n账单', { fill: '#FFFFFF', size: 11 })}
    ${box(652, 178, 96, 44, '打印机票', { fill: '#FFFFFF', size: 11.5 })}

    ${lineSeg(390, 58, 390, 76)}
    ${lineSeg(166, 76, 618, 76)}
    ${arrow('M 166 76 L 166 92')}
    ${arrow('M 390 76 L 390 92')}
    ${arrow('M 618 76 L 618 92')}

    ${lineSeg(166, 130, 166, 154)}
    ${lineSeg(89, 154, 223, 154)}
    ${arrow('M 89 154 L 89 176')}
    ${arrow('M 223 154 L 223 176')}

    ${lineSeg(390, 130, 390, 154)}
    ${lineSeg(351, 154, 457, 154)}
    ${arrow('M 351 154 L 351 176')}
    ${arrow('M 457 154 L 457 176')}

    ${lineSeg(618, 130, 618, 154)}
    ${lineSeg(579, 154, 700, 154)}
    ${arrow('M 579 154 L 579 176')}
    ${arrow('M 700 154 L 700 176')}
    `,
    'dd15b',
  );

  // D16 ANS 1 — 作业 Ch6 Q8 程序流程图（标出 Y=2 死分支！）
  out['se_d16_flow.svg'] = svgDoc(
    760,
    470,
    '参考答案图示（1） · 程序流程图（红框标出 Y=2 不可达死分支）',
    `
    ${terminator(224, 24, 84, 26, 'START')}
    ${diamond(224, 74, 54, 20, 'Z > 0', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${box(176, 114, 96, 26, 'A = B + 1', { fill: COLORS.nodeFill })}
    ${diamond(224, 164, 54, 20, 'A > 10', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${box(178, 206, 92, 26, 'X = A', { fill: '#FFFFFF' })}
    ${box(324, 206, 92, 26, 'Y = Z', { fill: '#FFFFFF' })}

    ${diamond(224, 264, 54, 20, 'Y < 5', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${box(324, 296, 102, 26, 'PRINT X, Y', { fill: '#FFFFFF' })}

    ${diamond(224, 326, 56, 22, 'Y = 2', { fill: COLORS.redFill, stroke: COLORS.redStroke, textColor: COLORS.redText })}
    ${box(178, 372, 92, 26, 'C = 3', { fill: '#FFFFFF' })}
    ${box(174, 422, 100, 26, 'G = H + R', { fill: COLORS.nodeFill })}

    <!-- Right side: F > 0 -->
    ${diamond(572, 146, 54, 20, 'F > 0', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${box(456, 202, 86, 26, 'PRINT G', { fill: '#FFFFFF' })}
    ${box(614, 202, 86, 26, 'PRINT K', { fill: '#FFFFFF' })}
    ${terminator(572, 276, 84, 26, 'STOP')}

    <!-- Arrows -->
    ${arrow('M 224 37 L 224 53')}
    ${arrow('M 224 94 L 224 112')}
    ${labelPill(238, 102, 'T', { size: 10.5, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 224 140 L 224 143')}
    ${arrow('M 224 184 L 224 204')}
    ${labelPill(238, 193, 'T', { size: 10.5, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 278 164 L 370 164 L 370 204')}
    ${labelPill(336, 154, 'F', { size: 10.5 })}
    ${arrow('M 224 232 L 224 243')}
    ${arrow('M 370 232 L 370 242 L 226 242')}

    <!-- Y < 5 -->
    ${arrow('M 278 264 L 375 264 L 375 294')}
    ${labelPill(336, 254, 'T', { size: 10.5, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 224 284 L 224 303')}
    ${labelPill(238, 294, 'F', { size: 10.5 })}

    <!-- Y = 2 (dead branch -> GOTO LOOP) -->
    ${arrow('M 168 326 L 80 326 L 80 48 L 222 48', { stroke: COLORS.redStroke, dash: '5,3', marker: 'url(#arr-red)' })}
    ${labelPill(102, 312, 'T (死分支 GOTO)', { size: 10, fill: COLORS.redText, weight: 700 })}

    ${arrow('M 224 348 L 224 370')}
    ${labelPill(238, 358, 'F', { size: 10.5 })}
    ${arrow('M 224 398 L 224 420')}
    ${arrow('M 375 322 L 375 410 L 226 410')}
    <!-- Main loop back -->
    ${arrow('M 174 435 L 44 435 L 44 48 L 222 48')}

    <!-- Z>0 F -> F>0 -->
    ${arrow('M 278 74 L 572 74 L 572 125')}
    ${labelPill(438, 62, 'F (退出循环)', { size: 10.5 })}
    ${arrow('M 518 146 L 499 146 L 499 200')}
    ${labelPill(499, 174, 'T', { size: 10.5, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 626 146 L 657 146 L 657 200')}
    ${labelPill(657, 174, 'F', { size: 10.5 })}
    ${arrow('M 499 228 L 499 252 L 572 252 L 572 262')}
    ${arrow('M 657 228 L 657 252 L 572 252 L 572 262')}

    <!-- Bug note box -->
    ${box(458, 326, 276, 108, '逻辑漏洞诊断：\n外层分支为 IF Y < 5 ... ELSE IF Y = 2。\n凡 Y = 2 均已满足 Y < 5 而走真分支，\n故 ELSE 中的 Y = 2 永不可达（死代码）；\n且循环体内未修改 Z，若 Z > 0 易死循环！', { fill: COLORS.redFill, stroke: COLORS.redStroke, rx: 8, size: 11, textColor: COLORS.redText })}
    `,
    'dd16a',
  );

  // D16 ANS 2 — 作业 Ch6 Q8 15 结点控制流图（V(G) = 6）
  out['se_d16_cfg.svg'] = svgDoc(
    740,
    430,
    '参考答案图示（2） · 15 结点程序流图（V(G) = P + 1 = 5 + 1 = 6，E = 19, N = 15）',
    `
    ${circleProc(200, 28, 15, '1', { fill: COLORS.greenFill, stroke: COLORS.greenStroke })}
    ${circleProc(200, 74, 15, '2', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${circleProc(200, 120, 15, '3', { fill: '#FFFFFF' })}
    ${circleProc(200, 166, 15, '4', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${circleProc(200, 212, 15, '5', { fill: '#FFFFFF' })}
    ${circleProc(290, 212, 15, '10', { fill: '#FFFFFF' })}
    ${circleProc(200, 258, 15, '6', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${circleProc(200, 304, 15, '7', { fill: COLORS.redFill, stroke: COLORS.redStroke })}
    ${circleProc(290, 304, 15, '11', { fill: '#FFFFFF' })}
    ${circleProc(200, 350, 15, '8', { fill: '#FFFFFF' })}
    ${circleProc(200, 396, 15, '9', { fill: '#FFFFFF' })}

    ${circleProc(440, 120, 15, '12', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${circleProc(396, 188, 15, '13', { fill: '#FFFFFF' })}
    ${circleProc(484, 188, 15, '14', { fill: '#FFFFFF' })}
    ${circleProc(440, 256, 15, '15', { fill: COLORS.greenFill, stroke: COLORS.greenStroke })}

    <!-- Spine -->
    ${arrow('M 200 43 L 200 58')}
    ${arrow('M 200 89 L 200 104')}
    ${arrow('M 200 135 L 200 150')}
    ${arrow('M 200 181 L 200 196')}
    ${arrow('M 214 172 L 278 204')}
    ${arrow('M 200 227 L 200 242')}
    ${arrow('M 278 220 L 214 252')}
    ${arrow('M 200 273 L 200 288')}
    ${arrow('M 214 264 L 278 296')}
    ${arrow('M 200 319 L 200 334')}
    ${arrow('M 200 365 L 200 380')}
    ${arrow('M 290 319 L 290 374 L 214 390')}

    <!-- 7 -> 2 (GOTO LOOP) -->
    ${arrow('M 185 304 L 116 304 L 116 74 L 184 74', { stroke: COLORS.redStroke, dash: '4,3', marker: 'url(#arr-red)' })}
    <!-- 9 -> 2 (END DO loop back) -->
    ${arrow('M 185 396 L 78 396 L 78 74 L 184 74')}

    <!-- 2 -> 12 -> 13/14 -> 15 -->
    ${arrow('M 215 74 L 440 74 L 440 104')}
    ${arrow('M 430 132 L 404 174')}
    ${arrow('M 450 132 L 476 174')}
    ${arrow('M 404 202 L 430 242')}
    ${arrow('M 476 202 L 450 242')}

    ${multiText(514, 134, '判定结点（P = 5）：\n• 2 (Z > 0)\n• 4 (A > 10)\n• 6 (Y < 5)\n• 7 (Y = 2)\n• 12 (F > 0)\n\n边 E = 19，结点 N = 15\nV(G) = 19 − 15 + 2 = 6\n复核：V(G) = P + 1 = 6', { size: 11.5, fill: COLORS.text, anchor: 'start', lineH: 18 })}
    `,
    'dd16b',
  );

  // D17 ANS 1 — 实验室预约系统上下文图 & 第一层分解 DFD（自测题 Q1）
  out['se_d17_dfd.svg'] = svgDoc(
    800,
    350,
    '参考答案图示（1） · 实验室预约系统上下文图（上）与第一层分解 DFD（下）',
    `
    ${multiText(120, 22, '① 上下文图（0 层 DFD）', { size: 12.5, weight: 700, fill: COLORS.tealText })}
    ${entityNode(44, 42, 92, 40, '学生')}
    ${processNode(314, 38, 174, 48, '0 实验室预约系统', { fill: COLORS.tealFill, stroke: COLORS.tealStroke })}
    ${entityNode(628, 42, 122, 40, '实验室管理员')}

    ${arrow('M 136 52 L 312 52')}
    ${labelPill(224, 40, '预约申请', { size: 11 })}
    ${arrow('M 314 72 L 138 72')}
    ${labelPill(224, 84, '预约结果', { size: 11 })}
    ${arrow('M 628 52 L 490 52')}
    ${labelPill(558, 40, '录入/关闭时段', { size: 11 })}
    ${arrow('M 488 72 L 626 72')}
    ${labelPill(558, 84, '时段维护结果', { size: 11 })}

    ${lineSeg(24, 108, 776, 108, { stroke: COLORS.frameStroke, dash: '5,4' })}

    ${multiText(126, 126, '② 第一层分解 DFD', { size: 12.5, weight: 700, fill: COLORS.tealText })}
    ${entityNode(28, 162, 78, 42, '学生')}
    ${processNode(176, 148, 118, 44, '1.1 校验申请')}
    ${processNode(376, 148, 118, 44, '1.2 处理预约')}
    ${processNode(558, 232, 118, 44, '1.3 维护时段')}
    ${entityNode(698, 232, 82, 44, '实验室\n管理员', { size: 11 })}

    ${dataStore(148, 248, 118, 30, '学生资料', 'D1')}
    ${dataStore(300, 248, 118, 30, '可预约时段', 'D2')}
    ${dataStore(370, 302, 126, 30, '预约记录', 'D3')}

    ${arrow('M 106 176 L 174 170')}
    ${labelPill(140, 156, '预约申请', { size: 10.5 })}
    ${arrow('M 294 170 L 374 170')}
    ${labelPill(334, 156, '有效申请', { size: 10.5 })}
    ${arrow('M 435 192 L 435 300')}
    ${labelPill(474, 282, '写入预约', { size: 10 })}
    ${arrow('M 404 192 L 404 224 L 67 224 L 67 206', { stroke: COLORS.tealStroke, marker: 'url(#arr-teal)' })}
    ${labelPill(112, 236, '预约结果', { size: 10.5, fill: COLORS.tealText })}

    <!-- D1/D2 reads/writes -->
    ${arrow('M 206 248 L 206 194')}
    ${arrow('M 332 248 L 268 194')}
    ${arrow('M 374 248 L 396 194')}

    <!-- Admin <-> 1.3 维护时段 -> D2 -->
    ${arrow('M 698 244 L 678 244')}
    ${arrow('M 676 262 L 696 262')}
    ${arrow('M 558 262 L 420 262')}
    ${labelPill(490, 248, '更新时段状态', { size: 10.5 })}
    `,
    'dd17a',
  );

  // D17 ANS 2 — 实验室预约系统 E-R 图
  out['se_d17_er.svg'] = svgDoc(
    780,
    275,
    '参考答案图示（2） · 实验室预约系统 E-R 图（含唯一有效预约约束）',
    `
    ${entityNode(48, 128, 106, 44, '学生', { fill: COLORS.nodeFill })}
    ${diamond(238, 150, 42, 26, '发起', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${entityNode(332, 128, 116, 44, '预约记录', { fill: COLORS.tealFill, stroke: COLORS.tealStroke })}
    ${diamond(538, 150, 42, 26, '占用', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${entityNode(628, 128, 108, 44, '时段', { fill: COLORS.nodeFill })}

    ${lineSeg(154, 150, 196, 150)}
    ${labelPill(174, 134, '1', { weight: 700 })}
    ${lineSeg(280, 150, 332, 150)}
    ${labelPill(304, 126, 'N (0..*)', { size: 10.5, weight: 700 })}

    ${lineSeg(448, 150, 496, 150)}
    ${labelPill(474, 126, 'N (0..*)', { size: 10.5, weight: 700 })}
    ${lineSeg(580, 150, 628, 150)}
    ${labelPill(604, 134, '1', { weight: 700 })}

    <!-- Attributes -->
    ${lineSeg(84, 128, 66, 76)}
    ${ellipseNode(66, 60, 36, 18, '学号', { underline: true, weight: 700 })}
    ${lineSeg(122, 128, 146, 76)}
    ${ellipseNode(146, 60, 36, 18, '姓名')}

    ${lineSeg(356, 128, 306, 76)}
    ${ellipseNode(306, 60, 38, 18, '预约号', { underline: true, weight: 700 })}
    ${lineSeg(390, 128, 390, 76)}
    ${ellipseNode(390, 60, 34, 18, '状态')}
    ${lineSeg(424, 128, 478, 76)}
    ${ellipseNode(478, 60, 42, 18, '预约时间')}

    ${lineSeg(656, 128, 636, 76)}
    ${ellipseNode(636, 60, 40, 18, '时段号', { underline: true, weight: 700 })}
    ${lineSeg(704, 128, 720, 76)}
    ${ellipseNode(720, 60, 44, 18, '开放状态')}

    ${box(144, 208, 492, 42, '业务约束：因取消过的预约保留历史，时段与预约记录为 1:N；\n但须加唯一性约束——同一时段最多存在 1 条「状态 = 有效」的预约记录。', { fill: COLORS.amberFill, stroke: COLORS.amberStroke, rx: 6, size: 11.5, textColor: COLORS.amberText })}
    `,
    'dd17b',
  );

  // D18 ANS — 交替加减求和伪码的程序流程图与 N-S 盒图（自测题 Q2）
  out['se_d18_flow_ns.svg'] = svgDoc(
    800,
    330,
    '参考答案图示 · 交替加减求和程序流程图（左）与 N-S 盒图（右）（n = 3 输出 -2）',
    `
    ${multiText(195, 22, '① 程序流程图', { size: 12.5, weight: 700, fill: COLORS.tealText })}
    ${lineSeg(412, 16, 412, 310, { stroke: COLORS.frameStroke, dash: '5,4' })}
    ${multiText(606, 22, '② N-S 盒图', { size: 12.5, weight: 700, fill: COLORS.tealText })}

    <!-- Flowchart -->
    ${terminator(196, 46, 76, 24, '开始', { size: 11 })}
    ${box(134, 74, 124, 24, 'i ← 1 ; s ← 0', { fill: COLORS.nodeFill, size: 11.5 })}
    ${diamond(196, 124, 48, 18, 'i ≤ n', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${diamond(196, 178, 64, 20, 'i % 2 == 0', { fill: COLORS.amberFill, stroke: COLORS.amberStroke, size: 11 })}
    ${box(68, 214, 84, 26, 's ← s + i', { fill: '#FFFFFF' })}
    ${box(240, 214, 84, 26, 's ← s - i', { fill: '#FFFFFF' })}
    ${box(150, 268, 92, 24, 'i ← i + 1', { fill: COLORS.nodeFill })}
    ${terminator(346, 176, 92, 26, '输出 s / 结束', { size: 11 })}

    ${arrow('M 196 58 L 196 72')}
    ${arrow('M 196 98 L 196 105')}
    ${arrow('M 196 142 L 196 157')}
    ${labelPill(210, 148, 'T', { size: 10.5, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 244 124 L 346 124 L 346 162')}
    ${labelPill(304, 114, 'F', { size: 10.5, fill: COLORS.redText, weight: 700 })}

    ${arrow('M 132 178 L 110 178 L 110 212')}
    ${labelPill(114, 168, 'T', { size: 10.5, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 260 178 L 282 178 L 282 212')}
    ${labelPill(278, 168, 'F', { size: 10.5, fill: COLORS.redText, weight: 700 })}

    ${arrow('M 110 240 L 110 252 L 196 252 L 196 266')}
    ${arrow('M 282 240 L 282 252 L 196 252 L 196 266')}
    ${arrow('M 196 292 L 196 306 L 34 306 L 34 102 L 194 102')}

    <!-- N-S Box Diagram -->
    <g transform="translate(454, 44)">
      <rect x="0" y="0" width="304" height="224" fill="#FFFFFF" stroke="${COLORS.line}" stroke-width="1.6"/>
      <line x1="0" y1="34" x2="304" y2="34" stroke="${COLORS.line}" stroke-width="1.4"/>
      ${multiText(152, 17, 'i ← 1 ； s ← 0', { size: 12.5, weight: 600 })}

      <!-- WHILE i <= n L-container -->
      <rect x="0" y="34" width="304" height="156" fill="${COLORS.amberFill}" opacity="0.35"/>
      ${multiText(152, 52, 'WHILE  i ≤ n', { size: 12.5, weight: 700 })}
      <line x1="0" y1="190" x2="304" y2="190" stroke="${COLORS.line}" stroke-width="1.4"/>

      <!-- Inner box starting at x=28, y=70 -->
      <rect x="28" y="70" width="276" height="120" fill="#FFFFFF" stroke="${COLORS.line}" stroke-width="1.4"/>
      <!-- IF i % 2 == 0 triangle -->
      <line x1="28" y1="112" x2="304" y2="112" stroke="${COLORS.line}" stroke-width="1.3"/>
      <line x1="28" y1="70" x2="166" y2="112" stroke="${COLORS.line}" stroke-width="1.3"/>
      <line x1="304" y1="70" x2="166" y2="112" stroke="${COLORS.line}" stroke-width="1.3"/>
      ${multiText(166, 86, 'i 能被 2 整除？', { size: 12, weight: 700 })}
      ${multiText(50, 102, 'T', { size: 11.5, weight: 700, fill: COLORS.tealText })}
      ${multiText(282, 102, 'F', { size: 11.5, weight: 700, fill: COLORS.redText })}
      <!-- Branches -->
      <line x1="166" y1="112" x2="166" y2="152" stroke="${COLORS.line}" stroke-width="1.3"/>
      <line x1="28" y1="152" x2="304" y2="152" stroke="${COLORS.line}" stroke-width="1.3"/>
      ${multiText(97, 132, 's ← s + i', { size: 12.5, weight: 600 })}
      ${multiText(235, 132, 's ← s - i', { size: 12.5, weight: 600 })}
      <!-- Increment -->
      ${multiText(166, 171, 'i ← i + 1', { size: 12.5, weight: 600 })}

      <!-- Output -->
      ${multiText(152, 207, '输出 s', { size: 12.5, weight: 700, fill: COLORS.tealText })}
    </g>
    ${multiText(606, 294, '演算 n=3：i=1→s=-1；i=2→s=+1；i=3→s=-2 → 输出 -2', { size: 11.5, weight: 600, fill: COLORS.tealText })}
    `,
    'dd18',
  );

  // D19 STEM — M1–M8 软件模块调用结构图（自顶向下深度/宽度优先集成）
  out['se_d19_stem.svg'] = svgDoc(
    680,
    275,
    '题干附图 · 软件模块调用结构图（用于自顶向下集成测试顺序分析）',
    `
    ${box(296, 22, 88, 38, 'M1', { fill: COLORS.nodeFill, size: 13.5, weight: 700 })}

    ${box(144, 96, 84, 38, 'M2', { fill: COLORS.nodeFill, size: 13 })}
    ${box(298, 96, 84, 38, 'M3', { fill: COLORS.nodeFill, size: 13 })}
    ${box(452, 96, 84, 38, 'M4', { fill: COLORS.nodeFill, size: 13 })}

    ${box(94, 174, 84, 38, 'M5', { fill: '#FFFFFF', size: 13 })}
    ${box(212, 174, 84, 38, 'M6', { fill: '#FFFFFF', size: 13 })}
    ${box(452, 174, 84, 38, 'M7', { fill: '#FFFFFF', size: 13 })}

    ${box(94, 232, 84, 34, 'M8', { fill: COLORS.tealFill, stroke: COLORS.tealStroke, size: 13 })}

    ${arrow('M 316 60 L 204 94')}
    ${arrow('M 340 60 L 340 94')}
    ${arrow('M 364 60 L 476 94')}

    ${arrow('M 170 134 L 146 172')}
    ${arrow('M 204 134 L 244 172')}
    ${arrow('M 328 134 L 266 172')}
    ${arrow('M 494 134 L 494 172')}

    ${arrow('M 136 212 L 136 230')}
    `,
    'dd19s',
  );

  return out;
}
