import { Router, type Request } from 'express';
import type { DatabaseContext } from '../db/connection';
import {
  createCourseMindMap,
  deleteCourseMindMap,
  generateMindMapFromBank,
  getChapterStats,
  getCourseById,
  getCourseMindMap,
  listCourseMindMaps,
  resetMindMapStates,
  upsertMindMapNodeState,
} from '../db/repositories';
import type { MindMapMasteryStatus, MindMapNode } from '@shared/types';

function parseMarkdownToMindMapTree(markdown: string, fallbackTitle: string): MindMapNode {
  const lines = markdown
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/\t/g, '  '))
    .filter((line) => line.trim().length > 0);

  let seq = 0;
  const makeId = (prefix: string) => `${prefix}-${++seq}`;
  const colorCycle: Array<MindMapNode['colorKey']> = ['amber', 'emerald', 'sky', 'violet', 'rose', 'teal'];

  const root: MindMapNode = {
    id: 'root',
    title: fallbackTitle || '课程知识导图',
    colorKey: 'root',
    children: [],
  };

  type StackEntry = { depth: number; node: MindMapNode };
  const stack: StackEntry[] = [{ depth: -1, node: root }];

  for (const rawLine of lines) {
    const headingMatch = rawLine.match(/^(#{1,6})\s+(.+)$/);
    const bulletMatch = rawLine.match(/^(\s*)[-*+]\s+(.+)$/);

    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2].trim();
      if (level === 1 && root.children!.length === 0 && root.title === (fallbackTitle || '课程知识导图')) {
        root.title = text;
        continue;
      }
      const depth = level;
      while (stack.length > 1 && stack[stack.length - 1].depth >= depth) {
        stack.pop();
      }
      const parent = stack[stack.length - 1].node;
      const isTopBranch = parent === root;
      const node: MindMapNode = {
        id: makeId('n'),
        title: text,
        colorKey: isTopBranch ? colorCycle[(root.children!.length) % colorCycle.length] : parent.colorKey,
        children: [],
      };
      parent.children = parent.children || [];
      parent.children.push(node);
      stack.push({ depth, node });
    } else if (bulletMatch) {
      const indentDepth = Math.floor(bulletMatch[1].length / 2) + 10;
      const text = bulletMatch[2].trim();
      while (stack.length > 1 && stack[stack.length - 1].depth >= indentDepth) {
        stack.pop();
      }
      const parent = stack[stack.length - 1].node;
      const isTopBranch = parent === root;
      const node: MindMapNode = {
        id: makeId('n'),
        title: text,
        colorKey: isTopBranch ? colorCycle[(root.children!.length) % colorCycle.length] : parent.colorKey,
        children: [],
      };
      parent.children = parent.children || [];
      parent.children.push(node);
      stack.push({ depth: indentDepth, node });
    } else {
      const current = stack[stack.length - 1].node;
      current.details = current.details || [];
      current.details.push(rawLine.trim());
    }
  }

  return root;
}

function getParam(req: Request, key: string): string {
  const params = req.params as Record<string, string | undefined>;
  return String(params[key] || '');
}

export function createMindMapsRouter(ctx: DatabaseContext): Router {
  const router = Router({ mergeParams: true });

  router.get('/', (req, res) => {
    const courseId = getParam(req, 'courseId');
    const course = getCourseById(ctx.db, courseId);
    if (!course) {
      res.status(404).json({ error: '课程不存在。' });
      return;
    }
    const mindmaps = listCourseMindMaps(ctx.db, courseId);
    res.json({ mindmaps });
  });

  router.get('/ai-prompt', (req, res) => {
    const courseId = getParam(req, 'courseId');
    const course = getCourseById(ctx.db, courseId);
    if (!course) {
      res.status(404).json({ error: '课程不存在。' });
      return;
    }
    const chapters = getChapterStats(ctx.db, courseId).map((c) => c.chapter);
    const chapterBlock =
      chapters.length > 0
        ? `请尽量将节点映射到以下已有题库章节名称（完全一致）：\n${chapters.map((c) => `- ${c}`).join('\n')}`
        : '请按教材核心章节自然分块。';

    const markdownPrompt = `请根据我提供的《${course.name}》教材目录/PPT/复习资料，生成一份结构清晰、适合期末速记的 Markdown 思维导图大纲，用于导入 ExamStudio 复习工作台：

要求：
1. 使用 \`# 课程总标题\` 作为根节点，\`## 一级板块\`、\`### 二级考点\`、\`- 三级细分\`、\`  - 四级要点\` 表达层级；
2. 叶子节点下可以直接换行写核心定义、公式、对比表或记忆口诀；
3. 严禁输出多余开场白或解释，直接输出纯 Markdown 大纲。

${chapterBlock}`;

    const jsonPrompt = `请根据我提供的《${course.name}》复习资料，严格输出一份 JSON 格式思维导图（用于导入 ExamStudio 知识导图工作台），结构如下：
{
  "title": "${course.name} · 期末核心思维导图",
  "description": "简要说明覆盖范围",
  "root": {
    "id": "root",
    "title": "${course.name}",
    "colorKey": "root",
    "children": [
      {
        "id": "ch-1",
        "title": "一、核心章节名",
        "colorKey": "amber",
        "mappedChapters": ["对应题库章节名"],
        "searchKeywords": ["关键词1", "关键词2"],
        "details": ["核心概念与定义"],
        "keyPoints": ["高频考点或速记口诀"],
        "children": []
      }
    ]
  }
}
可选 colorKey：amber / emerald / sky / violet / rose / teal。
${chapterBlock}
请仅输出合法 JSON，不要附带 Markdown 代码块之外的多余文字。`;

    res.json({ markdownPrompt, jsonPrompt, chapters });
  });

  router.post('/generate-from-bank', (req, res) => {
    const courseId = getParam(req, 'courseId');
    const title = req.body?.title ? String(req.body.title) : undefined;
    const mindmap = generateMindMapFromBank(ctx.db, courseId, title);
    res.status(201).json({ mindmap });
  });

  router.get('/:mapId', (req, res) => {
    const courseId = getParam(req, 'courseId');
    const mapId = getParam(req, 'mapId');
    const mindmap = getCourseMindMap(ctx.db, courseId, mapId);
    if (!mindmap) {
      res.status(404).json({ error: '思维导图不存在。' });
      return;
    }
    res.json({ mindmap });
  });

  router.post('/', (req, res) => {
    const courseId = getParam(req, 'courseId');
    const { title, description, sourceLabel, videoUrl, root, markdown } = req.body || {};
    const parsedTitle = String(title || '').trim();
    if (!parsedTitle) {
      res.status(400).json({ error: '请填写思维导图标题。' });
      return;
    }

    let finalRoot: MindMapNode | null = null;
    if (root && typeof root === 'object') {
      finalRoot = root as MindMapNode;
    } else if (typeof markdown === 'string' && markdown.trim()) {
      finalRoot = parseMarkdownToMindMapTree(markdown, parsedTitle);
    }

    if (!finalRoot) {
      res.status(400).json({ error: '请提供合法的导图 JSON 结构或 Markdown 大纲文本。' });
      return;
    }

    const mindmap = createCourseMindMap(ctx.db, {
      courseId,
      title: parsedTitle,
      description: description ? String(description) : '',
      sourceLabel: sourceLabel ? String(sourceLabel) : 'Markdown / JSON 导入',
      videoUrl: videoUrl ? String(videoUrl) : '',
      root: finalRoot,
    });
    res.status(201).json({ mindmap });
  });

  router.delete('/:mapId', (req, res) => {
    const courseId = getParam(req, 'courseId');
    const mapId = getParam(req, 'mapId');
    const ok = deleteCourseMindMap(ctx.db, courseId, mapId);
    if (!ok) {
      res.status(404).json({ error: '思维导图不存在。' });
      return;
    }
    res.json({ ok: true });
  });

  router.put('/:mapId/nodes/:nodeId/state', (req, res) => {
    const courseId = getParam(req, 'courseId');
    const mapId = getParam(req, 'mapId');
    const nodeId = getParam(req, 'nodeId');
    const { status, note } = req.body || {};

    const state = upsertMindMapNodeState(ctx.db, {
      courseId,
      mapId,
      nodeId,
      status: status !== undefined ? (String(status) as MindMapMasteryStatus) : undefined,
      note: note !== undefined ? String(note) : undefined,
    });
    res.json({ state });
  });

  router.post('/:mapId/reset-states', (req, res) => {
    const courseId = getParam(req, 'courseId');
    const mapId = getParam(req, 'mapId');
    const mindmap = getCourseMindMap(ctx.db, courseId, mapId);
    if (!mindmap) {
      res.status(404).json({ error: '思维导图不存在。' });
      return;
    }
    const clearedCount = resetMindMapStates(ctx.db, courseId, mapId);
    res.json({ ok: true, clearedCount });
  });

  return router;
}
