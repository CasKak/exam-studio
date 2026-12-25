import { describe, expect, it } from 'vitest';
import {
  autoParseTextTemplate,
  parseJsonTemplate,
  parseMarkdownTemplate,
  parseSpreadsheetTemplate,
} from '../engines/templateParser';
import { buildSampleExcelBuffer } from '../templates/aiPrompts';

describe('AI Template Parser Engine', () => {
  it('strips AI conversational wrapper & code fences and parses Markdown template completely', () => {
    const aiReply = `好的，我已为您把原始文档整理为 ExamStudio 标准 Markdown 格式，请直接复制导入：

\`\`\`markdown
## 章节：第 2 章 运输层

### [单选题] 容易 | 分值：1 | 来源：期中复习题
题干：以下哪项属于面向连接的可靠传输协议？
A. UDP
B. TCP
C. ICMP
D. ARP
答案：B
解析：TCP 提供面向连接、可靠、按序交付的字节流传输服务。

### [填空题] 一般 | 分值：2 | 来源：期中复习题
题干：TCP 建立连接需要经历____次握手，释放连接通常需要____次挥手。
答案：三；四
同义答案：三/3；四/4
解析：三次握手确认双向通信能力，四次挥手保证全双工关闭。

### [简答题] 较难 | 分值：6 | 来源：往年真题
题干：简述 TCP 拥塞控制的四个主要算法。
答案：1. 慢开始；2. 拥塞避免；3. 快重传；4. 快恢复。
得分点：慢开始与拥塞避免（关键词：慢开始、拥塞避免；3分）；快重传与快恢复（关键词：快重传、快恢复；3分）
解析：牢记 RFC 5681 定义的四大拥塞控制机制。
\`\`\`

希望这份题库对您的期末复习有帮助！`;

    const res = parseMarkdownTemplate(aiReply, new Set());
    expect(res.format).toBe('markdown');
    expect(res.totalDetected).toBe(3);
    expect(res.validCount).toBe(3);
    expect(res.warningCount).toBe(0);

    expect(res.items[0].chapter).toBe('第 2 章 运输层');
    expect(res.items[0].type).toBe('single_choice');
    expect(res.items[0].options.length).toBe(4);
    expect(res.items[0].answer).toBe('B');

    expect(res.items[1].type).toBe('fill_blank');
    expect(res.items[1].answer).toEqual(['三', '四']);
    expect(res.items[1].acceptedAliases).toEqual([['三', '3'], ['四', '4']]);

    expect(res.items[2].type).toBe('short_answer');
    expect(res.items[2].scoringPoints.length).toBe(2);
    expect(res.items[2].scoringPoints[0].keywords).toContain('慢开始');
  });

  it('parses JSON template wrapped in AI chatter and detects duplicates', () => {
    const raw = `这是为您整理的 JSON 题库：
\`\`\`json
{
  "questions": [
    {
      "chapter": "第 1 章 导论",
      "type": "true_false",
      "difficulty": "easy",
      "defaultScore": 1,
      "stem": "UDP 协议提供可靠的流量控制和拥塞控制。",
      "answer": "错",
      "explanation": "UDP 是无连接、尽最大努力交付的不可靠协议。"
    },
    {
      "chapter": "第 1 章 导论",
      "type": "true_false",
      "difficulty": "easy",
      "defaultScore": 1,
      "stem": "UDP 协议提供可靠的流量控制和拥塞控制。",
      "answer": "错",
      "explanation": "重复题测试。"
    }
  ]
}
\`\`\``;

    const res = autoParseTextTemplate(raw, new Set());
    expect(res.format).toBe('json');
    expect(res.totalDetected).toBe(2);
    expect(res.duplicateCount).toBe(1);
    expect(res.items[0].answer).toBe('B');
    expect(res.items[1].isDuplicate).toBe(true);
  });

  it('parses generated Excel (.xlsx) template cleanly', () => {
    const buf = buildSampleExcelBuffer();
    const res = parseSpreadsheetTemplate(buf, 'sample.xlsx', new Set());
    expect(res.format).toBe('excel');
    expect(res.totalDetected).toBe(3);
    expect(res.validCount).toBe(3);
    expect(res.items[1].type).toBe('fill_blank');
    expect(res.items[1].acceptedAliases[0]).toContain('纠错性');
    expect(res.items[2].scoringPoints.length).toBe(3);
  });

  it('reports warnings on malformed JSON or incomplete questions', () => {
    const badJson = parseJsonTemplate('{ broken json', new Set());
    expect(badJson.totalDetected).toBe(0);
    expect(badJson.globalWarnings.length).toBeGreaterThan(0);

    const incompleteMd = parseMarkdownTemplate(
      `### [单选题] 容易 | 分值：1\n题干：缺少选项和答案的残缺题\n解析：无`,
      new Set(),
    );
    expect(incompleteMd.totalDetected).toBe(1);
    expect(incompleteMd.items[0].warnings.length).toBeGreaterThan(0);
  });
});
