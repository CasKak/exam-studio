import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookmarkSimple,
  Check,
  CheckCircle,
  Clock,
  Flag,
  Lightning,
  PaperPlaneRight,
  Repeat,
  Shuffle,
  Sparkle,
  WarningCircle,
  XCircle,
} from '@phosphor-icons/react';
import {
  QUESTION_TYPE_LABELS,
  SUBJECTIVE_TYPES,
  type ExamItem,
  type ExamSessionDetail,
} from '@shared/types';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { useToast } from '../components/Toast';
import { Badge, DifficultyBadge, QuestionTypeBadge } from '../components/Badge';
import { MarkdownContent, filterExtraExplanationImages } from '../components/MarkdownContent';
import { ReferenceImageGallery } from '../components/ImageLightbox';
import { Modal } from '../components/Modal';

function formatClock(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) {
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function isAnswered(ans: string | string[] | null): boolean {
  if (ans === null || ans === undefined) return false;
  if (Array.isArray(ans)) return ans.some((x) => String(x || '').trim().length > 0);
  return String(ans).trim().length > 0;
}

function getBlankCount(item: ExamItem): number {
  const q = item.question;
  if (!q) return 1;
  if (Array.isArray(q.answer) && q.answer.length > 0) return q.answer.length;
  const m = q.stem.match(/_{2,}/g);
  return m && m.length > 0 ? m.length : 1;
}

function formatAnswerDisplay(item: ExamItem, ans: string | string[] | null): string {
  if (!isAnswered(ans)) return '（未作答）';
  const q = item.question;
  if (!q) return String(ans);
  if (q.type === 'true_false') {
    const v = Array.isArray(ans) ? ans[0] : ans;
    return v === 'A' ? '对 (A)' : v === 'B' ? '错 (B)' : String(v);
  }
  if (q.type === 'single_choice') {
    const key = String(Array.isArray(ans) ? ans[0] : ans);
    const opt = q.options.find((o) => o.key === key);
    return opt ? `${opt.key}. ${opt.text}` : key;
  }
  if (q.type === 'multiple_choice') {
    const keys = Array.isArray(ans) ? ans : [String(ans)];
    return keys
      .map((k) => {
        const opt = q.options.find((o) => o.key === k);
        return opt ? `${opt.key}. ${opt.text}` : k;
      })
      .join('；');
  }
  if (Array.isArray(ans)) return ans.map((v, i) => (ans.length > 1 ? `(${i + 1}) ${v}` : v)).join('  |  ');
  return String(ans);
}

export const ExamSessionPage: React.FC = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { settings, refreshCourses } = useApp();
  const { notify } = useToast();

  const [session, setSession] = useState<ExamSessionDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [savingText, setSavingText] = useState('');
  const [submitModalOpen, setSubmitModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [retaking, setRetaking] = useState(false);
  const [gradingItemId, setGradingItemId] = useState<string | null>(null);
  const [llmLoadingItemId, setLlmLoadingItemId] = useState<string | null>(null);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'wrong' | 'subjective' | 'flagged'>('all');
  const [reviewVisibleCount, setReviewVisibleCount] = useState(25);

  const saveTimers = useRef<Map<string, number>>(new Map());
  const latestAnswersRef = useRef<Record<string, string | string[] | null>>({});
  const elapsedRef = useRef(0);
  const clockOffsetRef = useRef(0);
  const autoSubmittedRef = useRef(false);
  elapsedRef.current = elapsedSeconds;

  const draftStorageKey = sessionId ? `exam_studio_draft_${sessionId}` : '';

  const readLocalDraft = useCallback((key: string): Record<string, string | string[] | null> => {
    if (!key) return {};
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }, []);

  const writeLocalDraft = useCallback((key: string, map: Record<string, string | string[] | null>) => {
    if (!key) return;
    try {
      localStorage.setItem(key, JSON.stringify(map));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const clearLocalDraft = useCallback((key: string) => {
    if (!key) return;
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!sessionId) return;
    setLoading(true);
    autoSubmittedRef.current = false;
    api
      .getSession(sessionId)
      .then((res) => {
        const fetched = res.session;
        if (fetched.serverNow) {
          const serverMs = Date.parse(fetched.serverNow);
          if (Number.isFinite(serverMs)) {
            clockOffsetRef.current = serverMs - Date.now();
          }
        }

        const key = `exam_studio_draft_${sessionId}`;
        if (fetched.status === 'submitted') {
          clearLocalDraft(key);
          const map: Record<string, string | string[] | null> = {};
          for (const it of fetched.items) map[it.id] = it.userAnswer;
          latestAnswersRef.current = map;
          setSession(fetched);
          setElapsedSeconds(fetched.elapsedSeconds || 0);
        } else {
          // Merge any locally saved draft answers that had not yet reached the server before refresh
          const localDraft = readLocalDraft(key);
          const mergedAnswers: Record<string, string | string[] | null> = {};
          const toSync: Array<{ itemId: string; answer: string | string[] | null }> = [];
          const mergedItems = fetched.items.map((it) => {
            if (!it.isGraded && Object.prototype.hasOwnProperty.call(localDraft, it.id)) {
              const localVal = localDraft[it.id];
              const serverEmpty = !isAnswered(it.userAnswer);
              const localHasContent = isAnswered(localVal);
              if (localHasContent && (serverEmpty || JSON.stringify(localVal) !== JSON.stringify(it.userAnswer))) {
                mergedAnswers[it.id] = localVal;
                toSync.push({ itemId: it.id, answer: localVal });
                return { ...it, userAnswer: localVal };
              }
            }
            mergedAnswers[it.id] = it.userAnswer;
            return it;
          });
          latestAnswersRef.current = mergedAnswers;
          const answeredCount = mergedItems.filter((it) => isAnswered(it.userAnswer)).length;
          setSession({ ...fetched, items: mergedItems, answeredCount });

          // Compute authoritative elapsed seconds for timed exams
          let initialElapsed = fetched.elapsedSeconds || 0;
          if (fetched.mode === 'mock_exam' && fetched.startedAt) {
            const startedMs = Date.parse(fetched.startedAt);
            if (Number.isFinite(startedMs)) {
              const nowServerMs = Date.now() + clockOffsetRef.current;
              const wallElapsed = Math.max(0, Math.floor((nowServerMs - startedMs) / 1000));
              initialElapsed = Math.min(fetched.durationMinutes * 60, Math.max(initialElapsed, wallElapsed));
            }
          }
          setElapsedSeconds(initialElapsed);

          // Push recovered draft answers to server in background
          for (const entry of toSync) {
            api
              .saveSessionProgress(sessionId, {
                itemId: entry.itemId,
                userAnswer: entry.answer,
                elapsedSeconds: initialElapsed,
              })
              .catch(() => {});
          }
        }
        setCurrentIndex(0);
        setReviewVisibleCount(25);
      })
      .catch((err) => notify((err as Error).message, 'error'))
      .finally(() => setLoading(false));
  }, [sessionId, notify, readLocalDraft, clearLocalDraft]);

  // Reset progressive review slice when filter changes
  useEffect(() => {
    setReviewVisibleCount(25);
  }, [reviewFilter]);

  const handleSubmitExam = useCallback(
    async (autoTriggered = false) => {
      if (!sessionId) return;
      setSubmitting(true);
      try {
        // Cancel pending debounced writes and submit the complete authoritative answer snapshot atomically
        saveTimers.current.forEach((t) => window.clearTimeout(t));
        saveTimers.current.clear();
        const snapshot: Record<string, string | string[] | null> = { ...latestAnswersRef.current };
        const res = await api.submitSession(sessionId, elapsedRef.current, snapshot);
        clearLocalDraft(`exam_studio_draft_${sessionId}`);
        setSession(res.session);
        setSubmitModalOpen(false);
        await refreshCourses();
        notify(
          autoTriggered
            ? '考试时间已到，系统已自动交卷并完成批改。'
            : '交卷完成！客观题与主观题均已自动批改出分。',
          'success',
        );
      } catch (err) {
        notify((err as Error).message, 'error');
      } finally {
        setSubmitting(false);
      }
    },
    [sessionId, clearLocalDraft, refreshCourses, notify],
  );

  // Live timer while session is in_progress (anchored to server deadline for mock_exam)
  useEffect(() => {
    if (!session || session.status !== 'in_progress') return;
    const isMock = session.mode === 'mock_exam';
    const limitSec = session.durationMinutes * 60;
    const startedMs = Date.parse(session.startedAt);
    const deadlineMs = session.deadlineAt
      ? Date.parse(session.deadlineAt)
      : Number.isFinite(startedMs)
        ? startedMs + limitSec * 1000
        : NaN;

    const tick = () => {
      if (isMock && Number.isFinite(deadlineMs)) {
        const nowServerMs = Date.now() + clockOffsetRef.current;
        const remaining = Math.max(0, Math.ceil((deadlineMs - nowServerMs) / 1000));
        const computedElapsed = Math.min(limitSec, Math.max(0, limitSec - remaining));
        setElapsedSeconds(computedElapsed);
        if (remaining <= 0 && !autoSubmittedRef.current) {
          autoSubmittedRef.current = true;
          handleSubmitExam(true);
        }
      } else {
        setElapsedSeconds((s) => s + 1);
      }
    };

    tick();
    const id = window.setInterval(tick, 1000);
    // Periodic elapsed heartbeat every 15s for practice sessions
    const syncId = window.setInterval(() => {
      if (!sessionId) return;
      api.saveSessionProgress(sessionId, { elapsedSeconds: elapsedRef.current }).catch(() => {});
    }, 15000);

    return () => {
      window.clearInterval(id);
      window.clearInterval(syncId);
    };
  }, [session?.id, session?.status, session?.mode, session?.startedAt, session?.deadlineAt, session?.durationMinutes, sessionId, handleSubmitExam]);

  // Clear pending timers on unmount
  useEffect(() => {
    return () => {
      saveTimers.current.forEach((t) => window.clearTimeout(t));
      saveTimers.current.clear();
    };
  }, []);

  const persistItemAnswer = useCallback(
    (itemId: string, userAnswer: string | string[] | null, immediate = false) => {
      if (!sessionId) return;
      const existingTimer = saveTimers.current.get(itemId);
      if (existingTimer) window.clearTimeout(existingTimer);

      const doSave = () => {
        saveTimers.current.delete(itemId);
        setSavingText('保存中...');
        api
          .saveSessionProgress(sessionId, {
            itemId,
            userAnswer,
            elapsedSeconds: elapsedRef.current,
          })
          .then(() => {
            setSavingText('已自动暂存');
          })
          .catch(() => setSavingText('暂存失败（已保本地草稿）'));
      };

      if (immediate) doSave();
      else saveTimers.current.set(itemId, window.setTimeout(doSave, 350));
    },
    [sessionId],
  );

  const updateLocalAnswer = useCallback(
    (itemId: string, nextAnswer: string | string[] | null, immediate = false) => {
      const prevVal = latestAnswersRef.current[itemId];
      if (JSON.stringify(prevVal) === JSON.stringify(nextAnswer)) return;

      latestAnswersRef.current = {
        ...latestAnswersRef.current,
        [itemId]: nextAnswer,
      };
      writeLocalDraft(draftStorageKey, latestAnswersRef.current);

      setSession((prev) => {
        if (!prev) return prev;
        const nextItems = prev.items.map((it) =>
          it.id === itemId ? { ...it, userAnswer: nextAnswer } : it,
        );
        const answeredCount = nextItems.filter((it) => isAnswered(it.userAnswer)).length;
        return { ...prev, items: nextItems, answeredCount };
      });
      persistItemAnswer(itemId, nextAnswer, immediate);
    },
    [persistItemAnswer, writeLocalDraft, draftStorageKey],
  );

  const handleAdvanceAfterOptionDoubleClick = useCallback(() => {
    if (!session) return;
    if (currentIndex < session.items.length - 1) {
      setCurrentIndex((idx) => Math.min(session.items.length - 1, idx + 1));
    } else {
      notify('已是最后一题，可检查答题卡或点击「交卷判分」', 'info');
    }
  }, [session, currentIndex, notify]);

  const toggleFlag = async (item: ExamItem) => {
    if (!sessionId) return;
    const next = !item.flagged;
    setSession((prev) =>
      prev
        ? { ...prev, items: prev.items.map((it) => (it.id === item.id ? { ...it, flagged: next } : it)) }
        : prev,
    );
    await api.saveSessionProgress(sessionId, { itemId: item.id, flagged: next });
  };

  const handleGradeSingleItem = async (item: ExamItem) => {
    if (!sessionId) return;
    const pendingTimer = saveTimers.current.get(item.id);
    if (pendingTimer) {
      window.clearTimeout(pendingTimer);
      saveTimers.current.delete(item.id);
    }
    const effectiveAnswer = Object.prototype.hasOwnProperty.call(latestAnswersRef.current, item.id)
      ? latestAnswersRef.current[item.id]
      : item.userAnswer;
    setGradingItemId(item.id);
    try {
      const res = await api.gradeSessionItem(sessionId, item.id, effectiveAnswer);
      setSession(res.session);
      await refreshCourses();
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setGradingItemId(null);
    }
  };

  const handleAdjustScore = async (item: ExamItem, nextScore: number) => {
    if (!sessionId) return;
    const clamped = Math.max(0, Math.min(item.maxScore, Math.round(nextScore * 2) / 2));
    try {
      const res = await api.adjustItemScore(sessionId, item.id, clamped);
      setSession(res.session);
      await refreshCourses();
      notify(`已调整本题得分为 ${clamped} 分`, 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleLlmRegrade = async (item: ExamItem) => {
    if (!sessionId) return;
    if (!settings.llmRegradeEnabled) {
      notify('请先在「系统设置」中启用并配置大模型 API，再使用 AI 深度复评。', 'info');
      return;
    }
    setLlmLoadingItemId(item.id);
    try {
      const res = await api.llmRegradeItem(sessionId, item.id);
      setSession(res.session);
      notify(`AI 复评完成：${res.llmResult.score} 分`, 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setLlmLoadingItemId(null);
    }
  };

  const handleRetryWrongItems = async () => {
    if (!session) return;
    const wrongIds = session.items
      .filter((it) => it.isGraded && !it.isCorrect)
      .map((it) => it.questionId);
    if (wrongIds.length === 0) {
      notify('本卷没有错题或低分题，太棒了！', 'success');
      return;
    }
    try {
      const res = await api.createSession({
        courseId: session.courseId,
        title: `错题再练 · ${session.title}`,
        mode: 'wrong_book',
        feedbackMode: 'instant',
        questionIds: wrongIds,
        limit: wrongIds.length,
      });
      navigate(`/exam/${res.session.id}`);
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleRetakeSamePaper = async () => {
    if (!session || retaking) return;
    setRetaking(true);
    try {
      const res = await api.retakeSession(session.id);
      await refreshCourses();
      navigate(`/exam/${res.session.id}`);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setRetaking(false);
    }
  };

  const handleRedrawSameChapterScores = async () => {
    if (!session || retaking) return;
    const targets = (session.byChapterStats || [])
      .map((st) => ({ chapter: st.chapter, targetScore: Math.round(st.maxScore) }))
      .filter((t) => t.targetScore > 0);
    if (targets.length === 0) {
      notify('当前试卷无可用章节分值信息。', 'info');
      return;
    }
    setRetaking(true);
    try {
      const baseTitle = session.title.replace(/（同卷重考）|（同分值重抽）$/g, '').trim();
      const res = await api.createSession({
        courseId: session.courseId,
        title: `${baseTitle}（同分值重抽）`,
        mode: 'mock_exam',
        feedbackMode: session.feedbackMode,
        durationMinutes: session.durationMinutes,
        chapterScoreTargets: targets,
        chapterScoreStyle: 'auto',
        strategy: 'unpracticed_first',
      });
      if (res.warnings?.length) {
        notify(res.warnings[0], 'info');
      }
      await refreshCourses();
      navigate(`/exam/${res.session.id}`);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setRetaking(false);
    }
  };

  // Keyboard shortcuts during taking view
  const currentItem = session?.items[currentIndex] || null;
  useEffect(() => {
    if (!session || session.status !== 'in_progress' || !currentItem?.question) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight' && currentIndex < session.items.length - 1) {
        setCurrentIndex((i) => i + 1);
      } else if (e.key === 'ArrowLeft' && currentIndex > 0) {
        setCurrentIndex((i) => i - 1);
      } else if (currentItem.question?.type === 'single_choice' && !currentItem.isGraded) {
        const idx = ['1', '2', '3', '4'].indexOf(e.key);
        if (idx >= 0 && currentItem.question.options[idx]) {
          updateLocalAnswer(currentItem.id, currentItem.question.options[idx].key, true);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [session, currentItem, currentIndex, updateLocalAnswer]);

  const filteredReviewItems = useMemo(() => {
    if (!session) return [];
    return session.items.filter((it) => {
      if (reviewFilter === 'wrong') return !it.isCorrect;
      if (reviewFilter === 'subjective') return it.question && SUBJECTIVE_TYPES.includes(it.question.type);
      if (reviewFilter === 'flagged') return it.flagged;
      return true;
    });
  }, [session, reviewFilter]);

  if (loading || !session) {
    return (
      <div className="mx-auto max-w-5xl p-8">
        <div className="surface-card p-10 text-center text-sm">正在加载试卷...</div>
      </div>
    );
  }

  // =========================================================================
  // VIEW A: SUBMITTED REPORT & DETAILED EXPLANATION VIEW
  // =========================================================================
  if (session.status === 'submitted') {
    const scorePct = session.maxScore > 0 ? Math.round((session.totalScore / session.maxScore) * 100) : 0;
    const wrongCount = session.items.filter((it) => !it.isCorrect).length;

    return (
      <div className="min-h-screen pb-14" style={{ backgroundColor: 'var(--bg-canvas)' }}>
        <header
          className="sticky top-0 z-20 border-b px-4 py-3 sm:px-6"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-default)' }}
        >
          <div className="mx-auto flex max-w-6xl flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => navigate('/')}
                className="btn-secondary shrink-0 whitespace-nowrap px-3 py-1.5 text-xs"
              >
                <ArrowLeft size={15} />
                返回总览
              </button>
              <h1 className="m-0 truncate text-sm sm:text-base font-bold">{session.title} · 成绩单与解析</h1>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={retaking}
                onClick={handleRetakeSamePaper}
                className="btn-secondary shrink-0 whitespace-nowrap py-1.5 text-xs"
              >
                <Repeat size={15} weight="bold" />
                同卷重考
              </button>
              {(session.byChapterStats || []).length > 0 && (
                <button
                  type="button"
                  disabled={retaking}
                  onClick={handleRedrawSameChapterScores}
                  className="btn-secondary shrink-0 whitespace-nowrap py-1.5 text-xs"
                >
                  <Shuffle size={15} weight="bold" />
                  按同分值重抽一份
                </button>
              )}
              {wrongCount > 0 && (
                <button
                  type="button"
                  disabled={retaking}
                  onClick={handleRetryWrongItems}
                  className="btn-primary shrink-0 whitespace-nowrap py-1.5 text-xs"
                >
                  <Repeat size={15} weight="bold" />
                  针对本卷 {wrongCount} 道错题再练
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('/wrong-book')}
                className="btn-secondary shrink-0 whitespace-nowrap py-1.5 text-xs"
              >
                查看错题本
              </button>
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-6xl space-y-6 px-4 pt-6 sm:px-6">
          {/* Score Hero */}
          <section className="surface-card grid grid-cols-1 gap-5 p-6 md:grid-cols-12">
            <div className="flex items-center gap-5 md:col-span-5">
              <div
                className="flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-2xl border-2"
                style={{
                  borderColor:
                    scorePct >= 80
                      ? 'var(--success)'
                      : scorePct >= 60
                        ? 'var(--accent)'
                        : 'var(--danger)',
                  backgroundColor:
                    scorePct >= 80
                      ? 'var(--success-soft)'
                      : scorePct >= 60
                        ? 'var(--accent-soft)'
                        : 'var(--danger-soft)',
                }}
              >
                <span className="text-3xl font-extrabold tabular-nums leading-none">
                  {session.totalScore}
                </span>
                <span className="mt-1 text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  / {session.maxScore} 分
                </span>
              </div>
              <div className="space-y-1">
                <div className="text-lg font-bold">
                  {scorePct >= 85
                    ? '掌握扎实，表现优秀'
                    : scorePct >= 60
                      ? '整体过关，重点补强薄弱点'
                      : '建议结合解析与错题本巩固复习'}
                </div>
                <div className="flex flex-wrap gap-3 text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                  <span>得分率：{scorePct}%</span>
                  <span>达标题数：{session.correctCount} / {session.questionCount}</span>
                  <span>用时：{formatClock(session.elapsedSeconds)}</span>
                </div>
                <div className="flex flex-wrap gap-2 pt-1 text-xs tabular-nums">
                  {session.objectiveMaxScore > 0 && (
                    <Badge variant="neutral">
                      客观题 {session.objectiveScore} / {session.objectiveMaxScore}
                    </Badge>
                  )}
                  {session.subjectiveMaxScore > 0 && (
                    <Badge variant="accent">
                      主观题自动批改 {session.subjectiveScore} / {session.subjectiveMaxScore}
                    </Badge>
                  )}
                </div>
              </div>
            </div>

            {/* Type & Chapter Breakdown */}
            <div className="grid grid-cols-1 gap-4 border-t pt-4 sm:grid-cols-2 md:col-span-7 md:border-l md:border-t-0 md:pl-5 md:pt-0" style={{ borderColor: 'var(--border-default)' }}>
              <div className="space-y-2">
                <div className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>按题型得分率</div>
                {(session.byTypeStats || []).map((st) => (
                  <div key={st.type} className="space-y-1">
                    <div className="flex justify-between text-xs tabular-nums">
                      <span>{QUESTION_TYPE_LABELS[st.type]}（{st.count}题）</span>
                      <span className="font-medium">{st.score}/{st.maxScore} ({st.accuracy}%)</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${st.accuracy}%`,
                          backgroundColor: st.accuracy >= 80 ? 'var(--success)' : st.accuracy >= 60 ? 'var(--accent)' : 'var(--danger)',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div className="space-y-2">
                <div className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>按章节得分（实得 / 满分）</div>
                <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                  {(session.byChapterStats || []).map((st) => (
                    <div key={st.chapter} className="space-y-1">
                      <div className="flex justify-between gap-2 text-xs tabular-nums">
                        <span className="truncate">{st.chapter}</span>
                        <span className="shrink-0 font-medium">
                          {st.score}/{st.maxScore} ({st.accuracy}%)
                        </span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${st.accuracy}%`,
                            backgroundColor: st.accuracy >= 80 ? 'var(--success)' : st.accuracy >= 60 ? 'var(--accent)' : 'var(--danger)',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'all' as const, label: `全部题目 (${session.items.length})` },
                { id: 'wrong' as const, label: `错题 / 待加强 (${wrongCount})` },
                {
                  id: 'subjective' as const,
                  label: `主观题 (${session.items.filter((i) => i.question && SUBJECTIVE_TYPES.includes(i.question.type)).length})`,
                },
                {
                  id: 'flagged' as const,
                  label: `标疑题 (${session.items.filter((i) => i.flagged).length})`,
                },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setReviewFilter(f.id)}
                  className="rounded-lg border px-3 py-1.5 text-xs font-medium"
                  style={
                    reviewFilter === f.id
                      ? { backgroundColor: 'var(--accent-solid)', color: '#FFFFFF', borderColor: 'var(--accent-solid)' }
                      : { backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-default)', color: 'var(--text-secondary)' }
                  }
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Per-question Review Cards (progressively rendered for large exams) */}
          <div className="space-y-4">
            {filteredReviewItems.slice(0, reviewVisibleCount).map((item) => (
              <GradedQuestionCard
                key={item.id}
                item={item}
                onAdjustScore={handleAdjustScore}
                onLlmRegrade={handleLlmRegrade}
                llmLoading={llmLoadingItemId === item.id}
              />
            ))}
            {filteredReviewItems.length > reviewVisibleCount && (
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setReviewVisibleCount((n) => n + 30)}
                  className="btn-secondary text-xs"
                >
                  展开更多题目解析（已显示 {reviewVisibleCount} / {filteredReviewItems.length} 题）
                </button>
                <button
                  type="button"
                  onClick={() => setReviewVisibleCount(filteredReviewItems.length)}
                  className="btn-ghost text-xs"
                >
                  一次展开全部
                </button>
              </div>
            )}
            {filteredReviewItems.length === 0 && (
              <div className="surface-card p-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                当前筛选条件下没有题目。
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // VIEW B: IMMERSIVE EXAM / PRACTICE TAKING VIEW
  // =========================================================================
  const totalLimitSec = session.durationMinutes * 60;
  const remainingSec = Math.max(0, totalLimitSec - elapsedSeconds);
  const isMockCountdown = session.mode === 'mock_exam';
  const lowTimeWarning = isMockCountdown && remainingSec <= 300;
  const unansweredCount = session.items.length - session.answeredCount;

  return (
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--bg-canvas)' }}>
      {/* Sticky Exam Top Bar */}
      <header
        className="sticky top-0 z-20 border-b px-4 py-3 sm:px-6"
        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-default)' }}
      >
        <div className="mx-auto flex max-w-6xl flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => navigate('/')}
              className="btn-ghost shrink-0 whitespace-nowrap px-2.5 py-1.5 text-xs"
              title="离开并保留当前进度"
            >
              <ArrowLeft size={15} />
              暂离
            </button>
            <div className="min-w-0">
              <div className="truncate text-sm font-bold">{session.title}</div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                <span className="tabular-nums">
                  已答 {session.answeredCount} / {session.items.length}
                </span>
                <span>·</span>
                <span>{session.feedbackMode === 'instant' ? '即时判分模式' : '交卷统一判分'}</span>
                {savingText && (
                  <>
                    <span>·</span>
                    <span>{savingText}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2.5 sm:justify-end shrink-0">
            <div
              className="inline-flex shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold tabular-nums"
              style={{
                backgroundColor: lowTimeWarning ? 'var(--danger-soft)' : 'var(--bg-subtle)',
                borderColor: lowTimeWarning ? 'var(--danger-border)' : 'var(--border-default)',
                color: lowTimeWarning ? 'var(--danger)' : 'var(--text-primary)',
              }}
            >
              <Clock size={15} weight="bold" />
              {isMockCountdown ? `剩余 ${formatClock(remainingSec)}` : `已用 ${formatClock(elapsedSeconds)}`}
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={() => setSubmitModalOpen(true)}
              className="btn-primary shrink-0 whitespace-nowrap py-1.5 text-xs sm:text-sm"
            >
              <PaperPlaneRight size={15} weight="fill" />
              交卷判分
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 gap-5 px-4 py-6 sm:px-6 lg:grid-cols-12">
        {/* Active Question Area */}
        <div className="space-y-4 lg:col-span-8">
          {currentItem && currentItem.question && (
            <div className="surface-card space-y-5 p-5 sm:p-6">
              {/* Meta Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3.5" style={{ borderColor: 'var(--border-default)' }}>
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex h-7 min-w-7 items-center justify-center rounded-lg px-2 text-xs font-bold tabular-nums text-white"
                    style={{ backgroundColor: 'var(--accent-solid)' }}
                  >
                    第 {currentIndex + 1} 题
                  </span>
                  <QuestionTypeBadge type={currentItem.question.type} subType={currentItem.question.subType} />
                  <DifficultyBadge difficulty={currentItem.question.difficulty} />
                  <Badge variant="neutral">{currentItem.maxScore} 分</Badge>
                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {currentItem.question.chapter}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => toggleFlag(currentItem)}
                  className="btn-ghost text-xs"
                  style={{ color: currentItem.flagged ? 'var(--warning)' : 'var(--text-muted)' }}
                >
                  <Flag size={15} weight={currentItem.flagged ? 'fill' : 'regular'} />
                  {currentItem.flagged ? '已标疑' : '标记不确定'}
                </button>
              </div>

              {/* Stem */}
              <div className="text-[15px] font-medium leading-7" style={{ color: 'var(--text-primary)' }}>
                <MarkdownContent text={currentItem.question.stem} />
              </div>

              {/* Interactive Input Controls */}
              <QuestionAnswerInput
                item={currentItem}
                disabled={currentItem.isGraded || (isMockCountdown && remainingSec <= 0)}
                onChange={(ans, imm) => updateLocalAnswer(currentItem.id, ans, imm)}
                onQuickNext={handleAdvanceAfterOptionDoubleClick}
              />

              {/* Instant Mode Single-Item Grade CTA */}
              {session.feedbackMode === 'instant' && !currentItem.isGraded && (
                <div className="flex items-center justify-between border-t pt-4" style={{ borderColor: 'var(--border-default)' }}>
                  <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    即时模式：提交本题即可立即查看自动判分、得分点诊断与详细解析
                  </span>
                  <button
                    type="button"
                    disabled={gradingItemId === currentItem.id}
                    onClick={() => handleGradeSingleItem(currentItem)}
                    className="btn-primary py-2 text-xs"
                  >
                    <Lightning size={15} weight="fill" />
                    {gradingItemId === currentItem.id ? '自动判卷中...' : '提交本题并看解析'}
                  </button>
                </div>
              )}

              {/* Inline Graded Feedback (in instant mode after grading) */}
              {currentItem.isGraded && (
                <div className="border-t pt-4" style={{ borderColor: 'var(--border-default)' }}>
                  <GradedFeedbackPanel
                    item={currentItem}
                    onAdjustScore={handleAdjustScore}
                    onLlmRegrade={handleLlmRegrade}
                    llmLoading={llmLoadingItemId === currentItem.id}
                  />
                </div>
              )}

              {/* Prev / Next Controls */}
              <div className="flex items-center justify-between gap-3 border-t pt-4" style={{ borderColor: 'var(--border-default)' }}>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={currentIndex === 0}
                    onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                    className="btn-secondary"
                  >
                    <ArrowLeft size={16} />
                    上一题
                  </button>
                  {currentIndex < session.items.length - 1 ? (
                    <button
                      type="button"
                      onClick={() => setCurrentIndex((i) => Math.min(session.items.length - 1, i + 1))}
                      className="btn-primary"
                    >
                      下一题
                      <ArrowRight size={16} />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSubmitModalOpen(true)}
                      className="btn-primary"
                    >
                      完成并交卷
                      <PaperPlaneRight size={16} weight="fill" />
                    </button>
                  )}
                </div>
                <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {currentIndex + 1} / {session.items.length}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Right Sticky Answer Sheet Panel */}
        <aside className="lg:col-span-4">
          <div className="surface-card sticky top-20 space-y-4 p-4">
            <div className="flex items-center justify-between">
              <h2 className="m-0 text-sm font-bold">答题卡</h2>
              <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {session.answeredCount}/{session.items.length} 已答
              </span>
            </div>

            <div className="grid grid-cols-6 gap-2 sm:grid-cols-8 lg:grid-cols-6">
              {session.items.map((it, idx) => {
                const answered = isAnswered(it.userAnswer);
                const isCur = idx === currentIndex;
                let bg = 'var(--bg-subtle)';
                let color = 'var(--text-secondary)';
                let border = 'var(--border-default)';

                if (it.isGraded) {
                  if (it.isCorrect) {
                    bg = 'var(--success-soft)';
                    color = 'var(--success)';
                    border = 'var(--success-border)';
                  } else if ((it.finalScore ?? 0) > 0) {
                    bg = 'var(--warning-soft)';
                    color = 'var(--warning)';
                    border = 'var(--warning-border)';
                  } else {
                    bg = 'var(--danger-soft)';
                    color = 'var(--danger)';
                    border = 'var(--danger-border)';
                  }
                } else if (answered) {
                  bg = 'var(--answered-bg)';
                  color = 'var(--answered-text)';
                  border = 'var(--answered-border)';
                }

                return (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => setCurrentIndex(idx)}
                    className="relative flex h-9 items-center justify-center rounded-lg border text-xs font-semibold tabular-nums transition-all"
                    style={{
                      backgroundColor: bg,
                      color,
                      borderColor: isCur ? 'var(--accent)' : border,
                      boxShadow: isCur
                        ? answered && !it.isGraded
                          ? '0 0 0 2px var(--bg-surface), 0 0 0 4px var(--accent)'
                          : '0 0 0 2px var(--accent-soft)'
                        : undefined,
                    }}
                  >
                    {idx + 1}
                    {it.flagged && (
                      <span
                        className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full"
                        style={{ backgroundColor: 'var(--warning)' }}
                        title="已标疑"
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-3 border-t pt-3 text-[11px]" style={{ borderColor: 'var(--border-default)', color: 'var(--text-muted)' }}>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs border" style={{ backgroundColor: 'var(--answered-bg)', borderColor: 'var(--answered-border)' }} />
                已答
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-xs border" style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-default)' }} />
                未答
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: 'var(--warning)' }} />
                标疑
              </span>
              {session.feedbackMode === 'instant' && (
                <>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: 'var(--success)' }} />
                    答对
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2.5 w-2.5 rounded-xs" style={{ backgroundColor: 'var(--danger)' }} />
                    答错
                  </span>
                </>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Submit Confirmation Modal */}
      <Modal
        open={submitModalOpen}
        title="确认交卷并自动判分？"
        onClose={() => setSubmitModalOpen(false)}
        footer={
          <>
            <button type="button" onClick={() => setSubmitModalOpen(false)} className="btn-secondary">
              继续检查
            </button>
            <button type="button" disabled={submitting} onClick={() => handleSubmitExam(false)} className="btn-primary">
              {submitting ? '正在自动判卷...' : '确认交卷'}
            </button>
          </>
        }
      >
        <div className="space-y-3 text-sm">
          <p className="m-0">
            本卷共 <strong>{session.items.length}</strong> 题，你已完成{' '}
            <strong>{session.answeredCount}</strong> 题
            {unansweredCount > 0 ? (
              <span style={{ color: 'var(--warning)' }}>（仍有 {unansweredCount} 题未作答）</span>
            ) : (
              <span style={{ color: 'var(--success)' }}>（全部已完成）</span>
            )}
            。
          </p>
          <p className="m-0 text-xs" style={{ color: 'var(--text-secondary)' }}>
            交卷后将立即执行离线全自动批改：客观题自动比对同义词容错答案，主观题逐条匹配核心得分点并给出诊断报告，未达标题目将自动收录进错题本。
          </p>
        </div>
      </Modal>
    </div>
  );
};

// =========================================================================
// SUB-COMPONENTS: INPUT WIDGETS & GRADED FEEDBACK CARDS
// =========================================================================

const QuestionAnswerInput: React.FC<{
  item: ExamItem;
  disabled: boolean;
  onChange: (nextAnswer: string | string[] | null, immediate?: boolean) => void;
  onQuickNext?: () => void;
}> = ({ item, disabled, onChange, onQuickNext }) => {
  const q = item.question;
  if (!q) return null;

  if (q.type === 'single_choice' || q.type === 'true_false') {
    const selected = Array.isArray(item.userAnswer) ? item.userAnswer[0] || '' : item.userAnswer || '';
    const opts =
      q.options.length > 0
        ? q.options
        : [
            { key: 'A', text: '对' },
            { key: 'B', text: '错' },
          ];
    return (
      <div className="space-y-2.5">
        {!disabled && (
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
            单击选中答案，双击选项可直接完成选择并跳转下一题
          </div>
        )}
        <div className="space-y-2.5">
          {opts.map((opt) => {
            const active = selected === opt.key;
            return (
              <button
                key={opt.key}
                type="button"
                disabled={disabled}
                onClick={() => onChange(opt.key, true)}
                onDoubleClick={() => {
                  if (disabled) return;
                  onChange(opt.key, true);
                  onQuickNext?.();
                }}
                className="flex w-full select-none items-start gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-all"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  borderColor: active ? 'var(--accent)' : 'var(--border-default)',
                  color: 'var(--text-primary)',
                }}
              >
                <span
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold"
                  style={
                    active
                      ? { backgroundColor: 'var(--accent-solid)', color: '#FFFFFF', borderColor: 'var(--accent-solid)' }
                      : { borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }
                  }
                >
                  {opt.key}
                </span>
                <span className="pt-0.5 leading-snug">{opt.text}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  if (q.type === 'multiple_choice') {
    const selected = Array.isArray(item.userAnswer)
      ? item.userAnswer
      : item.userAnswer
        ? [item.userAnswer]
        : [];
    const toggle = (key: string) => {
      const next = selected.includes(key)
        ? selected.filter((k) => k !== key)
        : [...selected, key].sort();
      onChange(next, true);
    };
    return (
      <div className="space-y-2.5">
        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>多选题（可勾选多个选项）</div>
        {q.options.map((opt) => {
          const active = selected.includes(opt.key);
          return (
            <button
              key={opt.key}
              type="button"
              disabled={disabled}
              onClick={() => toggle(opt.key)}
              className="flex w-full items-start gap-3 rounded-xl border px-4 py-3 text-left text-sm transition-all"
              style={{
                backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                borderColor: active ? 'var(--accent)' : 'var(--border-default)',
              }}
            >
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-xs font-bold"
                style={
                  active
                    ? { backgroundColor: 'var(--accent-solid)', color: '#FFFFFF', borderColor: 'var(--accent-solid)' }
                    : { borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }
                }
              >
                {active ? <Check size={14} weight="bold" /> : opt.key}
              </span>
              <span className="pt-0.5 leading-snug">{opt.text}</span>
            </button>
          );
        })}
      </div>
    );
  }

  if (q.type === 'fill_blank') {
    const count = getBlankCount(item);
    const values = Array.isArray(item.userAnswer)
      ? Array.from({ length: count }, (_, i) => item.userAnswer?.[i] ?? '')
      : Array.from({ length: count }, (_, i) => (i === 0 && item.userAnswer ? String(item.userAnswer) : ''));

    return (
      <div className="space-y-3">
        {values.map((val, idx) => (
          <div key={idx} className="space-y-1">
            <label className="block text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              {count > 1 ? `第 ${idx + 1} 空` : '请填写答案（系统支持常见同义词自动容错）'}
            </label>
            <input
              type="text"
              disabled={disabled}
              value={val}
              placeholder={count > 1 ? `输入第 ${idx + 1} 空答案...` : '在此输入填空答案...'}
              onChange={(e) => {
                const next = [...values];
                next[idx] = e.target.value;
                onChange(next, false);
              }}
              className="input-field"
            />
          </div>
        ))}
      </div>
    );
  }

  // Subjective textarea
  const textVal = Array.isArray(item.userAnswer) ? item.userAnswer.join('\n') : String(item.userAnswer || '');
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
        <span>建议分点作答并写出核心专业术语；交卷后将按得分点与语义相似度离线自动判分</span>
        <span className="tabular-nums">{textVal.trim().length} 字</span>
      </div>
      <textarea
        rows={q.type === 'term_definition' ? 4 : 7}
        disabled={disabled}
        value={textVal}
        placeholder="在此输入你的解答（支持分点如 1. ... 2. ...；画图题可先用文字写出关键实体/加工/类与多重性，交卷后对照高清参考图复核）"
        onChange={(e) => onChange(e.target.value, false)}
        className="input-field resize-y leading-relaxed"
      />
    </div>
  );
};

const GradedQuestionCard: React.FC<{
  item: ExamItem;
  onAdjustScore: (item: ExamItem, score: number) => void;
  onLlmRegrade: (item: ExamItem) => void;
  llmLoading: boolean;
}> = ({ item, onAdjustScore, onLlmRegrade, llmLoading }) => {
  const q = item.question;
  if (!q) return null;

  return (
    <article className="surface-card overflow-hidden">
      <div
        className="editorial-q-box"
        style={{
          borderTop: 'none',
          borderLeftColor: item.isCorrect
            ? 'var(--accent)'
            : (item.finalScore ?? 0) > 0
              ? 'var(--warning)'
              : 'var(--danger)',
        }}
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--accent)' }}>
              第 {item.orderIndex + 1} 题
            </span>
            <QuestionTypeBadge type={q.type} subType={q.subType} />
            <DifficultyBadge difficulty={q.difficulty} />
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>{q.chapter}</span>
            {q.externalNo && <Badge variant="neutral">{q.externalNo}</Badge>}
            {item.flagged && <Badge variant="warning">已标疑</Badge>}
          </div>

          <div className="flex items-center gap-2 tabular-nums">
            <Badge variant={item.isCorrect ? 'success' : (item.finalScore ?? 0) > 0 ? 'warning' : 'danger'}>
              {item.finalScore ?? 0} / {item.maxScore} 分
            </Badge>
            {item.manualAdjusted && <Badge variant="neutral">已手动复核</Badge>}
          </div>
        </div>

        <div className="text-[15px] font-semibold leading-7" style={{ color: 'var(--text-primary)' }}>
          <MarkdownContent text={q.stem} />
        </div>

        {(q.type === 'single_choice' || q.type === 'multiple_choice') && q.options.length > 0 && (
          <div className="mt-2.5 grid grid-cols-1 gap-x-8 gap-y-1 sm:grid-cols-2">
            {q.options.map((opt) => {
              const correctKeys = Array.isArray(q.answer) ? q.answer : [String(q.answer)];
              const isRight = correctKeys.includes(opt.key);
              return (
                <div
                  key={opt.key}
                  className="flex items-baseline gap-2 rounded px-2 py-1 text-[13.5px]"
                  style={{
                    backgroundColor: isRight ? 'var(--success-soft)' : 'transparent',
                    color: isRight ? 'var(--success)' : 'var(--text-secondary)',
                    fontWeight: isRight ? 600 : 400,
                  }}
                >
                  <span className="font-mono font-semibold">{opt.key}</span>
                  <span>{opt.text}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="p-4 sm:p-5">
        <GradedFeedbackPanel
          item={item}
          onAdjustScore={onAdjustScore}
          onLlmRegrade={onLlmRegrade}
          llmLoading={llmLoading}
        />
      </div>
    </article>
  );
};

const GradedFeedbackPanel: React.FC<{
  item: ExamItem;
  onAdjustScore: (item: ExamItem, score: number) => void;
  onLlmRegrade: (item: ExamItem) => void;
  llmLoading: boolean;
}> = ({ item, onAdjustScore, onLlmRegrade, llmLoading }) => {
  const q = item.question;
  if (!q) return null;
  const detail = item.gradingDetail;
  const isSubjective = SUBJECTIVE_TYPES.includes(q.type);
  const refText = Array.isArray(q.answer) ? q.answer.join('；') : String(q.answer || '');

  return (
    <div className="space-y-3.5">
      {/* Answer comparison */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div
          className="rounded-xl border p-3.5 text-sm"
          style={{
            backgroundColor: item.isCorrect ? 'var(--success-soft)' : 'var(--danger-soft)',
            borderColor: item.isCorrect ? 'var(--success-border)' : 'var(--danger-border)',
          }}
        >
          <div className="mb-1 flex items-center justify-between text-xs font-semibold">
            <span>你的作答</span>
            <span className="tabular-nums">
              得分：{item.finalScore ?? 0} / {item.maxScore}
            </span>
          </div>
          <div className="whitespace-pre-wrap break-words text-sm">
            {formatAnswerDisplay(item, item.userAnswer)}
          </div>
        </div>

        <div
          className="rounded-xl border p-3.5 text-sm"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-default)',
          }}
        >
          <div className="mb-1 text-xs font-semibold" style={{ color: 'var(--accent)' }}>
            标准参考答案
          </div>
          {isSubjective ? (
            <MarkdownContent text={refText} className="text-sm" />
          ) : (
            <div className="font-medium">{formatAnswerDisplay(item, q.answer)}</div>
          )}
          {q.type === 'fill_blank' && q.acceptedAliases.length > 0 && (
            <div className="mt-2 text-xs" style={{ color: 'var(--text-muted)' }}>
              同义容错词：{q.acceptedAliases.map((g, i) => (q.acceptedAliases.length > 1 ? `(${i + 1}) ${g.join(' / ')}` : g.join(' / '))).join('；')}
            </div>
          )}
        </div>
      </div>

      {/* Subjective Auto-Grading Point-by-Point Diagnosis */}
      {isSubjective && detail && (
        <div
          className="rounded-xl border p-4 space-y-3"
          style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--accent-border)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span style={{ color: 'var(--accent)' }}>离线自动批改诊断</span>
              {detail.pointCoverage !== undefined && (
                <Badge variant="neutral">要点命中 {Math.round(detail.pointCoverage * 100)}%</Badge>
              )}
              {detail.similarityScore !== undefined && (
                <Badge variant="neutral">语义相似度 {Math.round(detail.similarityScore * 100)}%</Badge>
              )}
            </div>

            {/* Lightweight Score Adjuster + Optional LLM Regrade */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>微调得分：</span>
              <div className="inline-flex items-center rounded-lg border" style={{ borderColor: 'var(--border-strong)' }}>
                <button
                  type="button"
                  onClick={() => onAdjustScore(item, (item.finalScore ?? 0) - 0.5)}
                  className="px-2 py-1 text-xs font-bold hover:bg-[var(--bg-subtle)]"
                >
                  -0.5
                </button>
                <span className="px-2.5 text-xs font-bold tabular-nums">
                  {item.finalScore ?? 0}
                </span>
                <button
                  type="button"
                  onClick={() => onAdjustScore(item, (item.finalScore ?? 0) + 0.5)}
                  className="px-2 py-1 text-xs font-bold hover:bg-[var(--bg-subtle)]"
                >
                  +0.5
                </button>
              </div>
              <button
                type="button"
                disabled={llmLoading}
                onClick={() => onLlmRegrade(item)}
                className="btn-secondary px-2.5 py-1 text-xs"
                title="使用已配置的大模型 API 深度复评"
              >
                <Sparkle size={14} weight="duotone" />
                {llmLoading ? '复评中...' : 'AI 复评'}
              </button>
            </div>
          </div>

          <p className="m-0 text-xs" style={{ color: 'var(--text-secondary)' }}>
            {detail.feedback}
          </p>

          {detail.llmFeedback && (
            <div
              className="rounded-lg border p-2.5 text-xs"
              style={{ backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent-border)' }}
            >
              <strong>AI 深度复评（{detail.llmScore} 分）：</strong> {detail.llmFeedback}
            </div>
          )}

          {detail.points && detail.points.length > 0 && (
            <div className="space-y-1.5">
              {detail.points.map((pt, idx) => {
                const Icon =
                  pt.status === 'hit'
                    ? CheckCircle
                    : pt.status === 'partial'
                      ? WarningCircle
                      : XCircle;
                const iconColor =
                  pt.status === 'hit'
                    ? 'var(--success)'
                    : pt.status === 'partial'
                      ? 'var(--warning)'
                      : 'var(--danger)';
                const statusLabel =
                  pt.status === 'hit' ? '已命中' : pt.status === 'partial' ? '部分命中' : '漏答要点';
                return (
                  <div
                    key={idx}
                    className="flex flex-col gap-1 rounded-lg border px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between"
                    style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-default)' }}
                  >
                    <div className="flex items-start gap-2">
                      <Icon size={16} weight="fill" style={{ color: iconColor, marginTop: 1, flexShrink: 0 }} />
                      <div>
                        <span className="font-semibold" style={{ color: iconColor }}>[{statusLabel}] </span>
                        <span>{pt.label}</span>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1 pl-6 sm:pl-0">
                      {pt.matchedKeywords.map((kw) => (
                        <span
                          key={`m-${kw}`}
                          className="rounded px-1.5 py-0.5 text-[11px]"
                          style={{ backgroundColor: 'var(--success-soft)', color: 'var(--success)' }}
                        >
                          {kw}
                        </span>
                      ))}
                      {pt.missedKeywords.slice(0, 3).map((kw) => (
                        <span
                          key={`x-${kw}`}
                          className="rounded px-1.5 py-0.5 text-[11px] opacity-80"
                          style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                        >
                          漏: {kw}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Detailed Explanation & HD Diagrams */}
      <div className="surface-subtle p-4 space-y-2">
        <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
          <BookmarkSimple size={15} weight="duotone" style={{ color: 'var(--accent)' }} />
          详细解析
        </div>
        <MarkdownContent
          text={q.explanation || '暂无补充解析。'}
          className="text-sm text-[var(--text-secondary)]"
        />
        <ReferenceImageGallery
          images={filterExtraExplanationImages(q.explanationImages, q.stem, refText, q.explanation)}
        />
        {q.sourceRef && (
          <div className="pt-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            题目出处：{q.sourceRef}
          </div>
        )}
      </div>
    </div>
  );
};
