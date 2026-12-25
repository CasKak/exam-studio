import crypto from 'node:crypto';
import * as XLSX from 'xlsx';
import {
  SUBJECTIVE_TYPES,
  type Difficulty,
  type ImportParseResult,
  type ParsedQuestionDraft,
  type QuestionOption,
  type QuestionType,
  type ScoringPoint,
} from '@shared/types';
import { deriveFallbackScoringPoints, toHalfWidth } from './grader';
import { sanitizeExplanationImages, validateQuestionInput } from './validator';

const TYPE_ALIASES: Record<string, { type: QuestionType; subType?: string; defaultScore: number }> = {
  单选题: { type: 'single_choice', defaultScore: 1 },
  单选: { type: 'single_choice', defaultScore: 1 },
  选择题: { type: 'single_choice', defaultScore: 1 },
  single_choice: { type: 'single_choice', defaultScore: 1 },
  多选题: { type: 'multiple_choice', defaultScore: 2 },
  多选: { type: 'multiple_choice', defaultScore: 2 },
  multiple_choice: { type: 'multiple_choice', defaultScore: 2 },
  判断题: { type: 'true_false', defaultScore: 1 },
  判断: { type: 'true_false', defaultScore: 1 },
  true_false: { type: 'true_false', defaultScore: 1 },
  填空题: { type: 'fill_blank', defaultScore: 2 },
  填空: { type: 'fill_blank', defaultScore: 2 },
  fill_blank: { type: 'fill_blank', defaultScore: 2 },
  名词解释: { type: 'term_definition', defaultScore: 3 },
  名词解释题: { type: 'term_definition', defaultScore: 3 },
  概念解释: { type: 'term_definition', defaultScore: 3 },
  term_definition: { type: 'term_definition', defaultScore: 3 },
  简答题: { type: 'short_answer', defaultScore: 6 },
  简答: { type: 'short_answer', defaultScore: 6 },
  问答题: { type: 'short_answer', defaultScore: 6 },
  short_answer: { type: 'short_answer', defaultScore: 6 },
  综合题: { type: 'comprehensive', defaultScore: 7 },
  综合应用题: { type: 'comprehensive', defaultScore: 7 },
  综合应用: { type: 'comprehensive', defaultScore: 7 },
  计算题: { type: 'comprehensive', subType: '计算题', defaultScore: 7 },
  案例分析题: { type: 'comprehensive', subType: '案例分析题', defaultScore: 7 },
  系统分析题: { type: 'comprehensive', subType: '系统分析题', defaultScore: 7 },
  系统设计题: { type: 'comprehensive', subType: '系统设计题', defaultScore: 7 },
  系统测试题: { type: 'comprehensive', subType: '系统测试题', defaultScore: 7 },
  comprehensive: { type: 'comprehensive', defaultScore: 7 },
};

const DIFF_ALIASES: Record<string, Difficulty> = {
  容易: 'easy',
  简单: 'easy',
  基础: 'easy',
  easy: 'easy',
  一般: 'medium',
  中等: 'medium',
  medium: 'medium',
  较难: 'hard',
  困难: 'hard',
  难: 'hard',
  hard: 'hard',
};

function normalizeForHash(input: string): string {
  return toHalfWidth(input || '')
    .replace(/[？]/g, '?')
    .replace(/[！]/g, '!')
    .replace(/[，]/g, ',')
    .replace(/[。]/g, '.')
    .replace(/[：]/g, ':')
    .replace(/[；]/g, ';')
    .replace(/[（]/g, '(')
    .replace(/[）]/g, ')')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, '')
    .toLowerCase();
}

export function computeQuestionContentHash(
  type: QuestionType,
  stem: string,
  answer: string | string[],
  options?: QuestionOption[],
): string {
  const normStem = normalizeForHash(stem);
  const ansStr = Array.isArray(answer) ? JSON.stringify(answer) : String(answer || '');
  const normAns = normalizeForHash(ansStr);
  let optPart = '';
  if ((type === 'single_choice' || type === 'multiple_choice') && Array.isArray(options) && options.length > 0) {
    optPart =
      '|' +
      [...options]
        .map((o) => `${String(o.key || '').trim().toUpperCase()}:${normalizeForHash(String(o.text || ''))}`)
        .sort()
        .join(';');
  }
  return crypto
    .createHash('sha256')
    .update(`${type}|${normStem}|${normAns}${optPart}`)
    .digest('hex')
    .slice(0, 24);
}

/**
 * Safely decode a text buffer: enforce UTF-8 first, fallback to GB18030 for legacy Chinese Windows CSV/TXT files.
 */
export function decodeTextBuffer(buffer: Buffer): {
  text: string;
  encoding: 'utf-8' | 'gb18030';
  warning?: string;
} {
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    return { text: decoder.decode(buffer), encoding: 'utf-8' };
  } catch {
    const gbkDecoder = new TextDecoder('gb18030', { fatal: false });
    const text = gbkDecoder.decode(buffer);
    return {
      text,
      encoding: 'gb18030',
      warning: '检测到文件不是 UTF-8 编码（疑似 GBK/ANSI 编码），已自动按 GB18030 兼容解码；建议另存为 UTF-8。',
    };
  }
}

const AI_EPILOGUE_RE =
  /^(?:希望这|祝(?:您|你)?(?:复习|考试|学习)|以上(?:是|为)|如需(?:继续|更多|补充|修改)|如果(?:有|还|需)|请(?:直接|复制|核对)|已为您整理)/;

/**
 * Strip AI conversational preamble/epilogue and genuine outer markdown code fences
 * without ever corrupting inner ```text pseudocode blocks inside questions.
 */
export function stripAIWrapper(raw: string): string {
  const text = raw.replace(/^\uFEFF/, '').trim();
  if (!text) return '';

  const lines = text.split(/\r?\n/);

  // Case 1: Document already starts directly with template markdown headers -> DO NOT strip any internal fences!
  if (/^##\s*章节[:：]|^###\s*[\[【]/.test(lines[0].trim())) {
    return stripTrailingChatter(lines).join('\n').trim();
  }

  // Case 2: Check for genuine outer wrapper fence (```markdown / ```json / ````markdown)
  // Find first opening fence before any template marker
  let openIdx = -1;
  let openFenceChar = '`';
  let openFenceLen = 3;
  let openLang = '';

  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t) continue;
    // If a markdown template marker appears BEFORE any code fence, there is no outer wrapper fence!
    if (/^##\s*章节[:：]|^###\s*[\[【]/.test(t)) {
      return stripTrailingChatter(lines.slice(i)).join('\n').trim();
    }
    const fm = t.match(/^(`{3,}|~{3,})\s*([a-zA-Z0-9_-]*)\s*$/);
    if (fm) {
      openIdx = i;
      openFenceChar = fm[1][0];
      openFenceLen = fm[1].length;
      openLang = (fm[2] || '').toLowerCase();
      break;
    }
    // Only allow a few preamble lines before the outer fence
    if (i > 12) break;
  }

  if (openIdx !== -1 && (openLang === '' || ['json', 'markdown', 'md', 'txt', 'text'].includes(openLang))) {
    // Find the LAST closing fence line at the end of the document (ignoring trailing epilogue lines)
    let closeIdx = -1;
    const closeRe = new RegExp(`^${openFenceChar}{${openFenceLen},}\\s*$`);
    for (let j = lines.length - 1; j > openIdx; j--) {
      const t = lines[j].trim();
      if (!t) continue;
      if (closeRe.test(t)) {
        closeIdx = j;
        break;
      }
      // Allow short trailing AI epilogue lines after the closing fence
      if (lines.length - 1 - j > 8) break;
    }

    if (closeIdx > openIdx) {
      const innerLines = lines.slice(openIdx + 1, closeIdx);
      const inner = innerLines.join('\n').trim();
      if (
        inner.startsWith('[') ||
        inner.startsWith('{') ||
        /^#{2,3}\s+/m.test(inner) ||
        /题干[:：]/.test(inner)
      ) {
        return inner;
      }
    }
  }

  // Case 3: JSON with conversational text before/after
  const firstJson = text.search(/[\[{]/);
  const lastJson = Math.max(text.lastIndexOf(']'), text.lastIndexOf('}'));
  if (firstJson !== -1 && lastJson > firstJson) {
    const candidate = text.slice(firstJson, lastJson + 1).trim();
    if (candidate.startsWith('{') || candidate.startsWith('[')) {
      try {
        JSON.parse(candidate);
        return candidate;
      } catch {
        // Not valid JSON, continue as markdown
      }
    }
  }

  // Case 4: Markdown with conversational preamble before first "## 章节" or "### ["
  const firstMdIdx = lines.findIndex((l) => /^##\s*章节[:：]|^###\s*[\[【]/.test(l.trim()));
  if (firstMdIdx >= 0) {
    return stripTrailingChatter(lines.slice(firstMdIdx)).join('\n').trim();
  }

  return text;
}

function stripTrailingChatter(lines: string[]): string[] {
  const out = [...lines];
  // Remove trailing blank lines and trailing AI sign-off lines that appear after the final question
  while (out.length > 0) {
    const last = out[out.length - 1].trim();
    if (!last) {
      out.pop();
      continue;
    }
    if (AI_EPILOGUE_RE.test(last)) {
      out.pop();
      continue;
    }
    break;
  }
  return out;
}

function normalizeType(raw: string): {
  type: QuestionType | null;
  rawType: string;
  subType?: string;
  defaultScore: number;
} {
  const rawType = (raw || '').trim();
  const key = rawType.toLowerCase();
  for (const [k, v] of Object.entries(TYPE_ALIASES)) {
    if (k.toLowerCase() === key) return { ...v, rawType };
  }
  return { type: null, rawType, defaultScore: 1 };
}

function normalizeDifficulty(raw: string): Difficulty {
  return DIFF_ALIASES[(raw || '').trim().toLowerCase()] || 'medium';
}

function splitTopLevelScoringEntries(raw: string): string[] {
  const entries: string[] = [];
  let buf = '';
  let depth = 0;
  for (const ch of raw) {
    if (ch === '（' || ch === '(') depth++;
    else if (ch === '）' || ch === ')') depth = Math.max(0, depth - 1);

    if (ch === '\n' || ch === '\r' || ((ch === '；' || ch === ';') && depth === 0)) {
      const trimmed = buf.replace(/^[-•*\d.、)）]+\s*/, '').trim();
      if (trimmed) entries.push(trimmed);
      buf = '';
    } else {
      buf += ch;
    }
  }
  const tail = buf.replace(/^[-•*\d.、)）]+\s*/, '').trim();
  if (tail) entries.push(tail);
  return entries;
}

function extractKeywordParenthesis(entry: string): { full: string; inner: string } | null {
  const groups: Array<{ full: string; inner: string }> = [];
  let start = -1;
  let depth = 0;
  for (let i = 0; i < entry.length; i++) {
    const ch = entry[i];
    if (ch === '（' || ch === '(') {
      if (depth === 0) start = i;
      depth++;
    } else if (ch === '）' || ch === ')') {
      depth--;
      if (depth === 0 && start !== -1) {
        groups.push({
          full: entry.slice(start, i + 1),
          inner: entry.slice(start + 1, i),
        });
        start = -1;
      }
    }
  }
  if (groups.length === 0) return null;
  // Prefer the rightmost parenthesized group that specifies 关键词 or a score weight (X分)
  for (let i = groups.length - 1; i >= 0; i--) {
    if (/关键词[:：]|\d+(?:\.\d+)?\s*分/.test(groups[i].inner)) {
      return groups[i];
    }
  }
  return groups[groups.length - 1];
}

function parseScoringPointsFromText(raw: string, defaultScore: number): ScoringPoint[] {
  if (!raw.trim()) return [];
  const entries = splitTopLevelScoringEntries(raw);

  const points: ScoringPoint[] = [];
  for (const entry of entries) {
    // Ignore stray fence lines that should never become scoring points
    if (/^`{3,}|^~{3,}/.test(entry.trim())) continue;

    // Extract weight first (e.g. "2分", "1.5分")
    let weight = 0;
    const weightMatch = entry.match(/(\d+(?:\.\d+)?)\s*分/);
    if (weightMatch) {
      weight = Number(weightMatch[1]);
    }

    const paren = extractKeywordParenthesis(entry);
    if (paren && (/关键词[:：]/.test(paren.inner) || !entry.includes('|'))) {
      const label = entry.replace(paren.full, '').trim() || paren.inner.trim();
      const kwRaw = paren.inner
        .replace(/关键词[:：]/g, '')
        .replace(/[;；,，、]?\s*\d+(?:\.\d+)?\s*分/g, '')
        .trim();
      // Split keywords on commas, Chinese commas, and semicolons (preserve | inside [...] expressions like [手机号|电子邮箱])
      const keywords = kwRaw
        .split(/[,，、;；]+/)
        .map((k) => k.trim())
        .filter(Boolean);
      points.push({ label, keywords: keywords.length ? keywords : [label], weight });
      continue;
    }

    if (entry.includes('|')) {
      const cols = entry.split('|').map((c) => c.trim());
      const label = cols[0] || entry;
      const keywords = (cols[1] || label)
        .split(/[,，、/;；]+/)
        .map((k) => k.trim())
        .filter(Boolean);
      const w = cols[2] ? Number(cols[2].replace(/分/, '')) || 0 : weight;
      points.push({ label, keywords: keywords.length ? keywords : [label], weight: w });
      continue;
    }

    const cleaned = entry.replace(/[（(]?\d+(?:\.\d+)?\s*分[）)]?/g, '').trim();
    const keywords = cleaned
      .split(/[,，、/;；]+/)
      .map((k) => k.trim())
      .filter(Boolean);
    points.push({
      label: cleaned,
      keywords: keywords.length ? keywords : [cleaned],
      weight,
    });
  }

  // Normalize missing weights
  const missing = points.filter((p) => !p.weight || p.weight <= 0);
  if (missing.length > 0 && points.length > 0) {
    const used = points.reduce((s, p) => s + (p.weight > 0 ? p.weight : 0), 0);
    const rem = Math.max(1, defaultScore - used);
    const each = Number((rem / missing.length).toFixed(2));
    for (const p of missing) p.weight = each;
  }

  return points;
}

function finalizeDraft(
  partial: Partial<ParsedQuestionDraft> & { unknownTypeRaw?: string },
  index: number,
  existingHashes: Set<string>,
  seenHashesInBatch: Set<string>,
): ParsedQuestionDraft {
  const warnings: string[] = [...(partial.warnings || [])];
  if (partial.unknownTypeRaw) {
    warnings.push(`未知题型「${partial.unknownTypeRaw}」，请手动选择合法题型`);
  }
  const type = partial.type || 'short_answer';
  const defaultScore = partial.defaultScore && partial.defaultScore > 0 ? partial.defaultScore : 1;
  const stem = (partial.stem || '').trim();
  let options = partial.options || [];
  let answer: string | string[] = partial.answer ?? '';
  let acceptedAliases: string[][] = Array.isArray(partial.acceptedAliases)
    ? partial.acceptedAliases.filter((g) => Array.isArray(g) && g.length > 0)
    : [];
  let scoringPoints: ScoringPoint[] = partial.scoringPoints || [];

  const { valid: explanationImages, invalid: invalidImages } = sanitizeExplanationImages(
    partial.explanationImages,
  );
  if (invalidImages.length > 0) {
    warnings.push(`忽略非法参考图路径：${invalidImages[0]}`);
  }

  if (type === 'true_false') {
    if (options.length === 0) {
      options = [
        { key: 'A', text: '对' },
        { key: 'B', text: '错' },
      ];
    }
    const rawAns = String(Array.isArray(answer) ? answer[0] || '' : answer).trim().toLowerCase();
    if (['a', '对', '正确', 'true', 't', '√'].includes(rawAns)) answer = 'A';
    else if (['b', '错', '错误', 'false', 'f', '×'].includes(rawAns)) answer = 'B';
  } else if (type === 'single_choice') {
    const rawAns = String(Array.isArray(answer) ? answer[0] || '' : answer).trim().toUpperCase();
    const m = rawAns.match(/^([A-Z])/);
    answer = m ? m[1] : rawAns;
  } else if (type === 'multiple_choice') {
    const list = Array.isArray(answer)
      ? answer
      : String(answer || '')
          .toUpperCase()
          .replace(/[^A-Z]/g, '')
          .split('');
    answer = Array.from(new Set(list.map((s) => s.trim().toUpperCase()).filter(Boolean))).sort();
  } else if (type === 'fill_blank') {
    const blanks = Array.isArray(answer)
      ? answer.map((s) => String(s).trim()).filter(Boolean)
      : String(answer || '')
          .split(/[；;]/)
          .map((s) => s.trim())
          .filter(Boolean);
    answer = blanks;
    if (acceptedAliases.length === 0 && blanks.length > 0) {
      acceptedAliases = blanks.map((b) => [b]);
    }
  } else {
    // Subjective
    const ansText = Array.isArray(answer) ? answer.join('\n').trim() : String(answer || '').trim();
    answer = ansText;
    if (scoringPoints.length === 0 && ansText) {
      scoringPoints = deriveFallbackScoringPoints(ansText, defaultScore);
    }
  }

  // Run unified validation so impossible questions (e.g. choice answer D with only A/B, empty answer) are flagged
  const validationErrors = validateQuestionInput({
    type: partial.unknownTypeRaw ? partial.unknownTypeRaw : type,
    difficulty: partial.difficulty || 'medium',
    defaultScore,
    stem,
    options,
    answer,
    acceptedAliases,
    scoringPoints,
    explanationImages,
  });
  for (const err of validationErrors) {
    if (!warnings.includes(err)) warnings.push(err);
  }

  const hash = computeQuestionContentHash(type, stem, answer, options);
  const isDuplicate = existingHashes.has(hash) || seenHashesInBatch.has(hash);
  seenHashesInBatch.add(hash);

  return {
    tempId: `draft-${index + 1}-${crypto.randomBytes(2).toString('hex')}`,
    externalNo: partial.externalNo || '',
    chapter: (partial.chapter || '未分章节').trim(),
    type,
    subType: partial.subType,
    difficulty: partial.difficulty || 'medium',
    defaultScore,
    stem,
    options,
    answer,
    acceptedAliases,
    scoringPoints,
    explanation: (partial.explanation || '').trim(),
    explanationImages,
    sourceRef: (partial.sourceRef || '').trim(),
    tags: partial.tags || [],
    isDuplicate,
    warnings,
  };
}

export function parseMarkdownTemplate(raw: string, existingHashes: Set<string>): ImportParseResult {
  const cleaned = stripAIWrapper(raw);
  const lines = cleaned.split(/\r?\n/);

  let currentChapter = '未分章节';
  const blocks: Array<{ chapter: string; header: string; bodyLines: string[] }> = [];
  let curBlock: { chapter: string; header: string; bodyLines: string[] } | null = null;
  let fenceChar: string | null = null;
  let fenceLen = 0;

  for (const line of lines) {
    const trimmed = line.trim();
    const fm = trimmed.match(/^(`{3,}|~{3,})/);
    if (fm) {
      if (!fenceChar) {
        // Opening an inner code fence (e.g. ```text)
        fenceChar = fm[1][0];
        fenceLen = fm[1].length;
        if (curBlock) curBlock.bodyLines.push(line);
        continue;
      } else if (fm[1][0] === fenceChar && fm[1].length >= fenceLen && new RegExp(`^${fenceChar}{${fenceLen},}\\s*$`).test(trimmed)) {
        // Closing matching inner code fence
        fenceChar = null;
        fenceLen = 0;
        if (curBlock) curBlock.bodyLines.push(line);
        continue;
      }
    }

    if (!fenceChar) {
      const chapMatch = line.match(/^##\s*(?:章节[:：]\s*)?(.+)$/);
      if (chapMatch && !line.startsWith('###')) {
        currentChapter = chapMatch[1].trim();
        continue;
      }

      const qHeaderMatch = line.match(/^###\s+(.+)$/);
      if (qHeaderMatch) {
        if (curBlock) blocks.push(curBlock);
        curBlock = { chapter: currentChapter, header: qHeaderMatch[1].trim(), bodyLines: [] };
        continue;
      }
    }

    if (curBlock) {
      curBlock.bodyLines.push(line);
    }
  }
  if (curBlock) blocks.push(curBlock);

  const globalWarnings: string[] = [];
  if (blocks.length === 0) {
    globalWarnings.push('未检测到标准题目分隔头（格式：### [单选题] 容易 | 分值：1 | 来源：...）。请对照 Markdown 模板检查格式。');
  }

  const seenHashes = new Set<string>();
  const items: ParsedQuestionDraft[] = blocks.map((blk, idx) => {
    const typeMatch = blk.header.match(/[\[【]([^\]】]+)[\]】]/);
    const typeInfo = normalizeType(typeMatch ? typeMatch[1] : blk.header.split(/[|\s]/)[0]);
    const headerRest = typeMatch ? blk.header.replace(typeMatch[0], '').trim() : blk.header;

    let difficulty: Difficulty = 'medium';
    let defaultScore = typeInfo.defaultScore;
    let sourceRef = '';
    let externalNo = '';

    for (const seg of headerRest.split(/[|｜]/).map((s) => s.trim()).filter(Boolean)) {
      if (/^分值[:：]/.test(seg)) {
        const num = Number(seg.replace(/^分值[:：]\s*/, '').replace(/分$/, ''));
        if (Number.isFinite(num) && num > 0) defaultScore = num;
      } else if (/^来源[:：]/.test(seg)) {
        sourceRef = seg.replace(/^来源[:：]\s*/, '').trim();
      } else if (/^题号[:：]/.test(seg)) {
        externalNo = seg.replace(/^题号[:：]\s*/, '').trim();
      } else if (DIFF_ALIASES[seg.toLowerCase()]) {
        difficulty = normalizeDifficulty(seg);
      }
    }

    const fields: Record<string, string[]> = {
      stem: [],
      options: [],
      answer: [],
      aliases: [],
      scoringPoints: [],
      explanation: [],
      images: [],
      sourceRef: [],
      tags: [],
    };

    let activeField: keyof typeof fields = 'stem';
    let bodyFenceChar: string | null = null;
    let bodyFenceLen = 0;

    for (const rawLine of blk.bodyLines) {
      const trimmed = rawLine.trim();
      const fm = trimmed.match(/^(`{3,}|~{3,})/);
      if (fm) {
        if (!bodyFenceChar) {
          // Only treat as code block inside stem/answer/explanation (not stray closing fence in scoringPoints)
          if (activeField === 'stem' || activeField === 'answer' || activeField === 'explanation') {
            bodyFenceChar = fm[1][0];
            bodyFenceLen = fm[1].length;
            fields[activeField].push(rawLine);
          }
          continue;
        } else if (
          fm[1][0] === bodyFenceChar &&
          fm[1].length >= bodyFenceLen &&
          new RegExp(`^${bodyFenceChar}{${bodyFenceLen},}\\s*$`).test(trimmed)
        ) {
          bodyFenceChar = null;
          bodyFenceLen = 0;
          fields[activeField].push(rawLine);
          continue;
        }
      }

      if (!bodyFenceChar) {
        if (/^(?:题干|题目)[:：]/.test(trimmed)) {
          activeField = 'stem';
          const rest = trimmed.replace(/^(?:题干|题目)[:：]\s*/, '');
          if (rest) fields.stem.push(rest);
          continue;
        }
        if (/^(?:正确答案|参考答案|答案)[:：]/.test(trimmed)) {
          activeField = 'answer';
          const rest = trimmed.replace(/^(?:正确答案|参考答案|答案)[:：]\s*/, '');
          if (rest) fields.answer.push(rest);
          continue;
        }
        if (/^(?:同义答案|容错答案|同义词)[:：]/.test(trimmed)) {
          activeField = 'aliases';
          const rest = trimmed.replace(/^(?:同义答案|容错答案|同义词)[:：]\s*/, '');
          if (rest) fields.aliases.push(rest);
          continue;
        }
        if (/^(?:得分点|评分要点|核心要点)[:：]/.test(trimmed)) {
          activeField = 'scoringPoints';
          const rest = trimmed.replace(/^(?:得分点|评分要点|核心要点)[:：]\s*/, '');
          if (rest) fields.scoringPoints.push(rest);
          continue;
        }
        if (/^(?:详细解析|解析)[:：]/.test(trimmed)) {
          activeField = 'explanation';
          const rest = trimmed.replace(/^(?:详细解析|解析)[:：]\s*/, '');
          if (rest) fields.explanation.push(rest);
          continue;
        }
        if (/^(?:配图|参考图|图片)[:：]/.test(trimmed)) {
          activeField = 'images';
          const rest = trimmed.replace(/^(?:配图|参考图|图片)[:：]\s*/, '');
          if (rest) fields.images.push(rest);
          continue;
        }
        if (/^来源[:：]/.test(trimmed)) {
          activeField = 'sourceRef';
          const rest = trimmed.replace(/^来源[:：]\s*/, '');
          if (rest) fields.sourceRef.push(rest);
          continue;
        }
        if (/^标签[:：]/.test(trimmed)) {
          activeField = 'tags';
          const rest = trimmed.replace(/^标签[:：]\s*/, '');
          if (rest) fields.tags.push(rest);
          continue;
        }
        if (
          activeField === 'stem' &&
          (typeInfo.type === 'single_choice' || typeInfo.type === 'multiple_choice') &&
          /^[A-H][.、)）\s]\s*\S+/.test(trimmed)
        ) {
          fields.options.push(trimmed);
          continue;
        }
      }

      if (trimmed || fields[activeField].length > 0) {
        fields[activeField].push(rawLine);
      }
    }

    const options: QuestionOption[] = fields.options
      .map((line) => {
        const m = line.match(/^([A-H])[.、)）\s]+\s*(.+)$/);
        return m ? { key: m[1].toUpperCase(), text: m[2].trim() } : null;
      })
      .filter((x): x is QuestionOption => Boolean(x));

    const answerRaw = fields.answer.join('\n').trim();
    const aliasesRaw = fields.aliases.join('\n').trim();
    const acceptedAliases: string[][] = aliasesRaw
      ? aliasesRaw
          .split(/[；;\n]+/)
          .map((grp) => grp.split(/[/|、,，]+/).map((s) => s.trim()).filter(Boolean))
          .filter((g) => g.length > 0)
      : [];

    const scoringPoints =
      typeInfo.type && SUBJECTIVE_TYPES.includes(typeInfo.type)
        ? parseScoringPointsFromText(fields.scoringPoints.join('\n'), defaultScore)
        : [];

    const explanationImages = fields.images
      .join('；')
      .split(/[；;,\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const tags = fields.tags
      .join(',')
      .split(/[,，、\s]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (typeInfo.subType && !tags.includes(typeInfo.subType)) {
      tags.push(typeInfo.subType);
    }

    return finalizeDraft(
      {
        externalNo,
        chapter: blk.chapter,
        type: typeInfo.type || 'short_answer',
        unknownTypeRaw: typeInfo.type ? undefined : typeInfo.rawType,
        subType: typeInfo.subType,
        difficulty,
        defaultScore,
        stem: fields.stem.join('\n').trim(),
        options,
        answer: answerRaw,
        acceptedAliases,
        scoringPoints,
        explanation: fields.explanation.join('\n').trim(),
        explanationImages,
        sourceRef: sourceRef || fields.sourceRef.join(' ').trim(),
        tags,
      },
      idx,
      existingHashes,
      seenHashes,
    );
  });

  return summarizeResult('markdown', items, globalWarnings);
}

export function parseJsonTemplate(raw: string, existingHashes: Set<string>): ImportParseResult {
  const cleaned = stripAIWrapper(raw);
  const globalWarnings: string[] = [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch (err) {
    return {
      format: 'json',
      totalDetected: 0,
      validCount: 0,
      duplicateCount: 0,
      warningCount: 1,
      items: [],
      globalWarnings: [`JSON 解析失败：${(err as Error).message}`],
    };
  }

  let rawEntries: unknown[] = [];
  if (Array.isArray(parsed)) {
    rawEntries = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.questions)) {
      rawEntries = obj.questions;
    } else if (Array.isArray(obj.items)) {
      rawEntries = obj.items;
    } else if ('stem' in obj || '题干' in obj) {
      rawEntries = [obj];
    }
  }

  if (rawEntries.length === 0) {
    globalWarnings.push('JSON 中未找到题目数组（支持顶层数组或 {"questions": [...]} 格式）。');
  }

  const rawList: Array<{ row: Record<string, unknown>; sourceIndex: number }> = [];
  rawEntries.forEach((entry, i) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      globalWarnings.push(`JSON 第 ${i + 1} 项不是有效的题目对象（值为 ${JSON.stringify(entry)}），已跳过。`);
      return;
    }
    rawList.push({ row: entry as Record<string, unknown>, sourceIndex: i });
  });

  const seenHashes = new Set<string>();
  const items: ParsedQuestionDraft[] = rawList.map(({ row }, idx) => {
    const rawTypeVal = row.type ?? row['题型'];
    const typeInfo = normalizeType(rawTypeVal !== undefined ? String(rawTypeVal) : '');
    const difficulty = normalizeDifficulty(String(row.difficulty ?? row['难度'] ?? 'medium'));
    const defaultScore = Number(row.defaultScore ?? row.score ?? row['分值'] ?? typeInfo.defaultScore) || typeInfo.defaultScore;

    // Normalize options (accept [{key,text}] or ["A. ...", "B. ..."] or {A: "...", B: "..."})
    let options: QuestionOption[] = [];
    const rawOpts = row.options ?? row['选项'];
    if (Array.isArray(rawOpts)) {
      options = rawOpts
        .filter((item) => item !== null && item !== undefined)
        .map((item, i) => {
          if (typeof item === 'string') {
            const m = item.match(/^([A-H])[.、)）\s]+(.+)$/);
            return m ? { key: m[1].toUpperCase(), text: m[2].trim() } : { key: 'ABCDEFGH'[i] || String(i + 1), text: item.trim() };
          }
          if (typeof item === 'object') {
            const o = item as Record<string, unknown>;
            return {
              key: String(o.key || 'ABCDEFGH'[i] || '').toUpperCase(),
              text: String(o.text || o.label || '').trim(),
            };
          }
          return { key: 'ABCDEFGH'[i] || String(i + 1), text: String(item).trim() };
        });
    } else if (rawOpts && typeof rawOpts === 'object') {
      options = Object.entries(rawOpts as Record<string, unknown>).map(([k, v]) => ({
        key: k.toUpperCase(),
        text: String(v ?? '').trim(),
      }));
    }

    // Normalize acceptedAliases without turning empty [] into [[]]
    let acceptedAliases: string[][] = [];
    const rawAliases = row.acceptedAliases ?? row['同义答案'];
    if (Array.isArray(rawAliases) && rawAliases.length > 0) {
      if (rawAliases.every((x) => typeof x === 'string')) {
        const cleanedAliases = rawAliases.map((s) => String(s).trim()).filter(Boolean);
        if (cleanedAliases.length > 0) acceptedAliases = [cleanedAliases];
      } else {
        acceptedAliases = rawAliases
          .map((grp) =>
            Array.isArray(grp)
              ? grp.map((s) => String(s ?? '').trim()).filter(Boolean)
              : [String(grp ?? '').trim()].filter(Boolean),
          )
          .filter((g) => g.length > 0);
      }
    } else if (typeof rawAliases === 'string' && rawAliases.trim()) {
      acceptedAliases = rawAliases
        .split(/[；;]/)
        .map((g) => g.split(/[/|、,，]+/).map((s) => s.trim()).filter(Boolean))
        .filter((g) => g.length > 0);
    }

    // Normalize scoringPoints
    let scoringPoints: ScoringPoint[] = [];
    const rawPts = row.scoringPoints ?? row['得分点'];
    if (Array.isArray(rawPts)) {
      scoringPoints = rawPts
        .filter((p) => p !== null && p !== undefined)
        .map((p) => {
          if (typeof p === 'string') {
            return parseScoringPointsFromText(p, defaultScore)[0] || { label: p, keywords: [p], weight: 1 };
          }
          const po = p as Record<string, unknown>;
          const label = String(po.label ?? po.point ?? '').trim();
          const kws = Array.isArray(po.keywords)
            ? po.keywords.map((k) => String(k ?? '').trim()).filter(Boolean)
            : String(po.keywords ?? label)
                .split(/[,，、/;；]+/)
                .map((k) => k.trim())
                .filter(Boolean);
          return {
            label: label || kws.join('、'),
            keywords: kws,
            weight: Number(po.weight ?? 1) || 1,
          };
        });
    } else if (typeof rawPts === 'string') {
      scoringPoints = parseScoringPointsFromText(rawPts, defaultScore);
    }

    // Preserve reference diagram paths (validated inside finalizeDraft)
    const rawImages = row.explanationImages ?? row['配图'];
    const explanationImages = Array.isArray(rawImages)
      ? rawImages.map((x) => String(x ?? '').trim()).filter(Boolean)
      : typeof rawImages === 'string' && rawImages.trim()
        ? rawImages.split(/[；;,]+/).map((s) => s.trim()).filter(Boolean)
        : [];

    const rawTags = row.tags ?? row['标签'];
    const tags = Array.isArray(rawTags)
      ? rawTags.map((t) => String(t ?? '').trim()).filter(Boolean)
      : typeof rawTags === 'string'
        ? rawTags.split(/[,，、\s]+/).map((t) => t.trim()).filter(Boolean)
        : [];

    const rawAns = row.answer ?? row['答案'] ?? '';
    const answer: string | string[] = Array.isArray(rawAns)
      ? rawAns.map((a) => String(a ?? ''))
      : String(rawAns);

    return finalizeDraft(
      {
        externalNo: String(row.externalNo ?? row['题号'] ?? '').trim(),
        chapter: String(row.chapter ?? row['章节'] ?? '未分章节').trim(),
        type: typeInfo.type || 'short_answer',
        unknownTypeRaw: typeInfo.type ? undefined : typeInfo.rawType || '(空)',
        subType: (row.subType as string | undefined) || typeInfo.subType,
        difficulty,
        defaultScore,
        stem: String(row.stem ?? row['题干'] ?? row['题目'] ?? '').trim(),
        options,
        answer,
        acceptedAliases,
        scoringPoints,
        explanation: String(row.explanation ?? row['解析'] ?? '').trim(),
        explanationImages,
        sourceRef: String(row.sourceRef ?? row['来源'] ?? '').trim(),
        tags,
      },
      idx,
      existingHashes,
      seenHashes,
    );
  });

  return summarizeResult('json', items, globalWarnings);
}

function isValidExcelSignature(buffer: Buffer): boolean {
  if (buffer.length < 4) return false;
  // ZIP (.xlsx): 50 4B 03 04 or OLE2 (.xls): D0 CF 11 E0
  const isZip = buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
  const isOle2 = buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0;
  return isZip || isOle2;
}

export function parseSpreadsheetTemplate(
  buffer: Buffer,
  filename: string,
  existingHashes: Set<string>,
): ImportParseResult {
  const isCsv = filename.toLowerCase().endsWith('.csv');
  const format: 'csv' | 'excel' = isCsv ? 'csv' : 'excel';
  const globalWarnings: string[] = [];

  let wb: XLSX.WorkBook;
  try {
    if (isCsv) {
      if (buffer.length === 0) {
        return {
          format,
          totalDetected: 0,
          validCount: 0,
          duplicateCount: 0,
          warningCount: 1,
          items: [],
          globalWarnings: ['CSV 文件为空，请填写题目后再上传。'],
        };
      }
      const decoded = decodeTextBuffer(buffer);
      if (decoded.warning) globalWarnings.push(decoded.warning);
      wb = XLSX.read(decoded.text, { type: 'string' });
    } else {
      if (buffer.length === 0) {
        return {
          format,
          totalDetected: 0,
          validCount: 0,
          duplicateCount: 0,
          warningCount: 1,
          items: [],
          globalWarnings: ['Excel 文件为空，请下载标准 Excel 模板填写后上传。'],
        };
      }
      if (!isValidExcelSignature(buffer)) {
        return {
          format,
          totalDetected: 0,
          validCount: 0,
          duplicateCount: 0,
          warningCount: 1,
          items: [],
          globalWarnings: ['文件不是有效的 Excel 工作簿（可能已损坏或并非真实 .xlsx/.xls 文件），请检查后重新上传。'],
        };
      }
      wb = XLSX.read(buffer, { type: 'buffer' });
    }
  } catch (err) {
    return {
      format,
      totalDetected: 0,
      validCount: 0,
      duplicateCount: 0,
      warningCount: 1,
      items: [],
      globalWarnings: [`表格文件解析失败（文件可能已损坏）：${(err as Error).message}`],
    };
  }

  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    return {
      format,
      totalDetected: 0,
      validCount: 0,
      duplicateCount: 0,
      warningCount: 1,
      items: [],
      globalWarnings: ['工作簿为空，未找到任何工作表。'],
    };
  }

  const sheet = wb.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
  });

  if (rows.length === 0) {
    globalWarnings.push('表格中没有有效数据行，请填写题目后再导入。');
    return summarizeResult(format, [], globalWarnings);
  }

  const headers = Object.keys(rows[0] || {});
  const hasStemColumn = headers.some((h) => ['题干', '题目', 'stem'].includes(h.trim().toLowerCase()));
  if (!hasStemColumn) {
    globalWarnings.push(`未在表头（${headers.slice(0, 6).join('、')}）中找到「题干」列，请对照标准模板列头检查。`);
    return summarizeResult(format, [], globalWarnings);
  }

  const seenHashes = new Set<string>();
  const items: ParsedQuestionDraft[] = rows
    .filter((r) => String(r['题干'] ?? r['题目'] ?? r['stem'] ?? '').trim().length > 0)
    .map((row, idx) => {
      const rawTypeStr = String(row['题型'] ?? row['type'] ?? '单选题');
      const typeInfo = normalizeType(rawTypeStr);
      const difficulty = normalizeDifficulty(String(row['难度'] ?? row['difficulty'] ?? '一般'));
      const defaultScore = Number(row['分值'] ?? row['score'] ?? typeInfo.defaultScore) || typeInfo.defaultScore;

      const options: QuestionOption[] = [];
      for (const key of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']) {
        const val = String(row[`选项${key}`] ?? row[`选项 ${key}`] ?? row[`option${key}`] ?? row[key] ?? '').trim();
        if (val) options.push({ key, text: val });
      }

      const aliasesRaw = String(row['同义答案'] ?? row['acceptedAliases'] ?? '').trim();
      const acceptedAliases = aliasesRaw
        ? aliasesRaw
            .split(/[；;]/)
            .map((g) => g.split(/[/|、,，]+/).map((s) => s.trim()).filter(Boolean))
            .filter((g) => g.length > 0)
        : [];

      const scoringPointsRaw = String(row['得分点'] ?? row['scoringPoints'] ?? '').trim();
      const scoringPoints =
        typeInfo.type && SUBJECTIVE_TYPES.includes(typeInfo.type)
          ? parseScoringPointsFromText(scoringPointsRaw, defaultScore)
          : [];

      const tagsRaw = String(row['标签'] ?? row['tags'] ?? '').trim();
      const tags = tagsRaw ? tagsRaw.split(/[,，、\s]+/).filter(Boolean) : [];

      return finalizeDraft(
        {
          externalNo: String(row['题号'] ?? row['externalNo'] ?? '').trim(),
          chapter: String(row['章节'] ?? row['chapter'] ?? '未分章节').trim(),
          type: typeInfo.type || 'short_answer',
          unknownTypeRaw: typeInfo.type ? undefined : typeInfo.rawType,
          subType: typeInfo.subType,
          difficulty,
          defaultScore,
          stem: String(row['题干'] ?? row['题目'] ?? row['stem'] ?? '').trim(),
          options,
          answer: String(row['答案'] ?? row['参考答案'] ?? row['answer'] ?? '').trim(),
          acceptedAliases,
          scoringPoints,
          explanation: String(row['解析'] ?? row['详细解析'] ?? row['explanation'] ?? '').trim(),
          sourceRef: String(row['来源'] ?? row['sourceRef'] ?? '').trim(),
          tags,
        },
        idx,
        existingHashes,
        seenHashes,
      );
    });

  if (items.length === 0 && globalWarnings.length === 0) {
    globalWarnings.push('所有行的「题干」列均为空，未识别到有效题目。');
  }

  return summarizeResult(format, items, globalWarnings);
}

export function autoParseTextTemplate(raw: string, existingHashes: Set<string>): ImportParseResult {
  const cleaned = stripAIWrapper(raw);
  if (cleaned.startsWith('{') || cleaned.startsWith('[')) {
    try {
      JSON.parse(cleaned);
      return parseJsonTemplate(cleaned, existingHashes);
    } catch {
      // fall through to markdown parser
    }
  }
  return parseMarkdownTemplate(raw, existingHashes);
}

function summarizeResult(
  format: ImportParseResult['format'],
  items: ParsedQuestionDraft[],
  globalWarnings: string[],
): ImportParseResult {
  const validCount = items.filter((i) => i.warnings.length === 0).length;
  const duplicateCount = items.filter((i) => i.isDuplicate).length;
  const warningCount = items.filter((i) => i.warnings.length > 0).length + globalWarnings.length;

  return {
    format,
    totalDetected: items.length,
    validCount,
    duplicateCount,
    warningCount,
    items,
    globalWarnings,
  };
}
