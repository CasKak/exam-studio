import {
  OBJECTIVE_TYPES,
  QUESTION_TYPE_LABELS,
  SUBJECTIVE_TYPES,
  type ChapterScoreStyle,
  type Difficulty,
  type ExamBlueprint,
  type ExamBlueprintChapterWeight,
  type ExamBlueprintSection,
  type PaperGenerationRequest,
  type PaperPreviewResult,
  type Question,
  type QuestionType,
} from '@shared/types';

export interface BlueprintFixedItem {
  externalNo: string;
  score: number;
  chapter: string;
}

export interface BlueprintChapterSlot {
  chapter: string;
  type: QuestionType;
  fallbackTypes?: QuestionType[];
  count: number;
  scoreEach: number;
}

interface InternalExamBlueprint extends ExamBlueprint {
  fixedItems?: BlueprintFixedItem[];
  chapterSlots?: BlueprintChapterSlot[];
}

const TYPE_ORDER: QuestionType[] = [
  'true_false',
  'single_choice',
  'multiple_choice',
  'fill_blank',
  'term_definition',
  'short_answer',
  'comprehensive',
];

export const SE_2026_CHAPTER_WEIGHTS: ExamBlueprintChapterWeight[] = [
  { chapter: '第 1 章 从程序到软件', score: 1 },
  { chapter: '第 2 章 软件工程概述', score: 2 },
  { chapter: '第 3 章 软件过程模型和开发方法', score: 8 },
  { chapter: '第 4 章 软件需求工程基础', score: 2 },
  { chapter: '第 5 章 获取软件需求', score: 11 },
  { chapter: '第 6 章 分析软件需求', score: 15 },
  { chapter: '第 7 章 软件设计基础', score: 9 },
  { chapter: '第 8 章 软件体系结构设计', score: 7 },
  { chapter: '第 9 章 用户界面设计', score: 2 },
  { chapter: '第 10 章 软件详细设计', score: 4 },
  { chapter: '第 11 章 软件实现基础', score: 0 },
  { chapter: '第 12 章 编写代码', score: 2 },
  { chapter: '第 13 章 软件测试', score: 25 },
  { chapter: '第 14 章 软件部署', score: 1 },
  { chapter: '第 15 章 软件维护和演化', score: 4 },
  { chapter: '第 16 章 软件项目管理', score: 7 },
];

const EXAM2026_SET1_ITEMS: BlueprintFixedItem[] = [
  // 第 1 章 (1 分)
  { externalNo: 'Q112', score: 1, chapter: '第 1 章 从程序到软件' },
  // 第 2 章 (2 分)
  { externalNo: '006', score: 1, chapter: '第 2 章 软件工程概述' },
  { externalNo: 'N378', score: 1, chapter: '第 2 章 软件工程概述' },
  // 第 3 章 (8 分)
  { externalNo: 'C024', score: 1, chapter: '第 3 章 软件过程模型和开发方法' },
  { externalNo: 'C028', score: 1, chapter: '第 3 章 软件过程模型和开发方法' },
  { externalNo: 'Q125', score: 1, chapter: '第 3 章 软件过程模型和开发方法' },
  { externalNo: 'S04', score: 5, chapter: '第 3 章 软件过程模型和开发方法' },
  // 第 4 章 (2 分)
  { externalNo: 'C009', score: 1, chapter: '第 4 章 软件需求工程基础' },
  { externalNo: 'C019', score: 1, chapter: '第 4 章 软件需求工程基础' },
  // 第 5 章 (11 分) -> 填1 + 简答5 + 综合第1题(5分)
  { externalNo: 'Q097', score: 1, chapter: '第 5 章 获取软件需求' },
  { externalNo: 'S07', score: 5, chapter: '第 5 章 获取软件需求' },
  { externalNo: '081', score: 5, chapter: '第 5 章 获取软件需求' },
  // 第 6 章 客观部分 (5 分；10 分压轴综合题排在综合第4题)
  { externalNo: 'C015', score: 1, chapter: '第 6 章 分析软件需求' },
  { externalNo: '027', score: 1, chapter: '第 6 章 分析软件需求' },
  { externalNo: 'Q081', score: 1, chapter: '第 6 章 分析软件需求' },
  { externalNo: 'Q086', score: 1, chapter: '第 6 章 分析软件需求' },
  { externalNo: 'N226', score: 1, chapter: '第 6 章 分析软件需求' },
  // 第 7 章 (9 分)
  { externalNo: 'C002', score: 1, chapter: '第 7 章 软件设计基础' },
  { externalNo: 'C017', score: 1, chapter: '第 7 章 软件设计基础' },
  { externalNo: 'Q075', score: 1, chapter: '第 7 章 软件设计基础' },
  { externalNo: 'Q109', score: 1, chapter: '第 7 章 软件设计基础' },
  { externalNo: 'S11', score: 5, chapter: '第 7 章 软件设计基础' },
  // 第 8 章 (7 分)
  { externalNo: 'C003', score: 1, chapter: '第 8 章 软件体系结构设计' },
  { externalNo: 'Q120', score: 1, chapter: '第 8 章 软件体系结构设计' },
  { externalNo: 'S15', score: 5, chapter: '第 8 章 软件体系结构设计' },
  // 第 9 章 (2 分)
  { externalNo: 'C011', score: 1, chapter: '第 9 章 用户界面设计' },
  { externalNo: '051', score: 1, chapter: '第 9 章 用户界面设计' },
  // 第 10 章 (4 分)
  { externalNo: 'C004', score: 1, chapter: '第 10 章 软件详细设计' },
  { externalNo: '049', score: 1, chapter: '第 10 章 软件详细设计' },
  { externalNo: '050', score: 1, chapter: '第 10 章 软件详细设计' },
  { externalNo: 'D40', score: 1, chapter: '第 10 章 软件详细设计' },
  // 第 12 章 (2 分)
  { externalNo: 'C012', score: 1, chapter: '第 12 章 编写代码' },
  { externalNo: 'Q150', score: 1, chapter: '第 12 章 编写代码' },
  // 第 13 章 客观+简答+5分综合 (15 分；10 分压轴白盒排在综合第5题)
  { externalNo: 'C006', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'C025', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'Q072', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'Q101', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'Q115', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'S20', score: 5, chapter: '第 13 章 软件测试' },
  { externalNo: '064', score: 5, chapter: '第 13 章 软件测试' },
  // 第 14 章 (1 分)
  { externalNo: 'Q119', score: 1, chapter: '第 14 章 软件部署' },
  // 第 15 章 (4 分)
  { externalNo: 'Q009', score: 1, chapter: '第 15 章 软件维护和演化' },
  { externalNo: 'Q035', score: 1, chapter: '第 15 章 软件维护和演化' },
  { externalNo: 'Q091', score: 1, chapter: '第 15 章 软件维护和演化' },
  { externalNo: 'Q136', score: 1, chapter: '第 15 章 软件维护和演化' },
  // 第 16 章 (7 分) -> 选1 + 填1 + 综合第3题(5分)
  { externalNo: 'C005', score: 1, chapter: '第 16 章 软件项目管理' },
  { externalNo: 'Q084', score: 1, chapter: '第 16 章 软件项目管理' },
  { externalNo: '102', score: 5, chapter: '第 16 章 软件项目管理' },
  // 综合应用压轴最后 2 题（各 10 分）：第 6 章(10分) + 第 13 章(10分)
  { externalNo: '036', score: 10, chapter: '第 6 章 分析软件需求' },
  { externalNo: '063', score: 10, chapter: '第 13 章 软件测试' },
];

const EXAM2026_SET2_ITEMS: BlueprintFixedItem[] = [
  // 第 1 章 (1 分)
  { externalNo: 'Q134', score: 1, chapter: '第 1 章 从程序到软件' },
  // 第 2 章 (2 分)
  { externalNo: 'N002', score: 1, chapter: '第 2 章 软件工程概述' },
  { externalNo: 'N377', score: 1, chapter: '第 2 章 软件工程概述' },
  // 第 3 章 (8 分)
  { externalNo: 'C008', score: 1, chapter: '第 3 章 软件过程模型和开发方法' },
  { externalNo: 'C022', score: 1, chapter: '第 3 章 软件过程模型和开发方法' },
  { externalNo: 'Q111', score: 1, chapter: '第 3 章 软件过程模型和开发方法' },
  { externalNo: 'S03', score: 5, chapter: '第 3 章 软件过程模型和开发方法' },
  // 第 4 章 (2 分)
  { externalNo: 'C033', score: 1, chapter: '第 4 章 软件需求工程基础' },
  { externalNo: 'C034', score: 1, chapter: '第 4 章 软件需求工程基础' },
  // 第 5 章 (11 分) -> 填1 + 简答5 + 综合第1题(5分)
  { externalNo: 'Q077', score: 1, chapter: '第 5 章 获取软件需求' },
  { externalNo: 'S06', score: 5, chapter: '第 5 章 获取软件需求' },
  { externalNo: 'D13', score: 5, chapter: '第 5 章 获取软件需求' },
  // 第 6 章 客观部分 (5 分；10 分压轴综合题排在综合第4题)
  { externalNo: 'Q026', score: 1, chapter: '第 6 章 分析软件需求' },
  { externalNo: '028', score: 1, chapter: '第 6 章 分析软件需求' },
  { externalNo: 'Q104', score: 1, chapter: '第 6 章 分析软件需求' },
  { externalNo: 'N385', score: 1, chapter: '第 6 章 分析软件需求' },
  { externalNo: '029', score: 1, chapter: '第 6 章 分析软件需求' },
  // 第 7 章 (9 分) -> 选2 + 填2 + 综合第2题(5分)
  { externalNo: 'C016', score: 1, chapter: '第 7 章 软件设计基础' },
  { externalNo: 'Q029', score: 1, chapter: '第 7 章 软件设计基础' },
  { externalNo: 'Q087', score: 1, chapter: '第 7 章 软件设计基础' },
  { externalNo: 'Q106', score: 1, chapter: '第 7 章 软件设计基础' },
  { externalNo: '048', score: 5, chapter: '第 7 章 软件设计基础' },
  // 第 8 章 (7 分)
  { externalNo: 'C010', score: 1, chapter: '第 8 章 软件体系结构设计' },
  { externalNo: 'Q128', score: 1, chapter: '第 8 章 软件体系结构设计' },
  { externalNo: 'S16', score: 5, chapter: '第 8 章 软件体系结构设计' },
  // 第 9 章 (2 分)
  { externalNo: 'Q043', score: 1, chapter: '第 9 章 用户界面设计' },
  { externalNo: 'N278', score: 1, chapter: '第 9 章 用户界面设计' },
  // 第 10 章 (4 分)
  { externalNo: 'C037', score: 1, chapter: '第 10 章 软件详细设计' },
  { externalNo: 'Q023', score: 1, chapter: '第 10 章 软件详细设计' },
  { externalNo: 'N118', score: 1, chapter: '第 10 章 软件详细设计' },
  { externalNo: 'D34', score: 1, chapter: '第 10 章 软件详细设计' },
  // 第 12 章 (2 分)
  { externalNo: 'N125', score: 1, chapter: '第 12 章 编写代码' },
  { externalNo: 'N298', score: 1, chapter: '第 12 章 编写代码' },
  // 第 13 章 客观+简答+5分综合 (15 分；10 分压轴白盒排在综合第5题)
  { externalNo: 'C020', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'C026', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'Q073', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'Q079', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'Q117', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'S21', score: 5, chapter: '第 13 章 软件测试' },
  { externalNo: '065', score: 5, chapter: '第 13 章 软件测试' },
  // 第 14 章 (1 分)
  { externalNo: 'Q119', score: 1, chapter: '第 14 章 软件部署' },
  // 第 15 章 (4 分)
  { externalNo: 'Q011', score: 1, chapter: '第 15 章 软件维护和演化' },
  { externalNo: 'Q042', score: 1, chapter: '第 15 章 软件维护和演化' },
  { externalNo: 'Q093', score: 1, chapter: '第 15 章 软件维护和演化' },
  { externalNo: 'Q118', score: 1, chapter: '第 15 章 软件维护和演化' },
  // 第 16 章 (7 分) -> 选1 + 填1 + 简答5
  { externalNo: 'C013', score: 1, chapter: '第 16 章 软件项目管理' },
  { externalNo: 'Q099', score: 1, chapter: '第 16 章 软件项目管理' },
  { externalNo: 'S27', score: 5, chapter: '第 16 章 软件项目管理' },
  // 综合应用压轴最后 2 题（各 10 分）：第 6 章(10分) + 第 13 章(10分)
  { externalNo: 'D01', score: 10, chapter: '第 6 章 分析软件需求' },
  { externalNo: 'D05', score: 10, chapter: '第 13 章 软件测试' },
];

const WEIGHTED_SET1_ITEMS: BlueprintFixedItem[] = [
  // 第 1 章 (1 分)
  { externalNo: 'Q112', score: 1, chapter: '第 1 章 从程序到软件' },
  // 第 2 章 (2 分)
  { externalNo: 'Q133', score: 1, chapter: '第 2 章 软件工程概述' },
  { externalNo: '006', score: 1, chapter: '第 2 章 软件工程概述' },
  // 第 3 章 (8 分)
  { externalNo: 'Q125', score: 1, chapter: '第 3 章 软件过程模型和开发方法' },
  { externalNo: 'C024', score: 1, chapter: '第 3 章 软件过程模型和开发方法' },
  { externalNo: '015', score: 6, chapter: '第 3 章 软件过程模型和开发方法' },
  // 第 4 章 (2 分)
  { externalNo: 'Q116', score: 1, chapter: '第 4 章 软件需求工程基础' },
  { externalNo: 'C009', score: 1, chapter: '第 4 章 软件需求工程基础' },
  // 第 5 章 (11 分)
  { externalNo: 'Q114', score: 1, chapter: '第 5 章 获取软件需求' },
  { externalNo: 'C023', score: 1, chapter: '第 5 章 获取软件需求' },
  { externalNo: '081', score: 9, chapter: '第 5 章 获取软件需求' },
  // 第 6 章 (15 分)
  { externalNo: 'N226', score: 1, chapter: '第 6 章 分析软件需求' },
  { externalNo: 'C015', score: 1, chapter: '第 6 章 分析软件需求' },
  { externalNo: 'A07', score: 5, chapter: '第 6 章 分析软件需求' },
  { externalNo: 'A14', score: 8, chapter: '第 6 章 分析软件需求' },
  // 第 7 章 (9 分)
  { externalNo: 'Q124', score: 1, chapter: '第 7 章 软件设计基础' },
  { externalNo: 'C002', score: 1, chapter: '第 7 章 软件设计基础' },
  { externalNo: 'Q076', score: 1, chapter: '第 7 章 软件设计基础' },
  { externalNo: 'N405', score: 6, chapter: '第 7 章 软件设计基础' },
  // 第 8 章 (7 分)
  { externalNo: 'Q120', score: 1, chapter: '第 8 章 软件体系结构设计' },
  { externalNo: 'C003', score: 1, chapter: '第 8 章 软件体系结构设计' },
  { externalNo: '089', score: 5, chapter: '第 8 章 软件体系结构设计' },
  // 第 9 章 (2 分)
  { externalNo: '051', score: 1, chapter: '第 9 章 用户界面设计' },
  { externalNo: 'C011', score: 1, chapter: '第 9 章 用户界面设计' },
  // 第 10 章 (4 分)
  { externalNo: 'N288', score: 1, chapter: '第 10 章 软件详细设计' },
  { externalNo: 'N289', score: 1, chapter: '第 10 章 软件详细设计' },
  { externalNo: 'C004', score: 1, chapter: '第 10 章 软件详细设计' },
  { externalNo: '049', score: 1, chapter: '第 10 章 软件详细设计' },
  // 第 12 章 (2 分)
  { externalNo: 'Q150', score: 1, chapter: '第 12 章 编写代码' },
  { externalNo: 'C012', score: 1, chapter: '第 12 章 编写代码' },
  // 第 13 章 (25 分)
  { externalNo: 'Q145', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: '058', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'C006', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'C025', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'Q072', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'A08', score: 6, chapter: '第 13 章 软件测试' },
  { externalNo: '063', score: 7, chapter: '第 13 章 软件测试' },
  { externalNo: '064', score: 7, chapter: '第 13 章 软件测试' },
  // 第 14 章 (1 分)
  { externalNo: 'Q119', score: 1, chapter: '第 14 章 软件部署' },
  // 第 15 章 (4 分)
  { externalNo: 'Q136', score: 1, chapter: '第 15 章 软件维护和演化' },
  { externalNo: 'A04', score: 3, chapter: '第 15 章 软件维护和演化' },
  // 第 16 章 (7 分)
  { externalNo: 'Q127', score: 1, chapter: '第 16 章 软件项目管理' },
  { externalNo: 'C005', score: 1, chapter: '第 16 章 软件项目管理' },
  { externalNo: '103', score: 5, chapter: '第 16 章 软件项目管理' },
];

const WEIGHTED_SET2_ITEMS: BlueprintFixedItem[] = [
  // 第 1 章 (1 分)
  { externalNo: 'Q134', score: 1, chapter: '第 1 章 从程序到软件' },
  // 第 2 章 (2 分)
  { externalNo: 'Q126', score: 1, chapter: '第 2 章 软件工程概述' },
  { externalNo: 'N002', score: 1, chapter: '第 2 章 软件工程概述' },
  // 第 3 章 (8 分)
  { externalNo: 'Q135', score: 1, chapter: '第 3 章 软件过程模型和开发方法' },
  { externalNo: 'C008', score: 1, chapter: '第 3 章 软件过程模型和开发方法' },
  { externalNo: 'N399', score: 6, chapter: '第 3 章 软件过程模型和开发方法' },
  // 第 4 章 (2 分)
  { externalNo: 'Q113', score: 1, chapter: '第 4 章 软件需求工程基础' },
  { externalNo: 'C033', score: 1, chapter: '第 4 章 软件需求工程基础' },
  // 第 5 章 (11 分)
  { externalNo: '030', score: 1, chapter: '第 5 章 获取软件需求' },
  { externalNo: 'C014', score: 1, chapter: '第 5 章 获取软件需求' },
  { externalNo: 'Q097', score: 1, chapter: '第 5 章 获取软件需求' },
  { externalNo: '076', score: 8, chapter: '第 5 章 获取软件需求' },
  // 第 6 章 (15 分)
  { externalNo: 'N227', score: 1, chapter: '第 6 章 分析软件需求' },
  { externalNo: '073', score: 1, chapter: '第 6 章 分析软件需求' },
  { externalNo: 'N404', score: 5, chapter: '第 6 章 分析软件需求' },
  { externalNo: '035', score: 8, chapter: '第 6 章 分析软件需求' },
  // 第 7 章 (9 分)
  { externalNo: 'Q138', score: 1, chapter: '第 7 章 软件设计基础' },
  { externalNo: 'C017', score: 1, chapter: '第 7 章 软件设计基础' },
  { externalNo: 'Q075', score: 1, chapter: '第 7 章 软件设计基础' },
  { externalNo: '048', score: 6, chapter: '第 7 章 软件设计基础' },
  // 第 8 章 (7 分)
  { externalNo: 'Q128', score: 1, chapter: '第 8 章 软件体系结构设计' },
  { externalNo: 'C010', score: 1, chapter: '第 8 章 软件体系结构设计' },
  { externalNo: '086', score: 5, chapter: '第 8 章 软件体系结构设计' },
  // 第 9 章 (2 分)
  { externalNo: 'N280', score: 1, chapter: '第 9 章 用户界面设计' },
  { externalNo: 'Q043', score: 1, chapter: '第 9 章 用户界面设计' },
  // 第 10 章 (4 分)
  { externalNo: 'N292', score: 1, chapter: '第 10 章 软件详细设计' },
  { externalNo: 'C037', score: 1, chapter: '第 10 章 软件详细设计' },
  { externalNo: 'N168', score: 2, chapter: '第 10 章 软件详细设计' },
  // 第 12 章 (2 分)
  { externalNo: 'N299', score: 1, chapter: '第 12 章 编写代码' },
  { externalNo: 'N127', score: 1, chapter: '第 12 章 编写代码' },
  // 第 13 章 (25 分)
  { externalNo: 'Q117', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'Q140', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'C026', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'C035', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'Q079', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: '061', score: 6, chapter: '第 13 章 软件测试' },
  { externalNo: 'N420', score: 7, chapter: '第 13 章 软件测试' },
  { externalNo: 'N421', score: 7, chapter: '第 13 章 软件测试' },
  // 第 14 章 (1 分)
  { externalNo: 'Q119', score: 1, chapter: '第 14 章 软件部署' },
  // 第 15 章 (4 分)
  { externalNo: 'Q146', score: 1, chapter: '第 15 章 软件维护和演化' },
  { externalNo: 'C030', score: 1, chapter: '第 15 章 软件维护和演化' },
  { externalNo: 'Q067', score: 1, chapter: '第 15 章 软件维护和演化' },
  { externalNo: 'Q091', score: 1, chapter: '第 15 章 软件维护和演化' },
  // 第 16 章 (7 分)
  { externalNo: 'Q122', score: 1, chapter: '第 16 章 软件项目管理' },
  { externalNo: 'C013', score: 1, chapter: '第 16 章 软件项目管理' },
  { externalNo: '102', score: 5, chapter: '第 16 章 软件项目管理' },
];

const WEIGHTED_SET3_ITEMS: BlueprintFixedItem[] = [
  // 第 1 章 (1 分)
  { externalNo: '010', score: 1, chapter: '第 1 章 从程序到软件' },
  // 第 2 章 (2 分)
  { externalNo: 'Q144', score: 1, chapter: '第 2 章 软件工程概述' },
  { externalNo: 'N005', score: 1, chapter: '第 2 章 软件工程概述' },
  // 第 3 章 (8 分)
  { externalNo: 'Q130', score: 1, chapter: '第 3 章 软件过程模型和开发方法' },
  { externalNo: 'C039', score: 1, chapter: '第 3 章 软件过程模型和开发方法' },
  { externalNo: 'N401', score: 6, chapter: '第 3 章 软件过程模型和开发方法' },
  // 第 4 章 (2 分)
  { externalNo: 'N215', score: 1, chapter: '第 4 章 软件需求工程基础' },
  { externalNo: 'C019', score: 1, chapter: '第 4 章 软件需求工程基础' },
  // 第 5 章 (11 分)
  { externalNo: 'N225', score: 1, chapter: '第 5 章 获取软件需求' },
  { externalNo: 'C001', score: 1, chapter: '第 5 章 获取软件需求' },
  { externalNo: 'Q092', score: 1, chapter: '第 5 章 获取软件需求' },
  { externalNo: '079', score: 8, chapter: '第 5 章 获取软件需求' },
  // 第 6 章 (15 分)
  { externalNo: '029', score: 1, chapter: '第 6 章 分析软件需求' },
  { externalNo: 'Q049', score: 1, chapter: '第 6 章 分析软件需求' },
  { externalNo: '075', score: 5, chapter: '第 6 章 分析软件需求' },
  { externalNo: '082', score: 8, chapter: '第 6 章 分析软件需求' },
  // 第 7 章 (9 分)
  { externalNo: 'Q147', score: 1, chapter: '第 7 章 软件设计基础' },
  { externalNo: 'Q029', score: 1, chapter: '第 7 章 软件设计基础' },
  { externalNo: 'Q109', score: 1, chapter: '第 7 章 软件设计基础' },
  { externalNo: 'A10', score: 6, chapter: '第 7 章 软件设计基础' },
  // 第 8 章 (7 分)
  { externalNo: 'N265', score: 1, chapter: '第 8 章 软件体系结构设计' },
  { externalNo: 'C027', score: 1, chapter: '第 8 章 软件体系结构设计' },
  { externalNo: 'N409', score: 5, chapter: '第 8 章 软件体系结构设计' },
  // 第 9 章 (2 分)
  { externalNo: 'N281', score: 1, chapter: '第 9 章 用户界面设计' },
  { externalNo: 'N282', score: 1, chapter: '第 9 章 用户界面设计' },
  // 第 10 章 (4 分)
  { externalNo: 'N287', score: 1, chapter: '第 10 章 软件详细设计' },
  { externalNo: 'N290', score: 1, chapter: '第 10 章 软件详细设计' },
  { externalNo: '050', score: 1, chapter: '第 10 章 软件详细设计' },
  { externalNo: 'N121', score: 1, chapter: '第 10 章 软件详细设计' },
  // 第 12 章 (2 分)
  { externalNo: 'N306', score: 1, chapter: '第 12 章 编写代码' },
  { externalNo: 'N125', score: 1, chapter: '第 12 章 编写代码' },
  // 第 13 章 (25 分)
  { externalNo: 'Q142', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'Q115', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'C036', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'C040', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'Q101', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: '060', score: 6, chapter: '第 13 章 软件测试' },
  { externalNo: '065', score: 7, chapter: '第 13 章 软件测试' },
  { externalNo: '093', score: 7, chapter: '第 13 章 软件测试' },
  // 第 14 章 (1 分)
  { externalNo: 'Q119', score: 1, chapter: '第 14 章 软件部署' },
  // 第 15 章 (4 分)
  { externalNo: 'Q143', score: 1, chapter: '第 15 章 软件维护和演化' },
  { externalNo: 'Q009', score: 1, chapter: '第 15 章 软件维护和演化' },
  { externalNo: 'Q046', score: 1, chapter: '第 15 章 软件维护和演化' },
  { externalNo: 'Q100', score: 1, chapter: '第 15 章 软件维护和演化' },
  // 第 16 章 (7 分)
  { externalNo: 'Q137', score: 1, chapter: '第 16 章 软件项目管理' },
  { externalNo: 'C021', score: 1, chapter: '第 16 章 软件项目管理' },
  { externalNo: '101', score: 5, chapter: '第 16 章 软件项目管理' },
];

const WEIGHTED_SET4_ITEMS: BlueprintFixedItem[] = [
  // 第 1 章 (1 分)
  { externalNo: '001', score: 1, chapter: '第 1 章 从程序到软件' },
  // 第 2 章 (2 分)
  { externalNo: 'N003', score: 1, chapter: '第 2 章 软件工程概述' },
  { externalNo: 'N377', score: 1, chapter: '第 2 章 软件工程概述' },
  // 第 3 章 (8 分)
  { externalNo: 'D41', score: 1, chapter: '第 3 章 软件过程模型和开发方法' },
  { externalNo: 'Q078', score: 1, chapter: '第 3 章 软件过程模型和开发方法' },
  { externalNo: 'S03', score: 6, chapter: '第 3 章 软件过程模型和开发方法' },
  // 第 4 章 (2 分)
  { externalNo: '004', score: 1, chapter: '第 4 章 软件需求工程基础' },
  { externalNo: '031', score: 1, chapter: '第 4 章 软件需求工程基础' },
  // 第 5 章 (11 分)
  { externalNo: 'D32', score: 1, chapter: '第 5 章 获取软件需求' },
  { externalNo: 'D12', score: 4, chapter: '第 5 章 获取软件需求' },
  { externalNo: 'D11', score: 6, chapter: '第 5 章 获取软件需求' },
  // 第 6 章 (15 分)
  { externalNo: 'D33', score: 1, chapter: '第 6 章 分析软件需求' },
  { externalNo: '027', score: 1, chapter: '第 6 章 分析软件需求' },
  { externalNo: 'D21', score: 4, chapter: '第 6 章 分析软件需求' },
  { externalNo: 'D01', score: 9, chapter: '第 6 章 分析软件需求' },
  // 第 7 章 (9 分)
  { externalNo: 'D38', score: 1, chapter: '第 7 章 软件设计基础' },
  { externalNo: 'D46', score: 1, chapter: '第 7 章 软件设计基础' },
  { externalNo: 'D47', score: 1, chapter: '第 7 章 软件设计基础' },
  { externalNo: 'D23', score: 6, chapter: '第 7 章 软件设计基础' },
  // 第 8 章 (7 分)
  { externalNo: 'N261', score: 1, chapter: '第 8 章 软件体系结构设计' },
  { externalNo: 'N111', score: 1, chapter: '第 8 章 软件体系结构设计' },
  { externalNo: 'D15', score: 5, chapter: '第 8 章 软件体系结构设计' },
  // 第 9 章 (2 分)
  { externalNo: 'N278', score: 1, chapter: '第 9 章 用户界面设计' },
  { externalNo: 'N279', score: 1, chapter: '第 9 章 用户界面设计' },
  // 第 10 章 (4 分)
  { externalNo: 'D04', score: 4, chapter: '第 10 章 软件详细设计' },
  // 第 12 章 (2 分)
  { externalNo: 'N298', score: 1, chapter: '第 12 章 编写代码' },
  { externalNo: 'N126', score: 1, chapter: '第 12 章 编写代码' },
  // 第 13 章 (25 分)
  { externalNo: 'D35', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'D36', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'D48', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'D19', score: 2, chapter: '第 13 章 软件测试' },
  { externalNo: 'S20', score: 5, chapter: '第 13 章 软件测试' },
  { externalNo: 'S21', score: 5, chapter: '第 13 章 软件测试' },
  { externalNo: 'D05', score: 10, chapter: '第 13 章 软件测试' },
  // 第 14 章 (1 分)
  { externalNo: 'Q119', score: 1, chapter: '第 14 章 软件部署' },
  // 第 15 章 (4 分)
  { externalNo: 'D37', score: 1, chapter: '第 15 章 软件维护和演化' },
  { externalNo: 'D42', score: 1, chapter: '第 15 章 软件维护和演化' },
  { externalNo: 'Q093', score: 1, chapter: '第 15 章 软件维护和演化' },
  { externalNo: 'D44', score: 1, chapter: '第 15 章 软件维护和演化' },
  // 第 16 章 (7 分)
  { externalNo: 'D39', score: 1, chapter: '第 16 章 软件项目管理' },
  { externalNo: '095', score: 1, chapter: '第 16 章 软件项目管理' },
  { externalNo: 'S27', score: 5, chapter: '第 16 章 软件项目管理' },
];

const WEIGHTED_SET5_ITEMS: BlueprintFixedItem[] = [
  // 第 1 章 (1 分)
  { externalNo: 'N001', score: 1, chapter: '第 1 章 从程序到软件' },
  // 第 2 章 (2 分)
  { externalNo: 'N004', score: 1, chapter: '第 2 章 软件工程概述' },
  { externalNo: 'N379', score: 1, chapter: '第 2 章 软件工程概述' },
  // 第 3 章 (8 分)
  { externalNo: 'D43', score: 1, chapter: '第 3 章 软件过程模型和开发方法' },
  { externalNo: 'Q098', score: 1, chapter: '第 3 章 软件过程模型和开发方法' },
  { externalNo: 'D27', score: 6, chapter: '第 3 章 软件过程模型和开发方法' },
  // 第 4 章 (2 分)
  { externalNo: '026', score: 1, chapter: '第 4 章 软件需求工程基础' },
  { externalNo: 'N216', score: 1, chapter: '第 4 章 软件需求工程基础' },
  // 第 5 章 (11 分)
  { externalNo: '016', score: 1, chapter: '第 5 章 获取软件需求' },
  { externalNo: 'D50', score: 2, chapter: '第 5 章 获取软件需求' },
  { externalNo: 'D13', score: 8, chapter: '第 5 章 获取软件需求' },
  // 第 6 章 (15 分)
  { externalNo: 'D45', score: 3, chapter: '第 6 章 分析软件需求' },
  { externalNo: 'D10', score: 6, chapter: '第 6 章 分析软件需求' },
  { externalNo: 'D14', score: 6, chapter: '第 6 章 分析软件需求' },
  // 第 7 章 (9 分)
  { externalNo: '043', score: 1, chapter: '第 7 章 软件设计基础' },
  { externalNo: 'Q087', score: 1, chapter: '第 7 章 软件设计基础' },
  { externalNo: '046', score: 4, chapter: '第 7 章 软件设计基础' },
  { externalNo: 'T15', score: 3, chapter: '第 7 章 软件设计基础' },
  // 第 8 章 (7 分)
  { externalNo: 'N262', score: 1, chapter: '第 8 章 软件体系结构设计' },
  { externalNo: '085', score: 1, chapter: '第 8 章 软件体系结构设计' },
  { externalNo: 'S15', score: 5, chapter: '第 8 章 软件体系结构设计' },
  // 第 9 章 (2 分)
  { externalNo: 'N283', score: 1, chapter: '第 9 章 用户界面设计' },
  { externalNo: 'Q043', score: 1, chapter: '第 9 章 用户界面设计' },
  // 第 10 章 (4 分)
  { externalNo: 'D16', score: 4, chapter: '第 10 章 软件详细设计' },
  // 第 12 章 (2 分)
  { externalNo: 'N300', score: 1, chapter: '第 12 章 编写代码' },
  { externalNo: 'N301', score: 1, chapter: '第 12 章 编写代码' },
  // 第 13 章 (25 分)
  { externalNo: 'Q073', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'Q074', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'Q080', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: '056', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'N320', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'D25', score: 4, chapter: '第 13 章 软件测试' },
  { externalNo: 'S22', score: 4, chapter: '第 13 章 软件测试' },
  { externalNo: 'D06', score: 6, chapter: '第 13 章 软件测试' },
  { externalNo: '094', score: 6, chapter: '第 13 章 软件测试' },
  // 第 14 章 (1 分)
  { externalNo: 'Q119', score: 1, chapter: '第 14 章 软件部署' },
  // 第 15 章 (4 分)
  { externalNo: 'D26', score: 4, chapter: '第 15 章 软件维护和演化' },
  // 第 16 章 (7 分)
  { externalNo: 'Q083', score: 1, chapter: '第 16 章 软件项目管理' },
  { externalNo: '096', score: 1, chapter: '第 16 章 软件项目管理' },
  { externalNo: 'S28', score: 5, chapter: '第 16 章 软件项目管理' },
];

const WEIGHTED_SET6_ITEMS: BlueprintFixedItem[] = [
  // 第 1 章 (1 分)
  { externalNo: '009', score: 1, chapter: '第 1 章 从程序到软件' },
  // 第 2 章 (2 分)
  { externalNo: 'N006', score: 1, chapter: '第 2 章 软件工程概述' },
  { externalNo: 'N382', score: 1, chapter: '第 2 章 软件工程概述' },
  // 第 3 章 (8 分)
  { externalNo: '002', score: 1, chapter: '第 3 章 软件过程模型和开发方法' },
  { externalNo: 'Q107', score: 1, chapter: '第 3 章 软件过程模型和开发方法' },
  { externalNo: 'S04', score: 6, chapter: '第 3 章 软件过程模型和开发方法' },
  // 第 4 章 (2 分)
  { externalNo: 'C034', score: 1, chapter: '第 4 章 软件需求工程基础' },
  { externalNo: 'N217', score: 1, chapter: '第 4 章 软件需求工程基础' },
  // 第 5 章 (11 分)
  { externalNo: '017', score: 1, chapter: '第 5 章 获取软件需求' },
  { externalNo: 'Q071', score: 1, chapter: '第 5 章 获取软件需求' },
  { externalNo: 'Q088', score: 1, chapter: '第 5 章 获取软件需求' },
  { externalNo: 'S07', score: 5, chapter: '第 5 章 获取软件需求' },
  { externalNo: 'T09', score: 3, chapter: '第 5 章 获取软件需求' },
  // 第 6 章 (15 分)
  { externalNo: '028', score: 1, chapter: '第 6 章 分析软件需求' },
  { externalNo: 'Q081', score: 1, chapter: '第 6 章 分析软件需求' },
  { externalNo: 'D03', score: 6, chapter: '第 6 章 分析软件需求' },
  { externalNo: 'D17', score: 7, chapter: '第 6 章 分析软件需求' },
  // 第 7 章 (9 分)
  { externalNo: '044', score: 1, chapter: '第 7 章 软件设计基础' },
  { externalNo: '047', score: 3, chapter: '第 7 章 软件设计基础' },
  { externalNo: 'S11', score: 5, chapter: '第 7 章 软件设计基础' },
  // 第 8 章 (7 分)
  { externalNo: 'N112', score: 1, chapter: '第 8 章 软件体系结构设计' },
  { externalNo: 'N263', score: 1, chapter: '第 8 章 软件体系结构设计' },
  { externalNo: 'S16', score: 5, chapter: '第 8 章 软件体系结构设计' },
  // 第 9 章 (2 分)
  { externalNo: 'N279', score: 1, chapter: '第 9 章 用户界面设计' },
  { externalNo: '051', score: 1, chapter: '第 9 章 用户界面设计' },
  // 第 10 章 (4 分)
  { externalNo: 'D18', score: 4, chapter: '第 10 章 软件详细设计' },
  // 第 12 章 (2 分)
  { externalNo: 'N302', score: 1, chapter: '第 12 章 编写代码' },
  { externalNo: 'N303', score: 1, chapter: '第 12 章 编写代码' },
  // 第 13 章 (25 分)
  { externalNo: '059', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'Q082', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'Q089', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'Q096', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'N321', score: 1, chapter: '第 13 章 软件测试' },
  { externalNo: 'T24', score: 3, chapter: '第 13 章 软件测试' },
  { externalNo: 'T29', score: 3, chapter: '第 13 章 软件测试' },
  { externalNo: 'S23', score: 7, chapter: '第 13 章 软件测试' },
  { externalNo: 'S24', score: 7, chapter: '第 13 章 软件测试' },
  // 第 14 章 (1 分)
  { externalNo: 'Q119', score: 1, chapter: '第 14 章 软件部署' },
  // 第 15 章 (4 分)
  { externalNo: 'S26', score: 4, chapter: '第 15 章 软件维护和演化' },
  // 第 16 章 (7 分)
  { externalNo: 'Q084', score: 1, chapter: '第 16 章 软件项目管理' },
  { externalNo: 'C007', score: 1, chapter: '第 16 章 软件项目管理' },
  { externalNo: '100', score: 5, chapter: '第 16 章 软件项目管理' },
];

const WEIGHTED_DYNAMIC_SLOTS: BlueprintChapterSlot[] = [
  // 第 1 章 (1 分) -> 判断 1
  { chapter: '第 1 章 从程序到软件', type: 'true_false', count: 1, scoreEach: 1 },
  // 第 2 章 (2 分) -> 单选 1 + 填空 1
  { chapter: '第 2 章 软件工程概述', type: 'single_choice', count: 1, scoreEach: 1 },
  { chapter: '第 2 章 软件工程概述', type: 'fill_blank', count: 1, scoreEach: 1 },
  // 第 3 章 (8 分) -> 单选 2 + 判断 1 + 简答 5
  { chapter: '第 3 章 软件过程模型和开发方法', type: 'single_choice', count: 2, scoreEach: 1 },
  { chapter: '第 3 章 软件过程模型和开发方法', type: 'true_false', count: 1, scoreEach: 1 },
  {
    chapter: '第 3 章 软件过程模型和开发方法',
    type: 'short_answer',
    fallbackTypes: ['comprehensive'],
    count: 1,
    scoreEach: 5,
  },
  // 第 4 章 (2 分) -> 单选 2
  { chapter: '第 4 章 软件需求工程基础', type: 'single_choice', count: 2, scoreEach: 1 },
  // 第 5 章 (11 分) -> 填空 1 + 简答 5 + 综合第1题(5分)
  { chapter: '第 5 章 获取软件需求', type: 'fill_blank', count: 1, scoreEach: 1 },
  { chapter: '第 5 章 获取软件需求', type: 'short_answer', count: 1, scoreEach: 5 },
  {
    chapter: '第 5 章 获取软件需求',
    type: 'comprehensive',
    fallbackTypes: ['short_answer'],
    count: 1,
    scoreEach: 5,
  },
  // 第 6 章 客观部分 (5 分；10 分压轴综合题排在综合第4题)
  { chapter: '第 6 章 分析软件需求', type: 'single_choice', count: 2, scoreEach: 1 },
  { chapter: '第 6 章 分析软件需求', type: 'fill_blank', count: 2, scoreEach: 1 },
  { chapter: '第 6 章 分析软件需求', type: 'true_false', count: 1, scoreEach: 1 },
  // 第 7 章 (9 分) -> 单选 2 + 填空 2 + 简答 5
  { chapter: '第 7 章 软件设计基础', type: 'single_choice', count: 2, scoreEach: 1 },
  { chapter: '第 7 章 软件设计基础', type: 'fill_blank', count: 2, scoreEach: 1 },
  {
    chapter: '第 7 章 软件设计基础',
    type: 'short_answer',
    fallbackTypes: ['comprehensive'],
    count: 1,
    scoreEach: 5,
  },
  // 第 8 章 (7 分) -> 单选 1 + 判断 1 + 简答 5
  { chapter: '第 8 章 软件体系结构设计', type: 'single_choice', count: 1, scoreEach: 1 },
  { chapter: '第 8 章 软件体系结构设计', type: 'true_false', count: 1, scoreEach: 1 },
  {
    chapter: '第 8 章 软件体系结构设计',
    type: 'short_answer',
    fallbackTypes: ['comprehensive'],
    count: 1,
    scoreEach: 5,
  },
  // 第 9 章 (2 分) -> 单选 1 + 判断 1
  {
    chapter: '第 9 章 用户界面设计',
    type: 'single_choice',
    fallbackTypes: ['true_false'],
    count: 1,
    scoreEach: 1,
  },
  { chapter: '第 9 章 用户界面设计', type: 'true_false', count: 1, scoreEach: 1 },
  // 第 10 章 (4 分) -> 单选 3 + 判断 1
  { chapter: '第 10 章 软件详细设计', type: 'single_choice', count: 3, scoreEach: 1 },
  { chapter: '第 10 章 软件详细设计', type: 'true_false', count: 1, scoreEach: 1 },
  // 第 12 章 (2 分) -> 单选 1 + 判断 1
  { chapter: '第 12 章 编写代码', type: 'single_choice', count: 1, scoreEach: 1 },
  { chapter: '第 12 章 编写代码', type: 'true_false', count: 1, scoreEach: 1 },
  // 第 13 章 客观+简答+综合第2题(5分) (15 分；10 分压轴排在综合第5题)
  { chapter: '第 13 章 软件测试', type: 'single_choice', count: 2, scoreEach: 1 },
  { chapter: '第 13 章 软件测试', type: 'fill_blank', count: 2, scoreEach: 1 },
  { chapter: '第 13 章 软件测试', type: 'true_false', count: 1, scoreEach: 1 },
  { chapter: '第 13 章 软件测试', type: 'short_answer', count: 1, scoreEach: 5 },
  { chapter: '第 13 章 软件测试', type: 'comprehensive', count: 1, scoreEach: 5 },
  // 第 14 章 (1 分) -> 判断 1
  { chapter: '第 14 章 软件部署', type: 'true_false', count: 1, scoreEach: 1 },
  // 第 15 章 (4 分) -> 单选 2 + 填空 1 + 判断 1
  { chapter: '第 15 章 软件维护和演化', type: 'single_choice', count: 2, scoreEach: 1 },
  { chapter: '第 15 章 软件维护和演化', type: 'fill_blank', count: 1, scoreEach: 1 },
  { chapter: '第 15 章 软件维护和演化', type: 'true_false', count: 1, scoreEach: 1 },
  // 第 16 章 (7 分) -> 单选 1 + 填空 1 + 综合第3题(5分)
  { chapter: '第 16 章 软件项目管理', type: 'single_choice', count: 1, scoreEach: 1 },
  { chapter: '第 16 章 软件项目管理', type: 'fill_blank', count: 1, scoreEach: 1 },
  {
    chapter: '第 16 章 软件项目管理',
    type: 'comprehensive',
    fallbackTypes: ['short_answer'],
    count: 1,
    scoreEach: 5,
  },
  // 综合应用压轴最后 2 题（各 10 分）：第 6 章(10分) + 第 13 章(10分)
  { chapter: '第 6 章 分析软件需求', type: 'comprehensive', count: 1, scoreEach: 10 },
  { chapter: '第 13 章 软件测试', type: 'comprehensive', count: 1, scoreEach: 10 },
];

const INTERNAL_BLUEPRINTS: InternalExamBlueprint[] = [
  {
    id: 'se_exam2026_set1',
    name: '2026 真题分值仿真卷一（选20·填10·判10·简答25·大题3×5+2×10）',
    description:
      '严格双精准命中本学期实考分值（单选 20 + 填空 10 + 判断 10 + 简答 5×5=25 + 综合前 3 题×5 分与后 2 题×10 分=35，无独立名词解释）与 16 章考纲分值权重：综合前 3 题（各 5 分）含选课用例图、黑盒健壮 7 点与 CPM 关键路径，最后 2 道压轴 10 分大题为机票预订 DFD/E-R 双图与白盒 C 短路路径覆盖。',
    durationMinutes: 120,
    totalScore: 100,
    courseCode: 'SE-2026',
    badge: '2026真题分值 · 仿真一',
    isCuratedSet: true,
    chapterWeights: SE_2026_CHAPTER_WEIGHTS,
    sections: [
      { type: 'true_false', count: 10, scoreEach: 1, totalScore: 10, label: '一、判断题' },
      { type: 'single_choice', count: 20, scoreEach: 1, totalScore: 20, label: '二、选择题' },
      { type: 'fill_blank', count: 10, scoreEach: 1, totalScore: 10, label: '三、填空题' },
      { type: 'short_answer', count: 5, scoreEach: 5, totalScore: 25, label: '四、简答题' },
      { type: 'comprehensive', count: 5, scoreEach: 7, totalScore: 35, label: '五、综合应用题（前3题×5分 + 后2题×10分）' },
    ],
    fixedItems: EXAM2026_SET1_ITEMS,
  },
  {
    id: 'se_exam2026_set2',
    name: '2026 真题分值仿真卷二（选20·填10·判10·简答25·大题3×5+2×10）',
    description:
      '同样严格双精准命中 2026 实考分值（单选 20 + 填空 10 + 判断 10 + 简答 5×5=25 + 综合前 3 题×5 分与后 2 题×10 分=35，无独立名词解释）与 16 章考纲分值权重，与仿真卷一全部主观题零重复：综合前 3 题（各 5 分）含银行储蓄用例图、场地预约事务型 SC 与 Stub 集成回归，最后 2 道压轴 10 分大题为 ICU 监护 DFD+结构图与看图白盒五种逻辑覆盖。',
    durationMinutes: 120,
    totalScore: 100,
    courseCode: 'SE-2026',
    badge: '2026真题分值 · 仿真二',
    isCuratedSet: true,
    chapterWeights: SE_2026_CHAPTER_WEIGHTS,
    sections: [
      { type: 'true_false', count: 10, scoreEach: 1, totalScore: 10, label: '一、判断题' },
      { type: 'single_choice', count: 20, scoreEach: 1, totalScore: 20, label: '二、选择题' },
      { type: 'fill_blank', count: 10, scoreEach: 1, totalScore: 10, label: '三、填空题' },
      { type: 'short_answer', count: 5, scoreEach: 5, totalScore: 25, label: '四、简答题' },
      { type: 'comprehensive', count: 5, scoreEach: 7, totalScore: 35, label: '五、综合应用题（前3题×5分 + 后2题×10分）' },
    ],
    fixedItems: EXAM2026_SET2_ITEMS,
  },
  {
    id: 'se_weighted_dynamic',
    name: '2026 真题分值 + 16 章考纲双精准随机卷（无限换题版）',
    description:
      '每次生成均同时锁死 2026 真实题型分值（选择 20 + 填空 10 + 判断 10 + 简答 5×5=25 + 综合前 3 题×5 分与后 2 题×10 分=35，无独立名词解释）与 16 章考纲分值权重（第 13 章 25 分、第 6 章 15 分、第 5 章 11 分、第 7 章 9 分等，跳过第 11 章），支持未做新题优先与错题优先反复刷卷。',
    durationMinutes: 120,
    totalScore: 100,
    courseCode: 'SE-2026',
    badge: '2026双精准 · 无限换题',
    isCuratedSet: false,
    chapterWeights: SE_2026_CHAPTER_WEIGHTS,
    sections: [
      { type: 'true_false', count: 10, scoreEach: 1, totalScore: 10, label: '一、判断题' },
      { type: 'single_choice', count: 20, scoreEach: 1, totalScore: 20, label: '二、选择题' },
      { type: 'fill_blank', count: 10, scoreEach: 1, totalScore: 10, label: '三、填空题' },
      { type: 'short_answer', count: 5, scoreEach: 5, totalScore: 25, label: '四、简答题' },
      { type: 'comprehensive', count: 5, scoreEach: 7, totalScore: 35, label: '五、综合应用题（前3题×5分 + 后2题×10分）' },
    ],
    chapterSlots: WEIGHTED_DYNAMIC_SLOTS,
  },
  {
    id: 'se_weighted_set1',
    name: '期末考纲分值精准模拟卷一（UML 建模与测试核心卷）',
    description:
      '严格按 16 章考纲分值（第 13 章 25 分、第 6 章 15 分、第 5 章 11 分、第 7 章 9 分等，跳过第 11 章）精编，融合 12 道 2403 原版选项题与选课用例图、年级类图、白盒路径覆盖、黑盒等价类边界值、SCM 基线等头号大题。',
    durationMinutes: 120,
    totalScore: 100,
    courseCode: 'SE-2026',
    badge: '考纲 100 分精编 · 卷一',
    isCuratedSet: true,
    chapterWeights: SE_2026_CHAPTER_WEIGHTS,
    sections: [
      { type: 'true_false', count: 17, scoreEach: 1, totalScore: 17, label: '一、判断题' },
      { type: 'single_choice', count: 14, scoreEach: 1, totalScore: 14, label: '二、单选题' },
      { type: 'fill_blank', count: 2, scoreEach: 1, totalScore: 2, label: '三、填空题' },
      { type: 'term_definition', count: 1, scoreEach: 3, totalScore: 3, label: '四、名词解释' },
      { type: 'short_answer', count: 3, scoreEach: 5.7, totalScore: 17, label: '五、简答题' },
      { type: 'comprehensive', count: 7, scoreEach: 6.7, totalScore: 47, label: '六、综合应用与作图题' },
    ],
    fixedItems: WEIGHTED_SET1_ITEMS,
  },
  {
    id: 'se_weighted_set2',
    name: '期末考纲分值精准模拟卷二（过程模型与状态/结构化设计卷）',
    description:
      '严格按 16 章考纲 100 分权重精编，与卷一主观题零重复（融合 10 道 2403 原版选项题）：覆盖瀑布模型、自助打印用例图（include/extend）、打印任务状态图、结构化设计映射、六种逻辑覆盖、伪码控制流图、三角形判定与关键路径计算。',
    durationMinutes: 120,
    totalScore: 100,
    courseCode: 'SE-2026',
    badge: '考纲 100 分精编 · 卷二',
    isCuratedSet: true,
    chapterWeights: SE_2026_CHAPTER_WEIGHTS,
    sections: [
      { type: 'true_false', count: 16, scoreEach: 1, totalScore: 16, label: '一、判断题' },
      { type: 'single_choice', count: 15, scoreEach: 1, totalScore: 15, label: '二、单选题' },
      { type: 'multiple_choice', count: 1, scoreEach: 2, totalScore: 2, label: '三、多选题' },
      { type: 'fill_blank', count: 4, scoreEach: 1, totalScore: 4, label: '四、填空题' },
      { type: 'short_answer', count: 5, scoreEach: 6, totalScore: 30, label: '五、简答题' },
      { type: 'comprehensive', count: 5, scoreEach: 6.6, totalScore: 33, label: '六、综合应用与作图题' },
    ],
    fixedItems: WEIGHTED_SET2_ITEMS,
  },
  {
    id: 'se_weighted_set3',
    name: '期末考纲分值精准模拟卷三（顺序图、集成验证与估算卷）',
    description:
      '严格按 16 章考纲 100 分权重精编，与卷一、卷二主观题零重复（融合 7 道 2403 原版选项题）：覆盖软件生命周期、需求可验证规格化、耗水日报顺序图、面向对象六条启发规则、自顶向下/自底向上集成、驱动/桩模块单元测试、类级状态测试与 COCOMO 估算。',
    durationMinutes: 120,
    totalScore: 100,
    courseCode: 'SE-2026',
    badge: '考纲 100 分精编 · 卷三',
    isCuratedSet: true,
    chapterWeights: SE_2026_CHAPTER_WEIGHTS,
    sections: [
      { type: 'true_false', count: 18, scoreEach: 1, totalScore: 18, label: '一、判断题' },
      { type: 'single_choice', count: 15, scoreEach: 1, totalScore: 15, label: '二、单选题' },
      { type: 'fill_blank', count: 4, scoreEach: 1, totalScore: 4, label: '三、填空题' },
      { type: 'short_answer', count: 5, scoreEach: 5.6, totalScore: 28, label: '四、简答题' },
      { type: 'comprehensive', count: 5, scoreEach: 7, totalScore: 35, label: '五、综合应用与作图题' },
    ],
    fixedItems: WEIGHTED_SET3_ITEMS,
  },
  {
    id: 'se_weighted_set4',
    name: '期末考纲分值精准模拟卷四（新库图示 · DFD/变换分析与白盒覆盖卷）',
    description:
      '基于 02_题库大全全新补全题库按 16 章考纲 100 分精编，与卷一～三主观题零重复，内含 7 道高清矢量图大题与识图题：覆盖 ICU 患者监护 DFD 补全+变换分析、医院监护用例图、商场用例图识图、流程图/N-S/PAD 三图、看图白盒五种逻辑覆盖、M1-M8 集成排序与 SCM 变更流程。',
    durationMinutes: 120,
    totalScore: 100,
    courseCode: 'SE-2026',
    badge: '新库 100 分精编 · 卷四',
    isCuratedSet: true,
    chapterWeights: SE_2026_CHAPTER_WEIGHTS,
    sections: [
      { type: 'true_false', count: 13, scoreEach: 1, totalScore: 13, label: '一、判断题' },
      { type: 'single_choice', count: 10, scoreEach: 1, totalScore: 10, label: '二、单选题' },
      { type: 'fill_blank', count: 7, scoreEach: 1.1, totalScore: 8, label: '三、填空题' },
      { type: 'short_answer', count: 7, scoreEach: 5, totalScore: 35, label: '四、简答题' },
      { type: 'comprehensive', count: 5, scoreEach: 6.8, totalScore: 34, label: '五、综合应用与作图题' },
    ],
    fixedItems: WEIGHTED_SET4_ITEMS,
  },
  {
    id: 'se_weighted_set5',
    name: '期末考纲分值精准模拟卷五（新库 UML 全栈建模与伪码结构化卷）',
    description:
      '基于 02_题库大全全新补全题库按 16 章考纲 100 分精编，与卷一～四主观题零重复，内含 6 道高清矢量图题：覆盖银行储蓄用例图（include/extend）、报刊征订类图、学生选课顺序图、作用域与控制域结构图、DO WHILE Z>0 流程图/控制流图/死分支诊断、PROCEDURE EX 白盒覆盖与 OO 类簇集成。',
    durationMinutes: 120,
    totalScore: 100,
    courseCode: 'SE-2026',
    badge: '新库 100 分精编 · 卷五',
    isCuratedSet: true,
    chapterWeights: SE_2026_CHAPTER_WEIGHTS,
    sections: [
      { type: 'true_false', count: 7, scoreEach: 1, totalScore: 7, label: '一、判断题' },
      { type: 'single_choice', count: 10, scoreEach: 1, totalScore: 10, label: '二、单选题' },
      { type: 'fill_blank', count: 9, scoreEach: 1.3, totalScore: 12, label: '三、填空题' },
      { type: 'term_definition', count: 1, scoreEach: 3, totalScore: 3, label: '四、名词解释' },
      { type: 'short_answer', count: 7, scoreEach: 4.6, totalScore: 32, label: '五、简答题' },
      { type: 'comprehensive', count: 6, scoreEach: 6, totalScore: 36, label: '六、综合应用与作图题' },
    ],
    fixedItems: WEIGHTED_SET5_ITEMS,
  },
  {
    id: 'se_weighted_set6',
    name: '期末考纲分值精准模拟卷六（新库大题冲刺与高频必背综合卷）',
    description:
      '基于新补全大题库与必背记忆专项库按 16 章考纲 100 分精编，与卷一～五主观题零重复：覆盖教材征订 DFD、实验室预约 DFD+E-R、交替加减求和流程图与 N-S 图、看结构图求深度宽度扇出入、敏捷宣言、七种内聚、4+1 视图、等价类与健壮七点、OO 四层测试、维护五因素与功能点 FP 估算。',
    durationMinutes: 120,
    totalScore: 100,
    courseCode: 'SE-2026',
    badge: '新库 100 分精编 · 卷六',
    isCuratedSet: true,
    chapterWeights: SE_2026_CHAPTER_WEIGHTS,
    sections: [
      { type: 'true_false', count: 9, scoreEach: 1, totalScore: 9, label: '一、判断题' },
      { type: 'single_choice', count: 8, scoreEach: 1, totalScore: 8, label: '二、单选题' },
      { type: 'fill_blank', count: 10, scoreEach: 1, totalScore: 10, label: '三、填空题' },
      { type: 'term_definition', count: 3, scoreEach: 3, totalScore: 9, label: '四、名词解释' },
      { type: 'short_answer', count: 8, scoreEach: 5.2, totalScore: 42, label: '五、简答题' },
      { type: 'comprehensive', count: 4, scoreEach: 5.5, totalScore: 22, label: '六、综合应用与作图题' },
    ],
    fixedItems: WEIGHTED_SET6_ITEMS,
  },
  {
    id: 'se_final_a',
    name: '软件工程期末标准综合卷（A 卷结构）',
    description: '按标准期末 A 卷题型与分值结构组卷：判断 10 + 单选 10 + 名词解释 5 + 简答 5 + 综合应用 5。',
    durationMinutes: 120,
    totalScore: 100,
    courseCode: 'SE-2026',
    sections: [
      { type: 'true_false', count: 10, scoreEach: 1, label: '一、判断题' },
      { type: 'single_choice', count: 10, scoreEach: 1, label: '二、单选题' },
      { type: 'term_definition', count: 5, scoreEach: 3, label: '三、名词解释' },
      { type: 'short_answer', count: 5, scoreEach: 6, label: '四、简答题' },
      { type: 'comprehensive', count: 5, scoreEach: 7, label: '五、综合应用题' },
    ],
  },
  {
    id: 'se_quiz_fast',
    name: '课堂客观速测卷（45 分钟）',
    description: '聚焦核心概念与易混点速刷：单选 40 题 + 填空 10 题 + 判断 20 题，快速检验基础覆盖。',
    durationMinutes: 45,
    totalScore: 100,
    courseCode: 'SE-2026',
    sections: [
      { type: 'single_choice', count: 40, scoreEach: 1.5, label: '一、单选题' },
      { type: 'fill_blank', count: 10, scoreEach: 2, label: '二、填空题' },
      { type: 'true_false', count: 20, scoreEach: 1, label: '三、判断题' },
    ],
  },
  {
    id: 'general_balanced',
    name: '通用综合模拟卷（100 分）',
    description: '适用于任意课程的通用期中/期末模拟蓝图，按题库可用题量自动均衡组卷。',
    durationMinutes: 90,
    totalScore: 100,
    sections: [
      { type: 'single_choice', count: 20, scoreEach: 1.5 },
      { type: 'true_false', count: 10, scoreEach: 1 },
      { type: 'fill_blank', count: 5, scoreEach: 2 },
      { type: 'short_answer', count: 4, scoreEach: 5 },
      { type: 'comprehensive', count: 3, scoreEach: 10 },
    ],
  },
];

export const BUILTIN_BLUEPRINTS: ExamBlueprint[] = INTERNAL_BLUEPRINTS.map(
  ({ fixedItems: _fixed, chapterSlots: _slots, ...pub }) => pub,
);

export function getPublicBlueprints(): ExamBlueprint[] {
  return BUILTIN_BLUEPRINTS;
}

export interface CandidateHistory {
  practicedIds: Set<string>;
  wrongWeightByQuestionId: Map<string, number>; // wrongCount for active wrong entries
}

export interface GeneratedPaperItem {
  question: Question;
  maxScore: number;
}

export interface GeneratedPaperResult {
  items: GeneratedPaperItem[];
  preview: PaperPreviewResult;
  durationMinutes: number;
  title: string;
}

function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function chapterSortKey(chapter: string): number {
  const m = chapter.match(/第\s*(\d+)\s*章/);
  return m ? Number(m[1]) : 999;
}

function buildChapterBreakdown(
  entries: Array<{ chapter: string; score: number }>,
  targetScores?: Map<string, number>,
): PaperPreviewResult['chapterBreakdown'] {
  const map = new Map<string, { count: number; score: number; targetScore?: number }>();
  if (targetScores) {
    for (const [chapter, targetScore] of targetScores.entries()) {
      map.set(chapter, { count: 0, score: 0, targetScore });
    }
  }
  for (const e of entries) {
    const cur = map.get(e.chapter) || {
      count: 0,
      score: 0,
      targetScore: targetScores?.get(e.chapter),
    };
    cur.count += 1;
    cur.score = Number((cur.score + e.score).toFixed(1));
    map.set(e.chapter, cur);
  }
  return Array.from(map.entries())
    .sort((a, b) => chapterSortKey(a[0]) - chapterSortKey(b[0]) || a[0].localeCompare(b[0], 'zh-CN'))
    .map(([chapter, stat]) => ({
      chapter,
      count: stat.count,
      score: stat.score,
      ...(stat.targetScore !== undefined ? { targetScore: stat.targetScore } : {}),
    }));
}

const OBJECTIVE_TYPE_SET = new Set<QuestionType>(OBJECTIVE_TYPES);
const SUBJECTIVE_TYPE_SET = new Set<QuestionType>(SUBJECTIVE_TYPES);

const OBJECTIVE_ROUND_ROBIN_ORDER: QuestionType[] = [
  'single_choice',
  'true_false',
  'fill_blank',
  'multiple_choice',
];

function naturalWeight(type: QuestionType): number {
  switch (type) {
    case 'term_definition':
      return 3;
    case 'short_answer':
      return 6;
    case 'comprehensive':
      return 7.5;
    case 'multiple_choice':
      return 2;
    default:
      return 1;
  }
}

function distributeIntegerScores(questions: Question[], totalPoints: number): number[] {
  const n = questions.length;
  if (n === 0 || totalPoints <= 0) return [];
  if (totalPoints <= n) {
    return questions.map((_, idx) => (idx < totalPoints ? 1 : 0));
  }

  const weights = questions.map((q) => naturalWeight(q.type));
  const totalW = weights.reduce((s, w) => s + w, 0);
  const exact = weights.map((w) => (totalPoints * w) / totalW);
  const scores = exact.map((e) => Math.max(1, Math.floor(e)));

  let current = scores.reduce((s, v) => s + v, 0);
  if (current < totalPoints) {
    const order = scores
      .map((_, idx) => idx)
      .sort((a, b) => (exact[b] - scores[b]) - (exact[a] - scores[a]));
    let cursor = 0;
    while (current < totalPoints) {
      scores[order[cursor % n]] += 1;
      current += 1;
      cursor += 1;
    }
  } else if (current > totalPoints) {
    const order = scores
      .map((_, idx) => idx)
      .sort((a, b) => scores[b] - scores[a]);
    let cursor = 0;
    while (current > totalPoints) {
      const idx = order[cursor % n];
      if (scores[idx] > 1) {
        scores[idx] -= 1;
        current -= 1;
      }
      cursor += 1;
      if (cursor > n * 10) break;
    }
  }
  return scores;
}

function pickBalancedObjective(
  objPool: Question[],
  count: number,
  strategy: PaperGenerationRequest['strategy'],
  history: CandidateHistory,
  difficultyWeights: PaperGenerationRequest['difficultyWeights'],
  rng: () => number,
): Question[] {
  const safeCount = Math.max(0, Math.min(count, objPool.length));
  if (safeCount === 0) return [];

  const queues = new Map<QuestionType, Question[]>();
  for (const t of OBJECTIVE_ROUND_ROBIN_ORDER) {
    const bucket = objPool.filter((q) => q.type === t);
    if (bucket.length > 0) {
      queues.set(t, selectWithStrategy(bucket, bucket.length, strategy, history, difficultyWeights, rng));
    }
  }

  const picked: Question[] = [];
  while (picked.length < safeCount) {
    let progressed = false;
    for (const t of OBJECTIVE_ROUND_ROBIN_ORDER) {
      if (picked.length >= safeCount) break;
      const q = queues.get(t)?.shift();
      if (q) {
        picked.push(q);
        progressed = true;
      }
    }
    if (!progressed) break;
  }
  return picked;
}

function pickSubjectiveForBudget(
  subjPool: Question[],
  count: number,
  budget: number,
  strategy: PaperGenerationRequest['strategy'],
  history: CandidateHistory,
  difficultyWeights: PaperGenerationRequest['difficultyWeights'],
  rng: () => number,
): Question[] {
  const safeCount = Math.max(0, Math.min(count, subjPool.length));
  if (safeCount === 0) return [];

  const queues = new Map<QuestionType, Question[]>();
  for (const t of SUBJECTIVE_TYPES) {
    const bucket = subjPool.filter((q) => q.type === t);
    if (bucket.length > 0) {
      queues.set(t, selectWithStrategy(bucket, bucket.length, strategy, history, difficultyWeights, rng));
    }
  }

  const preferredOrder: QuestionType[] =
    safeCount === 1
      ? budget >= 8
        ? ['comprehensive', 'short_answer', 'term_definition']
        : budget <= 4
          ? ['term_definition', 'short_answer', 'comprehensive']
          : ['short_answer', 'comprehensive', 'term_definition']
      : ['short_answer', 'comprehensive', 'comprehensive', 'term_definition'];

  const picked: Question[] = [];
  for (const t of preferredOrder) {
    if (picked.length >= safeCount) break;
    const q = queues.get(t)?.shift();
    if (q) picked.push(q);
  }
  // Fill any remainder round-robin across remaining subjective buckets
  const fallbackOrder: QuestionType[] = ['comprehensive', 'short_answer', 'term_definition'];
  while (picked.length < safeCount) {
    let progressed = false;
    for (const t of fallbackOrder) {
      if (picked.length >= safeCount) break;
      const q = queues.get(t)?.shift();
      if (q) {
        picked.push(q);
        progressed = true;
      }
    }
    if (!progressed) break;
  }
  return picked;
}

function allocateChapterByScore(
  chapter: string,
  targetScore: number,
  chPool: Question[],
  style: ChapterScoreStyle,
  strategy: PaperGenerationRequest['strategy'],
  history: CandidateHistory,
  difficultyWeights: PaperGenerationRequest['difficultyWeights'],
  rng: () => number,
): { items: GeneratedPaperItem[]; warning?: string } {
  if (chPool.length === 0) {
    return {
      items: [],
      warning: `${chapter}在当前筛选范围内无可用题目（目标 ${targetScore} 分）。`,
    };
  }

  const objPool = chPool.filter((q) => OBJECTIVE_TYPE_SET.has(q.type));
  const subjPool = chPool.filter((q) => SUBJECTIVE_TYPE_SET.has(q.type));

  const useSubjective =
    subjPool.length > 0 &&
    style !== 'objective_only' &&
    (style === 'subjective_first' ? targetScore >= 3 : targetScore >= 5);

  if (!useSubjective) {
    const chosenObj = pickBalancedObjective(
      objPool,
      Math.min(objPool.length, targetScore),
      strategy,
      history,
      difficultyWeights,
      rng,
    );
    const items: GeneratedPaperItem[] = chosenObj.map((q) => ({ question: q, maxScore: 1 }));
    let allocated = items.length;

    // If objective count < targetScore, try filling gap cleanly
    if (allocated < targetScore && style !== 'objective_only' && subjPool.length > 0) {
      const rem = targetScore - allocated;
      if (rem >= 2) {
        const sub = pickSubjectiveForBudget(subjPool, 1, rem, strategy, history, difficultyWeights, rng);
        if (sub.length > 0) {
          items.push({ question: sub[0], maxScore: rem });
          allocated += rem;
        }
      }
    }

    // Scale objective item scores up to a sensible cap (2 pts for TF/SC/FB, 3 pts for MC) if still short
    if (allocated < targetScore && items.length > 0) {
      let guard = 0;
      while (allocated < targetScore && guard < 200) {
        let bumped = false;
        for (const it of items) {
          if (allocated >= targetScore) break;
          const cap = it.question.type === 'multiple_choice' ? 3 : 2;
          if (it.maxScore < cap) {
            it.maxScore += 1;
            allocated += 1;
            bumped = true;
          }
        }
        if (!bumped) break;
        guard += 1;
      }
    }

    const warning =
      allocated < targetScore
        ? `${chapter}库存不足：目标 ${targetScore} 分，当前可用 ${items.length} 题最多配得 ${allocated} 分。`
        : undefined;
    return { items, warning };
  }

  // Combined objective + subjective allocation
  let desiredObj = 0;
  if (style === 'subjective_first') {
    desiredObj = targetScore >= 6 ? Math.min(objPool.length, Math.floor(targetScore * 0.15)) : 0;
  } else {
    if (targetScore <= 8) desiredObj = Math.min(objPool.length, 2);
    else if (targetScore <= 18) desiredObj = Math.min(objPool.length, 3);
    else desiredObj = Math.min(objPool.length, Math.round(targetScore * 0.2));
  }
  // Keep at least 3 points for subjective question(s)
  if (targetScore - desiredObj < 3) {
    desiredObj = Math.max(0, targetScore - 3);
  }

  let subjBudget = targetScore - desiredObj;
  let desiredSubj = 1;
  if (subjBudget <= 10) desiredSubj = 1;
  else if (subjBudget <= 16) desiredSubj = Math.min(subjPool.length, 2);
  else desiredSubj = Math.min(subjPool.length, Math.max(1, Math.round(subjBudget / 6.8)));

  const chosenSubj = pickSubjectiveForBudget(
    subjPool,
    desiredSubj,
    subjBudget,
    strategy,
    history,
    difficultyWeights,
    rng,
  );

  // If subjective questions are scarce relative to budget, shift excess back to objective questions
  const softSubjCap = chosenSubj.length * 14;
  if (subjBudget > softSubjCap && objPool.length > desiredObj) {
    const extraObj = Math.min(objPool.length - desiredObj, subjBudget - softSubjCap);
    desiredObj += extraObj;
    subjBudget -= extraObj;
  }

  const chosenObj = pickBalancedObjective(
    objPool,
    desiredObj,
    strategy,
    history,
    difficultyWeights,
    rng,
  );

  const items: GeneratedPaperItem[] = chosenObj.map((q) => ({ question: q, maxScore: 1 }));
  let allocated = items.length;
  const remainingForSubj = targetScore - allocated;

  const hardSubjCap = chosenSubj.length * 20;
  const effectiveSubjPoints = Math.min(remainingForSubj, hardSubjCap);
  const subjScores = distributeIntegerScores(chosenSubj, effectiveSubjPoints);
  chosenSubj.forEach((q, idx) => {
    items.push({ question: q, maxScore: subjScores[idx] });
    allocated += subjScores[idx];
  });

  // If still short (very large targetScore on small chapter), bump objective up to 2/3 pts
  if (allocated < targetScore && chosenObj.length > 0) {
    let guard = 0;
    while (allocated < targetScore && guard < 200) {
      let bumped = false;
      for (const it of items) {
        if (allocated >= targetScore) break;
        if (!OBJECTIVE_TYPE_SET.has(it.question.type)) continue;
        const cap = it.question.type === 'multiple_choice' ? 3 : 2;
        if (it.maxScore < cap) {
          it.maxScore += 1;
          allocated += 1;
          bumped = true;
        }
      }
      if (!bumped) break;
      guard += 1;
    }
  }

  const warning =
    allocated < targetScore
      ? `${chapter}库存不足：目标 ${targetScore} 分，当前可用 ${items.length} 题最多配得 ${allocated} 分。`
      : undefined;
  return { items, warning };
}

function summarizeItemsByType(
  items: GeneratedPaperItem[],
  pool: Question[],
): PaperPreviewResult['sections'] {
  const availByType = new Map<QuestionType, number>();
  for (const q of pool) {
    availByType.set(q.type, (availByType.get(q.type) || 0) + 1);
  }
  const actualByType = new Map<QuestionType, { count: number; totalScore: number }>();
  for (const it of items) {
    const cur = actualByType.get(it.question.type) || { count: 0, totalScore: 0 };
    cur.count += 1;
    cur.totalScore = Number((cur.totalScore + it.maxScore).toFixed(1));
    actualByType.set(it.question.type, cur);
  }
  const summaries: PaperPreviewResult['sections'] = [];
  for (const t of TYPE_ORDER) {
    const stat = actualByType.get(t);
    if (!stat || stat.count === 0) continue;
    summaries.push({
      type: t,
      requested: stat.count,
      available: availByType.get(t) || stat.count,
      actual: stat.count,
      scoreEach: Number((stat.totalScore / stat.count).toFixed(1)),
      totalScore: stat.totalScore,
    });
  }
  return summaries;
}

/**
 * Largest Remainder Method (Hamilton method) for difficulty quota allocation.
 * Guarantees quotas.easy + quotas.medium + quotas.hard === count exactly.
 */
function allocateDifficultyQuotas(
  count: number,
  difficultyWeights?: { easy: number; medium: number; hard: number },
): Record<Difficulty, number> {
  const raw = difficultyWeights || { easy: 40, medium: 40, hard: 20 };
  const weights: Record<Difficulty, number> = {
    easy: Number.isFinite(raw.easy) && raw.easy > 0 ? raw.easy : 0,
    medium: Number.isFinite(raw.medium) && raw.medium > 0 ? raw.medium : 0,
    hard: Number.isFinite(raw.hard) && raw.hard > 0 ? raw.hard : 0,
  };
  let totalW = weights.easy + weights.medium + weights.hard;
  if (totalW <= 0) {
    weights.easy = 40;
    weights.medium = 40;
    weights.hard = 20;
    totalW = 100;
  }

  const order: Difficulty[] = ['medium', 'easy', 'hard'];
  const exact: Record<Difficulty, number> = {
    easy: (count * weights.easy) / totalW,
    medium: (count * weights.medium) / totalW,
    hard: (count * weights.hard) / totalW,
  };
  const quotas: Record<Difficulty, number> = {
    easy: Math.floor(exact.easy),
    medium: Math.floor(exact.medium),
    hard: Math.floor(exact.hard),
  };

  let remaining = count - (quotas.easy + quotas.medium + quotas.hard);
  const byRemainder = [...order].sort((a, b) => {
    const diff = (exact[b] - quotas[b]) - (exact[a] - quotas[a]);
    if (Math.abs(diff) > 1e-9) return diff;
    return order.indexOf(a) - order.indexOf(b);
  });

  for (let i = 0; i < remaining; i++) {
    const bucket = byRemainder[i % byRemainder.length];
    quotas[bucket] += 1;
  }

  return quotas;
}

function selectWithStrategy(
  pool: Question[],
  count: number,
  strategy: PaperGenerationRequest['strategy'],
  history: CandidateHistory,
  difficultyWeights?: { easy: number; medium: number; hard: number },
  rng: () => number = Math.random,
): Question[] {
  const safeCount = Math.max(0, Math.floor(count));
  if (safeCount === 0) return [];
  if (pool.length <= safeCount) {
    return shuffle(pool, rng);
  }

  if (strategy === 'unpracticed_first') {
    const unpracticed = shuffle(
      pool.filter((q) => !history.practicedIds.has(q.id)),
      rng,
    );
    const practiced = shuffle(
      pool.filter((q) => history.practicedIds.has(q.id)),
      rng,
    );
    return [...unpracticed, ...practiced].slice(0, safeCount);
  }

  if (strategy === 'wrong_first') {
    const withWrong = pool
      .filter((q) => (history.wrongWeightByQuestionId.get(q.id) || 0) > 0)
      .sort(
        (a, b) =>
          (history.wrongWeightByQuestionId.get(b.id) || 0) -
          (history.wrongWeightByQuestionId.get(a.id) || 0),
      );
    const others = shuffle(
      pool.filter((q) => !(history.wrongWeightByQuestionId.get(q.id) || 0)),
      rng,
    );
    return [...withWrong, ...others].slice(0, safeCount);
  }

  if (strategy === 'difficulty_balanced') {
    const quotas = allocateDifficultyQuotas(safeCount, difficultyWeights);

    const byDiff: Record<Difficulty, Question[]> = {
      easy: shuffle(pool.filter((q) => q.difficulty === 'easy'), rng),
      medium: shuffle(pool.filter((q) => q.difficulty === 'medium'), rng),
      hard: shuffle(pool.filter((q) => q.difficulty === 'hard'), rng),
    };

    const picked: Question[] = [];
    const pickedIds = new Set<string>();
    for (const diff of ['easy', 'medium', 'hard'] as Difficulty[]) {
      const limit = Math.min(quotas[diff], safeCount - picked.length);
      const take = byDiff[diff].slice(0, Math.max(0, limit));
      for (const q of take) {
        picked.push(q);
        pickedIds.add(q.id);
      }
    }

    // Fill remainder if any difficulty bucket had fewer questions than quota
    if (picked.length < safeCount) {
      const rest = shuffle(
        pool.filter((q) => !pickedIds.has(q.id)),
        rng,
      );
      picked.push(...rest.slice(0, safeCount - picked.length));
    }
    return picked.slice(0, safeCount);
  }

  return shuffle(pool, rng).slice(0, safeCount);
}

function clampDuration(val: number | undefined, fallback: number): number {
  const n = Number(val ?? fallback);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.max(1, Math.min(360, Math.round(n)));
}

export function resolveSections(req: PaperGenerationRequest): {
  explicitSectionsMode: boolean;
  sections: ExamBlueprintSection[];
  durationMinutes: number;
  defaultTitle: string;
} {
  // Explicit sections passed (including empty array from deselecting all types or setting all counts to 0)
  if (req.sections !== undefined) {
    const filtered = req.sections
      .map((s) => ({
        ...s,
        count: Math.max(0, Math.min(200, Math.floor(Number(s.count) || 0))),
        scoreEach: Math.max(0.5, Math.min(100, Number(s.scoreEach) || 1)),
      }))
      .filter((s) => s.count > 0);

    return {
      explicitSectionsMode: true,
      sections: filtered,
      durationMinutes: clampDuration(req.durationMinutes, 60),
      defaultTitle:
        req.title ||
        (req.mode === 'mock_exam'
          ? '自定义模拟考试'
          : req.mode === 'type_practice'
            ? '题型专项练习'
            : '章节专项练习'),
    };
  }

  if (req.blueprintId) {
    const bp = INTERNAL_BLUEPRINTS.find((b) => b.id === req.blueprintId);
    if (bp) {
      return {
        explicitSectionsMode: true,
        sections: bp.sections,
        durationMinutes: clampDuration(req.durationMinutes, bp.durationMinutes),
        defaultTitle: req.title || bp.name,
      };
    }
  }

  return {
    explicitSectionsMode: req.mode === 'type_practice',
    sections: [],
    durationMinutes: clampDuration(req.durationMinutes, 45),
    defaultTitle:
      req.title ||
      (req.mode === 'wrong_book'
        ? '错题巩固强化卷'
        : req.mode === 'chapter_practice'
          ? '章节综合练习'
          : '综合练习卷'),
  };
}

export function generatePaper(
  allCourseQuestions: Question[],
  req: PaperGenerationRequest,
  history: CandidateHistory,
  rng: () => number = Math.random,
): GeneratedPaperResult {
  const matchedBlueprint =
    req.sections === undefined && req.blueprintId
      ? INTERNAL_BLUEPRINTS.find((b) => b.id === req.blueprintId)
      : undefined;

  // Mode A: Curated fixed mock exam set (exact 16-chapter weighted mock paper)
  if (matchedBlueprint?.fixedItems?.length) {
    const byExternalNo = new Map<string, Question>();
    for (const q of allCourseQuestions) {
      if (q.externalNo && !byExternalNo.has(q.externalNo)) {
        byExternalNo.set(q.externalNo, q);
      }
    }

    const warnings: string[] = [];
    const resolved: Array<{ item: GeneratedPaperItem; chapter: string; seq: number }> = [];
    const missingNos: string[] = [];

    matchedBlueprint.fixedItems.forEach((spec, idx) => {
      const q = byExternalNo.get(spec.externalNo);
      if (!q) {
        missingNos.push(spec.externalNo);
        return;
      }
      resolved.push({
        item: { question: q, maxScore: spec.score },
        chapter: spec.chapter,
        seq: idx,
      });
    });

    if (missingNos.length > 0) {
      warnings.push(`当前课程缺少精编卷所需题号（${missingNos.slice(0, 6).join('、')}${missingNos.length > 6 ? ' 等' : ''}），已按已匹配题目生成。`);
    }

    // Order cleanly in standard exam order (判断 -> 单选 -> 多选 -> 填空 -> 名词解释 -> 简答 -> 综合应用)
    resolved.sort((a, b) => {
      const td = TYPE_ORDER.indexOf(a.item.question.type) - TYPE_ORDER.indexOf(b.item.question.type);
      if (td !== 0) return td;
      return a.seq - b.seq;
    });

    const items = resolved.map((r) => r.item);
    const totalScore = Number(items.reduce((sum, it) => sum + it.maxScore, 0).toFixed(1));

    return {
      items,
      durationMinutes: clampDuration(req.durationMinutes, matchedBlueprint.durationMinutes),
      title: req.title || matchedBlueprint.name,
      preview: {
        totalRequested: matchedBlueprint.fixedItems.length,
        totalAvailable: allCourseQuestions.length,
        totalScore,
        warnings,
        sections: summarizeItemsByType(items, allCourseQuestions),
        chapterBreakdown: buildChapterBreakdown(
          resolved.map((r) => ({ chapter: r.chapter, score: r.item.maxScore })),
        ),
      },
    };
  }

  // Filter base pool by bankIds, chapters, onlyUnpracticed, or explicit questionIds
  let pool = allCourseQuestions;

  if (req.questionIds && req.questionIds.length > 0) {
    const allowed = new Set(req.questionIds);
    pool = pool.filter((q) => allowed.has(q.id));
  }
  if (req.bankIds && req.bankIds.length > 0) {
    const banks = new Set(req.bankIds);
    pool = pool.filter((q) => banks.has(q.bankId));
  }
  if (req.chapters && req.chapters.length > 0) {
    const chaps = new Set(req.chapters);
    pool = pool.filter((q) => chaps.has(q.chapter));
  }
  if (req.onlyUnpracticed) {
    pool = pool.filter((q) => !history.practicedIds.has(q.id));
  }

  const strategy = req.strategy || 'unpracticed_first';

  // Mode B0: Custom chapter-score-weighted generation (user specifies exact target score per chapter)
  if (req.chapterScoreTargets !== undefined) {
    const targetMap = new Map<string, number>();
    for (const t of req.chapterScoreTargets) {
      const ch = String(t.chapter || '').trim();
      const sc = Math.max(0, Math.min(200, Math.round(Number(t.targetScore) || 0)));
      if (ch && sc > 0) {
        targetMap.set(ch, (targetMap.get(ch) || 0) + sc);
      }
    }

    const warnings: string[] = [];
    if (targetMap.size === 0) {
      warnings.push('请至少为一个章节设置大于 0 的目标分值。');
      return {
        items: [],
        durationMinutes: clampDuration(req.durationMinutes, 120),
        title: req.title || '按章节分值自定义模拟卷',
        preview: {
          totalRequested: 0,
          totalAvailable: pool.length,
          totalScore: 0,
          warnings,
          sections: [],
          chapterBreakdown: [],
        },
      };
    }

    const style: ChapterScoreStyle = req.chapterScoreStyle || 'auto';
    const usedIds = new Set<string>();
    const pickedEntries: Array<{ item: GeneratedPaperItem; chapter: string; seq: number }> = [];
    const sortedTargets = Array.from(targetMap.entries()).sort(
      (a, b) => chapterSortKey(a[0]) - chapterSortKey(b[0]) || a[0].localeCompare(b[0], 'zh-CN'),
    );

    sortedTargets.forEach(([chapter, targetScore], chIdx) => {
      const chPool = pool.filter((q) => q.chapter === chapter && !usedIds.has(q.id));
      const res = allocateChapterByScore(
        chapter,
        targetScore,
        chPool,
        style,
        strategy,
        history,
        req.difficultyWeights,
        rng,
      );
      if (res.warning) warnings.push(res.warning);
      res.items.forEach((it, idx) => {
        usedIds.add(it.question.id);
        pickedEntries.push({
          item: it,
          chapter,
          seq: chIdx * 100 + idx,
        });
      });
    });

    pickedEntries.sort((a, b) => {
      const td = TYPE_ORDER.indexOf(a.item.question.type) - TYPE_ORDER.indexOf(b.item.question.type);
      if (td !== 0) return td;
      return a.seq - b.seq;
    });

    const items = pickedEntries.map((r) => r.item);
    const totalScore = Number(items.reduce((sum, it) => sum + it.maxScore, 0).toFixed(1));

    return {
      items,
      durationMinutes: clampDuration(req.durationMinutes, 120),
      title: req.title || `按章节分值组卷（${totalScore} 分）`,
      preview: {
        totalRequested: items.length,
        totalAvailable: pool.length,
        totalScore,
        warnings,
        sections: summarizeItemsByType(items, pool),
        chapterBreakdown: buildChapterBreakdown(
          pickedEntries.map((r) => ({ chapter: r.chapter, score: r.item.maxScore })),
          targetMap,
        ),
      },
    };
  }

  // Mode B: Dynamic chapter-weighted blueprint (exact 16-chapter score distribution with fresh draws)
  if (matchedBlueprint?.chapterSlots?.length) {
    const warnings: string[] = [];
    const usedIds = new Set<string>();
    const pickedEntries: Array<{ item: GeneratedPaperItem; chapter: string; seq: number }> = [];
    let totalRequested = 0;

    matchedBlueprint.chapterSlots.forEach((slot, slotIdx) => {
      totalRequested += slot.count;
      const primaryPool = pool.filter(
        (q) => q.chapter === slot.chapter && q.type === slot.type && !usedIds.has(q.id),
      );
      let chosen = selectWithStrategy(
        primaryPool,
        slot.count,
        strategy,
        history,
        req.difficultyWeights,
        rng,
      );
      if (chosen.length < slot.count && slot.fallbackTypes?.length) {
        const chosenSet = new Set(chosen.map((q) => q.id));
        const fallbackPool = pool.filter(
          (q) =>
            q.chapter === slot.chapter &&
            slot.fallbackTypes!.includes(q.type) &&
            !usedIds.has(q.id) &&
            !chosenSet.has(q.id),
        );
        const extra = selectWithStrategy(
          fallbackPool,
          slot.count - chosen.length,
          strategy,
          history,
          req.difficultyWeights,
          rng,
        );
        chosen = [...chosen, ...extra];
      }
      if (chosen.length < slot.count) {
        warnings.push(
          `${slot.chapter}（${QUESTION_TYPE_LABELS[slot.type]}）库存不足：需 ${slot.count} 题，实际找到 ${chosen.length} 题。`,
        );
      }
      for (const q of chosen) {
        usedIds.add(q.id);
        pickedEntries.push({
          item: { question: q, maxScore: slot.scoreEach },
          chapter: slot.chapter,
          seq: slotIdx * 100 + pickedEntries.length,
        });
      }
    });

    pickedEntries.sort((a, b) => {
      const td = TYPE_ORDER.indexOf(a.item.question.type) - TYPE_ORDER.indexOf(b.item.question.type);
      if (td !== 0) return td;
      return a.seq - b.seq;
    });

    const items = pickedEntries.map((r) => r.item);
    const totalScore = Number(items.reduce((sum, it) => sum + it.maxScore, 0).toFixed(1));

    return {
      items,
      durationMinutes: clampDuration(req.durationMinutes, matchedBlueprint.durationMinutes),
      title: req.title || matchedBlueprint.name,
      preview: {
        totalRequested,
        totalAvailable: pool.length,
        totalScore,
        warnings,
        sections: summarizeItemsByType(items, pool),
        chapterBreakdown: buildChapterBreakdown(
          pickedEntries.map((r) => ({ chapter: r.chapter, score: r.item.maxScore })),
        ),
      },
    };
  }

  // Mode C: Standard section-based or chapter/wrong-book generation
  const { explicitSectionsMode, sections, durationMinutes, defaultTitle } = resolveSections(req);
  const warnings: string[] = [];
  const items: GeneratedPaperItem[] = [];
  const sectionSummaries: PaperPreviewResult['sections'] = [];

  if (explicitSectionsMode) {
    if (sections.length === 0) {
      warnings.push('请至少选择一种题型并将题量设为大于 0。');
    } else {
      const usedIds = new Set<string>();
      for (const sec of sections) {
        const availablePool = pool.filter((q) => q.type === sec.type && !usedIds.has(q.id));
        const picked = selectWithStrategy(
          availablePool,
          sec.count,
          strategy,
          history,
          req.difficultyWeights,
          rng,
        );
        if (picked.length < sec.count) {
          warnings.push(
            `${QUESTION_TYPE_LABELS[sec.type]}库存不足：请求 ${sec.count} 题，实际仅找到 ${picked.length} 题，已按最大可用题量组卷。`,
          );
        }
        for (const q of picked) {
          usedIds.add(q.id);
          items.push({
            question: q,
            maxScore: sec.scoreEach > 0 ? sec.scoreEach : q.defaultScore || 1,
          });
        }
        sectionSummaries.push({
          type: sec.type,
          requested: sec.count,
          available: availablePool.length,
          actual: picked.length,
          scoreEach: sec.scoreEach,
          totalScore: Number((picked.length * sec.scoreEach).toFixed(1)),
        });
      }
    }
  } else {
    // Chapter practice or wrong book practice without explicit type sections
    const limit = req.limit && req.limit > 0 ? Math.min(1000, Math.floor(req.limit)) : Math.min(30, pool.length);
    const effectiveStrategy = req.mode === 'wrong_book' ? 'wrong_first' : strategy;
    const picked = selectWithStrategy(pool, limit, effectiveStrategy, history, req.difficultyWeights, rng);

    picked.sort((a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type));

    const countsByType = new Map<QuestionType, { avail: number; actual: number; score: number }>();
    for (const q of pool) {
      const cur = countsByType.get(q.type) || { avail: 0, actual: 0, score: q.defaultScore || 1 };
      cur.avail++;
      countsByType.set(q.type, cur);
    }
    for (const q of picked) {
      const score = q.defaultScore > 0 ? q.defaultScore : 1;
      items.push({ question: q, maxScore: score });
      const cur = countsByType.get(q.type);
      if (cur) cur.actual++;
    }
    for (const t of TYPE_ORDER) {
      const info = countsByType.get(t);
      if (info && info.actual > 0) {
        sectionSummaries.push({
          type: t,
          requested: info.actual,
          available: info.avail,
          actual: info.actual,
          scoreEach: info.score,
          totalScore: Number((info.actual * info.score).toFixed(1)),
        });
      }
    }
    if (pool.length < limit && req.limit) {
      warnings.push(`当前筛选范围内共有 ${pool.length} 题（少于请求的 ${limit} 题），已全部纳入试卷。`);
    }
  }

  const totalScore = Number(items.reduce((sum, it) => sum + it.maxScore, 0).toFixed(1));
  const totalRequested = explicitSectionsMode
    ? sections.reduce((sum, s) => sum + s.count, 0)
    : req.limit || items.length;

  return {
    items,
    durationMinutes,
    title: req.title || defaultTitle,
    preview: {
      totalRequested,
      totalAvailable: pool.length,
      totalScore,
      warnings,
      sections: sectionSummaries,
    },
  };
}
