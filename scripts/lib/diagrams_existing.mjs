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

export function buildExistingQuestionDiagrams() {
  const out = {};

  // 1. final_bank:024 STEM — 父图（2.1/2.2/2.3）与未平衡子图（严格还原扫描样题）
  out['se_024_stem.svg'] = svgDoc(
    780,
    255,
    '题干附图 · 父图与现有子图（判断是否平衡并改正）',
    `
    ${multiText(195, 30, '父图（0 层 / 上层图）', { size: 14, weight: 700, fill: COLORS.line })}
    ${lineSeg(390, 22, 390, 228, { stroke: COLORS.frameStroke, sw: 1.5, dash: '5,4' })}
    ${multiText(585, 30, '现有子图（加工 2.1 的分解）', { size: 14, weight: 700, fill: COLORS.line })}

    <!-- Parent diagram -->
    ${circleProc(125, 130, 28, '2.1')}
    ${circleProc(265, 78, 28, '2.3')}
    ${circleProc(265, 182, 28, '2.2')}
    ${arrow('M 38 130 L 95 130')}
    ${labelPill(65, 114, 'a', { weight: 700 })}
    ${arrow('M 148 112 Q 185 78 235 78')}
    ${labelPill(185, 76, 'b', { weight: 700 })}
    ${arrow('M 148 148 Q 185 182 235 182')}
    ${labelPill(185, 184, 'c', { weight: 700 })}
    ${arrow('M 293 78 L 352 78')}
    ${labelPill(322, 62, 'e', { weight: 700 })}
    ${arrow('M 265 106 L 265 152')}
    ${labelPill(282, 130, 'd', { weight: 700 })}

    <!-- Unbalanced Child diagram -->
    ${circleProc(495, 130, 30, '2.1.1')}
    ${circleProc(655, 78, 30, '2.1.2')}
    ${circleProc(655, 182, 30, '2.1.3')}
    ${arrow('M 521 114 Q 568 78 623 78')}
    ${labelPill(568, 76, 'a1', { weight: 700 })}
    ${arrow('M 521 146 Q 568 182 623 182')}
    ${labelPill(568, 184, 'a2', { weight: 700 })}
    ${multiText(585, 224, '（注意：现有子图缺少与父图加工 2.1 对应的边界输入输出流）', { size: 11.5, weight: 500, fill: COLORS.muted })}
    `,
    'd024s',
  );

  // 2. final_bank:025 STEM — 场地预约不完整子图
  out['se_025_stem.svg'] = svgDoc(
    780,
    245,
    '题干附图 · 场地预约系统现有子图（请核查缺失的边界数据流）',
    `
    ${entityNode(32, 86, 86, 44, '社团')}
    ${processNode(196, 42, 146, 48, '1.1 登记申请')}
    ${processNode(196, 144, 158, 48, '1.2 记录审核并反馈')}
    ${dataStore(428, 94, 136, 40, '预约记录', 'D1')}
    ${entityNode(636, 42, 110, 48, '场地管理员')}

    ${arrow('M 118 98 L 154 98 L 154 66 L 194 66')}
    ${labelPill(154, 48, '预约申请')}
    ${arrow('M 342 66 L 634 66')}
    ${labelPill(488, 52, '待审核申请')}
    ${arrow('M 196 168 L 75 168 L 75 132')}
    ${labelPill(134, 184, '预约结果')}

    ${arrow('M 342 78 L 392 78 L 392 106 L 426 106')}
    ${arrow('M 426 124 L 392 124 L 392 166 L 356 166')}
    ${arrow('M 354 156 L 382 156 L 382 116 L 426 116', { dash: '4,3' })}
    ${labelPill(495, 152, '读写预约记录', { size: 11, fill: COLORS.muted })}

    ${box(588, 142, 156, 52, '场地管理员 → 1.2\n？（边界流缺失）', { fill: COLORS.redFill, stroke: COLORS.redStroke, dash: '5,4', rx: 6, size: 11.5, textColor: COLORS.redText })}
    `,
    'd025s',
  );

  // 3. final_bank:025 ANS — 顶层图 + 补齐边界流的平衡子图
  out['se_025_ans.svg'] = svgDoc(
    820,
    315,
    '参考答案图示 · 顶层上下文图（上）与补齐后的平衡子图（下）',
    `
    <!-- Top: Context Diagram -->
    ${multiText(104, 24, '① 顶层 DFD（四条边界流）', { size: 12.5, weight: 700, fill: COLORS.tealText })}
    ${entityNode(64, 44, 96, 42, '社团')}
    ${processNode(310, 40, 194, 50, '0 场地预约系统', { fill: COLORS.tealFill, stroke: COLORS.tealStroke })}
    ${entityNode(644, 44, 114, 42, '场地管理员')}

    ${arrow('M 160 56 L 308 56')}
    ${labelPill(234, 44, '预约申请')}
    ${arrow('M 310 74 L 162 74')}
    ${labelPill(234, 88, '预约结果')}
    ${arrow('M 504 56 L 642 56')}
    ${labelPill(573, 44, '待审核申请')}
    ${arrow('M 644 74 L 506 74', { stroke: COLORS.redStroke, marker: 'url(#arr-red)' })}
    ${labelPill(573, 88, '审核意见', { fill: COLORS.redText, weight: 700 })}

    ${lineSeg(28, 112, 792, 112, { stroke: COLORS.frameStroke, dash: '6,4' })}

    <!-- Bottom: Balanced Child DFD -->
    ${multiText(142, 132, '② 一级子图（补齐红色边界流「审核意见」）', { size: 12.5, weight: 700, fill: COLORS.tealText })}
    ${entityNode(38, 198, 86, 44, '社团')}
    ${processNode(206, 152, 148, 46, '1.1 登记申请')}
    ${processNode(206, 244, 162, 46, '1.2 记录审核并反馈')}
    ${dataStore(440, 198, 134, 38, '预约记录', 'D1')}
    ${entityNode(652, 198, 112, 44, '场地管理员')}

    ${arrow('M 81 198 L 81 175 L 204 175')}
    ${labelPill(142, 160, '预约申请')}
    ${arrow('M 354 175 L 708 175 L 708 196')}
    ${labelPill(520, 160, '待审核申请')}
    ${arrow('M 708 242 L 708 267 L 370 267', { stroke: COLORS.redStroke, sw: 2, marker: 'url(#arr-red)' })}
    ${labelPill(540, 282, '补：审核意见（恢复父子图平衡）', { fill: COLORS.redText, weight: 700 })}
    ${arrow('M 206 267 L 81 267 L 81 244')}
    ${labelPill(142, 282, '预约结果')}
    ${arrow('M 354 186 L 404 186 L 404 210 L 438 210')}
    ${arrow('M 438 226 L 404 226 L 404 256 L 370 256')}
    ${multiText(506, 250, 'D1 为内部存储，顶层省略', { size: 10.5, fill: COLORS.muted })}
    `,
    'd025a',
  );

  // 4. final_bank:034 ANS — 院系-课程-学生 E-R 图
  out['se_034_ans.svg'] = svgDoc(
    780,
    290,
    '参考答案图示 · 院系—课程—学生 E-R 图（下划线为主键）',
    `
    <!-- Entities -->
    ${entityNode(48, 132, 108, 46, '院系', { fill: COLORS.nodeFill })}
    ${entityNode(336, 132, 108, 46, '课程', { fill: COLORS.nodeFill })}
    ${entityNode(624, 132, 108, 46, '学生', { fill: COLORS.nodeFill })}

    <!-- Relationships -->
    ${diamond(246, 155, 44, 28, '开设', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${diamond(534, 155, 44, 28, '选课', { fill: COLORS.tealFill, stroke: COLORS.tealStroke })}

    <!-- Links with cardinalities -->
    ${lineSeg(156, 155, 202, 155)}
    ${labelPill(178, 134, '1', { size: 11, weight: 700, fill: COLORS.tealText })}
    ${lineSeg(290, 155, 336, 155)}
    ${labelPill(310, 128, 'N (0..*)', { size: 10.5, weight: 700, fill: COLORS.tealText })}

    ${lineSeg(444, 155, 490, 155)}
    ${labelPill(469, 128, 'N (0..*)', { size: 10.5, weight: 700, fill: COLORS.tealText })}
    ${lineSeg(578, 155, 624, 155)}
    ${labelPill(598, 128, 'M (0..*)', { size: 10.5, weight: 700, fill: COLORS.tealText })}

    <!-- Attributes for 院系 -->
    ${lineSeg(84, 132, 66, 78)}
    ${ellipseNode(66, 62, 42, 19, '院系号', { underline: true, weight: 700 })}
    ${lineSeg(122, 132, 148, 78)}
    ${ellipseNode(148, 62, 38, 19, '名称')}

    <!-- Attributes for 课程 -->
    ${lineSeg(368, 132, 344, 78)}
    ${ellipseNode(344, 62, 42, 19, '课程号', { underline: true, weight: 700 })}
    ${lineSeg(412, 132, 434, 78)}
    ${ellipseNode(434, 62, 38, 19, '名称')}

    <!-- Attributes for 学生 -->
    ${lineSeg(656, 132, 634, 78)}
    ${ellipseNode(634, 62, 38, 19, '学号', { underline: true, weight: 700 })}
    ${lineSeg(700, 132, 720, 78)}
    ${ellipseNode(720, 62, 38, 19, '姓名')}

    <!-- Relationship attribute: 最终成绩 -->
    ${lineSeg(534, 183, 534, 224)}
    ${ellipseNode(534, 242, 54, 21, '最终成绩', { fill: COLORS.tealFill, stroke: COLORS.tealStroke, weight: 700, textColor: COLORS.tealText })}
    ${multiText(56, 244, '注：同一学生对同一门课程至多选一次；\n若将「选课」转为关联实体，联合主键为 (学号, 课程号)。', { size: 11.5, fill: COLORS.muted, anchor: 'start' })}
    `,
    'd034a',
  );

  // 5. final_bank:035 ANS — 打印任务状态转换图
  out['se_035_ans.svg'] = svgDoc(
    780,
    255,
    '参考答案图示 · 打印任务状态转换图（事件 / 动作）',
    `
    ${stateInit(42, 92)}
    ${arrow('M 49 92 L 104 92')}
    ${labelPill(76, 76, '创建任务', { size: 11 })}

    ${processNode(106, 68, 114, 48, '等待打印')}
    ${processNode(356, 68, 114, 48, '打印中', { fill: COLORS.tealFill, stroke: COLORS.tealStroke })}
    ${processNode(594, 68, 102, 48, '已完成', { fill: COLORS.greenFill, stroke: COLORS.greenStroke })}
    ${processNode(106, 184, 114, 46, '已取消', { fill: COLORS.redFill, stroke: COLORS.redStroke })}
    ${processNode(356, 184, 114, 46, '等待补纸', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}

    ${stateFinal(740, 92)}
    ${stateFinal(278, 207)}

    <!-- 等待打印 -> 打印中 -->
    ${arrow('M 220 92 L 354 92')}
    ${labelPill(287, 76, '开始打印')}

    <!-- 等待打印 -> 已取消 -> 终态 -->
    ${arrow('M 163 116 L 163 182')}
    ${labelPill(196, 148, '取消任务')}
    ${arrow('M 220 207 L 266 207')}

    <!-- 打印中 -> 已完成 -> 终态 -->
    ${arrow('M 470 92 L 592 92')}
    ${labelPill(531, 76, '打印成功')}
    ${arrow('M 696 92 L 728 92')}

    <!-- 打印中 <-> 等待补纸 -->
    ${arrow('M 390 116 L 390 182', { stroke: COLORS.amberStroke, marker: 'url(#arr)' })}
    ${labelPill(330, 149, '缺纸 / 提示补纸', { fill: COLORS.amberText, weight: 700 })}
    ${arrow('M 436 184 L 436 118', { stroke: COLORS.tealStroke, marker: 'url(#arr-teal)' })}
    ${labelPill(492, 149, '补纸后恢复', { fill: COLORS.tealText, weight: 700 })}
    `,
    'd035a',
  );

  // 6. final_bank:041 STEM — 普通 Petri 网初始标记 (2, 1, 0)
  out['se_041_stem.svg'] = svgDoc(
    720,
    234,
    '题干附图 · 普通 Petri 网初始状态 M0 = (2, 1, 0)',
    `
    ${circleProc(140, 74, 30, '', { fill: '#FFFFFF' })}
    <circle cx="131" cy="74" r="5.5" fill="${COLORS.line}"/>
    <circle cx="149" cy="74" r="5.5" fill="${COLORS.line}"/>
    ${multiText(140, 30, 'P1：待装订（2 托肯）', { size: 12, weight: 700 })}

    ${circleProc(140, 156, 30, '', { fill: '#FFFFFF' })}
    <circle cx="140" cy="156" r="5.5" fill="${COLORS.line}"/>
    ${multiText(140, 206, 'P2：空闲装订机（1 托肯）', { size: 12, weight: 700 })}

    <!-- Transition bar -->
    ${box(348, 72, 14, 88, '', { fill: COLORS.line, stroke: COLORS.line, rx: 2 })}
    ${multiText(355, 48, '变迁 T：开始装订', { size: 12.5, weight: 700, fill: COLORS.tealText })}

    ${circleProc(570, 116, 30, '', { fill: '#FFFFFF' })}
    ${multiText(570, 162, 'P3：装订中（0 托肯）', { size: 12, weight: 700 })}

    ${arrow('M 170 74 L 346 98')}
    ${arrow('M 170 156 L 346 134')}
    ${arrow('M 362 116 L 538 116')}
    ${labelPill(255, 70, '消耗 1', { size: 11 })}
    ${labelPill(258, 162, '消耗 1', { size: 11 })}
    ${labelPill(452, 98, '加入 1', { size: 11 })}
    `,
    'd041s',
  );

  // 7. final_bank:041 ANS — 触发一次后状态 (1, 0, 1)
  out['se_041_ans.svg'] = svgDoc(
    720,
    234,
    '参考答案图示 · 触发一次「开始装订」后标记 M1 = (1, 0, 1)',
    `
    ${circleProc(140, 74, 30, '', { fill: '#FFFFFF' })}
    <circle cx="140" cy="74" r="5.5" fill="${COLORS.line}"/>
    ${multiText(140, 30, 'P1：待装订（剩 1 托肯）', { size: 12, weight: 700 })}

    ${circleProc(140, 156, 30, '', { fill: COLORS.redFill, stroke: COLORS.redStroke })}
    ${multiText(140, 206, 'P2：空闲装订机（0 托肯！无法再触发）', { size: 12, weight: 700, fill: COLORS.redText })}

    ${box(348, 72, 14, 88, '', { fill: COLORS.muted, stroke: COLORS.muted, rx: 2 })}
    ${multiText(355, 48, '变迁 T：不可再触发', { size: 12.5, weight: 700, fill: COLORS.redText })}

    ${circleProc(570, 116, 30, '', { fill: COLORS.greenFill, stroke: COLORS.greenStroke })}
    <circle cx="570" cy="116" r="5.5" fill="${COLORS.greenStroke}"/>
    ${multiText(570, 162, 'P3：装订中（得 1 托肯）', { size: 12, weight: 700, fill: COLORS.greenText })}

    ${arrow('M 170 74 L 346 98')}
    ${arrow('M 170 156 L 346 134', { stroke: COLORS.redStroke, dash: '4,3', marker: 'url(#arr-red)' })}
    ${arrow('M 362 116 L 538 116', { stroke: COLORS.tealStroke, marker: 'url(#arr-teal)' })}
    `,
    'd041a',
  );

  // 8. final_bank:042 ANS — 练习提交终端有穷状态机 FSM
  out['se_042_ans.svg'] = svgDoc(
    780,
    275,
    '参考答案图示 · 练习提交终端有穷状态机（FSM）转换图',
    `
    ${stateInit(40, 114)}
    ${arrow('M 47 114 L 110 114')}

    ${circleProc(156, 114, 42, '待核验', { fill: COLORS.nodeFill })}
    ${circleProc(406, 114, 42, '待确认', { fill: COLORS.tealFill, stroke: COLORS.tealStroke })}

    <!-- Accepting states (double circle) -->
    <circle cx="656" cy="114" r="44" fill="${COLORS.greenFill}" stroke="${COLORS.greenStroke}" stroke-width="1.6"/>
    <circle cx="656" cy="114" r="38" fill="none" stroke="${COLORS.greenStroke}" stroke-width="1.3"/>
    ${multiText(656, 114, '已提交\n(终态)', { size: 12, weight: 700, fill: COLORS.greenText })}

    <circle cx="282" cy="222" r="42" fill="${COLORS.redFill}" stroke="${COLORS.redStroke}" stroke-width="1.6"/>
    <circle cx="282" cy="222" r="36" fill="none" stroke="${COLORS.redStroke}" stroke-width="1.3"/>
    ${multiText(282, 222, '已取消\n(终态)', { size: 12, weight: 700, fill: COLORS.redText })}

    <!-- Self loops -->
    ${arrow('M 136 76 C 122 28, 190 28, 176 76')}
    ${labelPill(156, 32, '确认提交（保持原状）', { size: 11, fill: COLORS.muted })}

    ${arrow('M 386 76 C 372 28, 440 28, 426 76')}
    ${labelPill(406, 32, '核验成功（保持原状）', { size: 11, fill: COLORS.muted })}

    <!-- Transitions -->
    ${arrow('M 198 114 L 362 114', { stroke: COLORS.tealStroke, sw: 1.8, marker: 'url(#arr-teal)' })}
    ${labelPill(280, 98, '核验成功', { weight: 700, fill: COLORS.tealText })}

    ${arrow('M 448 114 L 610 114', { stroke: COLORS.tealStroke, sw: 1.8, marker: 'url(#arr-teal)' })}
    ${labelPill(530, 98, '确认提交', { weight: 700, fill: COLORS.tealText })}

    ${arrow('M 184 148 L 246 196', { stroke: COLORS.redStroke, marker: 'url(#arr-red)' })}
    ${labelPill(192, 182, '取消', { fill: COLORS.redText, weight: 700 })}

    ${arrow('M 376 146 L 318 196', { stroke: COLORS.redStroke, marker: 'url(#arr-red)' })}
    ${labelPill(368, 182, '取消', { fill: COLORS.redText, weight: 700 })}

    ${multiText(565, 224, '注：双圆表示终态集 F = {已提交, 已取消}，\n到达终态后停止接收输入事件。', { size: 11.5, fill: COLORS.muted })}
    `,
    'd042a',
  );

  // 9. final_bank:046 STEM — 作用域超出控制域的反例结构图
  out['se_046_stem.svg'] = svgDoc(
    680,
    225,
    '题干附图 · 现有模块调用与判定位置（A 判定影响 B 执行）',
    `
    ${box(276, 28, 128, 44, '总控模块 M', { fill: COLORS.nodeFill })}
    ${box(140, 126, 128, 48, '模块 A\n（内含判定）', { fill: COLORS.redFill, stroke: COLORS.redStroke })}
    ${box(412, 126, 128, 48, '模块 B\n（受 A 判定影响）', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}

    ${arrow('M 310 72 L 220 124')}
    ${arrow('M 370 72 L 460 124')}
    ${arrow('M 244 124 C 266 96, 288 86, 304 76', { stroke: COLORS.redStroke, dash: '5,3', marker: 'url(#arr-red)' })}
    ${labelPill(178, 86, '返回判定结果', { size: 11, fill: COLORS.redText, weight: 700 })}
    ${labelPill(466, 92, '按结果决定是否调用', { size: 11, fill: COLORS.amberText })}
    ${multiText(340, 200, '问题：A 的控制域仅含 {A}，但判定作用域包含 B（作用域溢出控制域！）', { size: 12, weight: 600, fill: COLORS.redText })}
    `,
    'd046s',
  );

  // 10. final_bank:046 ANS — 将判定上移至总控 M
  out['se_046_ans.svg'] = svgDoc(
    680,
    225,
    '参考答案图示 · 改进设计：判定上移至总控 M（作用域落入控制域内）',
    `
    ${box(252, 26, 176, 48, '总控模块 M\n（完成判定并控制 B）', { fill: COLORS.greenFill, stroke: COLORS.greenStroke })}
    ${box(140, 126, 128, 48, '模块 A\n（只返回数据）', { fill: COLORS.nodeFill })}
    ${box(412, 126, 128, 48, '模块 B\n（由 M 控制调用）', { fill: COLORS.nodeFill })}

    ${arrow('M 304 74 L 220 124')}
    ${arrow('M 376 74 L 460 124')}
    ${arrow('M 244 124 C 266 96, 286 88, 300 78', { stroke: COLORS.tealStroke, dash: '4,3', marker: 'url(#arr-teal)' })}
    ${labelPill(175, 86, '仅传递数据值', { size: 11, fill: COLORS.tealText, weight: 700 })}
    ${multiText(340, 200, '改进效果：M 的控制域 = {M, A, B}，判定作用域 {B} 完全落入 M 的控制域内，耦合降为数据耦合。', { size: 11.5, weight: 600, fill: COLORS.greenText })}
    `,
    'd046a',
  );

  // 11. final_bank:047 STEM — 软件结构图（总控->A/B->C/D/E，D 共享）
  out['se_047_stem.svg'] = svgDoc(
    680,
    248,
    '题干附图 · 某软件模块结构图（以总控为第 1 层）',
    `
    <!-- Layer labels -->
    ${multiText(48, 52, '第 1 层', { size: 11.5, fill: COLORS.muted })}
    ${multiText(48, 128, '第 2 层', { size: 11.5, fill: COLORS.muted })}
    ${multiText(48, 206, '第 3 层', { size: 11.5, fill: COLORS.muted })}

    ${box(286, 30, 108, 42, '总控', { fill: COLORS.nodeFill })}
    ${box(176, 106, 100, 42, 'A', { fill: COLORS.nodeFill })}
    ${box(404, 106, 100, 42, 'B', { fill: COLORS.nodeFill })}
    ${box(106, 184, 96, 42, 'C', { fill: '#FFFFFF' })}
    ${box(292, 184, 96, 42, 'D（共享）', { fill: COLORS.tealFill, stroke: COLORS.tealStroke })}
    ${box(478, 184, 96, 42, 'E', { fill: '#FFFFFF' })}

    ${arrow('M 316 72 L 244 104')}
    ${arrow('M 364 72 L 436 104')}
    ${arrow('M 206 148 L 164 182')}
    ${arrow('M 250 148 L 324 182')}
    ${arrow('M 430 148 L 356 182')}
    ${arrow('M 474 148 L 516 182')}
    `,
    'd047s',
  );

  // 12. final_bank:048 ANS — 场地预约服务事务分析软件结构图
  out['se_048_ans.svg'] = svgDoc(
    780,
    285,
    '参考答案图示 · 场地预约服务事务分析软件结构图',
    `
    ${box(288, 22, 204, 40, '场地预约顶层协调模块', { fill: COLORS.nodeFill })}
    ${box(80, 92, 152, 40, '接收与校验请求', { fill: '#FFFFFF' })}
    ${box(314, 92, 176, 40, '事务调度模块（事务中心）', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}

    ${box(88, 168, 168, 42, '查询空档分支\n(场地编号, 日期)', { fill: COLORS.nodeFill, size: 11.5 })}
    ${box(306, 168, 186, 42, '新建预约分支\n(用户, 场地, 日期, 时段)', { fill: COLORS.nodeFill, size: 11.5 })}
    ${box(540, 168, 182, 42, '取消预约分支\n(用户编号, 预约编号)', { fill: COLORS.nodeFill, size: 11.5 })}

    ${box(274, 236, 250, 38, '统一预约数据访问模块（高扇入复用）', { fill: COLORS.tealFill, stroke: COLORS.tealStroke })}

    <!-- Connectors -->
    ${lineSeg(390, 62, 390, 77)}
    ${lineSeg(156, 77, 402, 77)}
    ${arrow('M 156 77 L 156 90')}
    ${arrow('M 402 77 L 402 90')}

    ${lineSeg(402, 132, 402, 150)}
    ${lineSeg(172, 150, 631, 150)}
    ${arrow('M 172 150 L 172 166')}
    ${arrow('M 399 150 L 399 166')}
    ${arrow('M 631 150 L 631 166')}

    ${arrow('M 172 210 L 332 234', { stroke: COLORS.tealStroke, marker: 'url(#arr-teal)' })}
    ${arrow('M 399 210 L 399 234', { stroke: COLORS.tealStroke, marker: 'url(#arr-teal)' })}
    ${arrow('M 631 210 L 466 234', { stroke: COLORS.tealStroke, marker: 'url(#arr-teal)' })}
    `,
    'd048a',
  );

  // 13. final_bank:052 STEM — 8 结点 9 边控制流图
  out['se_052_stem.svg'] = svgDoc(
    760,
    225,
    '题干附图 · 程序控制流图（结点 1～8，入口 1、出口 8，判定结点 2 与 5）',
    `
    ${circleProc(72, 92, 20, '1', { fill: COLORS.greenFill, stroke: COLORS.greenStroke })}
    ${circleProc(172, 92, 20, '2', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${circleProc(278, 44, 20, '3', { fill: '#FFFFFF' })}
    ${circleProc(278, 140, 20, '4', { fill: '#FFFFFF' })}
    ${circleProc(388, 92, 20, '5', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${circleProc(476, 174, 20, '6', { fill: '#FFFFFF' })}
    ${circleProc(584, 174, 20, '7', { fill: '#FFFFFF' })}
    ${circleProc(668, 92, 20, '8', { fill: COLORS.redFill, stroke: COLORS.redStroke })}

    ${arrow('M 92 92 L 152 92')}
    ${arrow('M 190 82 L 260 52')}
    ${arrow('M 190 102 L 260 132')}
    ${arrow('M 296 52 L 370 82')}
    ${arrow('M 296 132 L 370 102')}
    ${arrow('M 402 106 L 460 160')}
    ${arrow('M 496 174 L 564 174')}
    ${arrow('M 570 158 Q 496 112 406 98')}
    ${arrow('M 408 92 L 648 92')}

    ${multiText(72, 126, '入口', { size: 11, fill: COLORS.greenText })}
    ${multiText(668, 126, '出口', { size: 11, fill: COLORS.redText })}
    ${multiText(172, 128, '判定', { size: 11, fill: COLORS.amberText })}
    ${multiText(388, 56, '判定', { size: 11, fill: COLORS.amberText })}
    ${multiText(380, 208, '边集合：1→2, 2→3, 2→4, 3→5, 4→5, 5→6, 6→7, 7→5, 5→8（共 9 条边，8 个结点）', { size: 11.5, fill: COLORS.muted })}
    `,
    'd052s',
  );

  // 14. final_bank:053 ANS — Jackson 数据结构图（巡检报告）
  out['se_053_ans.svg'] = svgDoc(
    740,
    300,
    '参考答案图示 · 巡检报告 Jackson 数据结构图（* 重复，° 选择）',
    `
    ${box(306, 20, 128, 38, '巡检报告', { fill: COLORS.nodeFill })}

    ${box(96, 98, 116, 38, '文件头', { fill: '#FFFFFF' })}
    ${box(300, 98, 140, 38, '设备记录区', { fill: COLORS.nodeFill })}
    ${box(528, 98, 116, 38, '文件尾', { fill: '#FFFFFF' })}

    ${box(300, 174, 140, 38, '设备记录', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    <text x="428" y="188" font-size="16" font-weight="800" fill="${COLORS.amberText}">*</text>

    ${box(212, 246, 116, 38, '设备编号', { fill: '#FFFFFF' })}
    ${box(412, 246, 116, 38, '结果', { fill: COLORS.tealFill, stroke: COLORS.tealStroke })}

    <!-- Connectors level 1->2 -->
    ${lineSeg(370, 58, 370, 78)}
    ${lineSeg(154, 78, 586, 78)}
    ${lineSeg(154, 78, 154, 98)}
    ${lineSeg(370, 78, 370, 98)}
    ${lineSeg(586, 78, 586, 98)}

    <!-- level 2->3 -->
    ${lineSeg(370, 136, 370, 174)}

    <!-- level 3->4 -->
    ${lineSeg(370, 212, 370, 228)}
    ${lineSeg(270, 228, 470, 228)}
    ${lineSeg(270, 228, 270, 246)}
    ${lineSeg(470, 228, 470, 246)}

    <!-- Selection branches on right of 结果 -->
    ${box(572, 212, 108, 32, '合格', { fill: COLORS.greenFill, stroke: COLORS.greenStroke })}
    <circle cx="668" cy="222" r="4" fill="#FFFFFF" stroke="${COLORS.greenStroke}" stroke-width="1.5"/>
    ${box(572, 256, 108, 32, '不合格', { fill: COLORS.redFill, stroke: COLORS.redStroke })}
    <circle cx="668" cy="266" r="4" fill="#FFFFFF" stroke="${COLORS.redStroke}" stroke-width="1.5"/>

    ${lineSeg(528, 265, 550, 265)}
    ${lineSeg(550, 228, 550, 272)}
    ${lineSeg(550, 228, 572, 228)}
    ${lineSeg(550, 272, 572, 272)}

    ${multiText(42, 264, '图例：无记号=顺序\n右上角 * =重复(0..n)\n右上角 ° =选择(二选一)', { size: 11, fill: COLORS.muted, anchor: 'start' })}
    `,
    'd053a',
  );

  // 15. final_bank:063 ANS — 整条判定流图 vs C 短路求值展开流图
  out['se_063_ans.svg'] = svgDoc(
    800,
    348,
    '参考答案图示 · 控制流图对比（左：按整条 if 判定；右：C 短路求值展开）',
    `
    ${multiText(195, 24, '① 整条判定流图（4 条路径，V(G)=3）', { size: 12.5, weight: 700, fill: COLORS.line })}
    ${lineSeg(400, 18, 400, 326, { stroke: COLORS.frameStroke, dash: '5,4' })}
    ${multiText(600, 24, '② C 短路展开流图（6 条路径，V(G)=4）', { size: 12.5, weight: 700, fill: COLORS.tealText })}

    <!-- Left: Whole decision -->
    ${box(145, 42, 100, 28, 'k = 1', { fill: COLORS.nodeFill, rx: 6 })}
    ${diamond(195, 104, 72, 24, 'a>0 || b<0', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${box(56, 146, 92, 28, 'k = k + a', { fill: '#FFFFFF', rx: 4 })}
    ${box(242, 146, 92, 28, 'k = k + b', { fill: '#FFFFFF', rx: 4 })}
    ${diamond(195, 228, 54, 22, 'c > 0', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${box(68, 264, 92, 28, 'k = k + c', { fill: '#FFFFFF', rx: 4 })}
    ${terminator(195, 314, 104, 26, 'return k')}

    ${arrow('M 195 70 L 195 79')}
    ${arrow('M 123 104 L 102 104 L 102 144')}
    ${labelPill(102, 92, 'T', { size: 11, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 267 104 L 288 104 L 288 144')}
    ${labelPill(288, 92, 'F', { size: 11, fill: COLORS.redText, weight: 700 })}
    ${lineSeg(102, 174, 102, 188)}
    ${lineSeg(288, 174, 288, 188)}
    ${lineSeg(102, 188, 288, 188)}
    ${arrow('M 195 188 L 195 205')}
    ${arrow('M 141 228 L 114 228 L 114 262')}
    ${labelPill(114, 216, 'T', { size: 11, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 249 228 L 268 228 L 268 314 L 249 314')}
    ${labelPill(274, 268, 'F', { size: 11, fill: COLORS.redText, weight: 700 })}
    ${arrow('M 114 292 L 114 314 L 141 314')}

    <!-- Right: Short-circuit expanded -->
    ${box(550, 40, 100, 26, 'k = 1', { fill: COLORS.nodeFill, rx: 6 })}
    ${diamond(600, 92, 48, 20, 'a > 0', { fill: COLORS.tealFill, stroke: COLORS.tealStroke })}
    ${diamond(694, 134, 48, 20, 'b < 0', { fill: COLORS.tealFill, stroke: COLORS.tealStroke })}
    ${box(468, 162, 90, 26, 'k = k + a', { fill: '#FFFFFF', rx: 4 })}
    ${box(656, 178, 90, 26, 'k = k + b', { fill: '#FFFFFF', rx: 4 })}
    ${diamond(600, 246, 48, 20, 'c > 0', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${box(476, 274, 90, 26, 'k = k + c', { fill: '#FFFFFF', rx: 4 })}
    ${terminator(600, 314, 104, 26, 'return k')}

    ${arrow('M 600 66 L 600 71')}
    ${arrow('M 552 92 L 513 92 L 513 160')}
    ${labelPill(513, 80, 'T (短路)', { size: 10.5, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 648 92 L 694 92 L 694 113')}
    ${labelPill(676, 80, 'F', { size: 10.5, fill: COLORS.redText, weight: 700 })}
    ${arrow('M 646 134 L 528 134 L 528 160')}
    ${labelPill(594, 122, 'T (读b取真)', { size: 10.5, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 694 154 L 694 176')}
    ${labelPill(710, 165, 'F', { size: 10.5, fill: COLORS.redText, weight: 700 })}
    ${lineSeg(513, 188, 513, 212)}
    ${lineSeg(694, 204, 694, 212)}
    ${lineSeg(513, 212, 694, 212)}
    ${arrow('M 600 212 L 600 225')}
    ${arrow('M 552 246 L 521 246 L 521 272')}
    ${labelPill(526, 234, 'T', { size: 10.5, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 648 246 L 680 246 L 680 314 L 654 314')}
    ${labelPill(684, 278, 'F', { size: 10.5, fill: COLORS.redText, weight: 700 })}
    ${arrow('M 521 300 L 521 314 L 546 314')}
    `,
    'd063a',
  );

  // 16. final_bank:077 ANS — 配送柜取件单 UML 状态图
  out['se_077_ans.svg'] = svgDoc(
    790,
    275,
    '参考答案图示 · 配送柜取件单 UML 状态图',
    `
    ${stateInit(42, 132)}
    ${arrow('M 49 132 L 136 132')}
    ${labelPill(92, 114, '创建取件单', { size: 11 })}

    ${processNode(138, 108, 106, 48, '待取', { fill: COLORS.nodeFill })}
    ${processNode(532, 46, 116, 48, '已取件', { fill: COLORS.greenFill, stroke: COLORS.greenStroke })}
    ${processNode(532, 182, 116, 48, '已过期', { fill: COLORS.redFill, stroke: COLORS.redStroke })}

    <!-- Self loop on 待取 -->
    ${arrow('M 168 108 C 148 44, 234 44, 214 108')}
    ${labelPill(191, 42, '输入错误码 [早于截止] / 提示错误', { size: 11, fill: COLORS.amberText, weight: 600 })}

    <!-- 待取 -> 已取件 -->
    ${arrow('M 244 122 L 320 70 L 530 70', { stroke: COLORS.tealStroke, sw: 1.7, marker: 'url(#arr-teal)' })}
    ${labelPill(402, 54, '提交取件码 [早于截止 且 匹配] / 开柜', { size: 11, fill: COLORS.tealText, weight: 700 })}

    <!-- 待取 -> 已过期 -->
    ${arrow('M 244 142 L 320 206 L 530 206', { stroke: COLORS.redStroke, sw: 1.7, marker: 'url(#arr-red)' })}
    ${labelPill(402, 222, '到达截止时刻', { size: 11, fill: COLORS.redText, weight: 700 })}

    <!-- Self loops on 已取件 & 已过期 -->
    ${arrow('M 648 56 C 722 36, 722 104, 650 84')}
    ${labelPill(712, 112, '再次收到取件码\n/ 拒绝开柜', { size: 10.5, fill: COLORS.muted })}

    ${arrow('M 648 192 C 722 172, 722 240, 650 220')}
    ${labelPill(712, 248, '再次收到取件码\n/ 拒绝开柜', { size: 10.5, fill: COLORS.muted })}
    `,
    'd077a',
  );

  // 17. final_bank:082 ANS — 校园耗水日报系统基本系统模型与一级分解
  out['se_082_ans.svg'] = svgDoc(
    780,
    324,
    '参考答案图示 · 校园耗水日报系统 0 层（上）与 1 层分解 DFD（下）',
    `
    ${multiText(120, 24, '① 基本系统模型（0 层）', { size: 12.5, weight: 700, fill: COLORS.tealText })}
    ${entityNode(96, 44, 128, 42, '设施管理员')}
    ${processNode(420, 40, 210, 50, '0 校园耗水日报系统', { fill: COLORS.tealFill, stroke: COLORS.tealStroke })}
    ${arrow('M 224 56 L 418 56')}
    ${labelPill(321, 44, '查询日期')}
    ${arrow('M 420 74 L 226 74')}
    ${labelPill(321, 88, '分校区用水日报')}

    ${lineSeg(28, 110, 752, 110, { stroke: COLORS.frameStroke, dash: '5,4' })}

    ${multiText(144, 130, '② 一级分解 DFD（两个处理框）', { size: 12.5, weight: 700, fill: COLORS.tealText })}
    ${entityNode(38, 166, 112, 44, '设施管理员')}
    ${processNode(232, 162, 154, 50, '1.1 查询用水记录')}
    ${processNode(484, 162, 184, 50, '1.2 汇总并生成日报')}
    ${dataStore(234, 232, 150, 34, '用水档案', 'D1')}

    ${arrow('M 150 180 L 230 180')}
    ${labelPill(190, 166, '查询日期', { size: 11 })}
    ${arrow('M 309 232 L 309 214')}
    ${labelPill(368, 222, '该日用水记录', { size: 10.5, fill: COLORS.muted })}
    ${arrow('M 386 187 L 482 187')}
    ${labelPill(434, 171, '日期+该日记录', { size: 10.5 })}
    ${arrow('M 576 212 L 576 286 L 94 286 L 94 212', { stroke: COLORS.tealStroke, marker: 'url(#arr-teal)' })}
    ${labelPill(366, 302, '分校区用水日报（对应服务：按校区汇总(该日记录)）', { size: 11, fill: COLORS.tealText, weight: 600 })}
    `,
    'd082a',
  );

  // 18. final_bank:083 ANS — 展馆线上活动登记 UML 顺序图（含 alt 分支）
  out['se_083_ans.svg'] = svgDoc(
    780,
    375,
    '参考答案图示 · 展馆线上活动登记 UML 顺序图（正常路径与满员分支）',
    `
    <!-- Lifelines -->
    ${box(44, 20, 100, 34, '观众', { fill: COLORS.nodeFill, rx: 4 })}
    ${box(232, 20, 112, 34, '登记页面', { fill: COLORS.nodeFill, rx: 4 })}
    ${box(428, 20, 112, 34, '登记服务', { fill: COLORS.nodeFill, rx: 4 })}
    ${box(616, 20, 128, 34, '场次名额对象', { fill: COLORS.nodeFill, rx: 4 })}

    ${lineSeg(94, 54, 94, 352, { dash: '5,4', stroke: COLORS.muted })}
    ${lineSeg(288, 54, 288, 352, { dash: '5,4', stroke: COLORS.muted })}
    ${lineSeg(484, 54, 484, 352, { dash: '5,4', stroke: COLORS.muted })}
    ${lineSeg(680, 54, 680, 352, { dash: '5,4', stroke: COLORS.muted })}

    <!-- Common path -->
    ${arrow('M 94 82 L 286 82')}
    ${labelPill(190, 70, '1. 提交场次', { size: 11.5 })}
    ${arrow('M 288 108 L 482 108')}
    ${labelPill(385, 96, '2. 申请登记', { size: 11.5 })}
    ${arrow('M 484 134 L 678 134')}
    ${labelPill(581, 122, '3. 检查并尝试扣减 1 个名额', { size: 11.5 })}

    <!-- Alt frame -->
    <rect x="34" y="152" width="712" height="190" rx="6" fill="none" stroke="${COLORS.tealStroke}" stroke-width="1.4"/>
    <rect x="34" y="152" width="54" height="22" rx="3" fill="${COLORS.tealFill}" stroke="${COLORS.tealStroke}" stroke-width="1.2"/>
    ${multiText(61, 163, 'alt', { size: 11.5, weight: 700, fill: COLORS.tealText })}
    ${multiText(178, 164, '[尚有名额：扣减成功]', { size: 11.5, weight: 700, fill: COLORS.greenText })}

    ${arrow('M 680 186 L 486 186', { dash: '5,3', stroke: COLORS.greenStroke, marker: 'url(#arr-teal)' })}
    ${labelPill(582, 175, '4a. 扣减成功（名额 -1）', { size: 11, fill: COLORS.greenText })}
    ${arrow('M 484 202 L 538 202 L 538 218 L 486 218', { stroke: COLORS.greenStroke, marker: 'url(#arr-teal)' })}
    ${labelPill(596, 210, '5a. 保存登记记录', { size: 11, fill: COLORS.greenText })}
    ${arrow('M 484 232 L 290 232', { dash: '5,3', stroke: COLORS.greenStroke, marker: 'url(#arr-teal)' })}
    ${labelPill(386, 222, '6a. 登记成功', { size: 11, fill: COLORS.greenText })}
    ${arrow('M 288 248 L 96 248', { dash: '5,3', stroke: COLORS.greenStroke, marker: 'url(#arr-teal)' })}
    ${labelPill(190, 238, '7a. 显示成功', { size: 11, fill: COLORS.greenText })}

    <!-- Divider -->
    ${lineSeg(34, 264, 746, 264, { stroke: COLORS.tealStroke, dash: '6,4' })}
    ${multiText(168, 278, '[无名额：满员分支]', { size: 11.5, weight: 700, fill: COLORS.redText })}

    ${arrow('M 680 296 L 486 296', { dash: '5,3', stroke: COLORS.redStroke, marker: 'url(#arr-red)' })}
    ${labelPill(582, 286, '4b. 满员（名额仍为 0）', { size: 11, fill: COLORS.redText })}
    ${arrow('M 484 316 L 290 316', { dash: '5,3', stroke: COLORS.redStroke, marker: 'url(#arr-red)' })}
    ${labelPill(386, 306, '5b. 登记失败', { size: 11, fill: COLORS.redText })}
    ${arrow('M 288 334 L 96 334', { dash: '5,3', stroke: COLORS.redStroke, marker: 'url(#arr-red)' })}
    ${labelPill(190, 324, '6b. 显示满员（无新增记录）', { size: 11, fill: COLORS.redText })}
    `,
    'd083a',
  );

  // 19. final_bank:102 ANS — 工程网络图（CPM 关键路径 A->B->D->F）
  out['se_102_ans.svg'] = svgDoc(
    780,
    265,
    '参考答案图示 · 工程网络图（CPM 关键路径 A→B→D→F，总工期 14 天）',
    `
    <!-- Activity-on-Node (AoN) crisp boxes showing Activity / Duration / [ES, EF] -->
    ${box(38, 102, 108, 54, 'A（3 天）\nES=0, EF=3', { fill: COLORS.redFill, stroke: COLORS.redStroke, rx: 8, size: 11.5, textColor: COLORS.redText })}

    ${box(212, 42, 116, 54, 'B（4 天）\nES=3, EF=7', { fill: COLORS.redFill, stroke: COLORS.redStroke, rx: 8, size: 11.5, textColor: COLORS.redText })}
    ${box(400, 42, 118, 54, 'D（5 天）\nES=7, EF=12', { fill: COLORS.redFill, stroke: COLORS.redStroke, rx: 8, size: 11.5, textColor: COLORS.redText })}

    ${box(212, 162, 116, 54, 'C（2 天）\nES=3, EF=5', { fill: COLORS.nodeFill, stroke: COLORS.nodeStroke, rx: 8, size: 11.5 })}
    ${box(400, 162, 134, 54, 'E（4 天）\nES=5, EF=9 | TF=3', { fill: COLORS.amberFill, stroke: COLORS.amberStroke, rx: 8, size: 11.5, textColor: COLORS.amberText })}

    ${box(606, 102, 132, 54, 'F（2 天）\nES=12, EF=14', { fill: COLORS.redFill, stroke: COLORS.redStroke, rx: 8, size: 11.5, textColor: COLORS.redText })}

    <!-- Critical path arrows (red bold) -->
    ${arrow('M 146 116 L 210 74', { stroke: COLORS.redStroke, sw: 2.2, marker: 'url(#arr-red)' })}
    ${arrow('M 328 69 L 398 69', { stroke: COLORS.redStroke, sw: 2.2, marker: 'url(#arr-red)' })}
    ${arrow('M 518 74 L 604 116', { stroke: COLORS.redStroke, sw: 2.2, marker: 'url(#arr-red)' })}

    <!-- Non-critical path arrows -->
    ${arrow('M 146 142 L 210 184')}
    ${arrow('M 328 189 L 398 189')}
    ${arrow('M 534 184 L 604 142')}

    ${multiText(390, 238, '红线为关键路径：A(3) → B(4) → D(5) → F(2) = 14 天；E 总时差 = 12 - 9 = 3 天（E 延长 4 天则总工期增至 15 天）', { size: 11.5, weight: 600, fill: COLORS.text })}
    `,
    'd102a',
  );

  // 20. integrated_bank:N410 ANS — 三种基本控制结构流程图
  out['se_n410_ans.svg'] = svgDoc(
    800,
    250,
    '参考答案图示 · 结构化程序设计三种基本控制结构（单入口、单出口）',
    `
    <!-- (a) Sequence -->
    ${multiText(105, 24, '(a) 顺序结构', { size: 13, weight: 700, fill: COLORS.tealText })}
    ${arrow('M 105 42 L 105 66')}
    ${box(65, 68, 80, 34, 'A', { fill: COLORS.nodeFill })}
    ${arrow('M 105 102 L 105 128')}
    ${box(65, 130, 80, 34, 'B', { fill: COLORS.nodeFill })}
    ${arrow('M 105 164 L 105 198')}

    ${lineSeg(208, 20, 208, 224, { stroke: COLORS.frameStroke, dash: '4,4' })}

    <!-- (b) Selection -->
    ${multiText(340, 24, '(b) 选择结构 (IF-THEN-ELSE)', { size: 13, weight: 700, fill: COLORS.tealText })}
    ${arrow('M 340 42 L 340 60')}
    ${diamond(340, 84, 48, 22, '条件 P', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${arrow('M 292 84 L 266 84 L 266 122')}
    ${labelPill(268, 74, 'T', { size: 11, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 388 84 L 414 84 L 414 122')}
    ${labelPill(412, 74, 'F', { size: 11, fill: COLORS.redText, weight: 700 })}
    ${box(232, 124, 68, 32, 'A', { fill: COLORS.nodeFill })}
    ${box(380, 124, 68, 32, 'B', { fill: COLORS.nodeFill })}
    ${lineSeg(266, 156, 266, 178)}
    ${lineSeg(414, 156, 414, 178)}
    ${lineSeg(266, 178, 414, 178)}
    ${arrow('M 340 178 L 340 206')}

    ${lineSeg(474, 20, 474, 224, { stroke: COLORS.frameStroke, dash: '4,4' })}

    <!-- (c) Loop: WHILE-DO & DO-UNTIL -->
    ${multiText(638, 24, '(c) 循环结构（WHILE / DO-UNTIL）', { size: 13, weight: 700, fill: COLORS.tealText })}
    <!-- WHILE -->
    ${arrow('M 556 42 L 556 60')}
    ${diamond(556, 84, 42, 20, '条件 P', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${arrow('M 556 104 L 556 128')}
    ${labelPill(570, 114, 'T', { size: 10.5, fill: COLORS.tealText, weight: 700 })}
    ${box(522, 130, 68, 30, '循环体 A', { fill: COLORS.nodeFill, size: 11.5 })}
    ${arrow('M 556 160 L 556 176 L 496 176 L 496 52 L 554 52')}
    ${arrow('M 598 84 L 616 84 L 616 206')}
    ${labelPill(616, 72, 'F', { size: 10.5, fill: COLORS.redText, weight: 700 })}
    ${multiText(556, 218, '当型 WHILE-DO', { size: 11, fill: COLORS.muted })}

    <!-- DO-UNTIL -->
    ${arrow('M 716 42 L 716 66')}
    ${box(682, 68, 68, 30, '循环体 A', { fill: COLORS.nodeFill, size: 11.5 })}
    ${arrow('M 716 98 L 716 122')}
    ${diamond(716, 144, 42, 20, '条件 P', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${arrow('M 674 144 L 656 144 L 656 54 L 714 54')}
    ${labelPill(662, 132, 'F', { size: 10.5, fill: COLORS.redText, weight: 700 })}
    ${arrow('M 716 164 L 716 202')}
    ${labelPill(730, 180, 'T', { size: 10.5, fill: COLORS.tealText, weight: 700 })}
    ${multiText(716, 218, '直到型 DO-UNTIL', { size: 11, fill: COLORS.muted })}
    `,
    'dn410',
  );

  // 21. integrated_bank:N413 ANS1 — 原非结构化折半查找程序流程图
  out['se_n413_ans1.svg'] = svgDoc(
    720,
    584,
    '参考答案图示（1） · 原非结构化折半查找程序流程图（多处 GOTO 跳转）',
    `
    ${terminator(340, 30, 100, 30, '开始')}
    ${box(238, 68, 204, 32, 'I ← (START + FINISH) / 2', { fill: COLORS.nodeFill })}
    ${diamond(340, 134, 96, 24, 'TABLE(I) = ITEM', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${diamond(340, 202, 96, 24, 'TABLE(I) < ITEM', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${box(144, 248, 128, 32, 'START ← I + 1', { fill: '#FFFFFF' })}
    ${box(408, 248, 132, 32, 'FINISH ← I - 1', { fill: '#FFFFFF' })}
    ${diamond(340, 336, 104, 24, 'FINISH - START > 1', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${diamond(340, 400, 106, 22, 'TABLE(START) = ITEM', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${diamond(340, 460, 108, 22, 'TABLE(FINISH) = ITEM', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${box(286, 502, 108, 30, 'FLAG ← 0', { fill: '#FFFFFF' })}
    ${box(576, 502, 108, 30, 'FLAG ← 1', { fill: COLORS.redFill, stroke: COLORS.redStroke })}
    ${terminator(340, 556, 100, 30, '结束')}

    <!-- Main vertical spine -->
    ${arrow('M 340 45 L 340 66')}
    ${arrow('M 340 100 L 340 109')}
    ${arrow('M 340 158 L 340 177')}
    ${labelPill(354, 168, 'F', { size: 11 })}

    <!-- TABLE(I) < ITEM branches -->
    ${arrow('M 244 202 L 208 202 L 208 246')}
    ${labelPill(218, 192, 'T', { size: 11, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 436 202 L 474 202 L 474 246')}
    ${labelPill(462, 192, 'F', { size: 11 })}
    ${lineSeg(208, 280, 208, 296)}
    ${lineSeg(474, 280, 474, 296)}
    ${lineSeg(208, 296, 474, 296)}
    ${arrow('M 340 296 L 340 311')}

    <!-- Loop back (GOTO LOOP) -->
    ${arrow('M 236 336 L 78 336 L 78 56 L 338 56', { stroke: COLORS.redStroke, marker: 'url(#arr-red)' })}
    ${labelPill(148, 322, 'T (GOTO LOOP)', { size: 11, fill: COLORS.redText, weight: 700 })}

    <!-- Downward checks -->
    ${arrow('M 340 360 L 340 377')}
    ${labelPill(354, 368, 'F', { size: 11 })}
    ${arrow('M 340 422 L 340 437')}
    ${labelPill(354, 430, 'F', { size: 11 })}
    ${arrow('M 340 482 L 340 500')}
    ${labelPill(354, 491, 'F', { size: 11 })}
    ${arrow('M 340 532 L 340 540')}

    <!-- GOTO FOUND shortcuts to FLAG=1 -->
    ${arrow('M 436 134 L 630 134 L 630 500', { stroke: COLORS.redStroke, marker: 'url(#arr-red)' })}
    ${labelPill(538, 122, 'T (GOTO FOUND)', { size: 11, fill: COLORS.redText, weight: 700 })}
    ${arrow('M 446 400 L 628 400', { stroke: COLORS.redStroke, marker: 'url(#arr-red)' })}
    ${labelPill(534, 388, 'T (GOTO FOUND)', { size: 10.5, fill: COLORS.redText })}
    ${arrow('M 448 460 L 628 460', { stroke: COLORS.redStroke, marker: 'url(#arr-red)' })}
    ${labelPill(534, 448, 'T (GOTO FOUND)', { size: 10.5, fill: COLORS.redText })}
    ${arrow('M 630 532 L 630 556 L 392 556')}
    `,
    'dn413a',
  );

  // 22. integrated_bank:N413 ANS2 — 结构化改造后折半查找流程图
  out['se_n413_ans2.svg'] = svgDoc(
    800,
    475,
    '参考答案图示（2） · 改造后的结构化折半查找流程图（引入 FLAG，消除全部 GOTO）',
    `
    <!-- Left column: Structured DO-WHILE loop -->
    ${terminator(216, 26, 96, 28, '开始')}
    ${box(160, 58, 112, 26, 'FLAG ← 0', { fill: COLORS.tealFill, stroke: COLORS.tealStroke })}
    ${box(116, 100, 200, 26, 'I ← (START + FINISH) / 2', { fill: COLORS.nodeFill })}
    ${diamond(216, 158, 76, 22, 'TABLE(I) = ITEM', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}

    <!-- T branch (left): FLAG <- 1 -->
    ${box(50, 210, 86, 28, 'FLAG ← 1', { fill: COLORS.greenFill, stroke: COLORS.greenStroke })}

    <!-- F branch (right): nested IF TABLE(I) < ITEM -->
    ${diamond(304, 224, 68, 20, 'TABLE(I) < ITEM', { fill: COLORS.amberFill, stroke: COLORS.amberStroke, size: 10.5 })}
    ${box(172, 274, 102, 26, 'START ← I + 1', { fill: '#FFFFFF', size: 11.5 })}
    ${box(324, 274, 104, 26, 'FINISH ← I - 1', { fill: '#FFFFFF', size: 11.5 })}

    ${diamond(216, 378, 122, 26, 'FINISH-START > 1\nAND FLAG = 0', { fill: COLORS.tealFill, stroke: COLORS.tealStroke, size: 11 })}

    <!-- Connectors left -->
    ${arrow('M 216 40 L 216 56')}
    ${arrow('M 216 84 L 216 98')}
    ${arrow('M 216 126 L 216 135')}

    <!-- TABLE(I) = ITEM -> T (FLAG<-1) / F (TABLE(I)<ITEM) -->
    ${arrow('M 140 158 L 93 158 L 93 208')}
    ${labelPill(108, 146, 'T', { size: 10.5, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 292 158 L 304 158 L 304 203')}
    ${labelPill(314, 146, 'F', { size: 10.5 })}

    <!-- TABLE(I) < ITEM -> T (START) / F (FINISH) -->
    ${arrow('M 236 224 L 223 224 L 223 272')}
    ${labelPill(220, 212, 'T', { size: 10.5, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 372 224 L 376 224 L 376 272')}
    ${labelPill(382, 212, 'F', { size: 10.5 })}

    <!-- Inner IF merge & outer IF merge into loop condition -->
    ${lineSeg(223, 300, 223, 316)}
    ${lineSeg(376, 300, 376, 316)}
    ${lineSeg(223, 316, 376, 316)}
    ${lineSeg(304, 316, 304, 332)}
    ${lineSeg(93, 238, 93, 332)}
    ${lineSeg(93, 332, 304, 332)}
    ${arrow('M 216 332 L 216 351')}

    <!-- Structured loop-back -->
    ${arrow('M 94 378 L 28 378 L 28 90 L 214 90', { stroke: COLORS.tealStroke, sw: 1.7, marker: 'url(#arr-teal)' })}
    ${labelPill(62, 362, 'T (继续循环)', { size: 10.5, fill: COLORS.tealText, weight: 700 })}

    <!-- Right column: Post-loop boundary check (when loop ends with FLAG=0) -->
    ${arrow('M 338 378 L 444 378 L 444 86 L 594 86 L 594 110')}
    ${labelPill(394, 364, 'F (退出循环)', { size: 10.5, fill: COLORS.line, weight: 700 })}

    ${diamond(594, 134, 106, 22, 'TABLE(START) = ITEM', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${box(542, 174, 104, 28, 'FLAG ← 1', { fill: COLORS.greenFill, stroke: COLORS.greenStroke })}
    ${diamond(594, 246, 110, 22, 'TABLE(FINISH) = ITEM', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${box(542, 288, 104, 28, 'FLAG ← 1', { fill: COLORS.greenFill, stroke: COLORS.greenStroke })}
    ${terminator(594, 366, 106, 30, 'EXIT / 结束')}

    ${arrow('M 594 156 L 594 172')}
    ${labelPill(608, 163, 'T', { size: 10.5, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 700 134 L 746 134 L 746 214 L 594 214 L 594 223')}
    ${labelPill(726, 124, 'F', { size: 10.5 })}
    ${arrow('M 594 202 L 594 223')}

    ${arrow('M 594 268 L 594 286')}
    ${labelPill(608, 276, 'T', { size: 10.5, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 704 246 L 746 246 L 746 334 L 594 334 L 594 350')}
    ${labelPill(726, 236, 'F', { size: 10.5 })}
    ${arrow('M 594 316 L 594 350')}

    ${multiText(400, 444, '特点：全程仅使用顺序、IF-THEN-ELSE 选择、DO-WHILE 循环三种结构，每个控制块严格单入口单出口。', { size: 11.5, weight: 600, fill: COLORS.tealText })}
    `,
    'dn413b',
  );

  // 23. integrated_bank:N414 ANS1 — 超市销售系统 E-R 图 & 用例图
  out['se_n414_er_uc.svg'] = svgDoc(
    820,
    315,
    '参考答案图示（1） · 超市销售管理系统 E-R 图（左）与 UML 用例图（右）',
    `
    ${multiText(210, 24, '一、实体-联系图（E-R 图）', { size: 13, weight: 700, fill: COLORS.tealText })}
    ${lineSeg(420, 18, 420, 294, { stroke: COLORS.frameStroke, dash: '5,4' })}
    ${multiText(620, 24, '二、UML 用例图', { size: 13, weight: 700, fill: COLORS.tealText })}

    <!-- ER Diagram (Left) -->
    ${entityNode(30, 56, 94, 34, '销售经理', { fill: COLORS.nodeFill })}
    ${entityNode(30, 146, 94, 34, '售货员', { fill: COLORS.nodeFill })}
    ${entityNode(30, 236, 102, 34, '财务管理部门', { fill: COLORS.nodeFill, size: 11.5 })}

    ${diamond(182, 73, 30, 18, '查询', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${diamond(182, 163, 30, 18, '登记', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${diamond(182, 253, 30, 18, '查询', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}

    ${entityNode(262, 142, 92, 42, '销售记录', { fill: COLORS.tealFill, stroke: COLORS.tealStroke })}
    ${diamond(308, 224, 30, 18, '包含', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${entityNode(262, 262, 92, 32, '商品', { fill: COLORS.nodeFill })}

    ${lineSeg(124, 73, 152, 73)}
    ${lineSeg(212, 73, 308, 73)}
    ${lineSeg(308, 73, 308, 142)}
    ${labelPill(238, 63, '1 : N', { size: 10.5 })}

    ${lineSeg(124, 163, 152, 163)}
    ${lineSeg(212, 163, 262, 163)}
    ${labelPill(236, 150, '1:N', { size: 10.5 })}

    ${lineSeg(132, 253, 152, 253)}
    ${lineSeg(212, 253, 240, 253)}
    ${lineSeg(240, 253, 240, 174)}
    ${lineSeg(240, 174, 262, 174)}
    ${labelPill(226, 204, '1:N', { size: 10.5 })}

    ${lineSeg(308, 184, 308, 206)}
    ${lineSeg(308, 242, 308, 262)}
    ${labelPill(334, 200, 'M:N', { size: 10.5 })}

    <!-- Use Case Diagram (Right) -->
    ${box(540, 44, 250, 246, '', { fill: '#FFFFFF', stroke: COLORS.line, rx: 6 })}
    ${multiText(665, 62, '超市销售管理系统', { size: 12.5, weight: 700, fill: COLORS.line })}

    ${actor(472, 92, '销售经理', { size: 11.5 })}
    ${actor(472, 172, '售货员', { size: 11.5 })}
    ${actor(472, 252, '财务管理部门', { size: 11 })}

    ${ellipseNode(665, 102, 88, 24, '查询本店销售情况', { fill: COLORS.nodeFill })}
    ${ellipseNode(665, 176, 88, 24, '登记销售商品与价格', { fill: COLORS.nodeFill })}
    ${ellipseNode(665, 250, 88, 24, '查询年度业务报表', { fill: COLORS.nodeFill })}

    ${lineSeg(490, 96, 577, 102)}
    ${lineSeg(490, 174, 577, 176)}
    ${lineSeg(490, 252, 577, 250)}
    `,
    'dn414a',
  );

  // 24. integrated_bank:N414 ANS2 — 超市销售系统类图 + 时序图 + 活动图
  out['se_n414_class_dyn.svg'] = svgDoc(
    820,
    360,
    '参考答案图示（2） · 超市销售系统 UML 类图（左）、时序图（右上）与活动图（右下）',
    `
    ${multiText(198, 22, '三、UML 类图', { size: 12.5, weight: 700, fill: COLORS.tealText })}
    ${lineSeg(400, 16, 400, 344, { stroke: COLORS.frameStroke, dash: '5,4' })}

    <!-- Class Diagram -->
    ${umlClass(22, 42, 126, '售货员', ['- 工号, 姓名'], ['+ 登记销售()']).svg}
    ${umlClass(22, 152, 126, '销售经理', ['- 姓名, 门店'], ['+ 查询销售情况()']).svg}
    ${umlClass(22, 260, 126, '财务管理部门', ['- 部门名, 负责人'], ['+ 查询年度报表()']).svg}

    ${umlClass(216, 70, 158, '销售记录', ['- 记录号, 日期', '- 销售量, 总金额'], ['+ 生成报表()']).svg}
    ${umlClass(216, 224, 158, '商品', ['- 商品号, 名称', '- 单价, 库存量'], ['+ 查询信息()']).svg}

    ${lineSeg(148, 86, 216, 106)}
    ${labelPill(182, 82, '1..*', { size: 10.5 })}
    ${lineSeg(148, 192, 216, 146)}
    ${lineSeg(148, 294, 216, 166)}
    ${lineSeg(295, 166, 295, 224)}
    ${labelPill(316, 194, '1..* : 1..*', { size: 10.5 })}

    <!-- Top Right: Sequence Diagram -->
    ${multiText(610, 22, '四、售货登记时序图', { size: 12.5, weight: 700, fill: COLORS.tealText })}
    ${box(436, 40, 74, 26, '售货员', { fill: COLORS.nodeFill, rx: 4, size: 11.5 })}
    ${box(572, 40, 82, 26, '销售系统', { fill: COLORS.nodeFill, rx: 4, size: 11.5 })}
    ${box(714, 40, 82, 26, '库存/记录', { fill: COLORS.nodeFill, rx: 4, size: 11.5 })}
    ${lineSeg(473, 66, 473, 184, { dash: '4,3', stroke: COLORS.muted })}
    ${lineSeg(613, 66, 613, 184, { dash: '4,3', stroke: COLORS.muted })}
    ${lineSeg(755, 66, 755, 184, { dash: '4,3', stroke: COLORS.muted })}

    ${arrow('M 473 90 L 611 90')}
    ${labelPill(542, 79, '1. 选择商品与价格', { size: 10.5 })}
    ${arrow('M 613 116 L 753 116')}
    ${labelPill(684, 105, '2. 生成记录/扣库存', { size: 10.5 })}
    ${arrow('M 755 142 L 615 142', { dash: '4,3' })}
    ${labelPill(684, 131, '3. 确认保存', { size: 10.5 })}
    ${arrow('M 613 168 L 475 168', { dash: '4,3' })}
    ${labelPill(542, 157, '4. 返回销售小票', { size: 10.5 })}

    ${lineSeg(416, 198, 804, 198, { stroke: COLORS.frameStroke, dash: '5,4' })}

    <!-- Bottom Right: Activity Diagram -->
    ${multiText(610, 218, '五、售货登记活动图', { size: 12.5, weight: 700, fill: COLORS.tealText })}
    ${stateInit(436, 264)}
    ${arrow('M 443 264 L 464 264')}
    ${processNode(466, 246, 86, 36, '选择商品\n录入价格', { size: 11 })}
    ${arrow('M 552 264 L 574 264')}
    ${processNode(576, 246, 86, 36, '计算总价\n生成记录', { size: 11 })}
    ${arrow('M 662 264 L 684 264')}
    ${processNode(686, 246, 78, 36, '更新库存\n打印小票', { size: 11 })}
    ${arrow('M 764 264 L 780 264')}
    ${stateFinal(792, 264)}
    `,
    'dn414b',
  );

  // 25. integrated_bank:N415 ANS1 — 图书管理系统 E-R 图 & UML 用例图
  out['se_n415_er_uc.svg'] = svgDoc(
    820,
    295,
    '参考答案图示（1） · 图书管理系统 E-R 图（左）与 UML 用例图（右）',
    `
    ${multiText(205, 22, '一、实体-联系图（E-R 图）', { size: 13, weight: 700, fill: COLORS.tealText })}
    ${lineSeg(415, 16, 415, 274, { stroke: COLORS.frameStroke, dash: '5,4' })}
    ${multiText(618, 22, '二、UML 用例图', { size: 13, weight: 700, fill: COLORS.tealText })}

    <!-- ER -->
    ${entityNode(32, 68, 84, 38, '学生', { fill: COLORS.nodeFill })}
    ${diamond(174, 87, 32, 20, '借/预', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${entityNode(268, 68, 96, 38, '借阅记录', { fill: COLORS.tealFill, stroke: COLORS.tealStroke })}

    ${entityNode(32, 198, 94, 38, '图书管理员', { fill: COLORS.nodeFill, size: 11.5 })}
    ${diamond(174, 217, 34, 20, '登记/查', { fill: COLORS.amberFill, stroke: COLORS.amberStroke, size: 11 })}
    ${diamond(316, 152, 32, 20, '对应', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${entityNode(268, 198, 96, 38, '图书', { fill: COLORS.nodeFill })}

    ${lineSeg(116, 87, 142, 87)}
    ${lineSeg(206, 87, 268, 87)}
    ${labelPill(236, 74, '1 : N', { size: 10.5 })}

    ${lineSeg(126, 217, 140, 217)}
    ${lineSeg(208, 217, 232, 217)}
    ${lineSeg(232, 217, 232, 100)}
    ${lineSeg(232, 100, 268, 100)}
    ${labelPill(218, 152, '1:N', { size: 10.5 })}

    ${lineSeg(316, 106, 316, 132)}
    ${lineSeg(316, 172, 316, 198)}
    ${labelPill(374, 152, 'N : 1', { size: 10.5 })}

    <!-- Use Case -->
    ${box(534, 42, 256, 234, '', { fill: '#FFFFFF', stroke: COLORS.line, rx: 6 })}
    ${multiText(662, 58, '图书管理系统', { size: 12.5, weight: 700, fill: COLORS.line })}

    ${actor(466, 104, '学生', { size: 12 })}
    ${actor(466, 214, '图书管理员', { size: 11.5 })}

    ${ellipseNode(662, 86, 86, 19, '查询个人借阅情况', { fill: COLORS.nodeFill })}
    ${ellipseNode(662, 128, 86, 19, '查询未出借图书', { fill: COLORS.nodeFill })}
    ${ellipseNode(662, 170, 86, 19, '预约借书', { fill: COLORS.nodeFill })}
    ${ellipseNode(662, 212, 86, 19, '登记学生借书', { fill: COLORS.tealFill, stroke: COLORS.tealStroke })}
    ${ellipseNode(662, 254, 86, 19, '查询所有借书情况', { fill: COLORS.tealFill, stroke: COLORS.tealStroke })}

    ${lineSeg(484, 100, 576, 86)}
    ${lineSeg(484, 108, 576, 128)}
    ${lineSeg(484, 116, 576, 170)}
    ${lineSeg(484, 214, 576, 212)}
    ${lineSeg(484, 222, 576, 254)}
    `,
    'dn415a',
  );

  // 26. integrated_bank:N415 ANS2 — 图书管理系统类图 & 活动图
  out['se_n415_class_act.svg'] = svgDoc(
    820,
    315,
    '参考答案图示（2） · 图书管理系统 UML 类图（左）与借书活动图（右）',
    `
    ${multiText(218, 22, '三、UML 类图', { size: 12.5, weight: 700, fill: COLORS.tealText })}
    ${lineSeg(442, 16, 442, 296, { stroke: COLORS.frameStroke, dash: '5,4' })}
    ${multiText(632, 22, '四、借书流程活动图', { size: 12.5, weight: 700, fill: COLORS.tealText })}

    <!-- Class Diagram -->
    ${umlClass(22, 46, 164, '学生', ['- 学号, 姓名'], ['+ 查询个人借阅()', '+ 预约借书()']).svg}
    ${umlClass(242, 46, 176, '借阅记录', ['- 借阅号, 借阅日期', '- 归还状态'], ['+ 查询借阅详情()']).svg}
    ${umlClass(22, 184, 164, '图书管理员', ['- 工号, 姓名'], ['+ 登记借书()', '+ 查询所有借阅()']).svg}
    ${umlClass(242, 184, 176, '图书', ['- 书号, 书名', '- 借出状态'], ['+ 查询可借状态()']).svg}

    ${lineSeg(186, 94, 242, 94)}
    ${labelPill(214, 82, '1 : 0..*', { size: 10.5 })}
    ${lineSeg(186, 224, 214, 224)}
    ${lineSeg(214, 224, 214, 122)}
    ${lineSeg(214, 122, 242, 122)}
    ${lineSeg(330, 142, 330, 184)}
    ${labelPill(354, 162, '0..* : 1', { size: 10.5 })}

    <!-- Activity Diagram -->
    ${stateInit(584, 48)}
    ${arrow('M 584 55 L 584 72')}
    ${processNode(510, 74, 148, 32, '学生查询未出借图书', { size: 11.5 })}
    ${arrow('M 584 106 L 584 122')}
    ${diamond(584, 144, 54, 20, '图书可借？', { fill: COLORS.amberFill, stroke: COLORS.amberStroke, size: 11 })}

    ${arrow('M 638 144 L 748 144 L 748 276 L 598 276')}
    ${labelPill(704, 132, '[否] 提示不可借', { size: 10.5, fill: COLORS.redText })}

    ${arrow('M 584 164 L 584 182')}
    ${labelPill(602, 172, '[是]', { size: 10.5, fill: COLORS.tealText, weight: 700 })}
    ${processNode(500, 184, 168, 30, '学生预约 / 管理员登记借书', { size: 11 })}
    ${arrow('M 584 214 L 584 228')}
    ${processNode(510, 230, 148, 28, '更新图书借出状态', { size: 11 })}
    ${arrow('M 584 258 L 584 266')}
    ${stateFinal(584, 276)}
    `,
    'dn415b',
  );

  // 27. integrated_bank:N417 ANS — 储户存折取款系统 UML 类图
  out['se_n417_ans.svg'] = svgDoc(
    780,
    275,
    '参考答案图示 · 储户存折取款系统核心类图（含主要属性与操作）',
    `
    ${umlClass(28, 36, 178, '储户', ['- 账号: String', '- 用户名: String', '- 密码: String(6-18位)'], ['+ 填写取款单()', '+ 查询存款()', '+ 领取现金()']).svg}
    ${umlClass(286, 36, 184, '取款单', ['- 单号: String', '- 账号: String', '- 取款金额: Decimal', '- 日期: Date'], ['+ 核对信息()', '+ 生成付款通知()']).svg}
    ${umlClass(548, 36, 204, '账卡', ['- 账号: String', '- 用户名: String', '- 密码: String(6-18位)', '- 当前余额: Decimal'], ['+ 验证账号()', '+ 验证密码()', '+ 校验取款单与存折()', '+ 更新账卡()']).svg}

    ${lineSeg(206, 118, 286, 118)}
    ${labelPill(246, 102, '填写 1:0..*', { size: 11 })}
    ${lineSeg(470, 118, 548, 118)}
    ${labelPill(509, 102, '核验 0..*:1', { size: 11 })}

    ${multiText(390, 248, '其他候选类：存折（账号/余额明细）、储户存款数据库（持久化账户记录）、出纳/付款处理（执行现金付款）', { size: 11.5, fill: COLORS.muted })}
    `,
    'dn417',
  );

  // 28. integrated_bank:N418 ANS1 — 关键字匹配伪码程序流程图
  out['se_n418_ans1.svg'] = svgDoc(
    760,
    460,
    '参考答案图示（1） · 关键字匹配伪码程序流程图（标出 GOTO OUTPUT 双入口）',
    `
    ${terminator(240, 24, 92, 28, '开始')}
    ${parallelogram(240, 70, 188, 28, 'INPUT N, KEYWORD(S)')}
    ${box(170, 110, 140, 32, 'I = 0 ; MATCH = 0', { fill: COLORS.nodeFill })}
    ${diamond(240, 174, 72, 22, 'I <= T', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${box(192, 218, 96, 26, 'I = I + 1', { fill: '#FFFFFF' })}
    ${diamond(240, 274, 88, 22, 'WORD = KEYWORD', { fill: COLORS.amberFill, stroke: COLORS.amberStroke, size: 11 })}
    ${box(156, 318, 168, 36, 'MATCH = MATCH + 1\nSTORE IN BUFFER', { fill: '#FFFFFF', size: 11 })}
    ${diamond(240, 392, 72, 22, 'MATCH = N', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}

    <!-- Right side: IF N=0 ELSE OUTPUT -->
    ${diamond(572, 174, 62, 22, 'N = 0', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${box(634, 246, 110, 36, 'PRINT\n"NO MATCH"', { fill: '#FFFFFF', size: 11 })}
    ${box(456, 246, 146, 40, 'OUTPUT: 打印缓冲区\n（存在两个入口！）', { fill: COLORS.redFill, stroke: COLORS.redStroke, size: 11, textColor: COLORS.redText })}
    ${terminator(572, 344, 96, 28, '结束')}

    <!-- Arrows -->
    ${arrow('M 240 38 L 240 55')}
    ${arrow('M 240 84 L 240 108')}
    ${arrow('M 240 142 L 240 151')}
    ${arrow('M 240 196 L 240 216')}
    ${labelPill(254, 204, 'T', { size: 10.5, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 240 244 L 240 251')}
    ${arrow('M 240 296 L 240 316')}
    ${labelPill(254, 304, 'T', { size: 10.5, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 240 354 L 240 369')}
    ${arrow('M 328 274 L 368 274 L 368 362 L 240 362 L 240 369')}
    ${labelPill(354, 264, 'F', { size: 10.5 })}

    <!-- Loop back -->
    ${arrow('M 168 392 L 74 392 L 74 150 L 238 150')}
    ${labelPill(116, 380, 'F (继续循环)', { size: 10.5 })}

    <!-- GOTO OUTPUT (red!) -->
    ${arrow('M 312 392 L 424 392 L 424 266 L 454 266', { stroke: COLORS.redStroke, sw: 1.9, marker: 'url(#arr-red)' })}
    ${labelPill(374, 406, 'T (GOTO OUTPUT)', { size: 10.5, fill: COLORS.redText, weight: 700 })}

    <!-- I<=T False -> N=0 -->
    ${arrow('M 312 174 L 508 174')}
    ${labelPill(406, 162, 'F (退出循环)', { size: 10.5 })}
    ${arrow('M 634 174 L 689 174 L 689 244')}
    ${labelPill(674, 162, 'T', { size: 10.5, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 572 196 L 572 224 L 529 224 L 529 244')}
    ${labelPill(556, 210, 'F', { size: 10.5 })}
    ${arrow('M 529 286 L 529 312 L 572 312 L 572 328')}
    ${arrow('M 689 282 L 689 312 L 572 312 L 572 328')}
    `,
    'dn418a',
  );

  // 29. integrated_bank:N418 ANS2 — 关键字匹配程序控制流图（13结点16边，V(G)=5）
  out['se_n418_ans2.svg'] = svgDoc(
    740,
    430,
    '参考答案图示（2） · 程序控制流图（13 结点、16 条边，V(G) = 16 − 13 + 2 = 5）',
    `
    ${circleProc(220, 32, 16, '1', { fill: COLORS.greenFill, stroke: COLORS.greenStroke })}
    ${circleProc(220, 76, 16, '2', { fill: '#FFFFFF' })}
    ${circleProc(220, 120, 16, '3', { fill: '#FFFFFF' })}
    ${circleProc(220, 166, 16, '4', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${circleProc(220, 214, 16, '5', { fill: '#FFFFFF' })}
    ${circleProc(220, 260, 16, '6', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${circleProc(220, 306, 16, '7', { fill: '#FFFFFF' })}
    ${circleProc(220, 352, 16, '8', { fill: '#FFFFFF' })}
    ${circleProc(220, 398, 16, '9', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}

    ${circleProc(470, 166, 16, '10', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${circleProc(470, 252, 16, '11', { fill: COLORS.redFill, stroke: COLORS.redStroke })}
    ${circleProc(574, 252, 16, '12', { fill: '#FFFFFF' })}
    ${circleProc(470, 338, 16, '13', { fill: COLORS.greenFill, stroke: COLORS.greenStroke })}

    <!-- Spine 1..9 -->
    ${arrow('M 220 48 L 220 59')}
    ${arrow('M 220 92 L 220 103')}
    ${arrow('M 220 136 L 220 149')}
    ${arrow('M 220 182 L 220 197')}
    ${arrow('M 220 230 L 220 243')}
    ${arrow('M 220 276 L 220 289')}
    ${arrow('M 220 322 L 220 335')}
    ${arrow('M 220 368 L 220 381')}

    <!-- 6 -> 9 skip (WORD != KEYWORD) -->
    ${arrow('M 236 260 L 296 260 L 296 376 L 234 390')}
    <!-- 9 -> 4 loop back -->
    ${arrow('M 204 398 L 118 398 L 118 166 L 202 166')}
    <!-- 9 -> 11 GOTO OUTPUT -->
    ${arrow('M 236 398 L 368 398 L 368 252 L 452 252', { stroke: COLORS.redStroke, marker: 'url(#arr-red)' })}
    <!-- 4 -> 10 -->
    ${arrow('M 236 166 L 452 166')}
    <!-- 10 -> 11 & 10 -> 12 -->
    ${arrow('M 470 182 L 470 234')}
    ${arrow('M 484 176 L 564 240')}
    <!-- 11 -> 13 & 12 -> 13 -->
    ${arrow('M 470 268 L 470 320')}
    ${arrow('M 564 264 L 484 328')}

    <!-- Legend -->
    ${multiText(510, 88, '判定结点（橙色，P = 4）：\n4 (I<=T)、6 (WORD=KEYWORD)、\n9 (MATCH=N)、10 (N=0)\n\n边数 E = 16，结点数 N = 13\nV(G) = E − N + 2 = 16 − 13 + 2 = 5\n复核：V(G) = P + 1 = 4 + 1 = 5', { size: 11.5, fill: COLORS.text, anchor: 'start', lineH: 17 })}
    `,
    'dn418b',
  );

  // 30. integrated_bank:N420 ANS — IF M>=10 / IF N>=20 程序流程图与 4 条路径
  out['se_n420_ans.svg'] = svgDoc(
    740,
    330,
    '参考答案图示 · 程序流程图与 4 条执行路径（语句覆盖 2 组 / 路径覆盖 4 组）',
    `
    ${terminator(250, 26, 92, 26, 'START')}
    ${parallelogram(250, 66, 134, 26, 'INPUT (M, N)')}
    ${diamond(250, 118, 60, 22, 'M >= 10', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${box(106, 152, 86, 26, 'X := 10', { fill: COLORS.nodeFill })}
    ${box(308, 152, 86, 26, 'X := 1', { fill: COLORS.nodeFill })}

    ${diamond(250, 212, 60, 22, 'N >= 20', { fill: COLORS.amberFill, stroke: COLORS.amberStroke })}
    ${box(106, 246, 86, 26, 'Y := 20', { fill: COLORS.nodeFill })}
    ${box(308, 246, 86, 26, 'Y := 2', { fill: COLORS.nodeFill })}
    ${terminator(250, 304, 136, 26, 'PRINT(X,Y) / STOP')}

    ${arrow('M 250 39 L 250 52')}
    ${arrow('M 250 79 L 250 95')}
    ${arrow('M 190 118 L 149 118 L 149 150')}
    ${labelPill(162, 108, 'T', { size: 10.5, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 310 118 L 351 118 L 351 150')}
    ${labelPill(338, 108, 'F', { size: 10.5, fill: COLORS.redText, weight: 700 })}
    ${arrow('M 149 178 L 149 188 L 250 188 L 250 190')}
    ${arrow('M 351 178 L 351 188 L 250 188 L 250 190')}

    ${arrow('M 190 212 L 149 212 L 149 244')}
    ${labelPill(162, 202, 'T', { size: 10.5, fill: COLORS.tealText, weight: 700 })}
    ${arrow('M 310 212 L 351 212 L 351 244')}
    ${labelPill(338, 202, 'F', { size: 10.5, fill: COLORS.redText, weight: 700 })}
    ${arrow('M 149 272 L 149 282 L 250 282 L 250 290')}
    ${arrow('M 351 272 L 351 282 L 250 282 L 250 290')}

    <!-- Right summary box -->
    ${box(446, 48, 268, 224, '', { fill: '#FFFFFF', stroke: COLORS.frameStroke, rx: 8 })}
    ${multiText(462, 74, '覆盖用例汇总：', { size: 12.5, weight: 700, fill: COLORS.tealText, anchor: 'start' })}
    ${multiText(462, 114, '• 语句覆盖（2 组即可覆盖 4 条赋值）：\n  ① M=10, N=20 → X=10, Y=20 (T→T)\n  ② M=9,  N=19 → X=1,  Y=2  (F→F)', { size: 11.5, fill: COLORS.text, anchor: 'start', lineH: 18 })}
    ${multiText(462, 204, '• 路径覆盖（2×2 = 4 条路径）：\n  ① T→T：M=10, N=20 → (10, 20)\n  ② T→F：M=10, N=19 → (10, 2)\n  ③ F→T：M=9,  N=20 → (1, 20)\n  ④ F→F：M=9,  N=19 → (1, 2)', { size: 11.5, fill: COLORS.text, anchor: 'start', lineH: 18 })}
    `,
    'dn420',
  );

  return out;
}
