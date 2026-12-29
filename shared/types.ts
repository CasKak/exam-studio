export type QuestionType =
  | 'single_choice'
  | 'multiple_choice'
  | 'true_false'
  | 'fill_blank'
  | 'term_definition'
  | 'short_answer'
  | 'comprehensive';

export type Difficulty = 'easy' | 'medium' | 'hard';

export type SessionMode =
  | 'mock_exam'
  | 'type_practice'
  | 'chapter_practice'
  | 'wrong_book';

export type FeedbackMode = 'after_submit' | 'instant';

export type SessionStatus = 'in_progress' | 'submitted';

export type WrongBookStatus = 'active' | 'mastered';

export interface QuestionOption {
  key: string; // 'A', 'B', 'C', 'D', ...
  text: string;
}

export interface ScoringPoint {
  label: string;        // 得分点描述
  keywords: string[];   // 关键词及同义词列表（命中任意核心词或组合）
  weight: number;       // 权重（相对比例或分值）
}

export interface Course {
  id: string;
  name: string;
  code: string;
  description: string;
  color: string;
  isBuiltin: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CourseSummary extends Course {
  questionCount: number;
  bankCount: number;
  practicedCount: number;
  accuracy: number;        // 0..100
  activeWrongCount: number;
  sessionCount: number;
}

export interface QuestionBank {
  id: string;
  courseId: string;
  name: string;
  description: string;
  sourceType: 'seed' | 'manual' | 'markdown' | 'json' | 'excel' | 'csv';
  questionCount?: number;
  createdAt: string;
}

export interface Question {
  id: string;
  courseId: string;
  bankId: string;
  bankName?: string;
  externalNo: string;
  chapter: string;
  type: QuestionType;
  subType?: string;            // 例如：系统分析题、系统设计题、系统测试题
  difficulty: Difficulty;
  defaultScore: number;
  stem: string;
  options: QuestionOption[];
  answer: string | string[];   // 单选/判断/主观为 string；多选/多空填空为 string[]（单空填空可 string 或 string[]）
  acceptedAliases: string[][]; // 按空位或整体列出的同义容错答案
  scoringPoints: ScoringPoint[];
  explanation: string;
  explanationImages: string[]; // 相对于 /assets/ 的路径或完整 /assets/... URL
  sourceRef: string;
  tags: string[];
  contentHash: string;
  createdAt: string;
  updatedAt: string;
  wrongBookStatus?: WrongBookStatus | null;
  wrongCount?: number;
}

export type QuestionSortBy = 'type_no' | 'chapter_no' | 'external_no' | 'created_desc';

export interface QuestionFacets {
  total: number;
  byType: Partial<Record<QuestionType, number>>;
  byDifficulty: Partial<Record<Difficulty, number>>;
  chapters: Array<{ chapter: string; count: number }>;
  tags: Array<{ tag: string; count: number }>;
  wrongCount: number;
  withImagesCount: number;
}

export interface PointDiagnosis {
  label: string;
  status: 'hit' | 'partial' | 'miss';
  matchedKeywords: string[];
  missedKeywords: string[];
  weight: number;
}

export interface GradingDetail {
  mode: 'objective' | 'subjective' | 'llm_regrade';
  autoScore: number;
  maxScore: number;
  ratio: number;             // 0..1
  isCorrect: boolean;
  pointCoverage?: number;    // 0..1
  similarityScore?: number;  // 0..1
  blankResults?: Array<{
    index: number;
    userValue: string;
    expected: string;
    accepted: string[];
    correct: boolean;
  }>;
  points?: PointDiagnosis[];
  feedback: string;
  llmFeedback?: string;
  llmScore?: number;
}

export interface ExamSession {
  id: string;
  courseId: string;
  title: string;
  mode: SessionMode;
  feedbackMode: FeedbackMode;
  blueprintId?: string;
  durationMinutes: number;
  elapsedSeconds: number;
  status: SessionStatus;
  totalScore: number;
  maxScore: number;
  objectiveScore: number;
  objectiveMaxScore: number;
  subjectiveScore: number;
  subjectiveMaxScore: number;
  questionCount: number;
  answeredCount: number;
  correctCount: number;
  startedAt: string;
  deadlineAt?: string | null;
  submittedAt: string | null;
  serverNow?: string;
}

export interface SaveProgressResult {
  ok: true;
  sessionId: string;
  itemId?: string;
  flagged?: boolean;
  answeredCount: number;
  elapsedSeconds: number;
  serverNow: string;
}

export interface ExamItem {
  id: string;
  sessionId: string;
  questionId: string;
  orderIndex: number;
  maxScore: number;
  userAnswer: string | string[] | null;
  flagged: boolean;
  isGraded: boolean;
  isCorrect: boolean | null;
  autoScore: number | null;
  finalScore: number | null;
  manualAdjusted: boolean;
  gradingDetail: GradingDetail | null;
  question?: Question;
}

export interface ExamSessionDetail extends ExamSession {
  items: ExamItem[];
  byTypeStats?: Array<{
    type: QuestionType;
    count: number;
    score: number;
    maxScore: number;
    accuracy: number;
  }>;
  byChapterStats?: Array<{
    chapter: string;
    count: number;
    score: number;
    maxScore: number;
    accuracy: number;
  }>;
}

export interface WrongBookEntry {
  id: string;
  courseId: string;
  questionId: string;
  wrongCount: number;
  consecutiveCorrect: number;
  status: WrongBookStatus;
  lastUserAnswer: string | string[] | null;
  lastScoreRatio: number;
  note: string;
  firstWrongAt: string;
  lastWrongAt: string;
  updatedAt: string;
  question: Question;
}

export interface ExamBlueprintSection {
  type: QuestionType;
  count: number;
  scoreEach: number;
  totalScore?: number;
  label?: string;
}

export interface ExamBlueprintChapterWeight {
  chapter: string;
  score: number;
}

export interface ExamBlueprint {
  id: string;
  name: string;
  description: string;
  durationMinutes: number;
  totalScore: number;
  courseCode?: string;
  badge?: string;
  isCuratedSet?: boolean;
  chapterWeights?: ExamBlueprintChapterWeight[];
  sections: ExamBlueprintSection[];
}

export interface ChapterScoreTarget {
  chapter: string;
  targetScore: number;
}

export type ChapterScoreStyle = 'auto' | 'objective_only' | 'subjective_first';

export interface PaperGenerationRequest {
  courseId: string;
  title?: string;
  mode: SessionMode;
  feedbackMode?: FeedbackMode;
  blueprintId?: string;
  bankIds?: string[];
  chapters?: string[];
  chapterScoreTargets?: ChapterScoreTarget[];
  chapterScoreStyle?: ChapterScoreStyle;
  durationMinutes?: number;
  sections?: ExamBlueprintSection[];
  strategy?: 'random' | 'unpracticed_first' | 'wrong_first' | 'difficulty_balanced';
  onlyUnpracticed?: boolean;
  difficultyWeights?: { easy: number; medium: number; hard: number };
  wrongBookIds?: string[];
  questionIds?: string[];
  limit?: number;
}

export interface PaperPreviewResult {
  totalRequested: number;
  totalAvailable: number;
  totalScore: number;
  warnings: string[];
  sections: Array<{
    type: QuestionType;
    requested: number;
    available: number;
    actual: number;
    scoreEach: number;
    totalScore?: number;
  }>;
  chapterBreakdown?: Array<{
    chapter: string;
    count: number;
    score: number;
    targetScore?: number;
  }>;
}

export interface ParsedQuestionDraft {
  tempId: string;
  externalNo?: string;
  chapter: string;
  type: QuestionType;
  subType?: string;
  difficulty: Difficulty;
  defaultScore: number;
  stem: string;
  options: QuestionOption[];
  answer: string | string[];
  acceptedAliases: string[][];
  scoringPoints: ScoringPoint[];
  explanation: string;
  explanationImages?: string[];
  sourceRef: string;
  tags: string[];
  isDuplicate?: boolean;
  duplicateQuestionId?: string;
  warnings: string[];
}

export interface ImportParseResult {
  format: 'markdown' | 'json' | 'excel' | 'csv';
  totalDetected: number;
  validCount: number;
  duplicateCount: number;
  warningCount: number;
  items: ParsedQuestionDraft[];
  globalWarnings: string[];
}

export interface ChapterStat {
  chapter: string;
  total: number;
  practiced: number;
  correct: number;
  wrongActive: number;
  accuracy: number;
  byType: Partial<Record<QuestionType, number>>;
}

export interface AppSettings {
  theme: 'light' | 'dark' | 'system';
  multipleChoicePartialCredit: boolean; // true: 少选按比例给分,错选0分; false: 全对满分
  subjectivePassRatio: number;          // 主观题低于该得分率自动记入错题本，默认 0.6
  wrongMasteryThreshold: number;        // 错题连续答对几次自动移入已掌握，默认 2
  llmRegradeEnabled: boolean;
  llmBaseUrl: string;
  llmApiKey: string;
  hasLlmApiKey?: boolean;
  clearLlmApiKey?: boolean;
  llmModel: string;
}

export type UpdateSource = 'gitee' | 'github';
export type UpdateSourcePreference = 'auto' | UpdateSource;
export type UpdateStrategyMode = 'auto' | 'hot_bundle' | 'full_installer';
export type RuntimeMode = 'desktop' | 'web';
export type BundleSource = 'builtin' | 'hot_bundle' | 'workspace';

export type HotUpdateIneligibleReason =
  | 'not_desktop_shell'
  | 'shell_upgrade_required'
  | 'missing_bundle'
  | 'missing_sha256'
  | 'missing_min_shell_version';

export interface UpdateAsset {
  name: string;
  downloadUrl: string;
}

export interface HotBundleMeta {
  fileName: string;
  downloadUrl: string;
  manifestUrl?: string;
  expectedSha256?: string;
  sizeBytes?: number;
  minShellVersion?: string;
}

export interface SourceReleaseInfo {
  source: UpdateSource;
  ok: boolean;
  latestVersion?: string;
  hasUpdate: boolean;
  releaseTitle?: string;
  releaseNotes?: string;
  publishedAt?: string;
  releaseUrl: string;
  repoUrl: string;
  directExeUrl?: string;
  canInAppDownload?: boolean;
  downloadMode?: 'single_exe' | 'split_parts';
  partCount?: number;
  installerFileName?: string;
  expectedSha256?: string;
  hotBundle?: HotBundleMeta;
  hotUpdateEligible?: boolean;
  hotUpdateIneligibleReason?: HotUpdateIneligibleReason;
  assets?: UpdateAsset[];
  error?: string;
}

export type UpdateDownloadStage =
  | 'idle'
  | 'downloading'
  | 'merging'
  | 'verifying'
  | 'extracting'
  | 'ready'
  | 'installing'
  | 'restarting'
  | 'error'
  | 'cancelled';

export interface UpdateDownloadStatus {
  stage: UpdateDownloadStage;
  updateType?: 'hot_bundle' | 'full_installer';
  source?: UpdateSource;
  version?: string;
  minShellVersion?: string;
  fileName?: string;
  installerPath?: string;
  bundleDir?: string;
  totalParts: number;
  currentPart: number;
  downloadedBytes: number;
  totalBytes: number | null;
  percent: number | null;
  speedBytesPerSec: number;
  expectedSha256?: string;
  actualSha256?: string;
  sha256Verified?: boolean;
  message?: string;
  error?: string;
  startedAt?: string;
  finishedAt?: string;
}

export interface UpdateCheckResult {
  ok: boolean;
  currentVersion: string;
  shellVersion?: string;
  runtimeMode?: RuntimeMode;
  bundleSource?: BundleSource;
  hotUpdateSupported?: boolean;
  latestVersion?: string;
  hasUpdate: boolean;
  recommendedStrategy?: 'hot_bundle' | 'full_installer';
  hotBundle?: HotBundleMeta;
  hotUpdateIneligibleReason?: HotUpdateIneligibleReason;
  source?: UpdateSource;
  versionsDiffer?: boolean;
  releaseTitle?: string;
  releaseNotes?: string;
  publishedAt?: string;
  releaseUrl: string;
  repoUrl: string;
  giteeRepoUrl: string;
  githubRepoUrl: string;
  sources: Partial<Record<UpdateSource, SourceReleaseInfo>>;
  checkedAt: string;
  error?: string;
}

export type UninstallUnsupportedReason =
  | 'not_windows'
  | 'not_desktop_shell'
  | 'dev_runtime'
  | 'uninstaller_not_found';

export interface UninstallCleanupTarget {
  id: 'install_dir' | 'shortcuts_registry' | 'cache_dirs' | 'user_data';
  label: string;
  description: string;
  paths: string[];
  optional: boolean;
}

export interface UninstallInfo {
  supported: boolean;
  reason?: UninstallUnsupportedReason;
  reasonMessage?: string;
  installDir?: string;
  uninstallerPath?: string;
  userDataDir?: string;
  dataDir: string;
  cacheDirs: string[];
  cleanupTargets: UninstallCleanupTarget[];
}

export interface UninstallTriggerResult {
  ok: boolean;
  willQuit?: boolean;
  deleteUserData?: boolean;
  uninstallerPath?: string;
  error?: string;
}

export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  single_choice: '单选题',
  multiple_choice: '多选题',
  true_false: '判断题',
  fill_blank: '填空题',
  term_definition: '名词解释',
  short_answer: '简答题',
  comprehensive: '综合应用题',
};

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  easy: '容易',
  medium: '一般',
  hard: '较难',
};

export const SUBJECTIVE_TYPES: QuestionType[] = [
  'term_definition',
  'short_answer',
  'comprehensive',
];

export const OBJECTIVE_TYPES: QuestionType[] = [
  'single_choice',
  'multiple_choice',
  'true_false',
  'fill_blank',
];

export const DEFAULT_APP_SETTINGS: AppSettings = {
  theme: 'light',
  multipleChoicePartialCredit: true,
  subjectivePassRatio: 0.6,
  wrongMasteryThreshold: 2,
  llmRegradeEnabled: false,
  llmBaseUrl: 'https://api.openai.com/v1',
  llmApiKey: '',
  llmModel: 'gpt-4o-mini',
};

// ============================================================
// Interactive Knowledge Mind Map Types
// ============================================================

export type MindMapMasteryStatus = 'unseen' | 'learning' | 'mastered';

export type MindMapColorKey =
  | 'root'
  | 'amber'
  | 'emerald'
  | 'sky'
  | 'violet'
  | 'rose'
  | 'teal'
  | 'slate';

export interface MindMapDiagram {
  id: string;
  title: string;
  caption?: string;
  svg: string;
}

export interface MindMapNode {
  id: string;
  title: string;
  subtitle?: string;
  colorKey?: MindMapColorKey;
  details?: string[];
  keyPoints?: string[];
  diagrams?: MindMapDiagram[];
  mappedChapters?: string[];
  searchKeywords?: string[];
  videoTimestamp?: number;
  children?: MindMapNode[];
}

export interface MindMapNodeState {
  nodeId: string;
  status: MindMapMasteryStatus;
  note: string;
  updatedAt: string;
}

export interface CourseMindMap {
  id: string;
  courseId: string;
  title: string;
  description: string;
  sourceLabel: string;
  videoUrl?: string;
  isBuiltin: boolean;
  root: MindMapNode;
  nodeStates: Record<string, MindMapNodeState>;
  createdAt: string;
  updatedAt: string;
}

export interface MindMapSeedPayload {
  version: string;
  id: string;
  courseId: string;
  title: string;
  description: string;
  sourceLabel: string;
  videoUrl?: string;
  root: MindMapNode;
}
