#!/usr/bin/env node
/**
 * Generate all crisp vector SVG diagrams for ExamStudio Software Engineering question banks
 * into `exam-studio/seed/diagrams/`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildExistingQuestionDiagrams } from './lib/diagrams_existing.mjs';
import { buildSupplementQuestionDiagrams } from './lib/diagrams_supplement.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.resolve(__dirname, '../seed/diagrams');
fs.mkdirSync(outDir, { recursive: true });

const allDiagrams = {
  ...buildExistingQuestionDiagrams(),
  ...buildSupplementQuestionDiagrams(),
};

let count = 0;
for (const [fileName, svgContent] of Object.entries(allDiagrams)) {
  const dst = path.join(outDir, fileName);
  fs.writeFileSync(dst, svgContent, 'utf-8');
  count++;
}

console.log(`Generated ${count} crisp SVG diagrams into ${outDir}`);
