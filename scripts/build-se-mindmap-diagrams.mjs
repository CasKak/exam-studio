#!/usr/bin/env node
/**
 * Builds crisp, self-contained inline SVG vector diagrams for all worked examples
 * and key models in seed/mindmaps/se_jichao_mindmap.json (bumping version to 1.1.0).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const seedPath = path.resolve(__dirname, '../seed/mindmaps/se_jichao_mindmap.json');

let svgSeq = 0;

function svgWrap(w, h, rawBody) {
  const p = `mmd${++svgSeq}`;
  const defs = `<defs>
  <marker id="${p}-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
    <path d="M 0 1 L 10 5 L 0 9 z" fill="#334155"/>
  </marker>
  <marker id="${p}-arr-teal" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
    <path d="M 0 1 L 10 5 L 0 9 z" fill="#0F766E"/>
  </marker>
  <marker id="${p}-arr-red" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
    <path d="M 0 1 L 10 5 L 0 9 z" fill="#DC2626"/>
  </marker>
  <marker id="${p}-tri-open" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="9" markerHeight="9" orient="auto">
    <path d="M 1 1 L 11 6 L 1 11 z" fill="#FFFFFF" stroke="#334155" stroke-width="1.5"/>
  </marker>
  <marker id="${p}-open-arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">
    <path d="M 1 1 L 9 5 L 1 9" fill="none" stroke="#334155" stroke-width="1.6"/>
  </marker>
</defs>`;
  const body = rawBody
    .replaceAll('url(#arr)', `url(#${p}-arr)`)
    .replaceAll('url(#arr-teal)', `url(#${p}-arr-teal)`)
    .replaceAll('url(#arr-red)', `url(#${p}-arr-red)`)
    .replaceAll('url(#tri-open)', `url(#${p}-tri-open)`)
    .replaceAll('url(#open-arr)', `url(#${p}-open-arr)`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" style="max-width:${w}px;height:auto;display:block;font-family:'PingFang SC','Microsoft YaHei',sans-serif;">${defs}<rect x="0" y="0" width="${w}" height="${h}" rx="8" fill="#FFFFFF"/>${body}</svg>`;
}

/** Map of nodeId -> MindMapDiagram[] */
const DIAGRAMS_BY_NODE = {
  'ch2-sysflow-ex1': [
    {
      id: 'diag-sysflow-ex1',
      title: '系统流程图例题 1 答案：教师成绩单登记',
      caption: '个人/单位用椭圆，单据用波浪底框，处理用矩形，账簿用圆柱存储符',
      svg: svgWrap(
        560,
        118,
        `
        <ellipse cx="52" cy="56" rx="36" ry="22" fill="#ECFDF5" stroke="#059669" stroke-width="1.8"/>
        <text x="52" y="61" text-anchor="middle" font-size="13" font-weight="700" fill="#064E3B">教师</text>
        <line x1="88" y1="56" x2="122" y2="56" stroke="#334155" stroke-width="1.6" marker-end="url(#arr)"/>
        <path d="M126,34 L206,34 L206,72 Q186,84 166,74 Q146,64 126,76 Z" fill="#FFFBEB" stroke="#D97706" stroke-width="1.8"/>
        <text x="166" y="57" text-anchor="middle" font-size="13" font-weight="700" fill="#78350F">成绩单</text>
        <line x1="206" y1="56" x2="240" y2="56" stroke="#334155" stroke-width="1.6" marker-end="url(#arr)"/>
        <ellipse cx="284" cy="56" rx="40" ry="22" fill="#ECFDF5" stroke="#059669" stroke-width="1.8"/>
        <text x="284" y="61" text-anchor="middle" font-size="13" font-weight="700" fill="#064E3B">运行科</text>
        <line x1="324" y1="56" x2="356" y2="56" stroke="#334155" stroke-width="1.6" marker-end="url(#arr)"/>
        <rect x="360" y="36" width="70" height="40" rx="4" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.8"/>
        <text x="395" y="61" text-anchor="middle" font-size="13" font-weight="700" fill="#1E3A8A">登记</text>
        <line x1="430" y1="56" x2="462" y2="56" stroke="#334155" stroke-width="1.6" marker-end="url(#arr)"/>
        <path d="M466,38 C466,30 538,30 538,38 L538,76 C538,84 466,84 466,76 Z" fill="#F5F3FF" stroke="#7C3AED" stroke-width="1.8"/>
        <ellipse cx="502" cy="38" rx="36" ry="7" fill="#EDE9FE" stroke="#7C3AED" stroke-width="1.5"/>
        <text x="502" y="64" text-anchor="middle" font-size="13" font-weight="700" fill="#4C1D95">成绩簿</text>
        <text x="52" y="102" text-anchor="middle" font-size="10.5" fill="#64748B">个人(椭圆)</text>
        <text x="166" y="102" text-anchor="middle" font-size="10.5" fill="#64748B">单据(波浪框)</text>
        <text x="284" y="102" text-anchor="middle" font-size="10.5" fill="#64748B">单位(椭圆)</text>
        <text x="395" y="102" text-anchor="middle" font-size="10.5" fill="#64748B">处理(矩形)</text>
        <text x="502" y="102" text-anchor="middle" font-size="10.5" fill="#64748B">账簿(圆柱)</text>
        `,
      ),
    },
  ],

  'ch2-sysflow-ex2': [
    {
      id: 'diag-sysflow-ex2',
      title: '系统流程图例题 2 答案：学生成绩管理完整流程',
      caption: '注意从“成绩簿”分出三条处理分支，不能漏掉中间的矩形处理过程',
      svg: svgWrap(
        680,
        210,
        `
        <ellipse cx="42" cy="105" rx="30" ry="19" fill="#ECFDF5" stroke="#059669" stroke-width="1.6"/>
        <text x="42" y="110" text-anchor="middle" font-size="12" font-weight="700" fill="#064E3B">教师</text>
        <line x1="72" y1="105" x2="96" y2="105" stroke="#334155" stroke-width="1.5" marker-end="url(#arr)"/>
        <path d="M100,88 L162,88 L162,118 Q146,127 131,119 Q116,112 100,121 Z" fill="#FFFBEB" stroke="#D97706" stroke-width="1.6"/>
        <text x="131" y="107" text-anchor="middle" font-size="11.5" font-weight="700" fill="#78350F">成绩单</text>
        <line x1="162" y1="105" x2="184" y2="105" stroke="#334155" stroke-width="1.5" marker-end="url(#arr)"/>
        <ellipse cx="220" cy="105" rx="32" ry="19" fill="#ECFDF5" stroke="#059669" stroke-width="1.6"/>
        <text x="220" y="110" text-anchor="middle" font-size="12" font-weight="700" fill="#064E3B">运行科</text>
        <line x1="252" y1="105" x2="274" y2="105" stroke="#334155" stroke-width="1.5" marker-end="url(#arr)"/>
        <rect x="278" y="88" width="52" height="34" rx="4" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.6"/>
        <text x="304" y="110" text-anchor="middle" font-size="12" font-weight="700" fill="#1E3A8A">登记</text>
        <line x1="330" y1="105" x2="352" y2="105" stroke="#334155" stroke-width="1.5" marker-end="url(#arr)"/>
        <path d="M356,88 C356,81 416,81 416,88 L416,120 C416,127 356,127 356,120 Z" fill="#F5F3FF" stroke="#7C3AED" stroke-width="1.6"/>
        <ellipse cx="386" cy="88" rx="30" ry="6" fill="#EDE9FE" stroke="#7C3AED" stroke-width="1.3"/>
        <text x="386" y="111" text-anchor="middle" font-size="12" font-weight="700" fill="#4C1D95">成绩簿</text>

        <!-- 3 branches -->
        <path d="M416,105 L432,105 L432,38 L452,38" fill="none" stroke="#334155" stroke-width="1.5" marker-end="url(#arr)"/>
        <line x1="416" y1="105" x2="452" y2="105" stroke="#334155" stroke-width="1.5" marker-end="url(#arr)"/>
        <path d="M416,105 L432,105 L432,172 L452,172" fill="none" stroke="#334155" stroke-width="1.5" marker-end="url(#arr)"/>

        <!-- Branch 1 -->
        <rect x="456" y="21" width="66" height="34" rx="4" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.6"/>
        <text x="489" y="42" text-anchor="middle" font-size="11.5" font-weight="700" fill="#1E3A8A">重修处理</text>
        <line x1="522" y1="38" x2="542" y2="38" stroke="#334155" stroke-width="1.4" marker-end="url(#arr)"/>
        <path d="M546,22 L606,22 L606,50 Q591,58 576,51 Q561,44 546,53 Z" fill="#FFFBEB" stroke="#D97706" stroke-width="1.5"/>
        <text x="576" y="41" text-anchor="middle" font-size="11" font-weight="700" fill="#78350F">重修名单</text>
        <line x1="606" y1="38" x2="622" y2="38" stroke="#334155" stroke-width="1.4" marker-end="url(#arr)"/>
        <ellipse cx="648" cy="38" rx="25" ry="17" fill="#ECFDF5" stroke="#059669" stroke-width="1.5"/>
        <text x="648" y="42" text-anchor="middle" font-size="10.5" font-weight="700" fill="#064E3B">各院系</text>

        <!-- Branch 2 -->
        <rect x="456" y="88" width="66" height="34" rx="4" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.6"/>
        <text x="489" y="109" text-anchor="middle" font-size="11.5" font-weight="700" fill="#1E3A8A">留级处理</text>
        <line x1="522" y1="105" x2="542" y2="105" stroke="#334155" stroke-width="1.4" marker-end="url(#arr)"/>
        <path d="M546,89 L606,89 L606,117 Q591,125 576,118 Q561,111 546,120 Z" fill="#FFFBEB" stroke="#D97706" stroke-width="1.5"/>
        <text x="576" y="108" text-anchor="middle" font-size="11" font-weight="700" fill="#78350F">留级名单</text>
        <line x1="606" y1="105" x2="622" y2="105" stroke="#334155" stroke-width="1.4" marker-end="url(#arr)"/>
        <ellipse cx="648" cy="105" rx="25" ry="17" fill="#ECFDF5" stroke="#059669" stroke-width="1.5"/>
        <text x="648" y="109" text-anchor="middle" font-size="10.5" font-weight="700" fill="#064E3B">各院系</text>

        <!-- Branch 3 -->
        <rect x="456" y="155" width="66" height="34" rx="4" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.6"/>
        <text x="489" y="176" text-anchor="middle" font-size="11.5" font-weight="700" fill="#1E3A8A">成绩统计</text>
        <line x1="522" y1="172" x2="542" y2="172" stroke="#334155" stroke-width="1.4" marker-end="url(#arr)"/>
        <path d="M546,156 L606,156 L606,184 Q591,192 576,185 Q561,178 546,187 Z" fill="#FFFBEB" stroke="#D97706" stroke-width="1.5"/>
        <text x="576" y="175" text-anchor="middle" font-size="10.5" font-weight="700" fill="#78350F">成绩统计表</text>
        <line x1="606" y1="172" x2="622" y2="172" stroke="#334155" stroke-width="1.4" marker-end="url(#arr)"/>
        <ellipse cx="648" cy="172" rx="25" ry="17" fill="#ECFDF5" stroke="#059669" stroke-width="1.5"/>
        <text x="648" y="176" text-anchor="middle" font-size="10.5" font-weight="700" fill="#064E3B">处长</text>
        `,
      ),
    },
  ],

  'ch2-comp-sym': [
    {
      id: 'diag-component-iface',
      title: 'UML 组件图：需求接口 / 提供接口与依赖关系示例',
      caption: '上：UML 2.0 棒棒糖(提供接口)+半圆弧(需求接口)；下：UML 1.x 虚线依赖关系',
      svg: svgWrap(
        520,
        155,
        `
        <!-- UML 2.0 -->
        <rect x="24" y="18" width="142" height="54" rx="5" fill="#F0FDFA" stroke="#0D9488" stroke-width="1.8"/>
        <rect x="144" y="25" width="14" height="14" fill="#CCFBF1" stroke="#0D9488" stroke-width="1.2"/>
        <rect x="140" y="28" width="6" height="3" fill="#0D9488"/><rect x="140" y="33" width="6" height="3" fill="#0D9488"/>
        <text x="88" y="40" text-anchor="middle" font-size="10.5" fill="#0F766E">&lt;&lt;组件&gt;&gt;</text>
        <text x="88" y="59" text-anchor="middle" font-size="13" font-weight="700" fill="#134E4A">BorrowBook</text>

        <line x1="166" y1="45" x2="246" y2="45" stroke="#334155" stroke-width="1.8"/>
        <path d="M258,34 A11,11 0 0,0 258,56" fill="none" stroke="#0D9488" stroke-width="2.2"/>
        <circle cx="261" cy="45" r="7" fill="#FFFFFF" stroke="#0D9488" stroke-width="2.2"/>
        <line x1="268" y1="45" x2="354" y2="45" stroke="#334155" stroke-width="1.8"/>
        <text x="215" y="34" text-anchor="middle" font-size="10.5" fill="#475569">需求接口</text>
        <text x="305" y="34" text-anchor="middle" font-size="10.5" fill="#475569">提供接口</text>

        <rect x="354" y="18" width="142" height="54" rx="5" fill="#F0FDFA" stroke="#0D9488" stroke-width="1.8"/>
        <rect x="474" y="25" width="14" height="14" fill="#CCFBF1" stroke="#0D9488" stroke-width="1.2"/>
        <rect x="470" y="28" width="6" height="3" fill="#0D9488"/><rect x="470" y="33" width="6" height="3" fill="#0D9488"/>
        <text x="418" y="40" text-anchor="middle" font-size="10.5" fill="#0F766E">&lt;&lt;组件&gt;&gt;</text>
        <text x="418" y="59" text-anchor="middle" font-size="13" font-weight="700" fill="#134E4A">Book</text>

        <!-- UML 1.x Dependency -->
        <rect x="78" y="96" width="120" height="40" rx="4" fill="#FEF9C3" stroke="#CA8A04" stroke-width="1.6"/>
        <rect x="70" y="103" width="14" height="8" fill="#FEF9C3" stroke="#CA8A04" stroke-width="1.3"/>
        <rect x="70" y="118" width="14" height="8" fill="#FEF9C3" stroke="#CA8A04" stroke-width="1.3"/>
        <text x="142" y="121" text-anchor="middle" font-size="12.5" font-weight="700" fill="#713F12">BorrowBook</text>

        <line x1="198" y1="116" x2="320" y2="116" stroke="#334155" stroke-width="1.7" stroke-dasharray="6,4" marker-end="url(#open-arr)"/>
        <text x="260" y="108" text-anchor="middle" font-size="11" fill="#475569">依赖 &lt;&lt;use&gt;&gt;</text>

        <rect x="326" y="96" width="120" height="40" rx="4" fill="#FEF9C3" stroke="#CA8A04" stroke-width="1.6"/>
        <rect x="318" y="103" width="14" height="8" fill="#FEF9C3" stroke="#CA8A04" stroke-width="1.3"/>
        <rect x="318" y="118" width="14" height="8" fill="#FEF9C3" stroke="#CA8A04" stroke-width="1.3"/>
        <text x="390" y="121" text-anchor="middle" font-size="12.5" font-weight="700" fill="#713F12">Book</text>
        `,
      ),
    },
  ],

  'ch3-sa-dfd-case': [
    {
      id: 'diag-dfd-levels',
      title: '数据流程图（DFD）案例：学生成绩管理系统 0 / 1 / 2 级细化',
      caption: '严格遵守父子图数据流平衡原则：外部实体(矩形)、加工(圆角双栏)、数据存储(开口矩形)、数据流(箭头)',
      svg: svgWrap(
        680,
        360,
        `
        <!-- Level 0 -->
        <text x="18" y="24" font-size="12.5" font-weight="800" fill="#0369A1">① 顶层 DFD（0级：只画系统与外部实体的输入输出）</text>
        <rect x="24" y="42" width="76" height="36" fill="#F8FAFC" stroke="#334155" stroke-width="1.6"/>
        <text x="62" y="65" text-anchor="middle" font-size="12" font-weight="700" fill="#0F172A">教师</text>
        <line x1="100" y1="60" x2="188" y2="60" stroke="#334155" stroke-width="1.6" marker-end="url(#arr)"/>
        <text x="144" y="52" text-anchor="middle" font-size="11" fill="#0F766E">成绩单 F1</text>

        <rect x="192" y="34" width="118" height="52" rx="10" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.8"/>
        <line x1="192" y1="53" x2="310" y2="53" stroke="#0284C7" stroke-width="1.2"/>
        <text x="251" y="48" text-anchor="middle" font-size="11" font-weight="700" fill="#0369A1">P</text>
        <text x="251" y="74" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0C4A6E">成绩管理</text>

        <path d="M310,48 L474,40" fill="none" stroke="#334155" stroke-width="1.4" marker-end="url(#arr)"/>
        <text x="392" y="38" text-anchor="middle" font-size="10.5" fill="#0F766E">重修通知 F5</text>
        <path d="M310,60 L474,60" fill="none" stroke="#334155" stroke-width="1.4" marker-end="url(#arr)"/>
        <text x="392" y="57" text-anchor="middle" font-size="10.5" fill="#0F766E">留级通知 F6</text>
        <path d="M310,72 L474,84" fill="none" stroke="#334155" stroke-width="1.4" marker-end="url(#arr)"/>
        <text x="392" y="88" text-anchor="middle" font-size="10.5" fill="#0F766E">成绩统计表 F7</text>

        <rect x="478" y="28" width="90" height="40" fill="#F8FAFC" stroke="#334155" stroke-width="1.5"/>
        <text x="523" y="52" text-anchor="middle" font-size="12" font-weight="700" fill="#0F172A">各院系</text>
        <rect x="478" y="74" width="90" height="28" fill="#F8FAFC" stroke="#334155" stroke-width="1.5"/>
        <text x="523" y="92" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0F172A">教务处长</text>

        <line x1="16" y1="114" x2="664" y2="114" stroke="#E2E8F0" stroke-dasharray="4,4"/>

        <!-- Level 1 -->
        <text x="18" y="135" font-size="12.5" font-weight="800" fill="#0369A1">② 一级细化 DFD（分解为 P1~P4 与数据存储 D1 成绩簿）</text>
        <line x1="24" y1="196" x2="64" y2="196" stroke="#334155" stroke-width="1.5" marker-end="url(#arr)"/>
        <text x="44" y="188" text-anchor="middle" font-size="11" fill="#0F766E">F1</text>

        <rect x="68" y="174" width="94" height="44" rx="8" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.6"/>
        <line x1="68" y1="191" x2="162" y2="191" stroke="#0284C7" stroke-width="1.1"/>
        <text x="115" y="187" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0369A1">P1</text>
        <text x="115" y="209" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0C4A6E">成绩输入</text>

        <line x1="162" y1="196" x2="206" y2="196" stroke="#334155" stroke-width="1.5" marker-end="url(#arr)"/>
        <text x="184" y="188" text-anchor="middle" font-size="11" fill="#0F766E">F2</text>

        <!-- Data Store D1 -->
        <path d="M312,178 L210,178 L210,214 L312,214" fill="#FFFBEB" stroke="#D97706" stroke-width="1.7"/>
        <line x1="238" y1="178" x2="238" y2="214" stroke="#D97706" stroke-width="1.4"/>
        <text x="224" y="200" text-anchor="middle" font-size="11" font-weight="700" fill="#B45309">D1</text>
        <text x="275" y="200" text-anchor="middle" font-size="12" font-weight="700" fill="#78350F">成绩簿</text>

        <path d="M312,196 L354,196 L354,158 L390,158" fill="none" stroke="#334155" stroke-width="1.4" marker-end="url(#arr)"/>
        <line x1="312" y1="196" x2="390" y2="196" stroke="#334155" stroke-width="1.4" marker-end="url(#arr)"/>
        <path d="M312,196 L354,196 L354,234 L390,234" fill="none" stroke="#334155" stroke-width="1.4" marker-end="url(#arr)"/>

        <!-- P2, P3, P4 -->
        <rect x="394" y="141" width="112" height="32" rx="7" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.5"/>
        <text x="450" y="162" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0C4A6E">P2 重修处理</text>
        <line x1="506" y1="157" x2="584" y2="157" stroke="#334155" stroke-width="1.4" marker-end="url(#arr)"/>
        <text x="615" y="161" font-size="11" font-weight="700" fill="#0F766E">F5 重修通知</text>

        <rect x="394" y="180" width="112" height="32" rx="7" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.5"/>
        <text x="450" y="201" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0C4A6E">P3 留级处理</text>
        <line x1="506" y1="196" x2="584" y2="196" stroke="#334155" stroke-width="1.4" marker-end="url(#arr)"/>
        <text x="615" y="200" font-size="11" font-weight="700" fill="#0F766E">F6 留级通知</text>

        <rect x="394" y="218" width="112" height="32" rx="7" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.5"/>
        <text x="450" y="239" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0C4A6E">P4 成绩统计</text>
        <line x1="506" y1="234" x2="584" y2="234" stroke="#334155" stroke-width="1.4" marker-end="url(#arr)"/>
        <text x="615" y="238" font-size="11" font-weight="700" fill="#0F766E">F7 统计表</text>

        <line x1="16" y1="264" x2="664" y2="264" stroke="#E2E8F0" stroke-dasharray="4,4"/>

        <!-- Level 2 (P2) -->
        <text x="18" y="286" font-size="12.5" font-weight="800" fill="#0369A1">③ 二级细化 DFD（以 P2 重修处理为例，P3/P4 同理）</text>
        <path d="M116,304 L24,304 L24,336 L116,336" fill="#FFFBEB" stroke="#D97706" stroke-width="1.5"/>
        <line x1="50" y1="304" x2="50" y2="336" stroke="#D97706" stroke-width="1.2"/>
        <text x="37" y="324" text-anchor="middle" font-size="10.5" font-weight="700" fill="#B45309">D1</text>
        <text x="83" y="324" text-anchor="middle" font-size="11" font-weight="700" fill="#78350F">成绩簿</text>

        <line x1="116" y1="320" x2="148" y2="320" stroke="#334155" stroke-width="1.4" marker-end="url(#arr)"/>
        <rect x="152" y="302" width="128" height="36" rx="7" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.5"/>
        <text x="216" y="324" text-anchor="middle" font-size="11" font-weight="700" fill="#0C4A6E">P2.1 确定重修名单</text>

        <line x1="280" y1="320" x2="310" y2="320" stroke="#334155" stroke-width="1.4" marker-end="url(#arr)"/>
        <path d="M416,304 L314,304 L314,336 L416,336" fill="#FFFBEB" stroke="#D97706" stroke-width="1.5"/>
        <line x1="340" y1="304" x2="340" y2="336" stroke="#D97706" stroke-width="1.2"/>
        <text x="327" y="324" text-anchor="middle" font-size="10.5" font-weight="700" fill="#B45309">D2</text>
        <text x="378" y="324" text-anchor="middle" font-size="11" font-weight="700" fill="#78350F">重修名单</text>

        <line x1="416" y1="320" x2="448" y2="320" stroke="#334155" stroke-width="1.4" marker-end="url(#arr)"/>
        <rect x="452" y="302" width="128" height="36" rx="7" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.5"/>
        <text x="516" y="324" text-anchor="middle" font-size="11" font-weight="700" fill="#0C4A6E">P2.2 打印重修通知</text>

        <line x1="580" y1="320" x2="626" y2="320" stroke="#334155" stroke-width="1.4" marker-end="url(#arr)"/>
        <text x="646" y="324" text-anchor="middle" font-size="12" font-weight="800" fill="#0F766E">F5</text>
        `,
      ),
    },
  ],

  'ch3-sa-er-case': [
    {
      id: 'diag-er-warehouse',
      title: 'E-R 图案例 2 答案：仓库-零件-供应商-项目-职工概念模型',
      caption: '矩形=实体，菱形=联系，椭圆=联系属性（库存量）；三元联系 <供应> 单独成表',
      svg: svgWrap(
        620,
        248,
        `
        <!-- 职工 -->
        <rect x="26" y="34" width="84" height="36" rx="3" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.8"/>
        <text x="68" y="57" text-anchor="middle" font-size="13" font-weight="700" fill="#1E3A8A">职工</text>
        <!-- 自反联系 领导 -->
        <polygon points="68,112 104,132 68,152 32,132" fill="#FFFBEB" stroke="#D97706" stroke-width="1.6"/>
        <text x="68" y="137" text-anchor="middle" font-size="11.5" font-weight="700" fill="#78350F">领导</text>
        <path d="M50,70 L50,118" fill="none" stroke="#334155" stroke-width="1.5"/>
        <path d="M86,70 L86,118" fill="none" stroke="#334155" stroke-width="1.5"/>
        <text x="40" y="98" font-size="11" font-weight="700" fill="#DC2626">1</text>
        <text x="92" y="98" font-size="11" font-weight="700" fill="#DC2626">n</text>

        <!-- 工作 联系 -->
        <line x1="110" y1="52" x2="152" y2="52" stroke="#334155" stroke-width="1.5"/>
        <text x="130" y="45" font-size="11" font-weight="700" fill="#DC2626">n</text>
        <polygon points="190,32 228,52 190,72 152,52" fill="#FFFBEB" stroke="#D97706" stroke-width="1.6"/>
        <text x="190" y="57" text-anchor="middle" font-size="12" font-weight="700" fill="#78350F">工作</text>
        <line x1="228" y1="52" x2="268" y2="52" stroke="#334155" stroke-width="1.5"/>
        <text x="246" y="45" font-size="11" font-weight="700" fill="#DC2626">1</text>

        <!-- 仓库 -->
        <rect x="268" y="34" width="84" height="36" rx="3" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.8"/>
        <text x="310" y="57" text-anchor="middle" font-size="13" font-weight="700" fill="#1E3A8A">仓库</text>

        <!-- 存放 联系 -->
        <line x1="352" y1="52" x2="394" y2="52" stroke="#334155" stroke-width="1.5"/>
        <text x="372" y="45" font-size="11" font-weight="700" fill="#DC2626">m</text>
        <polygon points="432,32 470,52 432,72 394,52" fill="#FFFBEB" stroke="#D97706" stroke-width="1.6"/>
        <text x="432" y="57" text-anchor="middle" font-size="12" font-weight="700" fill="#78350F">存放</text>
        <line x1="470" y1="52" x2="512" y2="52" stroke="#334155" stroke-width="1.5"/>
        <text x="490" y="45" font-size="11" font-weight="700" fill="#DC2626">n</text>

        <!-- 联系属性 库存量 -->
        <line x1="432" y1="72" x2="432" y2="96" stroke="#64748B" stroke-width="1.3"/>
        <ellipse cx="432" cy="110" rx="34" ry="14" fill="#ECFDF5" stroke="#059669" stroke-width="1.4"/>
        <text x="432" y="114" text-anchor="middle" font-size="11" font-weight="700" fill="#065F46">库存量</text>

        <!-- 零件 -->
        <rect x="512" y="34" width="84" height="36" rx="3" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.8"/>
        <text x="554" y="57" text-anchor="middle" font-size="13" font-weight="700" fill="#1E3A8A">零件</text>

        <!-- 三元联系 供应 -->
        <polygon points="432,162 474,184 432,206 390,184" fill="#FFF1F2" stroke="#E11D48" stroke-width="1.8"/>
        <text x="432" y="189" text-anchor="middle" font-size="12" font-weight="700" fill="#881337">供应</text>

        <line x1="554" y1="70" x2="462" y2="176" stroke="#334155" stroke-width="1.5"/>
        <text x="524" y="128" font-size="11" font-weight="700" fill="#DC2626">n</text>

        <!-- 供应商 -->
        <rect x="218" y="166" width="90" height="36" rx="3" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.8"/>
        <text x="263" y="189" text-anchor="middle" font-size="13" font-weight="700" fill="#1E3A8A">供应商</text>
        <line x1="308" y1="184" x2="390" y2="184" stroke="#334155" stroke-width="1.5"/>
        <text x="348" y="177" font-size="11" font-weight="700" fill="#DC2626">m</text>

        <!-- 项目 -->
        <rect x="512" y="166" width="84" height="36" rx="3" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.8"/>
        <text x="554" y="189" text-anchor="middle" font-size="13" font-weight="700" fill="#1E3A8A">项目</text>
        <line x1="474" y1="184" x2="512" y2="184" stroke="#334155" stroke-width="1.5"/>
        <text x="492" y="177" font-size="11" font-weight="700" fill="#DC2626">p</text>

        <text x="310" y="232" text-anchor="middle" font-size="11" fill="#475569">转换口诀：1:n 合并到 n 端加外码（职工表加仓库号、领导）；m:n 与三元联系单独建表（存放、供应）</text>
        `,
      ),
    },
  ],

  'ch3-sa-std-case': [
    {
      id: 'diag-std-flight',
      title: '状态转换图（STD）案例 1：航班预订状态机',
      caption: '实心黑点 ● 为初始状态，同心圆 ◉ 为终止状态，箭头标注触发事件与条件 [guard]/动作',
      svg: svgWrap(
        640,
        210,
        `
        <!-- Start -->
        <circle cx="32" cy="60" r="9" fill="#0F172A"/>
        <line x1="41" y1="60" x2="78" y2="60" stroke="#334155" stroke-width="1.6" marker-end="url(#arr)"/>

        <!-- 无预订 -->
        <rect x="82" y="40" width="88" height="40" rx="10" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.8"/>
        <text x="126" y="65" text-anchor="middle" font-size="13" font-weight="700" fill="#0C4A6E">无预订</text>

        <!-- 无预订 <-> 部分预订 -->
        <path d="M170,50 Q232,26 286,50" fill="none" stroke="#334155" stroke-width="1.5" marker-end="url(#arr)"/>
        <text x="230" y="32" text-anchor="middle" font-size="11" font-weight="600" fill="#0F766E">预订</text>
        <path d="M288,70 Q230,94 172,70" fill="none" stroke="#334155" stroke-width="1.5" marker-end="url(#arr)"/>
        <text x="230" y="96" text-anchor="middle" font-size="10.5" fill="#B45309">[预订数=1]/退订</text>

        <!-- 部分预订 -->
        <rect x="290" y="40" width="96" height="40" rx="10" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.8"/>
        <text x="338" y="65" text-anchor="middle" font-size="13" font-weight="700" fill="#0C4A6E">部分预订</text>

        <!-- 部分预订 <-> 预订完成 -->
        <path d="M386,50 Q454,24 516,50" fill="none" stroke="#334155" stroke-width="1.5" marker-end="url(#arr)"/>
        <text x="452" y="30" text-anchor="middle" font-size="10.5" font-weight="600" fill="#0F766E">[预订数=总座数]/预订</text>
        <path d="M518,70 Q454,94 388,70" fill="none" stroke="#334155" stroke-width="1.5" marker-end="url(#arr)"/>
        <text x="452" y="96" text-anchor="middle" font-size="11" fill="#B45309">退订</text>

        <!-- 预订完成 -->
        <rect x="520" y="40" width="96" height="40" rx="10" fill="#ECFDF5" stroke="#059669" stroke-width="1.8"/>
        <text x="568" y="65" text-anchor="middle" font-size="13" font-weight="700" fill="#064E3B">预订完成</text>

        <!-- To 预订关闭 -->
        <path d="M126,80 L126,162 L284,162" fill="none" stroke="#64748B" stroke-width="1.5" marker-end="url(#arr)"/>
        <text x="195" y="154" text-anchor="middle" font-size="10.5" fill="#475569">航班取消 / 关闭</text>
        <line x1="338" y1="80" x2="338" y2="138" stroke="#64748B" stroke-width="1.5" marker-end="url(#arr)"/>
        <text x="356" y="122" font-size="10.5" fill="#475569">关闭</text>
        <path d="M568,80 L568,162 L392,162" fill="none" stroke="#64748B" stroke-width="1.5" marker-end="url(#arr)"/>
        <text x="488" y="154" text-anchor="middle" font-size="10.5" fill="#475569">关闭</text>

        <rect x="288" y="142" width="100" height="40" rx="10" fill="#FFF1F2" stroke="#E11D48" stroke-width="1.8"/>
        <text x="338" y="167" text-anchor="middle" font-size="13" font-weight="700" fill="#881337">预订关闭</text>

        <!-- End -->
        <line x1="338" y1="182" x2="338" y2="195" stroke="#334155" stroke-width="1.5"/>
        <circle cx="568" cy="192" r="10" fill="none" stroke="#0F172A" stroke-width="1.8" opacity="0"/>
        <line x1="388" y1="162" x2="388" y2="162"/>
        <line x1="288" y1="172" x2="246" y2="190" stroke="none"/>
        <line x1="338" y1="182" x2="338" y2="188" stroke="none"/>
        <circle cx="338" cy="198" r="9" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.8"/>
        <circle cx="338" cy="198" r="5" fill="#0F172A"/>
        `,
      ),
    },
  ],

  'ch3-ooa-rel': [
    {
      id: 'diag-uc-relations',
      title: 'UML 用例间三大关系对比（箭头方向必考！）',
      caption: '泛化：子 ──▷ 父；包含 <<include>>：主 ---> 辅；扩展 <<extend>>：辅 ---> 主',
      svg: svgWrap(
        640,
        195,
        `
        <!-- 1. Generalization -->
        <rect x="12" y="14" width="194" height="168" rx="8" fill="#F8FAFC" stroke="#CBD5E1"/>
        <text x="109" y="34" text-anchor="middle" font-size="12.5" font-weight="800" fill="#1E3A8A">① 泛化（子 ──▷ 父）</text>
        <ellipse cx="109" cy="68" rx="44" ry="18" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.6"/>
        <text x="109" y="73" text-anchor="middle" font-size="12" font-weight="700" fill="#1E3A8A">支付</text>
        <ellipse cx="62" cy="144" rx="42" ry="17" fill="#FFFFFF" stroke="#2563EB" stroke-width="1.4"/>
        <text x="62" y="148" text-anchor="middle" font-size="11" font-weight="600" fill="#1E3A8A">微信支付</text>
        <ellipse cx="156" cy="144" rx="42" ry="17" fill="#FFFFFF" stroke="#2563EB" stroke-width="1.4"/>
        <text x="156" y="148" text-anchor="middle" font-size="11" font-weight="600" fill="#1E3A8A">支付宝支付</text>
        <line x1="72" y1="127" x2="98" y2="87" stroke="#334155" stroke-width="1.6" marker-end="url(#tri-open)"/>
        <line x1="146" y1="127" x2="120" y2="87" stroke="#334155" stroke-width="1.6" marker-end="url(#tri-open)"/>

        <!-- 2. Include -->
        <rect x="222" y="14" width="196" height="168" rx="8" fill="#F8FAFC" stroke="#CBD5E1"/>
        <text x="320" y="34" text-anchor="middle" font-size="12.5" font-weight="800" fill="#065F46">② 包含（主 ---&gt; 辅）</text>
        <ellipse cx="268" cy="82" rx="34" ry="17" fill="#ECFDF5" stroke="#059669" stroke-width="1.6"/>
        <text x="268" y="86" text-anchor="middle" font-size="12" font-weight="700" fill="#064E3B">借书</text>
        <ellipse cx="268" cy="142" rx="34" ry="17" fill="#ECFDF5" stroke="#059669" stroke-width="1.6"/>
        <text x="268" y="146" text-anchor="middle" font-size="12" font-weight="700" fill="#064E3B">还书</text>
        <ellipse cx="372" cy="112" rx="40" ry="20" fill="#FEF3C7" stroke="#D97706" stroke-width="1.6"/>
        <text x="372" y="116" text-anchor="middle" font-size="10.5" font-weight="700" fill="#78350F">验证权限</text>
        <line x1="300" y1="88" x2="334" y2="103" stroke="#059669" stroke-width="1.6" stroke-dasharray="5,3" marker-end="url(#open-arr)"/>
        <line x1="300" y1="136" x2="334" y2="121" stroke="#059669" stroke-width="1.6" stroke-dasharray="5,3" marker-end="url(#open-arr)"/>
        <text x="328" y="82" text-anchor="middle" font-size="10" font-weight="700" fill="#047857">&lt;&lt;include&gt;&gt;</text>

        <!-- 3. Extend -->
        <rect x="434" y="14" width="194" height="168" rx="8" fill="#F8FAFC" stroke="#CBD5E1"/>
        <text x="531" y="34" text-anchor="middle" font-size="12.5" font-weight="800" fill="#9F1239">③ 扩展（辅 ---&gt; 主）</text>
        <ellipse cx="482" cy="110" rx="34" ry="18" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.6"/>
        <text x="482" y="115" text-anchor="middle" font-size="12" font-weight="700" fill="#1E3A8A">借书</text>
        <ellipse cx="580" cy="110" rx="42" ry="20" fill="#FFF1F2" stroke="#E11D48" stroke-width="1.6"/>
        <text x="580" y="114" text-anchor="middle" font-size="10.5" font-weight="700" fill="#881337">发送通知</text>
        <line x1="538" y1="110" x2="518" y2="110" stroke="#E11D48" stroke-width="1.6" stroke-dasharray="5,3" marker-end="url(#open-arr)"/>
        <text x="532" y="96" text-anchor="middle" font-size="10" font-weight="700" fill="#BE123C">&lt;&lt;extend&gt;&gt;</text>
        <text x="531" y="156" text-anchor="middle" font-size="10.5" fill="#64748B">可选附加，满足条件触发</text>
        `,
      ),
    },
  ],

  'ch3-ooa-draw': [
    {
      id: 'diag-uc-cases',
      title: 'UML 用例图双真题标准答案（图书管理系统 & 学院排课系统）',
      caption: '左：图书管理系统（含 include 与 extend）；右：学院排课管理系统真题答案',
      svg: svgWrap(
        680,
        245,
        `
        <!-- Left: Library -->
        <text x="172" y="22" text-anchor="middle" font-size="12.5" font-weight="800" fill="#0C4A6E">例 1：图书管理系统用例图</text>
        <!-- Actor 学生 -->
        <circle cx="34" cy="74" r="9" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.6"/>
        <line x1="34" y1="83" x2="34" y2="106" stroke="#0F172A" stroke-width="1.6"/>
        <line x1="20" y1="92" x2="48" y2="92" stroke="#0F172A" stroke-width="1.6"/>
        <line x1="34" y1="106" x2="23" y2="122" stroke="#0F172A" stroke-width="1.6"/>
        <line x1="34" y1="106" x2="45" y2="122" stroke="#0F172A" stroke-width="1.6"/>
        <text x="34" y="136" text-anchor="middle" font-size="11" font-weight="700" fill="#0F172A">学生</text>
        <!-- Actor 教师 -->
        <circle cx="34" cy="166" r="9" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.6"/>
        <line x1="34" y1="175" x2="34" y2="198" stroke="#0F172A" stroke-width="1.6"/>
        <line x1="20" y1="184" x2="48" y2="184" stroke="#0F172A" stroke-width="1.6"/>
        <line x1="34" y1="198" x2="23" y2="214" stroke="#0F172A" stroke-width="1.6"/>
        <line x1="34" y1="198" x2="45" y2="214" stroke="#0F172A" stroke-width="1.6"/>
        <text x="34" y="228" text-anchor="middle" font-size="11" font-weight="700" fill="#0F172A">教师</text>

        <rect x="74" y="34" width="256" height="196" rx="6" fill="#F8FAFC" stroke="#0284C7" stroke-width="1.6"/>
        <text x="202" y="51" text-anchor="middle" font-size="11" font-weight="700" fill="#0284C7">图书管理系统</text>
        <ellipse cx="132" cy="96" rx="38" ry="18" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.5"/>
        <text x="132" y="100" text-anchor="middle" font-size="12" font-weight="700" fill="#0C4A6E">借书</text>
        <ellipse cx="132" cy="176" rx="38" ry="18" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.5"/>
        <text x="132" y="180" text-anchor="middle" font-size="12" font-weight="700" fill="#0C4A6E">还书</text>
        <ellipse cx="268" cy="96" rx="48" ry="18" fill="#FFF1F2" stroke="#E11D48" stroke-width="1.5"/>
        <text x="268" y="100" text-anchor="middle" font-size="10.5" font-weight="700" fill="#881337">发送借书通知</text>
        <ellipse cx="268" cy="176" rx="48" ry="18" fill="#FEF3C7" stroke="#D97706" stroke-width="1.5"/>
        <text x="268" y="180" text-anchor="middle" font-size="10.5" font-weight="700" fill="#78350F">验证用户权限</text>

        <line x1="48" y1="96" x2="94" y2="96" stroke="#334155" stroke-width="1.3"/>
        <line x1="48" y1="102" x2="96" y2="170" stroke="#334155" stroke-width="1.3"/>
        <line x1="48" y1="176" x2="96" y2="104" stroke="#334155" stroke-width="1.3"/>
        <line x1="48" y1="184" x2="94" y2="176" stroke="#334155" stroke-width="1.3"/>

        <line x1="220" y1="96" x2="172" y2="96" stroke="#E11D48" stroke-width="1.5" stroke-dasharray="4,3" marker-end="url(#open-arr)"/>
        <text x="196" y="88" text-anchor="middle" font-size="9.5" font-weight="700" fill="#BE123C">&lt;&lt;extend&gt;&gt;</text>
        <line x1="164" y1="108" x2="230" y2="162" stroke="#059669" stroke-width="1.5" stroke-dasharray="4,3" marker-end="url(#open-arr)"/>
        <line x1="170" y1="176" x2="218" y2="176" stroke="#059669" stroke-width="1.5" stroke-dasharray="4,3" marker-end="url(#open-arr)"/>
        <text x="206" y="142" text-anchor="middle" font-size="9.5" font-weight="700" fill="#047857">&lt;&lt;include&gt;&gt;</text>

        <!-- Right: Course Scheduling -->
        <text x="515" y="22" text-anchor="middle" font-size="12.5" font-weight="800" fill="#0C4A6E">例 2：学院排课管理系统用例图</text>
        <circle cx="378" cy="76" r="9" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.6"/>
        <line x1="378" y1="85" x2="378" y2="108" stroke="#0F172A" stroke-width="1.6"/>
        <line x1="364" y1="94" x2="392" y2="94" stroke="#0F172A" stroke-width="1.6"/>
        <line x1="378" y1="108" x2="367" y2="124" stroke="#0F172A" stroke-width="1.6"/>
        <line x1="378" y1="108" x2="389" y2="124" stroke="#0F172A" stroke-width="1.6"/>
        <text x="378" y="138" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0F172A">学院领导</text>

        <circle cx="378" cy="168" r="9" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.6"/>
        <line x1="378" y1="177" x2="378" y2="200" stroke="#0F172A" stroke-width="1.6"/>
        <line x1="364" y1="186" x2="392" y2="186" stroke="#0F172A" stroke-width="1.6"/>
        <line x1="378" y1="200" x2="367" y2="216" stroke="#0F172A" stroke-width="1.6"/>
        <line x1="378" y1="200" x2="389" y2="216" stroke="#0F172A" stroke-width="1.6"/>
        <text x="378" y="230" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0F172A">管理员</text>

        <rect x="422" y="34" width="244" height="196" rx="6" fill="#F8FAFC" stroke="#7C3AED" stroke-width="1.6"/>
        <ellipse cx="482" cy="64" rx="34" ry="15" fill="#EDE9FE" stroke="#7C3AED" stroke-width="1.4"/>
        <text x="482" y="68" text-anchor="middle" font-size="11.5" font-weight="700" fill="#4C1D95">登录</text>
        <ellipse cx="614" cy="64" rx="40" ry="15" fill="#FFF1F2" stroke="#E11D48" stroke-width="1.4"/>
        <text x="614" y="68" text-anchor="middle" font-size="11" font-weight="700" fill="#881337">找回密码</text>
        <line x1="574" y1="64" x2="518" y2="64" stroke="#E11D48" stroke-width="1.4" stroke-dasharray="4,3" marker-end="url(#open-arr)"/>
        <text x="546" y="56" text-anchor="middle" font-size="9" font-weight="700" fill="#BE123C">&lt;&lt;extend&gt;&gt;</text>

        <ellipse cx="516" cy="102" rx="58" ry="14" fill="#EDE9FE" stroke="#7C3AED" stroke-width="1.3"/>
        <text x="516" y="106" text-anchor="middle" font-size="11" font-weight="600" fill="#4C1D95">查看排课信息</text>
        <ellipse cx="516" cy="138" rx="58" ry="14" fill="#EDE9FE" stroke="#7C3AED" stroke-width="1.3"/>
        <text x="516" y="142" text-anchor="middle" font-size="11" font-weight="600" fill="#4C1D95">修改排课信息</text>
        <ellipse cx="516" cy="174" rx="58" ry="14" fill="#EDE9FE" stroke="#7C3AED" stroke-width="1.3"/>
        <text x="516" y="178" text-anchor="middle" font-size="11" font-weight="600" fill="#4C1D95">删除排课信息</text>
        <ellipse cx="516" cy="210" rx="64" ry="14" fill="#EDE9FE" stroke="#7C3AED" stroke-width="1.3"/>
        <text x="516" y="214" text-anchor="middle" font-size="11" font-weight="600" fill="#4C1D95">录入排课基本信息</text>

        <line x1="394" y1="90" x2="448" y2="66" stroke="#334155" stroke-width="1.2"/>
        <line x1="394" y1="96" x2="458" y2="102" stroke="#334155" stroke-width="1.2"/>
        <line x1="394" y1="180" x2="452" y2="72" stroke="#334155" stroke-width="1.2"/>
        <line x1="394" y1="184" x2="458" y2="106" stroke="#334155" stroke-width="1.2"/>
        <line x1="394" y1="188" x2="458" y2="138" stroke="#334155" stroke-width="1.2"/>
        <line x1="394" y1="192" x2="458" y2="174" stroke="#334155" stroke-width="1.2"/>
        <line x1="394" y1="196" x2="452" y2="210" stroke="#334155" stroke-width="1.2"/>
        `,
      ),
    },
  ],

  'ch4-arch-principles': [
    {
      id: 'diag-cohesion-coupling',
      title: '模块独立性：内聚 7 级评分（0~10分）与耦合 7 级分层图',
      caption: '高内聚（追求功能内聚 10 分）、低耦合（追求数据耦合，杜绝内容耦合）',
      svg: svgWrap(
        600,
        245,
        `
        <!-- Left: Cohesion -->
        <text x="155" y="22" text-anchor="middle" font-size="13" font-weight="800" fill="#065F46">内聚度（模块内部紧密度：越高越好）</text>
        <line x1="34" y1="42" x2="34" y2="222" stroke="#059669" stroke-width="2.5" marker-end="url(#arr-teal)"/>
        <text x="18" y="48" font-size="11" font-weight="700" fill="#DC2626">低</text>
        <text x="18" y="224" font-size="11" font-weight="700" fill="#059669">高</text>

        ${[
          ['偶然内聚', '0 分', '#FEF2F2', '#EF4444', 36],
          ['逻辑内聚', '1 分', '#FFF7ED', '#F97316', 64],
          ['时间内聚', '3 分', '#FFFBEB', '#F59E0B', 92],
          ['过程内聚', '5 分', '#FEFCE8', '#CA8A04', 120],
          ['通信内聚', '7 分', '#F0FDF4', '#22C55E', 148],
          ['信息内聚', '9 分', '#ECFDF5', '#10B981', 176],
          ['功能内聚（最佳）', '10 分', '#D1FAE5', '#059669', 204],
        ]
          .map(
            ([name, score, bg, bd, y]) =>
              `<rect x="52" y="${y}" width="218" height="23" rx="5" fill="${bg}" stroke="${bd}" stroke-width="1.3"/>
               <text x="64" y="${y + 15.5}" font-size="11.5" font-weight="700" fill="#1E293B">${name}</text>
               <text x="260" y="${y + 15.5}" text-anchor="end" font-size="11.5" font-weight="800" fill="${bd}">${score}</text>`,
          )
          .join('')}

        <!-- Right: Coupling -->
        <text x="448" y="22" text-anchor="middle" font-size="13" font-weight="800" fill="#9F1239">耦合度（模块间依赖度：越低越好）</text>
        <line x1="322" y1="42" x2="322" y2="222" stroke="#DC2626" stroke-width="2.5" marker-end="url(#arr-red)"/>
        <text x="306" y="48" font-size="11" font-weight="700" fill="#059669">低</text>
        <text x="306" y="224" font-size="11" font-weight="700" fill="#DC2626">强</text>

        ${[
          ['非直接耦合', '低耦合', '#D1FAE5', '#059669', 36],
          ['数据耦合（推荐）', '低耦合', '#ECFDF5', '#10B981', 64],
          ['标记耦合（特征）', '低耦合', '#F0FDF4', '#22C55E', 92],
          ['控制耦合', '中耦合', '#FFFBEB', '#D97706', 120],
          ['外部耦合', '较高耦合', '#FFF7ED', '#EA580C', 148],
          ['公共耦合', '较高耦合', '#FEF2F2', '#EF4444', 176],
          ['内容耦合（最差）', '强耦合', '#FFE4E6', '#BE123C', 204],
        ]
          .map(
            ([name, tag, bg, bd, y]) =>
              `<rect x="340" y="${y}" width="234" height="23" rx="5" fill="${bg}" stroke="${bd}" stroke-width="1.3"/>
               <text x="352" y="${y + 15.5}" font-size="11.5" font-weight="700" fill="#1E293B">${name}</text>
               <text x="564" y="${y + 15.5}" text-anchor="end" font-size="11" font-weight="700" fill="${bd}">${tag}</text>`,
          )
          .join('')}
        `,
      ),
    },
  ],

  'ch4-arch-sc': [
    {
      id: 'diag-sc-metrics',
      title: '软件结构图（SC）：深度 / 宽度 / 扇出 / 扇入与传递符号图解',
      caption: '深度=总层数，宽度=同层最多模块数，扇出=直接调用下层数，扇入=被上层调用数',
      svg: svgWrap(
        620,
        228,
        `
        <!-- Left tree -->
        <text x="200" y="20" text-anchor="middle" font-size="12" font-weight="800" fill="#1E3A8A">结构图四大度量指标示意</text>
        <line x1="24" y1="36" x2="24" y2="196" stroke="#0F766E" stroke-width="1.6" marker-start="url(#arr-teal)" marker-end="url(#arr-teal)"/>
        <text x="14" y="120" text-anchor="middle" font-size="11" font-weight="700" fill="#0F766E" transform="rotate(-90,14,120)">深度 = 4</text>

        <rect x="176" y="34" width="48" height="26" rx="4" fill="#DBEAFE" stroke="#2563EB" stroke-width="1.6"/>
        <text x="200" y="51" text-anchor="middle" font-size="12" font-weight="800" fill="#1E3A8A">M</text>
        <text x="268" y="50" font-size="10.5" font-weight="700" fill="#D97706">← 扇出 = 3</text>

        <!-- L2: A, B, C -->
        <line x1="200" y1="60" x2="96" y2="86" stroke="#334155" stroke-width="1.4"/>
        <line x1="200" y1="60" x2="200" y2="86" stroke="#334155" stroke-width="1.4"/>
        <line x1="200" y1="60" x2="304" y2="86" stroke="#334155" stroke-width="1.4"/>
        ${[
          ['A', 76],
          ['B', 180],
          ['C', 284],
        ]
          .map(
            ([t, x]) =>
              `<rect x="${x}" y="86" width="40" height="24" rx="4" fill="#F8FAFC" stroke="#334155" stroke-width="1.4"/>
               <text x="${x + 20}" y="102" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0F172A">${t}</text>`,
          )
          .join('')}

        <!-- L3: D, E, H, L, P -->
        <line x1="96" y1="110" x2="66" y2="134" stroke="#334155" stroke-width="1.3"/>
        <line x1="96" y1="110" x2="126" y2="134" stroke="#334155" stroke-width="1.3"/>
        <line x1="200" y1="110" x2="200" y2="134" stroke="#334155" stroke-width="1.3"/>
        <line x1="304" y1="110" x2="274" y2="134" stroke="#334155" stroke-width="1.3"/>
        <line x1="304" y1="110" x2="334" y2="134" stroke="#334155" stroke-width="1.3"/>
        ${[
          ['D', 50],
          ['E', 110],
          ['H', 184],
          ['L', 258],
          ['P', 318],
        ]
          .map(
            ([t, x]) =>
              `<rect x="${x}" y="134" width="32" height="22" rx="4" fill="#F8FAFC" stroke="#334155" stroke-width="1.3"/>
               <text x="${x + 16}" y="149" text-anchor="middle" font-size="11" font-weight="700" fill="#0F172A">${t}</text>`,
          )
          .join('')}

        <!-- L4: T (high fan-in) -->
        <line x1="126" y1="156" x2="200" y2="180" stroke="#334155" stroke-width="1.3"/>
        <line x1="200" y1="156" x2="200" y2="180" stroke="#334155" stroke-width="1.3"/>
        <line x1="274" y1="156" x2="200" y2="180" stroke="#334155" stroke-width="1.3"/>
        <rect x="180" y="180" width="40" height="24" rx="4" fill="#ECFDF5" stroke="#059669" stroke-width="1.6"/>
        <text x="200" y="196" text-anchor="middle" font-size="11.5" font-weight="800" fill="#064E3B">T</text>
        <text x="266" y="196" font-size="10.5" font-weight="700" fill="#059669">← 扇入 = 3</text>

        <line x1="50" y1="214" x2="350" y2="214" stroke="#7C3AED" stroke-width="1.5" marker-start="url(#arr)" marker-end="url(#arr)"/>
        <text x="200" y="225" text-anchor="middle" font-size="10.5" font-weight="700" fill="#6D28D9">宽度（第3层最多 = 5）</text>

        <!-- Right: SC Symbols Legend -->
        <rect x="396" y="24" width="208" height="190" rx="8" fill="#F8FAFC" stroke="#CBD5E1"/>
        <text x="500" y="44" text-anchor="middle" font-size="12" font-weight="800" fill="#0F172A">SC 核心符号图例</text>

        <circle cx="422" cy="70" r="4.5" fill="#FFFFFF" stroke="#0284C7" stroke-width="1.8"/>
        <line x1="427" y1="70" x2="464" y2="70" stroke="#0284C7" stroke-width="1.6" marker-end="url(#arr)"/>
        <text x="474" y="74" font-size="11" font-weight="600" fill="#1E293B">空心圆尾：数据信息</text>

        <circle cx="422" cy="102" r="4.5" fill="#DC2626"/>
        <line x1="427" y1="102" x2="464" y2="102" stroke="#DC2626" stroke-width="1.6" marker-end="url(#arr-red)"/>
        <text x="474" y="106" font-size="11" font-weight="600" fill="#1E293B">实心圆尾：控制信息</text>

        <polygon points="442,126 452,135 442,144 432,135" fill="#FEF3C7" stroke="#D97706" stroke-width="1.5"/>
        <line x1="436" y1="140" x2="424" y2="152" stroke="#334155" stroke-width="1.3"/>
        <line x1="448" y1="140" x2="460" y2="152" stroke="#334155" stroke-width="1.3"/>
        <text x="474" y="142" font-size="11" font-weight="600" fill="#1E293B">菱形：条件调用</text>

        <line x1="426" y1="172" x2="426" y2="198" stroke="#334155" stroke-width="1.3"/>
        <line x1="454" y1="172" x2="454" y2="198" stroke="#334155" stroke-width="1.3"/>
        <path d="M418,186 A22,12 0 1,1 462,186" fill="none" stroke="#7C3AED" stroke-width="1.6" marker-end="url(#arr)"/>
        <text x="474" y="190" font-size="11" font-weight="600" fill="#1E293B">弧箭头：循环调用</text>
        `,
      ),
    },
  ],

  'ch4-arch-ood': [
    {
      id: 'diag-uml-class',
      title: 'UML 类图：Student 类构成与四大关系箭头速查',
      caption: '可见性：+ 公有、- 私有、# 保护、~ 包内；牢记依赖/泛化/关联/实现的虚实与箭头形状',
      svg: svgWrap(
        640,
        228,
        `
        <!-- Student Class Box -->
        <rect x="20" y="22" width="198" height="184" rx="6" fill="#FFFBEB" stroke="#D97706" stroke-width="1.8"/>
        <rect x="20" y="22" width="198" height="32" rx="6" fill="#FEF3C7" stroke="#D97706" stroke-width="1.8"/>
        <text x="119" y="43" text-anchor="middle" font-size="13.5" font-weight="800" fill="#78350F">Student</text>
        <line x1="20" y1="98" x2="218" y2="98" stroke="#D97706" stroke-width="1.3"/>
        <text x="30" y="72" font-size="11.5" font-family="Consolas,monospace" fill="#1E293B">- studentId: String</text>
        <text x="30" y="89" font-size="11.5" font-family="Consolas,monospace" fill="#1E293B">- studentName: String</text>
        <line x1="20" y1="152" x2="218" y2="152" stroke="#D97706" stroke-width="1.3"/>
        <text x="30" y="118" font-size="11.5" font-family="Consolas,monospace" fill="#065F46">+ attendLesson(): void</text>
        <text x="30" y="135" font-size="11.5" font-family="Consolas,monospace" fill="#B45309"># doSports(): void</text>
        <text x="30" y="148" font-size="10.5" font-family="Consolas,monospace" fill="#9F1239">- showName(): void</text>
        <text x="30" y="170" font-size="10.5" font-weight="700" fill="#78350F">职责说明：</text>
        <text x="30" y="186" font-size="10.5" fill="#475569">完成课程学习并通过考试；</text>
        <text x="30" y="200" font-size="10.5" fill="#475569">完成毕业论文并通过答辩。</text>

        <!-- Right: 4 Class Relationships -->
        <text x="430" y="24" text-anchor="middle" font-size="12.5" font-weight="800" fill="#1E3A8A">类间四大关系（实/虚线 + 箭头形状）</text>

        <!-- 1. Dependency -->
        <rect x="242" y="38" width="76" height="28" rx="4" fill="#F8FAFC" stroke="#334155"/>
        <text x="280" y="56" text-anchor="middle" font-size="11.5" font-weight="700">Person</text>
        <line x1="318" y1="52" x2="404" y2="52" stroke="#334155" stroke-width="1.6" stroke-dasharray="5,3" marker-end="url(#open-arr)"/>
        <rect x="408" y="38" width="70" height="28" rx="4" fill="#F8FAFC" stroke="#334155"/>
        <text x="443" y="56" text-anchor="middle" font-size="11.5" font-weight="700">Car</text>
        <text x="492" y="56" font-size="11.5" font-weight="700" fill="#0F766E">依赖（虚线箭头）</text>

        <!-- 2. Generalization -->
        <rect x="242" y="82" width="76" height="28" rx="4" fill="#F8FAFC" stroke="#334155"/>
        <text x="280" y="100" text-anchor="middle" font-size="11.5" font-weight="700">Bird / Dog</text>
        <line x1="318" y1="96" x2="404" y2="96" stroke="#334155" stroke-width="1.6" marker-end="url(#tri-open)"/>
        <rect x="408" y="82" width="70" height="28" rx="4" fill="#F8FAFC" stroke="#334155"/>
        <text x="443" y="100" text-anchor="middle" font-size="11.5" font-weight="700">Animal</text>
        <text x="492" y="100" font-size="11.5" font-weight="700" fill="#2563EB">泛化（实线空心三角）</text>

        <!-- 3. Association -->
        <rect x="242" y="126" width="76" height="28" rx="4" fill="#F8FAFC" stroke="#334155"/>
        <text x="280" y="144" text-anchor="middle" font-size="11.5" font-weight="700">Customer</text>
        <line x1="318" y1="140" x2="404" y2="140" stroke="#334155" stroke-width="1.6" marker-end="url(#open-arr)"/>
        <rect x="408" y="126" width="70" height="28" rx="4" fill="#F8FAFC" stroke="#334155"/>
        <text x="443" y="144" text-anchor="middle" font-size="11.5" font-weight="700">Address</text>
        <text x="492" y="144" font-size="11.5" font-weight="700" fill="#7C3AED">关联（实线/单向箭头）</text>

        <!-- 4. Realization -->
        <rect x="242" y="170" width="76" height="28" rx="4" fill="#F8FAFC" stroke="#334155"/>
        <text x="280" y="188" text-anchor="middle" font-size="11.5" font-weight="700">ImplClass</text>
        <line x1="318" y1="184" x2="404" y2="184" stroke="#334155" stroke-width="1.6" stroke-dasharray="5,3" marker-end="url(#tri-open)"/>
        <rect x="408" y="170" width="70" height="28" rx="4" fill="#F8FAFC" stroke="#334155"/>
        <text x="443" y="188" text-anchor="middle" font-size="11" font-weight="700">&lt;&lt;Iface&gt;&gt;</text>
        <text x="492" y="188" font-size="11.5" font-weight="700" fill="#BE123C">实现（虚线空心三角）</text>
        `,
      ),
    },
  ],

  'ch4-arch-deploy': [
    {
      id: 'diag-uml-deploy',
      title: 'UML 部署图案例：应用服务器 ↔ 数据库服务器物理拓扑',
      caption: '三维立方体表示硬件节点（处理器/设备），连线标注通信协议（千兆以太网 / TCP/IP）',
      svg: svgWrap(
        560,
        152,
        `
        <!-- Node 1: App Server -->
        <polygon points="36,36 52,22 212,22 196,36" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.6"/>
        <polygon points="196,36 212,22 212,114 196,128" fill="#BAE6FD" stroke="#0284C7" stroke-width="1.6"/>
        <rect x="36" y="36" width="160" height="92" fill="#F0F9FF" stroke="#0284C7" stroke-width="1.6"/>
        <text x="116" y="56" text-anchor="middle" font-size="10.5" fill="#0369A1">&lt;&lt;application server&gt;&gt;</text>
        <text x="116" y="73" text-anchor="middle" font-size="12" font-weight="800" fill="#0C4A6E">应用服务器（处理器）</text>
        <rect x="54" y="84" width="124" height="32" rx="4" fill="#FFFFFF" stroke="#0284C7" stroke-width="1.2"/>
        <text x="116" y="104" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">Web / EJB 运行环境</text>

        <!-- Comm Link -->
        <line x1="212" y1="76" x2="348" y2="76" stroke="#334155" stroke-width="2"/>
        <rect x="234" y="50" width="92" height="20" rx="4" fill="#FEF3C7" stroke="#D97706" stroke-width="1"/>
        <text x="280" y="64" text-anchor="middle" font-size="10.5" font-weight="700" fill="#78350F">&lt;&lt;TCP/IP&gt;&gt;</text>
        <text x="280" y="94" text-anchor="middle" font-size="10.5" fill="#475569">千兆以太网通信路径</text>

        <!-- Node 2: DB Server -->
        <polygon points="348,36 364,22 524,22 508,36" fill="#EDE9FE" stroke="#7C3AED" stroke-width="1.6"/>
        <polygon points="508,36 524,22 524,114 508,128" fill="#DDD6FE" stroke="#7C3AED" stroke-width="1.6"/>
        <rect x="348" y="36" width="160" height="92" fill="#F5F3FF" stroke="#7C3AED" stroke-width="1.6"/>
        <text x="428" y="56" text-anchor="middle" font-size="10.5" fill="#6D28D9">&lt;&lt;database server&gt;&gt;</text>
        <text x="428" y="73" text-anchor="middle" font-size="12" font-weight="800" fill="#4C1D95">数据库服务器（处理器）</text>
        <rect x="366" y="84" width="124" height="32" rx="4" fill="#FFFFFF" stroke="#7C3AED" stroke-width="1.2"/>
        <text x="428" y="104" text-anchor="middle" font-size="11" font-weight="600" fill="#1E293B">Oracle / SQL DBMS</text>
        `,
      ),
    },
  ],

  'ch4-detail-flow': [
    {
      id: 'diag-flowchart-ex3357',
      title: '程序流程图试题标准答案（视频 33:57 伪码画流程图）',
      caption: '重点：DO UNTIL B 为后判定循环——先执行 X1 再判 B，B 为 F 回到 X1 上方继续循环，B 为 T 退出汇入 Z',
      svg: svgWrap(
        600,
        310,
        `
        <!-- Left: Pseudocode card -->
        <rect x="18" y="24" width="194" height="248" rx="8" fill="#0F172A"/>
        <text x="32" y="48" font-size="12" font-weight="700" fill="#38BDF8">题目伪码（33:57）</text>
        <text x="32" y="76" font-size="12.5" font-family="Consolas,monospace" fill="#F8FAFC">START</text>
        <text x="32" y="98" font-size="12.5" font-family="Consolas,monospace" fill="#FDE68A">  IF A THEN</text>
        <text x="32" y="120" font-size="12.5" font-family="Consolas,monospace" fill="#A7F3D0">    X1</text>
        <text x="32" y="142" font-size="12.5" font-family="Consolas,monospace" fill="#FCA5A5">    DO UNTIL B</text>
        <text x="32" y="164" font-size="12.5" font-family="Consolas,monospace" fill="#FDE68A">  ELSE</text>
        <text x="32" y="186" font-size="12.5" font-family="Consolas,monospace" fill="#BAE6FD">    X2</text>
        <text x="32" y="208" font-size="12.5" font-family="Consolas,monospace" fill="#BAE6FD">    Y</text>
        <text x="32" y="230" font-size="12.5" font-family="Consolas,monospace" fill="#FDE68A">  END IF</text>
        <text x="32" y="250" font-size="12.5" font-family="Consolas,monospace" fill="#F8FAFC">  Z  /  STOP</text>

        <!-- Right: Flowchart Answer -->
        <rect x="358" y="14" width="84" height="28" rx="14" fill="#ECFDF5" stroke="#059669" stroke-width="1.8"/>
        <text x="400" y="33" text-anchor="middle" font-size="12" font-weight="800" fill="#064E3B">START</text>
        <line x1="400" y1="42" x2="400" y2="58" stroke="#334155" stroke-width="1.6" marker-end="url(#arr)"/>

        <!-- Diamond A -->
        <polygon points="400,60 444,82 400,104 356,82" fill="#FEF3C7" stroke="#D97706" stroke-width="1.8"/>
        <text x="400" y="87" text-anchor="middle" font-size="13" font-weight="800" fill="#78350F">A</text>

        <!-- T Branch (Left: X1 + DO UNTIL B) -->
        <path d="M356,82 L308,82 L308,116" fill="none" stroke="#334155" stroke-width="1.6" marker-end="url(#arr)"/>
        <text x="334" y="75" font-size="11.5" font-weight="800" fill="#059669">T</text>

        <rect x="274" y="118" width="68" height="30" rx="4" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.7"/>
        <text x="308" y="138" text-anchor="middle" font-size="12.5" font-weight="700" fill="#1E3A8A">X1</text>
        <line x1="308" y1="148" x2="308" y2="168" stroke="#334155" stroke-width="1.6" marker-end="url(#arr)"/>

        <polygon points="308,170 344,190 308,210 272,190" fill="#FFF1F2" stroke="#E11D48" stroke-width="1.8"/>
        <text x="308" y="195" text-anchor="middle" font-size="12.5" font-weight="800" fill="#881337">B</text>

        <!-- Loop back F -->
        <path d="M272,190 L242,190 L242,108 L305,108" fill="none" stroke="#DC2626" stroke-width="1.7" marker-end="url(#arr-red)"/>
        <text x="256" y="183" font-size="11" font-weight="800" fill="#DC2626">F</text>
        <text x="242" y="101" text-anchor="middle" font-size="9.5" font-weight="700" fill="#DC2626">循环回X1前</text>

        <!-- Exit B (T) -->
        <path d="M308,210 L308,228 L398,228" fill="none" stroke="#334155" stroke-width="1.6"/>
        <text x="318" y="222" font-size="11" font-weight="800" fill="#059669">T</text>

        <!-- F Branch (Right: X2 -> Y) -->
        <path d="M444,82 L500,82 L500,116" fill="none" stroke="#334155" stroke-width="1.6" marker-end="url(#arr)"/>
        <text x="468" y="75" font-size="11.5" font-weight="800" fill="#DC2626">F</text>

        <rect x="466" y="118" width="68" height="30" rx="4" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.7"/>
        <text x="500" y="138" text-anchor="middle" font-size="12.5" font-weight="700" fill="#1E3A8A">X2</text>
        <line x1="500" y1="148" x2="500" y2="168" stroke="#334155" stroke-width="1.6" marker-end="url(#arr)"/>

        <rect x="466" y="170" width="68" height="30" rx="4" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.7"/>
        <text x="500" y="190" text-anchor="middle" font-size="12.5" font-weight="700" fill="#1E3A8A">Y</text>

        <path d="M500,200 L500,228 L402,228" fill="none" stroke="#334155" stroke-width="1.6"/>

        <!-- Merge -> Z -> STOP -->
        <line x1="400" y1="228" x2="400" y2="241" stroke="#334155" stroke-width="1.6" marker-end="url(#arr)"/>
        <rect x="366" y="243" width="68" height="26" rx="4" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.7"/>
        <text x="400" y="261" text-anchor="middle" font-size="12.5" font-weight="700" fill="#1E3A8A">Z</text>
        <line x1="400" y1="269" x2="400" y2="278" stroke="#334155" stroke-width="1.6" marker-end="url(#arr)"/>
        <rect x="362" y="280" width="76" height="24" rx="12" fill="#FFF1F2" stroke="#E11D48" stroke-width="1.6"/>
        <text x="400" y="296" text-anchor="middle" font-size="11.5" font-weight="800" fill="#881337">STOP</text>
        `,
      ),
    },
  ],

  'ch4-detail-ns-pad': [
    {
      id: 'diag-ns-pad-structures',
      title: '盒图（N-S图）五种基本控制结构速览',
      caption: 'N-S 图完全取消流程线，所有结构严格嵌套；PAD 图以二维树形向右展开，支持递归',
      svg: svgWrap(
        640,
        152,
        `
        <!-- 1. Sequence -->
        <rect x="18" y="24" width="84" height="44" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.6"/>
        <text x="60" y="51" text-anchor="middle" font-size="13" font-weight="700" fill="#1E3A8A">A</text>
        <rect x="18" y="68" width="84" height="44" fill="#E0F2FE" stroke="#2563EB" stroke-width="1.6"/>
        <text x="60" y="95" text-anchor="middle" font-size="13" font-weight="700" fill="#1E3A8A">B</text>
        <text x="60" y="134" text-anchor="middle" font-size="11.5" font-weight="700" fill="#334155">① 顺序型</text>

        <!-- 2. Selection -->
        <rect x="122" y="24" width="110" height="88" fill="#FFFFFF" stroke="#059669" stroke-width="1.6"/>
        <polygon points="122,24 232,24 177,60" fill="#ECFDF5" stroke="#059669" stroke-width="1.4"/>
        <line x1="122" y1="60" x2="232" y2="60" stroke="#059669" stroke-width="1.4"/>
        <line x1="177" y1="60" x2="177" y2="112" stroke="#059669" stroke-width="1.4"/>
        <text x="177" y="42" text-anchor="middle" font-size="12" font-weight="700" fill="#064E3B">P</text>
        <text x="136" y="55" font-size="10.5" font-weight="700" fill="#059669">T</text>
        <text x="214" y="55" font-size="10.5" font-weight="700" fill="#DC2626">F</text>
        <text x="150" y="90" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0F172A">A</text>
        <text x="204" y="90" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0F172A">B</text>
        <text x="177" y="134" text-anchor="middle" font-size="11.5" font-weight="700" fill="#334155">② 选择型</text>

        <!-- 3. DO-WHILE -->
        <rect x="252" y="24" width="104" height="88" fill="#FEF3C7" stroke="#D97706" stroke-width="1.6"/>
        <rect x="276" y="52" width="80" height="60" fill="#FFFFFF" stroke="#D97706" stroke-width="1.5"/>
        <text x="304" y="42" text-anchor="middle" font-size="11" font-weight="700" fill="#78350F">WHILE P</text>
        <text x="316" y="86" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0F172A">S</text>
        <text x="304" y="134" text-anchor="middle" font-size="11.5" font-weight="700" fill="#334155">③ WHILE型</text>

        <!-- 4. DO-UNTIL -->
        <rect x="376" y="24" width="104" height="88" fill="#FFF1F2" stroke="#E11D48" stroke-width="1.6"/>
        <rect x="400" y="24" width="80" height="60" fill="#FFFFFF" stroke="#E11D48" stroke-width="1.5"/>
        <text x="440" y="58" text-anchor="middle" font-size="12.5" font-weight="700" fill="#0F172A">S</text>
        <text x="428" y="102" text-anchor="middle" font-size="11" font-weight="700" fill="#881337">UNTIL P</text>
        <text x="428" y="134" text-anchor="middle" font-size="11.5" font-weight="700" fill="#334155">④ UNTIL型</text>

        <!-- 5. CASE -->
        <rect x="500" y="24" width="122" height="88" fill="#FFFFFF" stroke="#7C3AED" stroke-width="1.6"/>
        <line x1="500" y1="54" x2="622" y2="54" stroke="#7C3AED" stroke-width="1.4"/>
        <line x1="500" y1="24" x2="540" y2="54" stroke="#7C3AED" stroke-width="1.2"/>
        <line x1="622" y1="24" x2="582" y2="54" stroke="#7C3AED" stroke-width="1.2"/>
        <line x1="540" y1="54" x2="540" y2="112" stroke="#7C3AED" stroke-width="1.3"/>
        <line x1="582" y1="54" x2="582" y2="112" stroke="#7C3AED" stroke-width="1.3"/>
        <text x="561" y="42" text-anchor="middle" font-size="11.5" font-weight="700" fill="#4C1D95">CASE P</text>
        <text x="520" y="86" text-anchor="middle" font-size="11.5" font-weight="700">A1</text>
        <text x="561" y="86" text-anchor="middle" font-size="11.5" font-weight="700">A2</text>
        <text x="602" y="86" text-anchor="middle" font-size="11.5" font-weight="700">An</text>
        <text x="561" y="134" text-anchor="middle" font-size="11.5" font-weight="700" fill="#334155">⑤ CASE多分支</text>
        `,
      ),
    },
  ],

  'ch4-detail-dt': [
    {
      id: 'diag-decision-tree',
      title: '判定树例题答案（航空服务策略判定树）',
      caption: '判定树直观展示“里程”与“时间”两层条件组合对应的 4 条结果路径',
      svg: svgWrap(
        560,
        175,
        `
        <rect x="20" y="70" width="90" height="34" rx="6" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.7"/>
        <text x="65" y="92" text-anchor="middle" font-size="12.5" font-weight="700" fill="#1E3A8A">服务规则</text>

        <path d="M110,87 L154,48 L228,48" fill="none" stroke="#334155" stroke-width="1.6"/>
        <text x="190" y="42" text-anchor="middle" font-size="11" font-weight="700" fill="#0F766E">里程 &lt; 1000km</text>
        <path d="M110,87 L154,128 L228,128" fill="none" stroke="#334155" stroke-width="1.6"/>
        <text x="190" y="122" text-anchor="middle" font-size="11" font-weight="700" fill="#7C3AED">里程 ≥ 1000km</text>

        <!-- Sub-branches top -->
        <path d="M228,48 L268,28 L354,28" fill="none" stroke="#334155" stroke-width="1.4"/>
        <text x="312" y="23" text-anchor="middle" font-size="10.5" fill="#475569">时间 &lt; 4小时</text>
        <rect x="358" y="14" width="178" height="26" rx="5" fill="#FFF1F2" stroke="#E11D48" stroke-width="1.3"/>
        <text x="447" y="31" text-anchor="middle" font-size="11.5" font-weight="700" fill="#881337">不供应餐饮</text>

        <path d="M228,48 L268,68 L354,68" fill="none" stroke="#334155" stroke-width="1.4"/>
        <text x="312" y="63" text-anchor="middle" font-size="10.5" fill="#475569">时间 ≥ 4小时</text>
        <rect x="358" y="54" width="178" height="26" rx="5" fill="#ECFDF5" stroke="#059669" stroke-width="1.3"/>
        <text x="447" y="71" text-anchor="middle" font-size="11.5" font-weight="700" fill="#064E3B">免费茶水、免费餐</text>

        <!-- Sub-branches bottom -->
        <path d="M228,128 L268,108 L354,108" fill="none" stroke="#334155" stroke-width="1.4"/>
        <text x="312" y="103" text-anchor="middle" font-size="10.5" fill="#475569">时间 &lt; 4小时</text>
        <rect x="358" y="94" width="178" height="26" rx="5" fill="#ECFDF5" stroke="#059669" stroke-width="1.3"/>
        <text x="447" y="111" text-anchor="middle" font-size="11.5" font-weight="700" fill="#064E3B">免费茶水、免费餐</text>

        <path d="M228,128 L268,148 L354,148" fill="none" stroke="#334155" stroke-width="1.4"/>
        <text x="312" y="143" text-anchor="middle" font-size="10.5" fill="#475569">时间 ≥ 4小时</text>
        <rect x="358" y="134" width="178" height="26" rx="5" fill="#FEF3C7" stroke="#D97706" stroke-width="1.4"/>
        <text x="447" y="151" text-anchor="middle" font-size="11.5" font-weight="700" fill="#78350F">免费茶水、免费餐、送小礼物</text>
        `,
      ),
    },
  ],

  'ch4-detail-seq': [
    {
      id: 'diag-uml-sequence',
      title: 'UML 序列图（顺序图）交互案例：客户 / 收银员 / 收银机',
      caption: '包含对象框（带下划线）、垂直虚线生命线、竖向激活条、同步/自反/返回消息箭头',
      svg: svgWrap(
        560,
        220,
        `
        <!-- Objects -->
        ${[
          ['客户', 90],
          ['收银员', 280],
          ['收银机: 硬件', 470],
        ]
          .map(
            ([name, cx]) =>
              `<rect x="${cx - 52}" y="14" width="104" height="32" rx="4" fill="#FEF9C3" stroke="#CA8A04" stroke-width="1.6"/>
               <text x="${cx}" y="35" text-anchor="middle" font-size="12" font-weight="700" text-decoration="underline" fill="#713F12">${name}</text>
               <line x1="${cx}" y1="46" x2="${cx}" y2="206" stroke="#64748B" stroke-width="1.4" stroke-dasharray="5,4"/>`,
          )
          .join('')}

        <!-- Activations -->
        <rect x="84" y="64" width="12" height="126" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.3"/>
        <rect x="274" y="72" width="12" height="110" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.3"/>
        <rect x="464" y="94" width="12" height="62" fill="#E0F2FE" stroke="#0284C7" stroke-width="1.3"/>

        <!-- Messages -->
        <line x1="96" y1="76" x2="272" y2="76" stroke="#334155" stroke-width="1.7" marker-end="url(#arr)"/>
        <text x="184" y="70" text-anchor="middle" font-size="11" font-weight="600" fill="#0F172A">1: 提交商品（同步消息）</text>

        <line x1="286" y1="98" x2="462" y2="98" stroke="#334155" stroke-width="1.7" marker-end="url(#arr)"/>
        <text x="374" y="92" text-anchor="middle" font-size="11" font-weight="600" fill="#0F172A">2: 扫码录入</text>

        <!-- Self message -->
        <path d="M476,112 L512,112 L512,130 L478,130" fill="none" stroke="#7C3AED" stroke-width="1.5" marker-end="url(#arr)"/>
        <text x="518" y="124" font-size="10" font-weight="700" fill="#6D28D9">自反</text>

        <line x1="464" y1="150" x2="288" y2="150" stroke="#0F766E" stroke-width="1.5" stroke-dasharray="5,3" marker-end="url(#open-arr)"/>
        <text x="374" y="144" text-anchor="middle" font-size="11" fill="#0F766E">3: 返回金额（返回消息）</text>

        <line x1="274" y1="178" x2="98" y2="178" stroke="#0F766E" stroke-width="1.5" stroke-dasharray="5,3" marker-end="url(#open-arr)"/>
        <text x="184" y="172" text-anchor="middle" font-size="11" fill="#0F766E">4: 打印小票并找零</text>
        `,
      ),
    },
  ],

  'ch4-detail-act': [
    {
      id: 'diag-uml-activity',
      title: 'UML 活动图核心元素综合图：分叉汇合 + 泳道 + 对象流',
      caption: '粗黑同步条表示并发分叉与汇合；纵向分隔线为泳道；虚线箭头连接矩形对象流节点',
      svg: svgWrap(
        580,
        220,
        `
        <!-- Swimlanes -->
        <rect x="16" y="14" width="274" height="192" fill="#F8FAFC" stroke="#94A3B8" stroke-width="1.3"/>
        <rect x="290" y="14" width="274" height="192" fill="#F8FAFC" stroke="#94A3B8" stroke-width="1.3"/>
        <rect x="16" y="14" width="274" height="26" fill="#E0F2FE" stroke="#94A3B8" stroke-width="1.3"/>
        <rect x="290" y="14" width="274" height="26" fill="#FEF3C7" stroke="#94A3B8" stroke-width="1.3"/>
        <text x="153" y="31" text-anchor="middle" font-size="12" font-weight="800" fill="#0C4A6E">泳道 A：客户</text>
        <text x="427" y="31" text-anchor="middle" font-size="12" font-weight="800" fill="#78350F">泳道 B：订单系统</text>

        <!-- Start -> Submit -->
        <circle cx="54" cy="72" r="8" fill="#0F172A"/>
        <line x1="62" y1="72" x2="98" y2="72" stroke="#334155" stroke-width="1.5" marker-end="url(#arr)"/>
        <rect x="102" y="54" width="110" height="36" rx="14" fill="#FFFFFF" stroke="#0284C7" stroke-width="1.6"/>
        <text x="157" y="77" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0C4A6E">提交订单</text>

        <!-- Object flow -->
        <line x1="157" y1="90" x2="157" y2="128" stroke="#7C3AED" stroke-width="1.5" stroke-dasharray="4,3" marker-end="url(#open-arr)"/>
        <rect x="92" y="132" width="130" height="36" fill="#F5F3FF" stroke="#7C3AED" stroke-width="1.5"/>
        <text x="157" y="148" text-anchor="middle" font-size="11" font-weight="700" fill="#4C1D95">订单: Order</text>
        <text x="157" y="162" text-anchor="middle" font-size="10" fill="#6D28D9">[已创建]</text>

        <!-- Cross swimlane to Fork bar -->
        <line x1="212" y1="72" x2="328" y2="72" stroke="#334155" stroke-width="1.6" marker-end="url(#arr)"/>
        <rect x="332" y="54" width="6" height="84" rx="2" fill="#0F172A"/>
        <text x="335" y="152" text-anchor="middle" font-size="10" font-weight="700" fill="#0F172A">分叉</text>

        <!-- Parallel branches -->
        <line x1="338" y1="72" x2="372" y2="72" stroke="#334155" stroke-width="1.5" marker-end="url(#arr)"/>
        <rect x="376" y="56" width="84" height="32" rx="12" fill="#ECFDF5" stroke="#059669" stroke-width="1.5"/>
        <text x="418" y="76" text-anchor="middle" font-size="11" font-weight="700" fill="#064E3B">扣减库存</text>

        <line x1="338" y1="120" x2="372" y2="120" stroke="#334155" stroke-width="1.5" marker-end="url(#arr)"/>
        <rect x="376" y="104" width="84" height="32" rx="12" fill="#ECFDF5" stroke="#059669" stroke-width="1.5"/>
        <text x="418" y="124" text-anchor="middle" font-size="11" font-weight="700" fill="#064E3B">生成运单</text>

        <!-- Join bar -->
        <line x1="460" y1="72" x2="492" y2="72" stroke="#334155" stroke-width="1.5" marker-end="url(#arr)"/>
        <line x1="460" y1="120" x2="492" y2="120" stroke="#334155" stroke-width="1.5" marker-end="url(#arr)"/>
        <rect x="496" y="54" width="6" height="84" rx="2" fill="#0F172A"/>
        <text x="499" y="152" text-anchor="middle" font-size="10" font-weight="700" fill="#0F172A">汇合</text>

        <!-- End -->
        <line x1="502" y1="96" x2="530" y2="96" stroke="#334155" stroke-width="1.6" marker-end="url(#arr)"/>
        <circle cx="542" cy="96" r="9" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.8"/>
        <circle cx="542" cy="96" r="5" fill="#0F172A"/>
        `,
      ),
    },
  ],

  'ch5-overview': [
    {
      id: 'diag-test-vmodel',
      title: '测试阶段与开发阶段对应关系（V 型与文档对应链）',
      caption: '自底向上逐步集成：单元测试 ↔ 详细设计/代码；集成测试 ↔ 概要设计；确认测试 ↔ 需求分析',
      svg: svgWrap(
        600,
        162,
        `
        <!-- Top row: Dev -->
        ${[
          ['需求分析说明书', 24, '#EFF6FF', '#2563EB'],
          ['概要设计说明书', 168, '#ECFDF5', '#059669'],
          ['详细设计说明书', 312, '#FEF3C7', '#D97706'],
          ['源程序代码', 456, '#F5F3FF', '#7C3AED'],
        ]
          .map(
            ([lbl, x, bg, bd]) =>
              `<rect x="${x}" y="18" width="122" height="36" rx="6" fill="${bg}" stroke="${bd}" stroke-width="1.6"/>
               <text x="${x + 61}" y="40" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0F172A">${lbl}</text>`,
          )
          .join('')}
        <line x1="146" y1="36" x2="164" y2="36" stroke="#334155" stroke-width="1.5" marker-end="url(#arr)"/>
        <line x1="290" y1="36" x2="308" y2="36" stroke="#334155" stroke-width="1.5" marker-end="url(#arr)"/>
        <line x1="434" y1="36" x2="452" y2="36" stroke="#334155" stroke-width="1.5" marker-end="url(#arr)"/>

        <!-- Bottom row: Test -->
        ${[
          ['确认测试（验证需求）', 24, '#EFF6FF', '#2563EB'],
          ['集成测试（验证接口）', 196, '#ECFDF5', '#059669'],
          ['单元测试（白盒模块）', 390, '#FEF3C7', '#D97706'],
        ]
          .map(
            ([lbl, x, bg, bd]) =>
              `<rect x="${x}" y="106" width="150" height="36" rx="6" fill="${bg}" stroke="${bd}" stroke-width="1.8"/>
               <text x="${x + 75}" y="128" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0F172A">${lbl}</text>`,
          )
          .join('')}

        <!-- Bottom-up test flow -->
        <line x1="390" y1="124" x2="350" y2="124" stroke="#E11D48" stroke-width="1.8" marker-end="url(#arr-red)"/>
        <line x1="196" y1="124" x2="178" y2="124" stroke="#E11D48" stroke-width="1.8" marker-end="url(#arr-red)"/>

        <!-- Vertical correspondence arrows -->
        <line x1="85" y1="54" x2="85" y2="104" stroke="#2563EB" stroke-width="1.5" stroke-dasharray="4,3" marker-start="url(#arr)" marker-end="url(#arr)"/>
        <line x1="246" y1="54" x2="262" y2="104" stroke="#059669" stroke-width="1.5" stroke-dasharray="4,3" marker-start="url(#arr)" marker-end="url(#arr)"/>
        <line x1="388" y1="54" x2="442" y2="104" stroke="#D97706" stroke-width="1.5" stroke-dasharray="4,3" marker-start="url(#arr)" marker-end="url(#arr)"/>
        <line x1="514" y1="54" x2="486" y2="104" stroke="#7C3AED" stroke-width="1.5" stroke-dasharray="4,3" marker-start="url(#arr)" marker-end="url(#arr)"/>
        `,
      ),
    },
  ],

  'ch5-bb-eq': [
    {
      id: 'diag-eq-axis',
      title: '等价类划分原则 1 数轴示意（1 ≤ 项数 ≤ 999）',
      caption: '范围条件划分为 1 个有效等价类 + 2 个无效等价类；无效等价类必须每条用例单独覆盖 1 个',
      svg: svgWrap(
        560,
        104,
        `
        <line x1="28" y1="58" x2="532" y2="58" stroke="#334155" stroke-width="2" marker-end="url(#arr)"/>
        <rect x="44" y="48" width="130" height="20" rx="4" fill="#FFE4E6" stroke="#E11D48" stroke-width="1.3"/>
        <rect x="178" y="46" width="204" height="24" rx="4" fill="#D1FAE5" stroke="#059669" stroke-width="1.8"/>
        <rect x="386" y="48" width="130" height="20" rx="4" fill="#FFE4E6" stroke="#E11D48" stroke-width="1.3"/>

        <text x="109" y="62" text-anchor="middle" font-size="11.5" font-weight="700" fill="#9F1239">项数 &lt; 1</text>
        <text x="280" y="62" text-anchor="middle" font-size="12" font-weight="800" fill="#065F46">1 ≤ 项数 ≤ 999</text>
        <text x="451" y="62" text-anchor="middle" font-size="11.5" font-weight="700" fill="#9F1239">项数 &gt; 999</text>

        <text x="109" y="34" text-anchor="middle" font-size="11" font-weight="700" fill="#DC2626">无效等价类 ①</text>
        <text x="280" y="34" text-anchor="middle" font-size="11.5" font-weight="800" fill="#059669">有效等价类</text>
        <text x="451" y="34" text-anchor="middle" font-size="11" font-weight="700" fill="#DC2626">无效等价类 ②</text>

        <circle cx="178" cy="58" r="4" fill="#059669"/>
        <circle cx="382" cy="58" r="4" fill="#059669"/>
        <text x="178" y="88" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0F172A">1</text>
        <text x="382" y="88" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0F172A">999</text>
        `,
      ),
    },
  ],

  'ch5-bb-bva': [
    {
      id: 'diag-bva-triangle',
      title: '边界值分析案例 6：三角形边长（1~100）测试用例表',
      caption: '固定两腰取正常中间值 50，另一边取最小值 1、次小值 2、正常值 50、次大值 99、最大值 100',
      svg: svgWrap(
        560,
        186,
        `
        <rect x="20" y="16" width="520" height="28" rx="4" fill="#DBEAEE" stroke="#9EB5C4"/>
        <text x="72" y="34" text-anchor="middle" font-size="11.5" font-weight="800" fill="#18334A">测试用例</text>
        <text x="166" y="34" text-anchor="middle" font-size="11.5" font-weight="800" fill="#18334A">边长 a</text>
        <text x="242" y="34" text-anchor="middle" font-size="11.5" font-weight="800" fill="#18334A">边长 b</text>
        <text x="318" y="34" text-anchor="middle" font-size="11.5" font-weight="800" fill="#18334A">边长 c（边界）</text>
        <text x="454" y="34" text-anchor="middle" font-size="11.5" font-weight="800" fill="#18334A">预期输出</text>

        ${[
          ['Test 1', '50', '50', '1（下边界）', '等腰三角形', '#FFFFFF', '#059669'],
          ['Test 2', '50', '50', '2（次下界）', '等腰三角形', '#F8FAFC', '#059669'],
          ['Test 3', '50', '50', '50（正常值）', '等边三角形', '#FFFFFF', '#0284C7'],
          ['Test 4', '50', '50', '99（次上界）', '等腰三角形', '#F8FAFC', '#059669'],
          ['Test 5', '50', '50', '100（上边界）', '非三角形（50+50=100）', '#FFF1F2', '#DC2626'],
        ]
          .map(
            ([t, a, b, c, out, bg, col], idx) => `
              <rect x="20" y="${44 + idx * 26}" width="520" height="26" fill="${bg}" stroke="#E2E8F0"/>
              <text x="72" y="${61 + idx * 26}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#0F172A">${t}</text>
              <text x="166" y="${61 + idx * 26}" text-anchor="middle" font-size="11.5" fill="#334155">${a}</text>
              <text x="242" y="${61 + idx * 26}" text-anchor="middle" font-size="11.5" fill="#334155">${b}</text>
              <text x="318" y="${61 + idx * 26}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#B45309">${c}</text>
              <text x="454" y="${61 + idx * 26}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${col}">${out}</text>
            `,
          )
          .join('')}
        `,
      ),
    },
  ],

  'ch5-bb-ceg': [
    {
      id: 'diag-ceg-case',
      title: '因果图经典例题答案（首字符 #/* 且次字符为数字 → 修改文件）',
      caption: 'c1 与 c2 间加互斥约束 E，经 ∨ 得中间结点 11；再转 8 列判定表（前 2 列因 E 约束不可能，得 6 条用例）',
      svg: svgWrap(
        600,
        228,
        `
        <!-- Left Causes -->
        <circle cx="132" cy="48" r="18" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.8"/>
        <text x="132" y="53" text-anchor="middle" font-size="12.5" font-weight="800" fill="#1E3A8A">c1</text>
        <text x="104" y="52" text-anchor="end" font-size="11" font-weight="600" fill="#1E293B">首字符是 #</text>

        <circle cx="132" cy="112" r="18" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.8"/>
        <text x="132" y="117" text-anchor="middle" font-size="12.5" font-weight="800" fill="#1E3A8A">c2</text>
        <text x="104" y="116" text-anchor="end" font-size="11" font-weight="600" fill="#1E293B">首字符是 *</text>

        <!-- E constraint -->
        <path d="M114,56 Q96,80 114,104" fill="none" stroke="#DC2626" stroke-width="1.8" stroke-dasharray="4,3"/>
        <rect x="92" y="71" width="16" height="17" rx="3" fill="#FFF1F2" stroke="#DC2626"/>
        <text x="100" y="83" text-anchor="middle" font-size="11" font-weight="800" fill="#DC2626">E</text>

        <circle cx="132" cy="182" r="18" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.8"/>
        <text x="132" y="187" text-anchor="middle" font-size="12.5" font-weight="800" fill="#1E3A8A">c3</text>
        <text x="104" y="186" text-anchor="end" font-size="11" font-weight="600" fill="#1E293B">次字符是数字</text>

        <!-- Intermediate node 11 -->
        <line x1="150" y1="50" x2="262" y2="78" stroke="#334155" stroke-width="1.6"/>
        <line x1="150" y1="110" x2="262" y2="84" stroke="#334155" stroke-width="1.6"/>
        <path d="M222,64 Q236,81 222,98" fill="none" stroke="#0F766E" stroke-width="1.8"/>
        <text x="206" y="85" font-size="13" font-weight="800" fill="#0F766E">∨</text>

        <circle cx="282" cy="81" r="19" fill="#FEF3C7" stroke="#D97706" stroke-width="1.8"/>
        <text x="282" y="86" text-anchor="middle" font-size="12.5" font-weight="800" fill="#78350F">11</text>
        <text x="282" y="54" text-anchor="middle" font-size="10" fill="#B45309">中间结点</text>

        <!-- Effects -->
        <circle cx="446" cy="48" r="18" fill="#FFF1F2" stroke="#E11D48" stroke-width="1.8"/>
        <text x="446" y="53" text-anchor="middle" font-size="12.5" font-weight="800" fill="#881337">e1</text>
        <text x="472" y="52" font-size="11.5" font-weight="700" fill="#9F1239">给出信息 N</text>

        <circle cx="446" cy="118" r="18" fill="#ECFDF5" stroke="#059669" stroke-width="1.8"/>
        <text x="446" y="123" text-anchor="middle" font-size="12.5" font-weight="800" fill="#064E3B">e2</text>
        <text x="472" y="122" font-size="11.5" font-weight="700" fill="#065F46">修改文件</text>

        <circle cx="446" cy="182" r="18" fill="#FFF1F2" stroke="#E11D48" stroke-width="1.8"/>
        <text x="446" y="187" text-anchor="middle" font-size="12.5" font-weight="800" fill="#881337">e3</text>
        <text x="472" y="186" font-size="11.5" font-weight="700" fill="#9F1239">给出信息 M</text>

        <!-- 11 --~--> e1 -->
        <line x1="300" y1="76" x2="426" y2="50" stroke="#334155" stroke-width="1.6" marker-end="url(#arr)"/>
        <text x="364" y="56" text-anchor="middle" font-size="14" font-weight="800" fill="#DC2626">~</text>

        <!-- 11 & c3 --^--> e2 -->
        <line x1="300" y1="86" x2="426" y2="116" stroke="#334155" stroke-width="1.6"/>
        <line x1="150" y1="178" x2="426" y2="122" stroke="#334155" stroke-width="1.6"/>
        <path d="M388,104 Q374,120 388,136" fill="none" stroke="#059669" stroke-width="1.8"/>
        <text x="364" y="124" font-size="13" font-weight="800" fill="#059669">∧</text>

        <!-- c3 --~--> e3 -->
        <line x1="150" y1="182" x2="426" y2="182" stroke="#334155" stroke-width="1.6" marker-end="url(#arr)"/>
        <text x="364" y="176" text-anchor="middle" font-size="14" font-weight="800" fill="#DC2626">~</text>

        <text x="300" y="216" text-anchor="middle" font-size="10.5" fill="#475569">6 条用例：#1(改文件) · #A(报M) · *1(改文件) · *A(报M) · A1(报N) · AA(报N和M)</text>
        `,
      ),
    },
  ],

  'ch5-wb-cfg': [
    {
      id: 'diag-wb-graph-matrix',
      title: '白盒基础：流图与图矩阵（连接矩阵）对应示例',
      caption: '图矩阵阶数 = 节点数，矩阵元素 (i, j) 标出节点 i → j 的有向边名称；圈复杂度 V(G) = E - N + 2',
      svg: svgWrap(
        520,
        168,
        `
        <!-- Flow Graph -->
        <text x="128" y="22" text-anchor="middle" font-size="12" font-weight="800" fill="#1E3A8A">控制流图（N=4, E=4）</text>
        <circle cx="80" cy="58" r="16" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.8"/>
        <text x="80" y="63" text-anchor="middle" font-size="12.5" font-weight="800" fill="#1E3A8A">1</text>

        <circle cx="176" cy="58" r="16" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.8"/>
        <text x="176" y="63" text-anchor="middle" font-size="12.5" font-weight="800" fill="#1E3A8A">2</text>

        <circle cx="176" cy="134" r="16" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.8"/>
        <text x="176" y="139" text-anchor="middle" font-size="12.5" font-weight="800" fill="#1E3A8A">3</text>

        <circle cx="80" cy="134" r="16" fill="#EFF6FF" stroke="#2563EB" stroke-width="1.8"/>
        <text x="80" y="139" text-anchor="middle" font-size="12.5" font-weight="800" fill="#1E3A8A">4</text>

        <line x1="96" y1="58" x2="158" y2="58" stroke="#334155" stroke-width="1.6" marker-end="url(#arr)"/>
        <text x="128" y="51" text-anchor="middle" font-size="12" font-weight="700" fill="#DC2626">a</text>

        <line x1="176" y1="74" x2="176" y2="116" stroke="#334155" stroke-width="1.6" marker-end="url(#arr)"/>
        <text x="190" y="99" font-size="12" font-weight="700" fill="#DC2626">b</text>

        <line x1="160" y1="134" x2="98" y2="134" stroke="#334155" stroke-width="1.6" marker-end="url(#arr)"/>
        <text x="128" y="150" text-anchor="middle" font-size="12" font-weight="700" fill="#DC2626">c</text>

        <line x1="80" y1="118" x2="80" y2="76" stroke="#334155" stroke-width="1.6" marker-end="url(#arr)"/>
        <text x="66" y="99" font-size="12" font-weight="700" fill="#DC2626">d</text>

        <!-- Arrow -->
        <text x="242" y="102" font-size="20" font-weight="800" fill="#0F766E">⇒</text>

        <!-- Matrix -->
        <text x="392" y="22" text-anchor="middle" font-size="12" font-weight="800" fill="#065F46">对应图矩阵（4 × 4）</text>
        ${[0, 1, 2, 3, 4]
          .map(
            (r) =>
              `<line x1="286" y1="${34 + r * 24}" x2="496" y2="${34 + r * 24}" stroke="#CBD5E1"/>`,
          )
          .join('')}
        <line x1="286" y1="154" x2="496" y2="154" stroke="#CBD5E1"/>
        ${[0, 1, 2, 3, 4, 5]
          .map(
            (c) =>
              `<line x1="${286 + c * 42}" y1="34" x2="${286 + c * 42}" y2="154" stroke="#CBD5E1"/>`,
          )
          .join('')}
        <rect x="286" y="34" width="210" height="24" fill="#DBEAEE" opacity="0.7"/>
        <rect x="286" y="58" width="42" height="96" fill="#F1F5F9" opacity="0.7"/>
        <text x="307" y="50" text-anchor="middle" font-size="11" font-weight="700">节点</text>
        ${['1', '2', '3', '4']
          .map(
            (n, i) => `
              <text x="${349 + i * 42}" y="50" text-anchor="middle" font-size="11.5" font-weight="700">${n}</text>
              <text x="307" y="${74 + i * 24}" text-anchor="middle" font-size="11.5" font-weight="700">${n}</text>
            `,
          )
          .join('')}
        <text x="391" y="74" text-anchor="middle" font-size="12" font-weight="800" fill="#DC2626">a</text>
        <text x="433" y="98" text-anchor="middle" font-size="12" font-weight="800" fill="#DC2626">b</text>
        <text x="475" y="122" text-anchor="middle" font-size="12" font-weight="800" fill="#DC2626">c</text>
        <text x="349" y="146" text-anchor="middle" font-size="12" font-weight="800" fill="#DC2626">d</text>
        `,
      ),
    },
  ],

  'ch5-wb-ex': [
    {
      id: 'diag-wb-coverage-ex',
      title: '白盒逻辑覆盖综合大题：程序流程图与控制流图（边 a, b, c, d, e）',
      caption: '红色实线为语句覆盖路径 ace；判定覆盖需 ace+abd 或 acd+abe；条件组合覆盖需 4 组用例覆盖 ①~⑧',
      svg: svgWrap(
        640,
        296,
        `
        <!-- Left: Flowchart -->
        <text x="165" y="20" text-anchor="middle" font-size="12.5" font-weight="800" fill="#1E3A8A">程序流程图（标红路径 = ace）</text>
        <line x1="165" y1="28" x2="165" y2="48" stroke="#DC2626" stroke-width="2" marker-end="url(#arr-red)"/>
        <text x="177" y="42" font-size="12" font-weight="800" fill="#DC2626">a</text>

        <!-- Decision 1 -->
        <polygon points="165,50 245,80 165,110 85,80" fill="#FEF3C7" stroke="#D97706" stroke-width="1.8"/>
        <text x="165" y="84" text-anchor="middle" font-size="11.5" font-weight="800" fill="#78350F">A&gt;1 AND B=0</text>

        <!-- Branch c (T) -> X=X/A -->
        <path d="M245,80 L282,80 L282,116" fill="none" stroke="#DC2626" stroke-width="2" marker-end="url(#arr-red)"/>
        <text x="264" y="73" font-size="11" font-weight="800" fill="#DC2626">T (c)</text>
        <rect x="244" y="118" width="76" height="30" rx="4" fill="#FFF1F2" stroke="#DC2626" stroke-width="1.7"/>
        <text x="282" y="138" text-anchor="middle" font-size="12" font-weight="800" fill="#9F1239">X = X / A</text>
        <path d="M282,148 L282,162 L168,162" fill="none" stroke="#DC2626" stroke-width="2"/>

        <!-- Branch b (F) -->
        <line x1="165" y1="110" x2="165" y2="176" stroke="#334155" stroke-width="1.6" marker-end="url(#arr)"/>
        <text x="148" y="144" font-size="11.5" font-weight="700" fill="#334155">F (b)</text>

        <!-- Decision 2 -->
        <polygon points="165,178 245,208 165,238 85,208" fill="#FEF3C7" stroke="#D97706" stroke-width="1.8"/>
        <text x="165" y="212" text-anchor="middle" font-size="11.5" font-weight="800" fill="#78350F">A=2 OR X&gt;1</text>

        <!-- Branch e (T) -> X=X+1 -->
        <path d="M245,208 L282,208 L282,238" fill="none" stroke="#DC2626" stroke-width="2" marker-end="url(#arr-red)"/>
        <text x="264" y="201" font-size="11" font-weight="800" fill="#DC2626">T (e)</text>
        <rect x="244" y="240" width="76" height="28" rx="4" fill="#FFF1F2" stroke="#DC2626" stroke-width="1.7"/>
        <text x="282" y="259" text-anchor="middle" font-size="12" font-weight="800" fill="#9F1239">X = X + 1</text>
        <path d="M282,268 L282,282 L168,282" fill="none" stroke="#DC2626" stroke-width="2"/>

        <!-- Branch d (F) -->
        <line x1="165" y1="238" x2="165" y2="288" stroke="#334155" stroke-width="1.6" marker-end="url(#arr)"/>
        <text x="148" y="266" font-size="11.5" font-weight="700" fill="#334155">F (d)</text>

        <!-- Right: Compact CFG + Test Case Summary Table -->
        <rect x="356" y="26" width="268" height="256" rx="8" fill="#F8FAFC" stroke="#CBD5E1"/>
        <text x="490" y="48" text-anchor="middle" font-size="12" font-weight="800" fill="#0F766E">4 组条件组合覆盖必背用例表</text>
        <text x="490" y="66" text-anchor="middle" font-size="10.5" fill="#475569">格式：[(输入 A, B, X), (预期输出 A, B, X)]</text>

        ${[
          ['用例 1（①⑤）', '(2, 0, 4) → (2, 0, 3)', 'ace', '#ECFDF5', '#059669'],
          ['用例 2（②⑥）', '(2, 1, 1) → (2, 1, 2)', 'abe', '#EFF6FF', '#2563EB'],
          ['用例 3（③⑦）', '(1, 0, 2) → (1, 0, 3)', 'abe', '#FEF3C7', '#D97706'],
          ['用例 4（④⑧）', '(1, 1, 1) → (1, 1, 1)', 'abd', '#FFF1F2', '#E11D48'],
        ]
          .map(
            ([label, io, p, bg, col], idx) => `
              <rect x="370" y="${78 + idx * 42}" width="240" height="34" rx="5" fill="${bg}" stroke="${col}" stroke-width="1.2"/>
              <text x="380" y="${99 + idx * 42}" font-size="11" font-weight="800" fill="${col}">${label}</text>
              <text x="462" y="${99 + idx * 42}" font-size="11" font-family="Consolas,monospace" font-weight="700" fill="#0F172A">${io}</text>
              <text x="602" y="${99 + idx * 42}" text-anchor="end" font-size="10.5" font-weight="800" fill="${col}">${p}</text>
            `,
          )
          .join('')}

        <text x="490" y="258" text-anchor="middle" font-size="10.5" fill="#334155">①A&gt;1,B=0 ②A&gt;1,B≠0 ③A≤1,B=0 ④A≤1,B≠0</text>
        <text x="490" y="274" text-anchor="middle" font-size="10.5" fill="#334155">⑤A=2,X&gt;1 ⑥A=2,X≤1 ⑦A≠2,X&gt;1 ⑧A≠2,X≤1</text>
        `,
      ),
    },
  ],
};

function attachDiagrams(node) {
  let count = 0;
  if (DIAGRAMS_BY_NODE[node.id]) {
    node.diagrams = DIAGRAMS_BY_NODE[node.id];
    count += node.diagrams.length;
  }
  for (const child of node.children || []) {
    count += attachDiagrams(child);
  }
  return count;
}

const seed = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
const attached = attachDiagrams(seed.root);
seed.version = '1.1.0';
fs.writeFileSync(seedPath, `${JSON.stringify(seed, null, 2)}\n`, 'utf8');
console.log(`Attached ${attached} SVG diagrams across ${Object.keys(DIAGRAMS_BY_NODE).length} nodes -> ${seedPath}`);
