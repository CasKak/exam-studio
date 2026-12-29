import type {
  AppSettings,
  BundleSource,
  ChapterStat,
  Course,
  CourseMindMap,
  CourseSummary,
  Difficulty,
  ExamBlueprint,
  ExamSession,
  ExamSessionDetail,
  ImportParseResult,
  MindMapMasteryStatus,
  MindMapNode,
  MindMapNodeState,
  PaperGenerationRequest,
  PaperPreviewResult,
  ParsedQuestionDraft,
  Question,
  QuestionBank,
  QuestionFacets,
  QuestionSortBy,
  QuestionType,
  RuntimeMode,
  SaveProgressResult,
  UninstallInfo,
  UninstallTriggerResult,
  UpdateCheckResult,
  UpdateDownloadStatus,
  UpdateSourcePreference,
  UpdateStrategyMode,
  WrongBookEntry,
  WrongBookStatus,
} from '@shared/types';

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers || {}),
    },
  });
  const text = await res.text();
  let data: Record<string, unknown> = {};
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new Error(text.slice(0, 200));
    }
  }
  if (!res.ok) {
    throw new Error(String(data.error || `请求失败 (${res.status})`));
  }
  return data as T;
}

export const api = {
  // Courses & Banks
  listCourses: () => request<{ courses: CourseSummary[] }>('/api/courses'),
  createCourse: (body: { name: string; code?: string; description?: string; color?: string }) =>
    request<{ course: Course }>('/api/courses', { method: 'POST', body: JSON.stringify(body) }),
  updateCourse: (id: string, body: { name?: string; code?: string; description?: string; color?: string }) =>
    request<{ course: Course }>(`/api/courses/${id}`, { method: 'PATCH', body: JSON.stringify(body) }),
  deleteCourse: (id: string) =>
    request<{ ok: boolean }>(`/api/courses/${id}`, { method: 'DELETE' }),
  listBanks: (courseId: string) =>
    request<{ banks: QuestionBank[] }>(`/api/courses/${courseId}/banks`),
  createBank: (courseId: string, body: { name: string; description?: string }) =>
    request<{ bank: QuestionBank }>(`/api/courses/${courseId}/banks`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  deleteBank: (courseId: string, bankId: string) =>
    request<{ ok: boolean }>(`/api/courses/${courseId}/banks/${bankId}`, { method: 'DELETE' }),
  listChapters: (courseId: string) =>
    request<{ chapters: ChapterStat[] }>(`/api/courses/${courseId}/chapters`),

  // Mind Maps
  listMindMaps: (courseId: string) =>
    request<{ mindmaps: CourseMindMap[] }>(`/api/courses/${courseId}/mindmaps`),
  getMindMapAiPrompts: (courseId: string) =>
    request<{ markdownPrompt: string; jsonPrompt: string; chapters: string[] }>(
      `/api/courses/${courseId}/mindmaps/ai-prompt`,
    ),
  generateMindMapFromBank: (courseId: string, title?: string) =>
    request<{ mindmap: CourseMindMap }>(`/api/courses/${courseId}/mindmaps/generate-from-bank`, {
      method: 'POST',
      body: JSON.stringify({ title }),
    }),
  getMindMap: (courseId: string, mapId: string) =>
    request<{ mindmap: CourseMindMap }>(`/api/courses/${courseId}/mindmaps/${mapId}`),
  createMindMap: (
    courseId: string,
    body: {
      title: string;
      description?: string;
      sourceLabel?: string;
      videoUrl?: string;
      root?: MindMapNode;
      markdown?: string;
    },
  ) =>
    request<{ mindmap: CourseMindMap }>(`/api/courses/${courseId}/mindmaps`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  deleteMindMap: (courseId: string, mapId: string) =>
    request<{ ok: boolean }>(`/api/courses/${courseId}/mindmaps/${mapId}`, { method: 'DELETE' }),
  updateMindMapNodeState: (
    courseId: string,
    mapId: string,
    nodeId: string,
    body: { status?: MindMapMasteryStatus; note?: string },
  ) =>
    request<{ state: MindMapNodeState }>(
      `/api/courses/${courseId}/mindmaps/${mapId}/nodes/${encodeURIComponent(nodeId)}/state`,
      { method: 'PUT', body: JSON.stringify(body) },
    ),
  resetMindMapStates: (courseId: string, mapId: string) =>
    request<{ ok: boolean; clearedCount: number }>(
      `/api/courses/${courseId}/mindmaps/${mapId}/reset-states`,
      { method: 'POST' },
    ),

  // Questions
  listQuestions: (params: {
    courseId: string;
    bankId?: string;
    chapter?: string;
    type?: QuestionType;
    difficulty?: Difficulty;
    tag?: string;
    wrongOnly?: boolean;
    hasImages?: boolean;
    search?: string;
    sortBy?: QuestionSortBy;
    page?: number;
    pageSize?: number;
  }) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '' && v !== false) qs.set(k, String(v));
    });
    return request<{ items: Question[]; total: number; page: number; pageSize: number }>(
      `/api/questions?${qs.toString()}`,
    );
  },
  getQuestionFacets: (courseId: string, bankId?: string) => {
    const qs = new URLSearchParams({ courseId });
    if (bankId) qs.set('bankId', bankId);
    return request<{ facets: QuestionFacets }>(`/api/questions/facets?${qs.toString()}`);
  },
  createQuestion: (body: Partial<Question> & { courseId: string; stem: string; type: QuestionType }) =>
    request<{ question: Question }>('/api/questions', { method: 'POST', body: JSON.stringify(body) }),
  updateQuestion: (id: string, body: Partial<Question>) =>
    request<{ question: Question }>(`/api/questions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  deleteQuestion: (id: string) =>
    request<{ ok: boolean }>(`/api/questions/${id}`, { method: 'DELETE' }),

  // Import & Templates
  getImportPrompts: () =>
    request<{ markdownPrompt: string; jsonPrompt: string }>('/api/import/prompts'),
  parseImportText: (body: { courseId: string; text: string; format?: 'auto' | 'markdown' | 'json' }) =>
    request<ImportParseResult>('/api/import/parse-text', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  parseImportFile: (courseId: string, file: File) => {
    const fd = new FormData();
    fd.append('courseId', courseId);
    fd.append('file', file);
    return request<ImportParseResult>('/api/import/parse-file', {
      method: 'POST',
      body: fd,
    });
  },
  commitImport: (body: {
    courseId: string;
    bankId?: string;
    newBankName?: string;
    sourceType?: QuestionBank['sourceType'];
    items: ParsedQuestionDraft[];
    skipDuplicates?: boolean;
  }) =>
    request<{ bank: QuestionBank; insertedCount: number; skippedDuplicates: number }>(
      '/api/import/commit',
      { method: 'POST', body: JSON.stringify(body) },
    ),

  // Sessions
  listBlueprints: () => request<{ blueprints: ExamBlueprint[] }>('/api/sessions/blueprints'),
  previewPaper: (body: PaperGenerationRequest) =>
    request<{ preview: PaperPreviewResult }>('/api/sessions/preview', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  listSessions: (courseId: string, limit = 25) =>
    request<{ sessions: ExamSession[]; totalCount?: number }>(
      `/api/sessions?courseId=${encodeURIComponent(courseId)}&limit=${limit}`,
    ),
  createSession: (body: PaperGenerationRequest) =>
    request<{ session: ExamSessionDetail; warnings: string[] }>('/api/sessions', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  retakeSession: (id: string) =>
    request<{ session: ExamSessionDetail }>(`/api/sessions/${id}/retake`, {
      method: 'POST',
    }),
  getSession: (id: string) =>
    request<{ session: ExamSessionDetail }>(`/api/sessions/${id}`),
  saveSessionProgress: (
    id: string,
    body: {
      itemId?: string;
      userAnswer?: string | string[] | null;
      flagged?: boolean;
      elapsedSeconds?: number;
    },
  ) =>
    request<{ progress: SaveProgressResult }>(`/api/sessions/${id}/progress`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  gradeSessionItem: (sessionId: string, itemId: string, userAnswer?: string | string[] | null) =>
    request<{ session: ExamSessionDetail }>(`/api/sessions/${sessionId}/items/${itemId}/grade`, {
      method: 'POST',
      body: JSON.stringify({ userAnswer }),
    }),
  submitSession: (
    id: string,
    elapsedSeconds?: number,
    answers?: Record<string, string | string[] | null>,
  ) =>
    request<{ session: ExamSessionDetail }>(`/api/sessions/${id}/submit`, {
      method: 'POST',
      body: JSON.stringify({ elapsedSeconds, answers }),
    }),
  adjustItemScore: (sessionId: string, itemId: string, finalScore: number) =>
    request<{ session: ExamSessionDetail }>(`/api/sessions/${sessionId}/items/${itemId}/score`, {
      method: 'PATCH',
      body: JSON.stringify({ finalScore }),
    }),
  llmRegradeItem: (sessionId: string, itemId: string) =>
    request<{ session: ExamSessionDetail; llmResult: { score: number; feedback: string } }>(
      `/api/sessions/${sessionId}/items/${itemId}/llm-regrade`,
      { method: 'POST' },
    ),
  deleteSession: (id: string) =>
    request<{ ok: boolean }>(`/api/sessions/${id}`, { method: 'DELETE' }),

  // Wrong Book
  listWrongBook: (params: {
    courseId: string;
    status?: WrongBookStatus | 'all';
    type?: QuestionType;
    chapter?: string;
    sortBy?: 'wrong_count' | 'last_wrong_at';
  }) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== '') qs.set(k, String(v));
    });
    return request<{
      entries: WrongBookEntry[];
      historicalStatus: { available: boolean; total: number; alreadyImported: number };
    }>(`/api/wrong-book?${qs.toString()}`);
  },
  importHistoricalWrong: (courseId: string) =>
    request<{ importedCount: number }>('/api/wrong-book/import-historical', {
      method: 'POST',
      body: JSON.stringify({ courseId }),
    }),
  updateWrongBook: (id: string, patch: { note?: string; status?: WrongBookStatus }) =>
    request<{ ok: boolean }>(`/api/wrong-book/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  deleteWrongBook: (id: string) =>
    request<{ ok: boolean }>(`/api/wrong-book/${id}`, { method: 'DELETE' }),

  // Settings
  getSettings: () =>
    request<{
      settings: AppSettings;
      dataDir: string;
      dbPath: string;
      appVersion?: string;
      shellVersion?: string;
      minShellVersion?: string;
      runtimeMode?: RuntimeMode;
      bundleSource?: BundleSource;
      hotUpdateSupported?: boolean;
      fallbackNotice?: string;
      repoUrl?: string;
      giteeRepoUrl?: string;
      githubRepoUrl?: string;
    }>('/api/settings'),
  checkForUpdates: (source: UpdateSourcePreference = 'auto') =>
    request<UpdateCheckResult>(
      `/api/settings/check-update?source=${encodeURIComponent(source)}`,
    ),
  startUpdateDownload: (
    source: UpdateSourcePreference = 'auto',
    mode: UpdateStrategyMode = 'auto',
  ) =>
    request<{ status: UpdateDownloadStatus }>('/api/settings/download-update', {
      method: 'POST',
      body: JSON.stringify({ source, mode }),
    }),
  getUpdateDownloadStatus: () =>
    request<{ status: UpdateDownloadStatus }>('/api/settings/update-download-status'),
  cancelUpdateDownload: () =>
    request<{ status: UpdateDownloadStatus }>('/api/settings/cancel-update-download', {
      method: 'POST',
    }),
  installDownloadedUpdate: () =>
    request<{
      ok: boolean;
      mode?: 'hot_bundle' | 'full_installer';
      installerPath?: string;
      bundleDir?: string;
      willQuit?: boolean;
      willRestart?: boolean;
      error?: string;
    }>('/api/settings/install-update', { method: 'POST' }),
  getUninstallInfo: () => request<UninstallInfo>('/api/settings/uninstall-info'),
  triggerUninstall: (body: { deleteUserData: boolean; confirm: true }) =>
    request<UninstallTriggerResult>('/api/settings/uninstall', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateSettings: (patch: Partial<AppSettings>) =>
    request<{ settings: AppSettings }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),
  testLlmConnection: (body: { llmBaseUrl: string; llmApiKey?: string; llmModel: string }) =>
    request<{ ok: boolean; message?: string; error?: string }>('/api/settings/test-llm', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  restoreBackup: (backup: Record<string, unknown>) =>
    request<{
      ok: boolean;
      restoredCourses: number;
      restoredQuestions: number;
      restoredSessions?: number;
      restoredWrongBook?: number;
    }>('/api/settings/restore', { method: 'POST', body: JSON.stringify(backup) }),
};
