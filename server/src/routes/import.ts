import { Router } from 'express';
import multer from 'multer';
import type { ParsedQuestionDraft, QuestionBank } from '@shared/types';
import type { DatabaseContext } from '../db/connection';
import { bulkImportQuestions, getExistingContentHashes } from '../db/repositories';
import {
  autoParseTextTemplate,
  decodeTextBuffer,
  parseJsonTemplate,
  parseMarkdownTemplate,
  parseSpreadsheetTemplate,
} from '../engines/templateParser';
import {
  AI_PROMPT_JSON,
  AI_PROMPT_MARKDOWN,
  buildSampleExcelBuffer,
  SAMPLE_JSON_TEMPLATE,
  SAMPLE_MARKDOWN_TEMPLATE,
} from '../templates/aiPrompts';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

export function createImportRouter(ctx: DatabaseContext): Router {
  const router = Router();

  router.get('/prompts', (_req, res) => {
    res.json({
      markdownPrompt: AI_PROMPT_MARKDOWN,
      jsonPrompt: AI_PROMPT_JSON,
    });
  });

  router.get('/template/:format', (req, res) => {
    const fmt = req.params.format.toLowerCase();
    if (fmt === 'md' || fmt === 'markdown') {
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="exam-studio-template.md"');
      res.send(SAMPLE_MARKDOWN_TEMPLATE);
      return;
    }
    if (fmt === 'json') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="exam-studio-template.json"');
      res.send(SAMPLE_JSON_TEMPLATE);
      return;
    }
    if (fmt === 'xlsx' || fmt === 'excel') {
      const buf = buildSampleExcelBuffer();
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader('Content-Disposition', 'attachment; filename="exam-studio-template.xlsx"');
      res.send(buf);
      return;
    }
    res.status(400).json({ error: '不支持的模板格式，请使用 md、json 或 xlsx。' });
  });

  router.post('/parse-text', (req, res) => {
    const { courseId, text, format } = req.body || {};
    if (!courseId || !text || !String(text).trim()) {
      res.status(400).json({ error: '请提供目标课程和待识别文本内容。' });
      return;
    }
    const existingHashes = getExistingContentHashes(ctx.db, String(courseId));
    const raw = String(text);
    const result =
      format === 'json'
        ? parseJsonTemplate(raw, existingHashes)
        : format === 'markdown'
          ? parseMarkdownTemplate(raw, existingHashes)
          : autoParseTextTemplate(raw, existingHashes);

    res.json(result);
  });

  router.post('/parse-file', upload.single('file'), (req, res) => {
    const courseId = String(req.body?.courseId || '');
    const file = req.file;
    if (!courseId || !file) {
      res.status(400).json({ error: '请提供目标课程并上传题库模板文件。' });
      return;
    }

    const existingHashes = getExistingContentHashes(ctx.db, courseId);
    const name = file.originalname.toLowerCase();

    if (name.endsWith('.xlsx') || name.endsWith('.xls') || name.endsWith('.csv')) {
      const result = parseSpreadsheetTemplate(file.buffer, file.originalname, existingHashes);
      res.json(result);
      return;
    }

    const decoded = decodeTextBuffer(file.buffer);
    const result = name.endsWith('.json')
      ? parseJsonTemplate(decoded.text, existingHashes)
      : autoParseTextTemplate(decoded.text, existingHashes);
    if (decoded.warning) {
      result.globalWarnings = [decoded.warning, ...result.globalWarnings];
      result.warningCount += 1;
    }
    res.json(result);
  });

  router.post('/commit', (req, res) => {
    const { courseId, bankId, newBankName, sourceType, items, skipDuplicates } = req.body || {};
    if (!courseId || !Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: '请提供目标课程与至少 1 道待入库题目。' });
      return;
    }

    const result = bulkImportQuestions(ctx.db, {
      courseId: String(courseId),
      bankId: bankId ? String(bankId) : undefined,
      newBankName: newBankName ? String(newBankName) : undefined,
      sourceType: (sourceType as QuestionBank['sourceType']) || 'markdown',
      items: items as ParsedQuestionDraft[],
      skipDuplicates: skipDuplicates !== false,
    });

    res.status(201).json(result);
  });

  return router;
}
