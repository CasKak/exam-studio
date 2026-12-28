import {
  SUBJECTIVE_TYPES,
  type AppSettings,
  type GradingDetail,
  type PointDiagnosis,
  type Question,
  type ScoringPoint,
} from '@shared/types';

// Domain-specific synonym normalization pairs (longest phrases first)
const SYNONYM_REPLACEMENTS: Array<[RegExp, string]> = [
  [/软件需求规格说明书/g, 'srs'],
  [/需求规格说明书/g, 'srs'],
  [/软件需求规格说明/g, 'srs'],
  [/需求规格说明/g, 'srs'],
  [/实体[-—]?联系图/g, 'er图'],
  [/e[-—]?r图/g, 'er图'],
  [/e[-—]?r模型/g, 'er图'],
  [/数据流图/g, 'dfd'],
  [/环形复杂度/g, '圈复杂度'],
  [/mccabe复杂度/g, '圈复杂度'],
  [/改正性维护/g, '纠错性维护'],
  [/改正性/g, '纠错性'],
  [/概要设计/g, '总体设计'],
  [/时序图/g, '顺序图'],
  [/行为者/g, '参与者'],
  [/角色/g, '参与者'],
  [/甘特图/g, 'gantt图'],
  [/软件配置管理/g, 'scm'],
  [/软件质量保证/g, 'sqa'],
  [/能力成熟度模型/g, 'cmm'],
  [/组装测试/g, '集成测试'],
  [/验收测试/g, '确认测试'],
  [/边界值分析法/g, '边界值分析'],
  [/等价类划分法/g, '等价类划分'],
  [/生命周期/g, '生存周期'],
  [/类-&-对象层/g, '类与对象层'],
  [/类-对象层/g, '类与对象层'],
  [/n[-—]?s图/g, 'ns图'],
  [/盒图/g, 'ns图'],
  [/程序流程框图/g, '程序流程图'],
  [/技术复审/g, '技术评审'],
  [/驱动器/g, '驱动模块'],
  [/桩程序/g, '桩模块'],
  [/存根模块/g, '桩模块'],
  [/白盒测试/g, '白盒'],
  [/黑盒测试/g, '黑盒'],
  [/多态性/g, '多态'],
  [/封装性/g, '封装'],
  [/继承性/g, '继承'],
  [/预期输出/g, '预期结果'],
  [/信息隐蔽/g, '信息隐藏'],
  [/松散耦合/g, '低耦合'],
  [/紧密内聚/g, '高内聚'],
  [/一对多/g, '1对多'],
  [/多对多/g, 'n对m'],
  [/一对一/g, '1对1'],
];

// Complete domain suffix/prefix words allowed to be repeated from immediately adjacent stem text
const ALLOWED_STEM_AFFIXES = new Set([
  '测试',
  '耦合',
  '内聚',
  '维护',
  '设计',
  '分析',
  '模型',
  '方法',
  '关系',
  '阶段',
  '复杂度',
  '规格说明书',
  '可行性',
  '开发',
  '管理',
  '控制',
  '分析法',
  '图',
  '法',
  '级',
  '层',
  '性',
  '度',
  '类',
  '表',
]);

// Polarity-sensitive concepts where negation flips truth value
const POLARITY_TERMS = [
  '平衡',
  '一致',
  '完整',
  '可靠',
  '正确',
  '合法',
  '可行',
  '合理',
  '有效',
  '独立',
  '相同',
  '相等',
  '兼容',
  '存在',
  '允许',
  '支持',
  '连接',
];

export function toHalfWidth(input: string): string {
  return input
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/\u3000/g, ' ');
}

/**
 * Expression-preserving normalization: keeps numeric signs (-/+), decimals (.),
 * comparison operators (<=, >=, <, >, =, !=), brackets, and dots intact.
 */
export function normalizeExpression(input: string): string {
  return toHalfWidth(input || '')
    .trim()
    .toLowerCase()
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/≠/g, '!=')
    .replace(/－|−/g, '-')
    .replace(/[《》“”‘’"'「」『』【】，。；：！？、\s]+/g, '');
}

function isNumericOrExpression(raw: string): boolean {
  const s = toHalfWidth(raw || '').trim();
  if (!s) return false;
  // Pure signed/decimal number (e.g. -1, 0.5, +3.14, 100%)
  if (/^[+-]?\d+(?:\.\d+)?%?$/.test(s)) return true;
  // Contains mathematical/logical operators or numeric decimals/signs
  if (/[<>≤≥≠=!]|\d\.\d|(?<![A-Za-z])-\d/.test(s)) return true;
  return false;
}

export function stripMarkdownImages(input: string): string {
  return (input || '').replace(/!\[[^\]]*\]\(\/assets\/diagrams\/[^)]+\)/gi, ' ');
}

export function normalizeBasic(input: string): string {
  return toHalfWidth(stripMarkdownImages(input))
    .toLowerCase()
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/≠/g, '!=')
    // Preserve numeric/comparison symbols (., -, +, <, >, =, !) while stripping prose punctuation
    .replace(/[《》“”‘’"'「」『』【】()（）[\]{}·•—–_,，。;；:：!！?？、/\\|\s]+/g, '');
}

export function normalizeWithSynonyms(input: string): string {
  let s = toHalfWidth(stripMarkdownImages(input)).toLowerCase();
  // Normalize range syntax like "5 至 10" -> "5..10", "0 或 1" -> "0..1"
  s = s
    .replace(/(\d+)\s*(?:至|到|~|～|—)\s*(\d+)/g, '$1..$2')
    .replace(/0\s*或\s*1/g, '0..1')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/≠/g, '!=');

  // Strip whitespace & prose punctuation while keeping dots, minus, <, >, =, brackets
  s = s.replace(/[《》“”‘’"'「」『』【】()（）{}·•—–_,，。;；:：!！?？、/\\|\s]+/g, '');

  for (const [pattern, target] of SYNONYM_REPLACEMENTS) {
    s = s.replace(pattern, target);
  }
  return s;
}

export function roundHalf(val: number): number {
  return Math.round(val * 2) / 2;
}

function normalizeTrueFalse(raw: string): 'A' | 'B' | '' {
  const s = toHalfWidth(raw || '').trim().toLowerCase();
  if (['a', '对', '正确', '√', 'true', 't', '1', 'yes', 'y'].includes(s)) return 'A';
  if (['b', '错', '错误', '×', 'false', 'f', '0', 'no', 'n'].includes(s)) return 'B';
  return '';
}

function normalizeChoiceKey(raw: string, question: Question): string {
  const trimmed = toHalfWidth(raw || '').trim();
  if (!trimmed) return '';
  const upper = trimmed.toUpperCase();
  if (/^[A-Z]$/.test(upper)) return upper;
  const leading = upper.match(/^([A-Z])[\s.、)）]/);
  if (leading) return leading[1];
  // Match option text directly
  const norm = normalizeBasic(trimmed);
  for (const opt of question.options) {
    if (normalizeBasic(opt.text) === norm) {
      return opt.key.toUpperCase();
    }
  }
  return upper;
}

function extractStemNeighborsAroundBlank(stem: string, blankIdx: number): { before: string; after: string } {
  const matches = [...stem.matchAll(/_{2,}|（\s*）|\(\s*\)/g)];
  const target = matches[blankIdx];
  if (!target || target.index === undefined) return { before: '', after: '' };
  const rawBefore = stem.slice(Math.max(0, target.index - 8), target.index);
  const rawAfter = stem.slice(target.index + target[0].length, target.index + target[0].length + 8);
  // Stop at nearest clause punctuation so we get the immediate adjacent word only
  const beforeChunk = rawBefore.split(/[，。；：、！？,.?!\s]/).pop() || '';
  const afterChunk = rawAfter.split(/[，。；：、！？,.?!\s]/)[0] || '';
  return { before: normalizeBasic(beforeChunk), after: normalizeBasic(afterChunk) };
}

function matchNumericOrExpression(userRaw: string, expectedRaw: string): boolean {
  const uExpr = normalizeExpression(userRaw);
  const eExpr = normalizeExpression(expectedRaw);
  if (!uExpr || !eExpr) return false;
  if (uExpr === eExpr) return true;

  // Allow pure numeric value equivalence (e.g., "0.50" == "0.5", "+1" == "1"),
  // while strictly rejecting "-1" == "1" and "05" == "0.5"
  const numRe = /^[+-]?\d+(?:\.\d+)?$/;
  if (numRe.test(uExpr) && numRe.test(eExpr)) {
    const uNum = Number(uExpr);
    const eNum = Number(eExpr);
    if (Number.isFinite(uNum) && Number.isFinite(eNum)) {
      return uNum === eNum;
    }
  }
  return false;
}

function matchSingleBlank(
  userRaw: string,
  expected: string,
  aliases: string[],
  stem: string,
  blankIndex: number,
): boolean {
  const userTrim = (userRaw || '').trim();
  if (!userTrim) return false;

  const candidates = [expected, ...aliases].filter(Boolean);
  const { before, after } = extractStemNeighborsAroundBlank(stem, blankIndex);

  for (const cand of candidates) {
    if (!cand.trim()) continue;

    // 1. Numeric / expression / operator answers must match strictly without stripping signs, decimals, or operators
    if (isNumericOrExpression(cand) || isNumericOrExpression(userTrim)) {
      if (matchNumericOrExpression(userTrim, cand)) return true;
      // Still allow pure non-expression alias (e.g., "二十" for "20") if exact text matches
      if (!isNumericOrExpression(cand) && normalizeBasic(userTrim) === normalizeBasic(cand)) {
        return true;
      }
      continue;
    }

    const userBasic = normalizeBasic(userTrim);
    const userSyn = normalizeWithSynonyms(userTrim);
    const candBasic = normalizeBasic(cand);
    const candSyn = normalizeWithSynonyms(cand);
    if (!candBasic) continue;

    // 2. Direct normalized or synonym-normalized exact match
    if (userBasic === candBasic || userSyn === candSyn) {
      return true;
    }

    // 3. Complete-word stem affix tolerance (e.g. stem="____测试", expected="回归", user="回归测试" OK; "回归测" REJECTED)
    if (after) {
      const allowedSuffixes = new Set<string>();
      for (const word of ALLOWED_STEM_AFFIXES) {
        if (after.startsWith(word)) allowedSuffixes.add(word);
      }
      // Also allow the full immediate word before punctuation if length 2..5 (never partial prefix substrings)
      if (after.length >= 2 && after.length <= 5) {
        allowedSuffixes.add(after);
      }
      for (const suffix of allowedSuffixes) {
        if (userBasic === candBasic + suffix) return true;
        if (userSyn === normalizeWithSynonyms(cand + suffix)) return true;
      }
    }

    if (before) {
      const allowedPrefixes = new Set<string>();
      for (const word of ALLOWED_STEM_AFFIXES) {
        if (before.endsWith(word)) allowedPrefixes.add(word);
      }
      if (before.length >= 2 && before.length <= 5) {
        allowedPrefixes.add(before);
      }
      for (const prefix of allowedPrefixes) {
        if (userBasic === prefix + candBasic) return true;
        if (userSyn === normalizeWithSynonyms(prefix + cand)) return true;
      }
    }
  }
  return false;
}

export function buildBigrams(text: string): Map<string, number> {
  const clean = normalizeWithSynonyms(text);
  const map = new Map<string, number>();
  if (clean.length < 2) {
    if (clean.length === 1) map.set(clean, 1);
    return map;
  }
  for (let i = 0; i < clean.length - 1; i++) {
    const bg = clean.slice(i, i + 2);
    map.set(bg, (map.get(bg) || 0) + 1);
  }
  return map;
}

export function computeBigramSimilarity(a: string, b: string): number {
  const ba = buildBigrams(a);
  const bb = buildBigrams(b);
  if (ba.size === 0 || bb.size === 0) return 0;

  let intersection = 0;
  let totalA = 0;
  let totalB = 0;
  for (const [k, va] of ba.entries()) {
    totalA += va;
    const vb = bb.get(k);
    if (vb) intersection += Math.min(va, vb);
  }
  for (const vb of bb.values()) totalB += vb;

  // Sørensen–Dice coefficient on character bigrams
  return (2 * intersection) / (totalA + totalB);
}

const RUNTIME_STOP_WORDS = new Set([
  '可以', '能够', '需要', '应该', '以及', '或者', '如果', '因为', '所以', '但是',
  '进行', '通过', '实现', '用于', '属于', '包括', '主要', '一般', '通常', '相关',
  '根据', '按照', '其中', '同时', '分别', '每个', '各个', '所有', '不同', '之间',
  '一个', '两个', '以上', '以下', '形成', '建立', '完成', '确定', '明确', '提供',
]);

export function deriveFallbackScoringPoints(answerText: string, maxScore: number): ScoringPoint[] {
  const rawLines = answerText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^\|?[-:\s|]+\|?$/.test(l));

  const clauses: string[] = [];
  for (const line of rawLines) {
    if (/^(?:\d+[.、)）]|[（(]\d+[)）]|[-•])\s*/.test(line)) {
      clauses.push(line.replace(/^(?:\d+[.、)）]|[（(]\d+[)）]|[-•])\s*/, '').trim());
    } else {
      const parts = line
        .split(/[。；]/)
        .map((p) => p.trim())
        .filter((p) => p.length >= 4);
      if (parts.length > 0) clauses.push(...parts);
      else clauses.push(line);
    }
  }

  const cleanClauses = clauses.filter((c) => c.length >= 2);
  if (cleanClauses.length === 0) {
    return [{ label: answerText.slice(0, 42), keywords: [answerText.slice(0, 12)], weight: maxScore }];
  }

  while (cleanClauses.length > 6) {
    let bestIdx = 0;
    let bestLen = Infinity;
    for (let i = 0; i < cleanClauses.length - 1; i++) {
      const sum = cleanClauses[i].length + cleanClauses[i + 1].length;
      if (sum < bestLen) {
        bestLen = sum;
        bestIdx = i;
      }
    }
    cleanClauses[bestIdx] = `${cleanClauses[bestIdx]}；${cleanClauses[bestIdx + 1]}`;
    cleanClauses.splice(bestIdx + 1, 1);
  }

  const n = cleanClauses.length;
  const baseWeight = Math.floor((maxScore / n) * 100) / 100;
  return cleanClauses.map((clause, idx) => {
    const tokens = clause
      .replace(/[|*_`]/g, ' ')
      .split(/[，。；：、（）()【】\[\]\s/]+|(?:分别|是指|包括|包含|以及|或者|并且|同时|可以|能够|需要|必须|应该|用于|属于|通过|按照|根据|其中|之间|然后|如果|若|当|则|完成|明确|确定|提供|并|与|和|及|把|将|由|从|向|对|在|为|是|有|的|了|着|过|地|得)/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2 && t.length <= 12 && !RUNTIME_STOP_WORDS.has(t));

    const unique = Array.from(new Set(tokens)).slice(0, 5);
    const weight =
      idx === n - 1
        ? Number((maxScore - baseWeight * (n - 1)).toFixed(2))
        : baseWeight;
    return {
      label: clause.length <= 46 ? clause : clause.slice(0, 44) + '…',
      keywords: unique.length > 0 ? unique : [clause.slice(0, 8)],
      weight,
    };
  });
}

/**
 * Checks if a user's answer contradicts a polarity-sensitive term required by the scoring point.
 * E.g. if point label requires "不平衡", answering "平衡" without negation is a contradiction.
 */
function hasPolarityConflict(normUser: string, pointLabel: string, rawKeyword: string): boolean {
  const normLabel = normalizeWithSynonyms(pointLabel);
  const normKw = normalizeWithSynonyms(rawKeyword);

  for (const term of POLARITY_TERMS) {
    const negForms = [`不${term}`, `非${term}`, `未${term}`, `无${term}`, `不能${term}`, `并不${term}`];
    const labelRequiresNeg = negForms.some((nf) => normLabel.includes(nf) || normKw.includes(nf));
    if (labelRequiresNeg) {
      const userHasNeg = negForms.some((nf) => normUser.includes(nf));
      if (!userHasNeg && normUser.includes(term)) {
        return true;
      }
      if (!userHasNeg && (normKw === term || normKw.includes(term))) {
        return true;
      }
    } else if (normKw.includes(term)) {
      // Point requires positive form, user wrote negated form without the positive form
      const userHasNeg = negForms.some((nf) => normUser.includes(nf));
      if (userHasNeg) {
        // Check if positive occurrence exists outside the negation
        let stripped = normUser;
        for (const nf of negForms) stripped = stripped.split(nf).join('');
        if (!stripped.includes(term)) {
          return true;
        }
      }
    }
  }
  return false;
}

function keywordMatches(normUser: string, rawKeyword: string, pointLabel = ''): boolean {
  if (hasPolarityConflict(normUser, pointLabel, rawKeyword)) {
    return false;
  }

  const normKw = normalizeWithSynonyms(rawKeyword);
  if (!normKw) return false;
  if (normUser.includes(normKw)) return true;

  // Allow sub-keyword splitting on "/" or "|" (e.g., "改正性/纠错性")
  if (/[\/|、]/.test(rawKeyword)) {
    const alts = rawKeyword.split(/[\/|、]/).map((x) => normalizeWithSynonyms(x)).filter(Boolean);
    if (alts.some((alt) => normUser.includes(alt))) return true;
  }

  // Expression / formula keywords (containing =, +, <, >, .., [) must not fuzzy-match via bigrams
  if (/[=+<>[\]]|\.\./.test(rawKeyword)) {
    return false;
  }

  // Fuzzy match for longer natural-language phrases (>= 4 chars): >= 65% of bigrams appear in user answer
  if (normKw.length >= 4) {
    let hitBigrams = 0;
    const totalBigrams = normKw.length - 1;
    for (let i = 0; i < totalBigrams; i++) {
      if (normUser.includes(normKw.slice(i, i + 2))) {
        hitBigrams++;
      }
    }
    if (hitBigrams / totalBigrams >= 0.65) return true;
  }

  return false;
}

/**
 * Measures how much of normUser is verbatim copied from normStem (matching substrings of length >= 5).
 * Returns the ratio of novel (non-stem-copied) characters in [0, 1].
 */
function computeNovelRatioAgainstStem(normUser: string, normStem: string): number {
  if (!normUser) return 0;
  if (!normStem || normStem.length < 6) return 1;

  const copied = new Uint8Array(normUser.length);
  const MIN_MATCH = 5;
  let i = 0;
  while (i <= normUser.length - MIN_MATCH) {
    const probe = normUser.slice(i, i + MIN_MATCH);
    const pos = normStem.indexOf(probe);
    if (pos !== -1) {
      // Extend match forward as far as possible
      let matchLen = MIN_MATCH;
      while (
        i + matchLen < normUser.length &&
        pos + matchLen < normStem.length &&
        normUser[i + matchLen] === normStem[pos + matchLen]
      ) {
        matchLen++;
      }
      for (let k = i; k < i + matchLen; k++) copied[k] = 1;
      i += matchLen;
    } else {
      i++;
    }
  }

  let copiedCount = 0;
  for (let k = 0; k < copied.length; k++) copiedCount += copied[k];
  return (normUser.length - copiedCount) / normUser.length;
}

/**
 * Detects bare keyword-stuffing (e.g. "kw1 kw2 kw3 kw4" with no connective prose/explanation).
 */
function isKeywordStuffedAnswer(rawUser: string, rawRef: string, similarityScore: number): boolean {
  const trimmed = rawUser.trim();
  const normUser = normalizeWithSynonyms(trimmed);
  const normRef = normalizeWithSynonyms(rawRef);

  // Exact or near-exact reference match is never treated as keyword stuffing
  if (similarityScore >= 0.88) return false;
  // If the reference answer itself is very short, don't penalize concise answers
  if (normRef.length < 18) return false;

  const hasSentenceTerminator = /[。！？；]/.test(trimmed);
  const hasProseConnectors =
    /(?:是指|指的是|包括|包含|通过|实现|用于|属于|因为|所以|从而|因此|可以|能够|需要|应该|当|若|如果|则|并|与|和|把|将|由|从|向|对|在|为|是|有|的|即|表示|分别|首先|其次|最后|①|②|③|1\.|2\.)/.test(
      trimmed,
    );
  const spaceTokens = trimmed.split(/\s+/).filter(Boolean);
  const avgTokenLen =
    spaceTokens.length > 0
      ? spaceTokens.reduce((sum, t) => sum + t.length, 0) / spaceTokens.length
      : trimmed.length;

  // Pattern 1: Space-separated bag of bare keywords without Chinese sentence structure
  if (spaceTokens.length >= 4 && !hasSentenceTerminator && avgTokenLen <= 10) {
    return true;
  }

  // Pattern 2: No sentence terminators and no prose connectors, noticeably shorter/lower similarity than reference
  if (!hasSentenceTerminator && !hasProseConnectors && similarityScore < 0.72 && normUser.length < normRef.length * 0.85) {
    return true;
  }

  // Pattern 3: Very low bigram similarity compared to reference with fragmented space-separated tokens
  if (normRef.length >= 25 && similarityScore < 0.45 && spaceTokens.length >= 3) {
    return true;
  }

  return false;
}

export function gradeObjectiveQuestion(
  question: Question,
  userAnswer: string | string[] | null,
  maxScore: number,
  settings: AppSettings,
): GradingDetail {
  if (question.type === 'single_choice') {
    const expected = Array.isArray(question.answer)
      ? String(question.answer[0] || '').toUpperCase()
      : String(question.answer || '').toUpperCase();
    const rawUser = Array.isArray(userAnswer) ? userAnswer[0] || '' : userAnswer || '';
    const userKey = normalizeChoiceKey(rawUser, question);
    const isCorrect = Boolean(userKey) && userKey === expected;
    return {
      mode: 'objective',
      autoScore: isCorrect ? maxScore : 0,
      maxScore,
      ratio: isCorrect ? 1 : 0,
      isCorrect,
      feedback: isCorrect ? '回答正确。' : userKey ? `你选择了 ${userKey}，正确答案为 ${expected}。` : `未作答，正确答案为 ${expected}。`,
    };
  }

  if (question.type === 'true_false') {
    const expectedRaw = Array.isArray(question.answer) ? question.answer[0] : question.answer;
    const expected = normalizeTrueFalse(String(expectedRaw || ''));
    const rawUser = Array.isArray(userAnswer) ? userAnswer[0] || '' : userAnswer || '';
    const userTF = normalizeTrueFalse(rawUser);
    const isCorrect = Boolean(userTF) && userTF === expected;
    const expectedLabel = expected === 'A' ? '对 (A)' : '错 (B)';
    return {
      mode: 'objective',
      autoScore: isCorrect ? maxScore : 0,
      maxScore,
      ratio: isCorrect ? 1 : 0,
      isCorrect,
      feedback: isCorrect ? '判断正确。' : `判断有误，正确答案为「${expectedLabel}」。`,
    };
  }

  if (question.type === 'multiple_choice') {
    const expectedKeys = Array.from(
      new Set(
        (Array.isArray(question.answer) ? question.answer : String(question.answer || '').split(/[,，、\s]+/))
          .map((k) => normalizeChoiceKey(k, question))
          .filter(Boolean),
      ),
    ).sort();
    const userKeys = Array.from(
      new Set(
        (Array.isArray(userAnswer) ? userAnswer : String(userAnswer || '').split(/[,，、\s]+/))
          .map((k) => normalizeChoiceKey(k, question))
          .filter(Boolean),
      ),
    ).sort();

    if (userKeys.length === 0) {
      return {
        mode: 'objective',
        autoScore: 0,
        maxScore,
        ratio: 0,
        isCorrect: false,
        feedback: `未作答，正确答案为 ${expectedKeys.join('、')}。`,
      };
    }

    const expectedSet = new Set(expectedKeys);
    const hasWrong = userKeys.some((k) => !expectedSet.has(k));
    if (hasWrong) {
      return {
        mode: 'objective',
        autoScore: 0,
        maxScore,
        ratio: 0,
        isCorrect: false,
        feedback: `包含错选项（你的选择：${userKeys.join('、')}；正确：${expectedKeys.join('、')}），本题得 0 分。`,
      };
    }

    if (userKeys.length === expectedKeys.length) {
      return {
        mode: 'objective',
        autoScore: maxScore,
        maxScore,
        ratio: 1,
        isCorrect: true,
        feedback: '多选全对，获得满分。',
      };
    }

    if (settings.multipleChoicePartialCredit) {
      const ratio = userKeys.length / expectedKeys.length;
      const partialScore = Math.max(0.5, roundHalf(maxScore * ratio));
      const clamped = Math.min(maxScore - 0.5, partialScore);
      const finalPartial = maxScore <= 0.5 ? 0 : Math.max(0, clamped);
      return {
        mode: 'objective',
        autoScore: finalPartial,
        maxScore,
        ratio: maxScore > 0 ? Number((finalPartial / maxScore).toFixed(4)) : 0,
        isCorrect: false,
        feedback: `少选得分（已选 ${userKeys.join('、')}，漏选 ${expectedKeys.filter((k) => !userKeys.includes(k)).join('、')}），按规则得 ${finalPartial} 分。`,
      };
    }

    return {
      mode: 'objective',
      autoScore: 0,
      maxScore,
      ratio: 0,
      isCorrect: false,
      feedback: `少选（正确答案为 ${expectedKeys.join('、')}），当前规则要求全对才给分。`,
    };
  }

  // fill_blank
  const expectedBlanks = Array.isArray(question.answer)
    ? question.answer.map((v) => String(v))
    : [String(question.answer || '')];
  const userBlanks = Array.isArray(userAnswer)
    ? userAnswer.map((v) => String(v || ''))
    : userAnswer
      ? [String(userAnswer)]
      : [];

  const blankResults = expectedBlanks.map((exp, idx) => {
    const aliases = question.acceptedAliases?.[idx] || [];
    const userVal = userBlanks[idx] ?? '';
    const correct = matchSingleBlank(userVal, exp, aliases, question.stem, idx);
    return {
      index: idx,
      userValue: userVal,
      expected: exp,
      accepted: Array.from(new Set([exp, ...aliases])),
      correct,
    };
  });

  const correctBlanks = blankResults.filter((b) => b.correct).length;
  const totalBlanks = Math.max(1, expectedBlanks.length);
  const blankRatio = correctBlanks / totalBlanks;
  const isCorrect = correctBlanks === totalBlanks;

  // Ensure partial fill-blank answers never round up to full score while marked incorrect
  let autoScore: number;
  if (isCorrect) {
    autoScore = maxScore;
  } else if (correctBlanks === 0) {
    autoScore = 0;
  } else {
    const rounded = roundHalf(maxScore * blankRatio);
    autoScore = maxScore <= 0.5 ? 0 : Math.max(0, Math.min(maxScore - 0.5, rounded));
  }

  const scoreRatio = maxScore > 0 ? Number((autoScore / maxScore).toFixed(4)) : 0;

  return {
    mode: 'objective',
    autoScore,
    maxScore,
    ratio: scoreRatio,
    isCorrect,
    blankResults,
    feedback: isCorrect
      ? '填空全部命中标准答案或同义容错答案。'
      : `答对 ${correctBlanks}/${totalBlanks} 空（得分 ${autoScore}/${maxScore}），请核对标准答案与常见同义表达。`,
  };
}

export function gradeSubjectiveQuestion(
  question: Question,
  userAnswer: string | string[] | null,
  maxScore: number,
  passRatio = 0.6,
): GradingDetail {
  const userText = Array.isArray(userAnswer) ? userAnswer.join('\n') : String(userAnswer || '');
  const trimmed = userText.trim();
  const refAnswer = Array.isArray(question.answer) ? question.answer.join('\n') : String(question.answer || '');

  const scoringPoints: ScoringPoint[] =
    question.scoringPoints && question.scoringPoints.length > 0
      ? question.scoringPoints
      : deriveFallbackScoringPoints(refAnswer, maxScore);

  const normUser = normalizeWithSynonyms(trimmed);
  const normRef = normalizeWithSynonyms(refAnswer);
  const normStem = normalizeWithSynonyms(question.stem || '');

  // Empty or obviously meaningless response (e.g. "不会", "略", single punctuation)
  const isTrivial =
    !normUser ||
    normUser.length < 2 ||
    /^(不会|不知道|略|无|空|test|123|aaa+|xxx+)$/.test(normUser);

  if (isTrivial) {
    const missedPoints: PointDiagnosis[] = scoringPoints.map((p) => ({
      label: p.label,
      status: 'miss',
      matchedKeywords: [],
      missedKeywords: p.keywords,
      weight: p.weight,
    }));
    return {
      mode: 'subjective',
      autoScore: 0,
      maxScore,
      ratio: 0,
      isCorrect: false,
      pointCoverage: 0,
      similarityScore: 0,
      points: missedPoints,
      feedback: '未检测到有效作答内容，本题暂判 0 分。可参考下方核心得分点与详细解析补齐要点。',
    };
  }

  // Anti-stem-copy check: if user simply pasted the question stem without substantive new answer
  const novelRatio = computeNovelRatioAgainstStem(normUser, normStem);
  if (normStem.length >= 10 && novelRatio < 0.15) {
    const missedPoints: PointDiagnosis[] = scoringPoints.map((p) => ({
      label: p.label,
      status: 'miss',
      matchedKeywords: [],
      missedKeywords: p.keywords,
      weight: p.weight,
    }));
    return {
      mode: 'subjective',
      autoScore: 0,
      maxScore,
      ratio: 0,
      isCorrect: false,
      pointCoverage: 0,
      similarityScore: 0,
      points: missedPoints,
      feedback: '检测到作答内容几乎完全复述题干，未给出实质解答，本题暂判 0 分。',
    };
  }

  let totalWeight = 0;
  let earnedWeight = 0;
  const pointDiagnoses: PointDiagnosis[] = [];

  for (const pt of scoringPoints) {
    const weight = pt.weight > 0 ? pt.weight : 1;
    totalWeight += weight;

    const keywords = pt.keywords && pt.keywords.length > 0 ? pt.keywords : [pt.label.slice(0, 8)];
    const matched: string[] = [];
    const missed: string[] = [];

    for (const kw of keywords) {
      if (keywordMatches(normUser, kw, pt.label)) {
        matched.push(kw);
      } else {
        missed.push(kw);
      }
    }

    const kwRatio = matched.length / keywords.length;
    let status: 'hit' | 'partial' | 'miss';
    let credit: number;

    if (kwRatio >= 0.55 || (keywords.length === 1 && matched.length === 1)) {
      status = 'hit';
      credit = kwRatio >= 0.8 ? 1.0 : 0.85 + 0.15 * kwRatio;
    } else if (matched.length > 0) {
      status = 'partial';
      credit = Math.max(0.4, kwRatio * 1.05);
    } else {
      status = 'miss';
      credit = 0;
    }

    earnedWeight += weight * Math.min(1, credit);
    pointDiagnoses.push({
      label: pt.label,
      status,
      matchedKeywords: matched,
      missedKeywords: missed,
      weight,
    });
  }

  const pointCoverage = totalWeight > 0 ? Math.min(1, earnedWeight / totalWeight) : 0;
  const similarityScore = computeBigramSimilarity(trimmed, refAnswer);

  // Combine 65% point coverage + 35% semantic bigram similarity (no blind 0.94 auto-lift)
  let rawRatio = 0.65 * pointCoverage + 0.35 * Math.min(1, similarityScore * 1.15);

  // Discount heavily stem-copied answers that add very little new content
  if (normStem.length >= 10 && novelRatio < 0.4) {
    rawRatio *= novelRatio / 0.4;
  }

  // Cap keyword-stuffed answers that merely list bare keywords without complete explanation
  const stuffed = isKeywordStuffedAnswer(trimmed, refAnswer, similarityScore);
  if (stuffed) {
    rawRatio = Math.min(rawRatio, 0.58);
  }

  // Length sanity guard: very short answers cannot get near-full marks on long essay answers
  if (normRef.length >= 25 && normUser.length < Math.min(8, normRef.length * 0.15)) {
    rawRatio = Math.min(rawRatio, 0.35);
  }

  const ratio = Math.max(0, Math.min(1, Number(rawRatio.toFixed(4))));
  let autoScore = roundHalf(ratio * maxScore);
  if (autoScore > maxScore) autoScore = maxScore;
  if (autoScore < 0) autoScore = 0;

  // Only round up to full marks when points AND prose similarity are genuinely strong
  const hitCount = pointDiagnoses.filter((p) => p.status === 'hit').length;
  const partialCount = pointDiagnoses.filter((p) => p.status === 'partial').length;
  const missCount = pointDiagnoses.filter((p) => p.status === 'miss').length;

  if (
    !stuffed &&
    novelRatio >= 0.4 &&
    missCount === 0 &&
    pointCoverage >= 0.92 &&
    similarityScore >= 0.62 &&
    ratio >= 0.9
  ) {
    autoScore = maxScore;
  }

  const finalRatio = maxScore > 0 ? autoScore / maxScore : 0;
  const isCorrect = finalRatio >= passRatio;

  const feedbackParts: string[] = [
    `共 ${pointDiagnoses.length} 个核心得分点：命中 ${hitCount} 项`,
  ];
  if (partialCount > 0) feedbackParts.push(`部分命中 ${partialCount} 项`);
  if (missCount > 0) feedbackParts.push(`漏答 ${missCount} 项`);

  let feedback = `${feedbackParts.join('，')}。`;
  if (stuffed) {
    feedback += '检测到作答偏向零散关键词堆砌，缺少完整定义、逻辑关系或推导阐述，已限制离线自动给分。';
  } else if (normStem.length >= 10 && novelRatio < 0.4) {
    feedback += '作答中包含较多题干原句复述，已按有效增量折算分值。';
  } else if (missCount > 0) {
    const firstMissed = pointDiagnoses
      .filter((p) => p.status === 'miss')
      .slice(0, 2)
      .map((p) => `「${p.label.slice(0, 22)}${p.label.length > 22 ? '…' : ''}」`)
      .join('、');
    feedback += `建议补强漏答要点：${firstMissed}。`;
  } else if (partialCount > 0) {
    feedback += '主体方向准确，补全遗漏关键词可拿更高分。';
  } else {
    feedback += '核心术语与要点覆盖完整，表述扎实。';
  }

  return {
    mode: 'subjective',
    autoScore,
    maxScore,
    ratio: Number(finalRatio.toFixed(4)),
    isCorrect,
    pointCoverage: Number(pointCoverage.toFixed(4)),
    similarityScore: Number(similarityScore.toFixed(4)),
    points: pointDiagnoses,
    feedback,
  };
}

export function gradeQuestion(
  question: Question,
  userAnswer: string | string[] | null,
  maxScore: number,
  settings: AppSettings,
): GradingDetail {
  if (SUBJECTIVE_TYPES.includes(question.type)) {
    return gradeSubjectiveQuestion(question, userAnswer, maxScore, settings.subjectivePassRatio);
  }
  return gradeObjectiveQuestion(question, userAnswer, maxScore, settings);
}

export async function regradeWithLLM(
  question: Question,
  userAnswer: string | string[] | null,
  maxScore: number,
  settings: AppSettings,
): Promise<{ score: number; feedback: string }> {
  if (!settings.llmRegradeEnabled || !settings.llmApiKey || !settings.llmBaseUrl) {
    throw new Error('请先在「系统设置」中启用并配置大模型 API 地址、模型名称与 API Key。');
  }

  const endpoint = `${settings.llmBaseUrl.replace(/\/+$/, '')}/chat/completions`;
  const refAnswer = Array.isArray(question.answer) ? question.answer.join('\n') : question.answer;
  const studentAnswer = Array.isArray(userAnswer) ? userAnswer.join('\n') : String(userAnswer || '');

  const prompt = [
    '你是一位严谨的高校专业课阅卷教师。请根据题目、标准参考答案、得分点与学生作答进行客观公正的打分。',
    `满分：${maxScore} 分（请给 0.5 分步长的分数）。`,
    `题目：${question.stem}`,
    `标准答案：${refAnswer}`,
    question.scoringPoints.length
      ? `核心得分点：${question.scoringPoints.map((p, i) => `${i + 1}. ${p.label}（关键词：${p.keywords.join('、')}）`).join('\n')}`
      : '',
    `学生作答：${studentAnswer || '（未作答）'}`,
    '请仅返回严格 JSON 格式：{"score": 数字, "feedback": "简明扼要的逐点批改评语，指出答对和漏答要点"}',
  ]
    .filter(Boolean)
    .join('\n\n');

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.llmApiKey}`,
    },
    body: JSON.stringify({
      model: settings.llmModel || 'gpt-4o-mini',
      temperature: 0.1,
      messages: [
        { role: 'system', content: '你是高校课程自动阅卷助手，只输出严格 JSON。' },
        { role: 'user', content: prompt },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`大模型接口返回错误 (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content || '';
  const jsonMatch = content.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('未能从大模型回复中解析出 JSON 评分结果。');
  }
  const parsed = JSON.parse(jsonMatch[0]) as { score?: number; feedback?: string };
  const rawScore = Number(parsed.score ?? 0);
  const clamped = Math.max(0, Math.min(maxScore, roundHalf(Number.isFinite(rawScore) ? rawScore : 0)));
  return {
    score: clamped,
    feedback: String(parsed.feedback || '大模型已完成复评。'),
  };
}
