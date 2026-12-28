import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowCounterClockwise,
  ArrowRight,
  BookmarkSimple,
  BookOpenText,
  Eye,
  FunnelSimple,
  Image as ImageIcon,
  ListBullets,
  MagnifyingGlass,
  PencilSimple,
  Printer,
  Table,
  Trash,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import {
  DIFFICULTY_LABELS,
  QUESTION_TYPE_LABELS,
  type Difficulty,
  type Question,
  type QuestionBank,
  type QuestionFacets,
  type QuestionSortBy,
  type QuestionType,
} from '@shared/types';
import { api } from '../../api/client';
import { useApp } from '../../context/AppContext';
import { useToast } from '../Toast';
import { Badge, DifficultyBadge, QuestionTypeBadge } from '../Badge';
import { extractInlineDiagramUrls } from '../MarkdownContent';
import { QuestionEditorialCard } from './QuestionEditorialCard';
import { QuestionDirectoryPanel } from './QuestionDirectoryPanel';
import { QuestionNavigatorRail } from './QuestionNavigatorRail';
import { ReadingFloatingDock } from './ReadingFloatingDock';
import { SelectionFilterDrawer } from './SelectionFilterDrawer';
import {
  buildDirectoryRows,
  buildReaderFilterKey,
  buildReadingBookmark,
  countActiveFilters,
  findQuestionByJumpQuery,
  formatEditorialAnswer,
  getQuestionDisplayNo,
  groupQuestionsForReading,
  isQuestionWrongMarked,
  ORDERED_QUESTION_TYPES,
  readReadingBookmark,
  writeReadingBookmark,
  type ReaderMode,
  type ReadingBookmark,
} from './readerUtils';

const STORAGE_MODE_KEY = 'exam_studio_reader_mode';
const STORAGE_SORT_KEY = 'exam_studio_reader_sort';
const FETCH_PAGE_SIZE = 1000;
const TABLE_PAGE_SIZE = 40;

function readStoredMode(): ReaderMode {
  try {
    const v = localStorage.getItem(STORAGE_MODE_KEY);
    if (v === 'study' || v === 'self_test' || v === 'table') return v;
  } catch {
    // ignore storage errors
  }
  return 'study';
}

function readStoredSort(): QuestionSortBy {
  try {
    const v = localStorage.getItem(STORAGE_SORT_KEY);
    if (v === 'type_no' || v === 'chapter_no' || v === 'external_no' || v === 'created_desc') return v;
  } catch {
    // ignore storage errors
  }
  return 'type_no';
}

interface BankReaderViewProps {
  courseId: string;
  courseName: string;
  banks: QuestionBank[];
  refreshToken: number;
  onTotalChange: (total: number) => void;
  onFilterBankChange: (bankId: string) => void;
  onDeleteBank: (bank: QuestionBank) => void;
  onPreviewQuestion: (q: Question) => void;
  onEditQuestion: (q: Question) => void;
  onDeleteQuestion: (qId: string) => void;
}

export const BankReaderView: React.FC<BankReaderViewProps> = ({
  courseId,
  courseName,
  banks,
  refreshToken,
  onTotalChange,
  onFilterBankChange,
  onDeleteBank,
  onPreviewQuestion,
  onEditQuestion,
  onDeleteQuestion,
}) => {
  const { refreshCourses } = useApp();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // Mode & Sort
  const [mode, setMode] = useState<ReaderMode>(() => {
    const p = searchParams.get('mode');
    if (p === 'study' || p === 'self_test' || p === 'table') return p;
    return readStoredMode();
  });
  const [sortBy, setSortBy] = useState<QuestionSortBy>(() => {
    const p = searchParams.get('sort');
    if (p === 'type_no' || p === 'chapter_no' || p === 'external_no') return p;
    return readStoredSort();
  });

  // Filters
  const [filterBankId, setFilterBankId] = useState(() => searchParams.get('bankId') || '');
  const [filterChapter, setFilterChapter] = useState(() => searchParams.get('chapter') || '');
  const [filterType, setFilterType] = useState<QuestionType | ''>(
    () => (searchParams.get('type') as QuestionType | '') || '',
  );
  const [filterDiff, setFilterDiff] = useState<Difficulty | ''>(
    () => (searchParams.get('diff') as Difficulty | '') || '',
  );
  const [filterTag, setFilterTag] = useState(() => searchParams.get('tag') || '');
  const [wrongOnly, setWrongOnly] = useState(() => searchParams.get('wrongOnly') === '1');
  const [hasImages, setHasImages] = useState(() => searchParams.get('hasImages') === '1');
  const [searchInput, setSearchInput] = useState(() => searchParams.get('search') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(() => searchParams.get('search') || '');
  const [page, setPage] = useState(1);
  const [tablePage, setTablePage] = useState(1);

  // Data
  const [facets, setFacets] = useState<QuestionFacets | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [totalQuestions, setTotalQuestions] = useState(0);
  const [loading, setLoading] = useState(false);
  const [creatingPractice, setCreatingPractice] = useState(false);

  // Reading UX state
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [navDrawerOpen, setNavDrawerOpen] = useState(false);
  const [isInReadingZone, setIsInReadingZone] = useState(false);
  const [hiddenInStudy, setHiddenInStudy] = useState<Set<string>>(() => new Set());
  const [revealedInSelfTest, setRevealedInSelfTest] = useState<Set<string>>(() => new Set());
  const [activeQuestionId, setActiveQuestionId] = useState('');
  const [highlightedId, setHighlightedId] = useState('');
  const [lastReadBookmark, setLastReadBookmark] = useState<ReadingBookmark | null>(() =>
    readReadingBookmark(courseId),
  );
  const [resumeDismissed, setResumeDismissed] = useState(false);

  const highlightTimerRef = useRef<number | null>(null);
  const pendingJumpIdRef = useRef<string | null>(null);
  const pendingJumpQueryRef = useRef<string | null>(searchParams.get('q'));
  const pendingScrollToReadingStartRef = useRef(false);
  const readingZoneSentinelRef = useRef<HTMLDivElement | null>(null);
  const readingAreaRef = useRef<HTMLDivElement | null>(null);
  const prevCourseIdRef = useRef(courseId);

  // Sync external URL navigation (e.g. clicking "看本章题" on Dashboard)
  useEffect(() => {
    const ch = searchParams.get('chapter');
    if (ch && ch !== filterChapter) {
      setFilterChapter(ch);
      setSortBy('chapter_no');
      setPage(1);
    }
    const bId = searchParams.get('bankId');
    if (bId && bId !== filterBankId) {
      setFilterBankId(bId);
      setPage(1);
    }
  }, [searchParams]);

  // Debounce search text
  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 160);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  // Reset filters when active course changes
  useEffect(() => {
    if (prevCourseIdRef.current !== courseId) {
      prevCourseIdRef.current = courseId;
      setFilterBankId('');
      setFilterChapter('');
      setFilterType('');
      setFilterDiff('');
      setFilterTag('');
      setWrongOnly(false);
      setHasImages(false);
      setSearchInput('');
      setDebouncedSearch('');
      setPage(1);
      setHiddenInStudy(new Set());
      setRevealedInSelfTest(new Set());
      setActiveQuestionId('');
      setLastReadBookmark(readReadingBookmark(courseId));
      setResumeDismissed(false);
      setFilterDrawerOpen(false);
      setNavDrawerOpen(false);
    }
  }, [courseId]);

  useEffect(() => {
    onFilterBankChange(filterBankId);
  }, [filterBankId, onFilterBankChange]);

  // Persist user reading mode & sort preference
  const handleModeChange = useCallback(
    (nextMode: ReaderMode, anchorQuestionId?: string) => {
      const targetId = anchorQuestionId || activeQuestionId;
      setMode(nextMode);
      try {
        localStorage.setItem(STORAGE_MODE_KEY, nextMode);
      } catch {
        // ignore
      }
      if (targetId) {
        if (nextMode === 'table') {
          const idx = questions.findIndex((q) => q.id === targetId);
          if (idx >= 0) {
            setTablePage(Math.floor(idx / TABLE_PAGE_SIZE) + 1);
          } else {
            setTablePage(1);
          }
        }
        pendingJumpIdRef.current = targetId;
      } else if (nextMode === 'table') {
        setTablePage(1);
      }
    },
    [activeQuestionId, questions],
  );

  const handleSortChange = useCallback((nextSort: QuestionSortBy) => {
    setSortBy(nextSort);
    setPage(1);
    setTablePage(1);
    try {
      localStorage.setItem(STORAGE_SORT_KEY, nextSort);
    } catch {
      // ignore
    }
  }, []);

  // Load bank-scoped facets for PDF Page 1 stat strip & filter dropdowns
  useEffect(() => {
    if (!courseId) return;
    let cancelled = false;
    api
      .getQuestionFacets(courseId, filterBankId || undefined)
      .then((res) => {
        if (!cancelled) setFacets(res.facets);
      })
      .catch(() => {
        if (!cancelled) setFacets(null);
      });
    return () => {
      cancelled = true;
    };
  }, [courseId, filterBankId, refreshToken]);

  const pageSize = FETCH_PAGE_SIZE;

  // Reset client-side table page whenever filter scope or API page changes
  useEffect(() => {
    setTablePage(1);
  }, [
    courseId,
    filterBankId,
    filterChapter,
    filterType,
    filterDiff,
    filterTag,
    wrongOnly,
    hasImages,
    debouncedSearch,
    sortBy,
    page,
  ]);

  // Load questions (up to 1000 per fetch so Navigator Rail covers the entire filtered bank across all modes)
  useEffect(() => {
    if (!courseId) return;
    let cancelled = false;
    setLoading(true);
    api
      .listQuestions({
        courseId,
        bankId: filterBankId || undefined,
        chapter: filterChapter || undefined,
        type: filterType || undefined,
        difficulty: filterDiff || undefined,
        tag: filterTag || undefined,
        wrongOnly: wrongOnly || undefined,
        hasImages: hasImages || undefined,
        search: debouncedSearch || undefined,
        sortBy,
        page,
        pageSize,
      })
      .then((res) => {
        if (cancelled) return;
        setQuestions(res.items);
        setTotalQuestions(res.total);
        onTotalChange(res.total);
        if (res.items.length > 0 && !activeQuestionId) {
          setActiveQuestionId(res.items[0].id);
        }
      })
      .catch((err) => {
        if (!cancelled) notify((err as Error).message, 'error');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    courseId,
    filterBankId,
    filterChapter,
    filterType,
    filterDiff,
    filterTag,
    wrongOnly,
    hasImages,
    debouncedSearch,
    sortBy,
    page,
    pageSize,
    refreshToken,
    notify,
    onTotalChange,
  ]);

  // Grouped sections & directory rows
  const sections = useMemo(
    () => groupQuestionsForReading(questions, sortBy),
    [questions, sortBy],
  );
  const directoryRows = useMemo(
    () => buildDirectoryRows(sections, sortBy),
    [sections, sortBy],
  );

  // Instant jump & snappy highlight helper (no sluggish multi-second smooth scroll across long lists)
  const scrollAndHighlight = useCallback((questionId: string) => {
    setActiveQuestionId(questionId);
    setHighlightedId(questionId);
    if (highlightTimerRef.current) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedId('');
    }, 1350);

    const jumpNow = () => {
      const el = document.getElementById(`question-${questionId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'instant' as ScrollBehavior, block: 'start' });
      }
    };
    window.requestAnimationFrame(() => {
      jumpNow();
      // Second frame refinement after content-visibility layout settles around the target
      window.requestAnimationFrame(jumpNow);
    });
  }, []);

  // Execute pending jumps after mode change, table page switch, or filter reset
  useEffect(() => {
    if (loading || questions.length === 0) return;

    if (pendingJumpIdRef.current) {
      const targetId = pendingJumpIdRef.current;
      const idx = questions.findIndex((q) => q.id === targetId);
      if (idx >= 0) {
        if (mode === 'table') {
          const targetTablePage = Math.floor(idx / TABLE_PAGE_SIZE) + 1;
          if (targetTablePage !== tablePage) {
            setTablePage(targetTablePage);
            return;
          }
        }
        pendingJumpIdRef.current = null;
        scrollAndHighlight(targetId);
      } else {
        pendingJumpIdRef.current = null;
      }
    }

    if (pendingJumpQueryRef.current) {
      const qStr = pendingJumpQueryRef.current;
      pendingJumpQueryRef.current = null;
      const match = findQuestionByJumpQuery(qStr, questions);
      if (match) {
        if (mode === 'table') {
          const idx = questions.findIndex((q) => q.id === match.id);
          const targetTablePage = Math.floor(idx / TABLE_PAGE_SIZE) + 1;
          if (targetTablePage !== tablePage) {
            pendingJumpIdRef.current = match.id;
            setTablePage(targetTablePage);
            pendingScrollToReadingStartRef.current = false;
            return;
          }
        }
        scrollAndHighlight(match.id);
      } else {
        notify(`当前列表中未找到题号「${qStr}」`, 'info');
      }
      pendingScrollToReadingStartRef.current = false;
      return;
    }

    if (pendingScrollToReadingStartRef.current) {
      pendingScrollToReadingStartRef.current = false;
      const el = readingAreaRef.current;
      if (el) {
        window.requestAnimationFrame(() => {
          el.scrollIntoView({ behavior: 'instant' as ScrollBehavior, block: 'start' });
        });
      }
    }
  }, [loading, questions, mode, tablePage, scrollAndHighlight, notify]);

  // Detect when the user scrolls past the top selection panel into the reading zone
  useEffect(() => {
    const sentinel = readingZoneSentinelRef.current;
    if (!sentinel) return;

    const checkPosition = () => {
      const rect = sentinel.getBoundingClientRect();
      setIsInReadingZone(rect.top < 64);
    };

    checkPosition();

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          setIsInReadingZone(!entry.isIntersecting && entry.boundingClientRect.top < 64);
        },
        {
          rootMargin: '-64px 0px 0px 0px',
          threshold: 0,
        },
      );
      observer.observe(sentinel);
    }

    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        checkPosition();
      });
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [mode, loading, totalQuestions]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    };
  }, []);

  // IntersectionObserver to sync active question number in Navigator Rail (all modes)
  useEffect(() => {
    if (questions.length === 0 || typeof IntersectionObserver === 'undefined') {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          const id = visible[0].target.getAttribute('data-question-id');
          if (id) setActiveQuestionId(id);
        }
      },
      {
        rootMargin: '-84px 0px -65% 0px',
        threshold: 0,
      },
    );

    const nodes = document.querySelectorAll<HTMLElement>('[data-question-id]');
    nodes.forEach((node) => observer.observe(node));

    return () => observer.disconnect();
  }, [mode, questions, tablePage]);

  const handleJumpToQuestion = useCallback(
    (questionId: string, preferredMode?: Exclude<ReaderMode, 'table'>) => {
      if (preferredMode && mode !== preferredMode) {
        pendingJumpIdRef.current = questionId;
        handleModeChange(preferredMode, questionId);
        return;
      }
      if (mode === 'table') {
        const idx = questions.findIndex((q) => q.id === questionId);
        if (idx >= 0) {
          const targetTablePage = Math.floor(idx / TABLE_PAGE_SIZE) + 1;
          if (targetTablePage !== tablePage) {
            pendingJumpIdRef.current = questionId;
            setTablePage(targetTablePage);
            return;
          }
        }
      }
      scrollAndHighlight(questionId);
    },
    [mode, questions, tablePage, handleModeChange, scrollAndHighlight],
  );

  const handleJumpByQuery = useCallback(
    (query: string): { found: boolean; message?: string } => {
      const match = findQuestionByJumpQuery(query, questions);
      if (!match) {
        return { found: false, message: `当前筛选结果中未找到「${query}」` };
      }
      handleJumpToQuestion(match.id);
      return { found: true };
    },
    [questions, handleJumpToQuestion],
  );

  const hasActiveFilters = Boolean(
    filterChapter || filterType || filterDiff || filterTag || wrongOnly || hasImages || debouncedSearch,
  );

  const resetFilters = useCallback(() => {
    setFilterChapter('');
    setFilterType('');
    setFilterDiff('');
    setFilterTag('');
    setWrongOnly(false);
    setHasImages(false);
    setSearchInput('');
    setDebouncedSearch('');
    setPage(1);
    if (searchParams.toString()) {
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const handleClearFiltersAndJump = useCallback(
    (query: string) => {
      pendingJumpQueryRef.current = query;
      resetFilters();
    },
    [resetFilters],
  );

  const handleToggleReveal = useCallback(
    (questionId: string) => {
      if (mode === 'study') {
        setHiddenInStudy((prev) => {
          const next = new Set(prev);
          if (next.has(questionId)) next.delete(questionId);
          else next.add(questionId);
          return next;
        });
      } else {
        setRevealedInSelfTest((prev) => {
          const next = new Set(prev);
          if (next.has(questionId)) next.delete(questionId);
          else next.add(questionId);
          return next;
        });
      }
    },
    [mode],
  );

  const allRevealed = useMemo(() => {
    if (questions.length === 0) return false;
    if (mode === 'study') return hiddenInStudy.size === 0;
    return questions.every((q) => revealedInSelfTest.has(q.id));
  }, [mode, questions, hiddenInStudy, revealedInSelfTest]);

  const handleToggleRevealAll = useCallback(() => {
    if (mode === 'study') {
      if (hiddenInStudy.size === 0) {
        setHiddenInStudy(new Set(questions.map((q) => q.id)));
      } else {
        setHiddenInStudy(new Set());
      }
    } else {
      if (allRevealed) {
        setRevealedInSelfTest(new Set());
      } else {
        setRevealedInSelfTest(new Set(questions.map((q) => q.id)));
      }
    }
  }, [mode, questions, hiddenInStudy, allRevealed]);

  const handleCopyQuestion = useCallback(
    async (q: Question) => {
      const no = q.externalNo ? `${q.externalNo} ` : '';
      const opts =
        q.options.length > 0
          ? `\n${q.options.map((o) => `${o.key}. ${o.text}`).join('\n')}`
          : '';
      const text = `${no}[${q.subType || QUESTION_TYPE_LABELS[q.type]}] ${q.stem}${opts}\n参考答案：${formatEditorialAnswer(q)}${q.explanation ? `\n解析：${q.explanation}` : ''}`;
      try {
        await navigator.clipboard.writeText(text);
        notify('已复制题目与解析到剪贴板', 'success');
      } catch {
        notify('复制失败，请手动选中文本复制', 'error');
      }
    },
    [notify],
  );

  const handleFilterTag = useCallback((tag: string) => {
    setFilterTag((prev) => (prev === tag ? '' : tag));
    setPage(1);
  }, []);

  const handleStartFilteredPractice = useCallback(async () => {
    if (!courseId || questions.length === 0) return;
    setCreatingPractice(true);
    try {
      const picked = questions.slice(0, 50);
      const bankLabel = banks.find((b) => b.id === filterBankId)?.name;
      const scopeParts = [
        bankLabel,
        filterChapter,
        filterType ? QUESTION_TYPE_LABELS[filterType] : '',
        filterTag ? `#${filterTag}` : '',
        wrongOnly ? '错题' : '',
      ].filter(Boolean);
      const title = `${scopeParts.length > 0 ? scopeParts.join(' · ') : courseName} 专项刷题`;

      const res = await api.createSession({
        courseId,
        title,
        mode: 'chapter_practice',
        feedbackMode: 'instant',
        questionIds: picked.map((q) => q.id),
        limit: picked.length,
      });
      await refreshCourses();
      navigate(`/exam/${res.session.id}`);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setCreatingPractice(false);
    }
  }, [
    courseId,
    courseName,
    questions,
    banks,
    filterBankId,
    filterChapter,
    filterType,
    filterTag,
    wrongOnly,
    refreshCourses,
    navigate,
    notify,
  ]);

  const currentFilterKey = useMemo(
    () =>
      buildReaderFilterKey({
        courseId,
        bankId: filterBankId,
        chapter: filterChapter,
        type: filterType,
        diff: filterDiff,
        tag: filterTag,
        wrongOnly,
        hasImages,
        search: debouncedSearch,
        sortBy,
        page,
      }),
    [
      courseId,
      filterBankId,
      filterChapter,
      filterType,
      filterDiff,
      filterTag,
      wrongOnly,
      hasImages,
      debouncedSearch,
      sortBy,
      page,
    ],
  );

  const activeQuestionInfo = useMemo(() => {
    if (!activeQuestionId || questions.length === 0) return null;
    const indexZeroBased = questions.findIndex((q) => q.id === activeQuestionId);
    if (indexZeroBased < 0) return null;
    const question = questions[indexZeroBased];
    return {
      question,
      indexZeroBased,
      displayNo: getQuestionDisplayNo(question, (page - 1) * pageSize + indexZeroBased),
      indexInList: (page - 1) * pageSize + indexZeroBased + 1,
    };
  }, [activeQuestionId, questions, page, pageSize]);

  // Continuously save reading bookmark while inside the reading zone
  useEffect(() => {
    if (!isInReadingZone || mode === 'table' || !activeQuestionInfo) return;
    const nextBookmark = buildReadingBookmark(
      activeQuestionInfo.question,
      activeQuestionInfo.indexZeroBased,
      totalQuestions,
      (page - 1) * pageSize,
      currentFilterKey,
    );
    setLastReadBookmark((prev) => {
      if (
        prev &&
        prev.questionId === nextBookmark.questionId &&
        prev.filterKey === nextBookmark.filterKey &&
        prev.indexInList === nextBookmark.indexInList
      ) {
        return prev;
      }
      writeReadingBookmark(courseId, nextBookmark);
      return nextBookmark;
    });
    setResumeDismissed(false);
  }, [isInReadingZone, mode, activeQuestionInfo, totalQuestions, page, pageSize, currentFilterKey, courseId]);

  const handleReturnToSelection = useCallback(() => {
    if (mode !== 'table' && activeQuestionInfo) {
      const snapshot = buildReadingBookmark(
        activeQuestionInfo.question,
        activeQuestionInfo.indexZeroBased,
        totalQuestions,
        (page - 1) * pageSize,
        currentFilterKey,
      );
      setLastReadBookmark(snapshot);
      writeReadingBookmark(courseId, snapshot);
      setResumeDismissed(false);
    }
    setIsInReadingZone(false);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [mode, activeQuestionInfo, totalQuestions, page, pageSize, currentFilterKey, courseId]);

  const handleResumeReading = useCallback(() => {
    if (!lastReadBookmark) return;
    scrollAndHighlight(lastReadBookmark.questionId);
  }, [lastReadBookmark, scrollAndHighlight]);

  const handleDismissResume = useCallback(() => {
    setResumeDismissed(true);
    setLastReadBookmark(null);
    writeReadingBookmark(courseId, null);
  }, [courseId]);

  const markDrawerFilterChange = useCallback(() => {
    if (isInReadingZone) {
      pendingScrollToReadingStartRef.current = true;
    }
  }, [isInReadingZone]);

  const apiTotalPages = Math.max(1, Math.ceil(totalQuestions / FETCH_PAGE_SIZE));
  const tableTotalPages = Math.max(1, Math.ceil(questions.length / TABLE_PAGE_SIZE));
  const displayPage = mode === 'table' ? tablePage : page;
  const displayTotalPages = mode === 'table' ? tableTotalPages : apiTotalPages;
  const visibleTableQuestions = useMemo(
    () =>
      mode === 'table'
        ? questions.slice((tablePage - 1) * TABLE_PAGE_SIZE, tablePage * TABLE_PAGE_SIZE)
        : [],
    [mode, questions, tablePage],
  );
  const activeBank = banks.find((b) => b.id === filterBankId);

  const activeFilterCount = useMemo(
    () =>
      countActiveFilters({
        chapter: filterChapter,
        type: filterType,
        diff: filterDiff,
        tag: filterTag,
        wrongOnly,
        hasImages,
        search: debouncedSearch,
      }),
    [filterChapter, filterType, filterDiff, filterTag, wrongOnly, hasImages, debouncedSearch],
  );

  const resumableBookmark = useMemo(() => {
    if (
      isInReadingZone ||
      resumeDismissed ||
      mode === 'table' ||
      !lastReadBookmark ||
      lastReadBookmark.filterKey !== currentFilterKey
    ) {
      return null;
    }
    if (!questions.some((q) => q.id === lastReadBookmark.questionId)) {
      return null;
    }
    return lastReadBookmark;
  }, [isInReadingZone, resumeDismissed, mode, lastReadBookmark, currentFilterKey, questions]);

  return (
    <div className="space-y-4">
      {/* Compact Vertical Floating Icon Dock (right margin, zero top occlusion) */}
      <ReadingFloatingDock
        isInReadingZone={isInReadingZone}
        mode={mode}
        activeDisplayNo={activeQuestionInfo?.displayNo || ''}
        activeIndex={activeQuestionInfo?.indexInList || 0}
        totalQuestions={totalQuestions}
        page={displayPage}
        totalPages={displayTotalPages}
        activeFilterCount={activeFilterCount}
        hasBankFilter={Boolean(filterBankId)}
        onReturnToSelection={handleReturnToSelection}
        onOpenFilterDrawer={() => setFilterDrawerOpen(true)}
        onOpenNavDrawer={() => setNavDrawerOpen(true)}
        onModeChange={(nextMode) => handleModeChange(nextMode)}
      />

      {/* Slide-over Quick Selection & Filter Drawer */}
      <SelectionFilterDrawer
        open={filterDrawerOpen}
        onClose={() => setFilterDrawerOpen(false)}
        onReturnToSelection={handleReturnToSelection}
        banks={banks}
        facets={facets}
        totalQuestions={totalQuestions}
        mode={mode}
        sortBy={sortBy}
        filterBankId={filterBankId}
        filterChapter={filterChapter}
        filterType={filterType}
        filterDiff={filterDiff}
        filterTag={filterTag}
        wrongOnly={wrongOnly}
        hasImages={hasImages}
        searchInput={searchInput}
        hasActiveFilters={hasActiveFilters}
        directoryRows={directoryRows}
        onSelectBank={(bankId) => {
          markDrawerFilterChange();
          setFilterBankId(bankId);
          setFilterChapter('');
          setPage(1);
        }}
        onSelectChapter={(chapter) => {
          markDrawerFilterChange();
          setFilterChapter(chapter);
          setPage(1);
        }}
        onSelectType={(type) => {
          markDrawerFilterChange();
          setFilterType(type);
          setPage(1);
        }}
        onSelectDiff={(diff) => {
          markDrawerFilterChange();
          setFilterDiff(diff);
          setPage(1);
        }}
        onSelectTag={(tag) => {
          markDrawerFilterChange();
          setFilterTag(tag);
          setPage(1);
        }}
        onToggleWrongOnly={() => {
          markDrawerFilterChange();
          setWrongOnly((v) => !v);
          setPage(1);
        }}
        onToggleHasImages={() => {
          markDrawerFilterChange();
          setHasImages((v) => !v);
          setPage(1);
        }}
        onSearchChange={(val) => {
          markDrawerFilterChange();
          setSearchInput(val);
        }}
        onSortChange={(nextSort) => {
          markDrawerFilterChange();
          handleSortChange(nextSort);
        }}
        onModeChange={(nextMode) => handleModeChange(nextMode)}
        onResetFilters={() => {
          markDrawerFilterChange();
          resetFilters();
        }}
        onJumpToQuestion={handleJumpToQuestion}
      />
      {/* 1. Bank Selector Pills */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setFilterBankId('');
              setFilterChapter('');
              setPage(1);
            }}
            className="rounded-md border px-3 py-1.5 text-xs font-semibold transition-colors"
            style={
              !filterBankId
                ? {
                    backgroundColor: 'var(--accent-solid)',
                    borderColor: 'var(--accent-solid)',
                    color: '#FFFFFF',
                  }
                : {
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-secondary)',
                  }
            }
          >
            全部题库包
          </button>
          {banks.map((b) => {
            const active = filterBankId === b.id;
            return (
              <div
                key={b.id}
                className="inline-flex items-center overflow-hidden rounded-md border text-xs transition-colors"
                style={
                  active
                    ? {
                        backgroundColor: 'var(--accent-soft)',
                        borderColor: 'var(--accent)',
                        color: 'var(--accent)',
                      }
                    : {
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-default)',
                        color: 'var(--text-secondary)',
                      }
                }
              >
                <button
                  type="button"
                  onClick={() => {
                    setFilterBankId(b.id);
                    setFilterChapter('');
                    setPage(1);
                  }}
                  className="px-3 py-1.5 font-medium"
                >
                  {b.name}
                  {b.questionCount !== undefined && !b.name.includes(String(b.questionCount)) ? (
                    <span className="ml-1 tabular-nums opacity-80">({b.questionCount})</span>
                  ) : null}
                </button>
                {b.sourceType !== 'seed' && (
                  <button
                    type="button"
                    onClick={() => onDeleteBank(b)}
                    className="border-l px-2 py-1.5 opacity-60 hover:opacity-100"
                    style={{ borderColor: 'var(--border-default)' }}
                    aria-label={`删除题库包 ${b.name}`}
                    title="删除题库包"
                  >
                    <Trash size={12} />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Reading Mode Switcher & Print */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-md border p-0.5"
            style={{ backgroundColor: 'var(--bg-subtle)', borderColor: 'var(--border-default)' }}
            role="tablist"
            aria-label="题库阅读视图切换"
          >
            {[
              { id: 'study' as const, label: '精读解析', icon: BookOpenText, title: '对齐 PDF 第二部分：直接显示答案、解析与配图' },
              { id: 'self_test' as const, label: '纯题自测', icon: ListBullets, title: '对齐 PDF 第一部分：隐藏答案，点击题号按需展开' },
              { id: 'table' as const, label: '紧凑列表', icon: Table, title: '表格式紧凑管理视图' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={mode === item.id}
                title={item.title}
                onClick={() => handleModeChange(item.id)}
                className="inline-flex items-center gap-1.5 rounded px-3 py-1.5 text-xs font-semibold transition-colors"
                style={
                  mode === item.id
                    ? { backgroundColor: 'var(--bg-surface)', color: 'var(--accent)', boxShadow: 'var(--shadow-xs)' }
                    : { color: 'var(--text-muted)' }
                }
              >
                <item.icon size={14} weight={mode === item.id ? 'bold' : 'regular'} />
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            className="btn-secondary hidden py-1.5 text-xs sm:inline-flex"
            title="打印当前题库或另存为 PDF"
          >
            <Printer size={14} />
            打印
          </button>
        </div>
      </div>

      {/* Resume Last Reading Banner (visible on Selection Page when a matching bookmark exists) */}
      {resumableBookmark && (
        <div
          role="status"
          className="no-print flex flex-wrap items-center justify-between gap-2.5 rounded-lg border px-4 py-2.5"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'var(--accent-border)',
          }}
        >
          <div className="flex min-w-0 items-center gap-2 text-xs sm:text-[13px]">
            <BookmarkSimple size={16} weight="fill" className="shrink-0" style={{ color: 'var(--accent)' }} />
            <span className="shrink-0 font-semibold" style={{ color: 'var(--accent)' }}>
              上次阅读至 {resumableBookmark.displayNo}（第 {resumableBookmark.indexInList} / {resumableBookmark.totalInList} 题）
            </span>
            {resumableBookmark.stemPreview && (
              <span className="hidden truncate sm:inline" style={{ color: 'var(--text-secondary)' }}>
                · {resumableBookmark.stemPreview}
              </span>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={handleResumeReading}
              className="btn-primary py-1 px-3 text-xs"
            >
              <span>继续阅读</span>
              <ArrowRight size={13} weight="bold" />
            </button>
            <button
              type="button"
              onClick={handleDismissResume}
              className="btn-ghost p-1"
              aria-label="关闭上次阅读提示"
              title="清除本次续读记录"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* 2. PDF Page 1 Stat Strip & Collapsible Page 2 Directory */}
      <QuestionDirectoryPanel
        facets={facets}
        activeType={filterType}
        activeTag={filterTag}
        onSelectType={(t) => {
          setFilterType(t);
          setPage(1);
        }}
        onSelectTag={(tag) => {
          setFilterTag(tag);
          setPage(1);
        }}
        directoryOpen={directoryOpen}
        onToggleDirectory={() => setDirectoryOpen((v) => !v)}
        directoryRows={directoryRows}
        sortBy={sortBy}
        onJumpToQuestion={handleJumpToQuestion}
      />

      {/* 3. Multi-Dimensional Filter Toolbar */}
      <section className="no-print surface-card space-y-2.5 p-3.5" aria-label="题目筛选与排序">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
          <div className="relative sm:col-span-4">
            <MagnifyingGlass
              size={15}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              className="input-field py-1.5 pl-8.5 text-xs"
              placeholder="搜题干、选项、答案、解析、题号或出处..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 hover:bg-[var(--bg-subtle)]"
                aria-label="清空搜索关键词"
              >
                <X size={13} style={{ color: 'var(--text-muted)' }} />
              </button>
            )}
          </div>

          <select
            aria-label="按章节筛选"
            className="input-field py-1.5 text-xs sm:col-span-3"
            value={filterChapter}
            onChange={(e) => {
              setFilterChapter(e.target.value);
              setPage(1);
            }}
          >
            <option value="">全部章节（{facets?.chapters.length ?? 0}）</option>
            {(facets?.chapters || []).map((c) => (
              <option key={c.chapter} value={c.chapter}>
                {c.chapter} ({c.count})
              </option>
            ))}
          </select>

          <select
            aria-label="按题型筛选"
            className="input-field py-1.5 text-xs sm:col-span-2"
            value={filterType}
            onChange={(e) => {
              setFilterType(e.target.value as QuestionType | '');
              setPage(1);
            }}
          >
            <option value="">全部题型</option>
            {ORDERED_QUESTION_TYPES.map((t) => {
              const cnt = facets?.byType[t] ?? 0;
              return (
                <option key={t} value={t}>
                  {QUESTION_TYPE_LABELS[t]}
                  {cnt > 0 ? ` (${cnt})` : ''}
                </option>
              );
            })}
          </select>

          <select
            aria-label="按难度筛选"
            className="input-field py-1.5 text-xs sm:col-span-1"
            value={filterDiff}
            onChange={(e) => {
              setFilterDiff(e.target.value as Difficulty | '');
              setPage(1);
            }}
          >
            <option value="">难度</option>
            {(Object.keys(DIFFICULTY_LABELS) as Difficulty[]).map((d) => (
              <option key={d} value={d}>
                {DIFFICULTY_LABELS[d]}
              </option>
            ))}
          </select>

          <select
            aria-label="排序与分组方式"
            className="input-field py-1.5 text-xs sm:col-span-2"
            value={sortBy}
            onChange={(e) => handleSortChange(e.target.value as QuestionSortBy)}
          >
            <option value="type_no">按题型 + 题号（讲义序）</option>
            <option value="chapter_no">按章节 + 题号</option>
            <option value="external_no">按原题号顺序</option>
            <option value="created_desc">按最新录入</option>
          </select>
        </div>

        {/* Quick Toggle Chips & Active Filter Summary */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
              <FunnelSimple size={13} />
              快捷筛选：
            </span>

            <button
              type="button"
              onClick={() => {
                setWrongOnly((v) => !v);
                setPage(1);
              }}
              className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium transition-colors"
              style={
                wrongOnly
                  ? {
                      backgroundColor: 'var(--warning-soft)',
                      borderColor: 'var(--warning)',
                      color: 'var(--warning)',
                    }
                  : {
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }
              }
            >
              <WarningCircle size={13} weight={wrongOnly ? 'fill' : 'regular'} />
              仅看错题{facets && facets.wrongCount > 0 ? ` (${facets.wrongCount})` : ''}
            </button>

            {(facets?.withImagesCount ?? 0) > 0 && (
              <button
                type="button"
                onClick={() => {
                  setHasImages((v) => !v);
                  setPage(1);
                }}
                className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-medium transition-colors"
                style={
                  hasImages
                    ? {
                        backgroundColor: 'var(--accent-soft)',
                        borderColor: 'var(--accent)',
                        color: 'var(--accent)',
                      }
                    : {
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }
                }
              >
                <ImageIcon size={13} weight={hasImages ? 'fill' : 'regular'} />
                含参考图 ({facets?.withImagesCount})
              </button>
            )}

            {filterTag && (
              <button
                type="button"
                onClick={() => {
                  setFilterTag('');
                  setPage(1);
                }}
                className="inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--accent)',
                  color: 'var(--accent)',
                }}
              >
                #{filterTag}
                <X size={12} weight="bold" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
              当前匹配 <strong style={{ color: 'var(--text-primary)' }}>{totalQuestions}</strong> 题
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 font-semibold hover:underline"
                style={{ color: 'var(--accent)' }}
              >
                <ArrowCounterClockwise size={13} weight="bold" />
                重置筛选
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Reading Zone Sentinel: activates ReadingFloatingDock and highlights QuestionNavigatorRail controls */}
      <div ref={readingZoneSentinelRef} className="h-px w-full" aria-hidden="true" />

      {/* 4. Main Reading Area + Right Sticky Navigator Rail */}
      <div
        ref={readingAreaRef}
        className="editorial-section-anchor flex gap-5 sm:pr-8 xl:pr-0"
      >
        <div className="min-w-0 flex-1">
          {loading ? (
            <div className="surface-card p-12 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              正在整理讲义题目...
            </div>
          ) : questions.length === 0 ? (
            <div className="surface-card p-12 text-center space-y-2.5">
              <div className="text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                当前筛选条件下没有找到题目
              </div>
              <p className="m-0 text-xs" style={{ color: 'var(--text-muted)' }}>
                可尝试放宽筛选条件，或切换到其他题库包。
              </p>
              {hasActiveFilters && (
                <button type="button" onClick={resetFilters} className="btn-secondary mt-2 text-xs">
                  清空全部筛选
                </button>
              )}
            </div>
          ) : mode === 'table' ? (
            /* Compact Table View (Preserved for quick bulk management, styled with editorial-table) */
            <div className="surface-card overflow-x-auto">
              <table className="editorial-table min-w-[640px] md:table-fixed">
                <thead>
                  <tr>
                    <th className="w-32">题号 / 题型</th>
                    <th>题干与来源</th>
                    <th className="w-36 lg:w-40">章节 / 难度</th>
                    <th className="w-28 text-right">操作</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleTableQuestions.map((q, idx) => (
                    <tr
                      key={q.id}
                      id={`question-${q.id}`}
                      data-question-id={q.id}
                      className={`editorial-section-anchor ${highlightedId === q.id ? 'editorial-jump-active' : ''}`}
                    >
                      <td className="whitespace-nowrap space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-bold" style={{ color: 'var(--accent)' }}>
                            {getQuestionDisplayNo(
                              q,
                              (page - 1) * FETCH_PAGE_SIZE + (tablePage - 1) * TABLE_PAGE_SIZE + idx,
                            )}
                          </span>
                          <QuestionTypeBadge type={q.type} subType={q.subType} />
                        </div>
                        <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          {q.defaultScore} 分
                          {(() => {
                            const cnt = new Set([
                              ...extractInlineDiagramUrls(q.stem),
                              ...extractInlineDiagramUrls(q.answer),
                              ...extractInlineDiagramUrls(q.explanation),
                              ...(q.explanationImages || []),
                            ]).size;
                            return cnt > 0 ? ` · ${cnt} 图` : '';
                          })()}
                          {isQuestionWrongMarked(q) ? (
                            <span className="ml-1 font-semibold" style={{ color: 'var(--editorial-gold)' }}>
                              · 错题
                            </span>
                          ) : null}
                        </div>
                      </td>
                      <td className="min-w-0">
                        <div className="line-clamp-2 text-[13.5px] font-medium break-words" style={{ color: 'var(--text-primary)' }}>
                          {q.stem.replace(/!\[([^\]]*)\]\(\/assets\/diagrams\/[^)]+\)/g, (_, alt) => (alt ? ` [图：${alt}] ` : ' [附图] '))}
                        </div>
                        {q.sourceRef && (
                          <div className="mt-1 truncate text-[11px]" style={{ color: 'var(--text-muted)' }} title={q.sourceRef}>
                            {q.sourceRef}
                          </div>
                        )}
                      </td>
                      <td className="space-y-1">
                        <div
                          className="line-clamp-2 text-xs leading-snug break-words"
                          style={{ color: 'var(--text-secondary)' }}
                          title={q.chapter}
                        >
                          {q.chapter}
                        </div>
                        <DifficultyBadge difficulty={q.difficulty} />
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onPreviewQuestion(q)}
                          className="btn-ghost p-1.5"
                          aria-label="查看完整题目与解析"
                          title="查看完整题目与解析"
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditQuestion(q)}
                          className="btn-ghost p-1.5"
                          aria-label="编辑题目"
                          title="编辑题目"
                        >
                          <PencilSimple size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteQuestion(q.id)}
                          className="btn-ghost p-1.5"
                          style={{ color: 'var(--danger)' }}
                          aria-label="删除题目"
                          title="删除题目"
                        >
                          <Trash size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            /* Editorial Reading Paper Sheet (Study Mode / Self-Test Mode) */
            <div className="surface-card px-5 py-6 sm:px-8 sm:py-7">
              {/* Document-style Sheet Header (Matches PDF Section Opener) */}
              <div
                className="mb-6 border-b pb-4"
                style={{ borderColor: 'var(--border-default)' }}
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2 className="m-0 text-xl font-bold tracking-tight sm:text-2xl" style={{ color: 'var(--text-primary)' }}>
                      {mode === 'study' ? '答案与逐题解析' : '纯题自测阅读'}
                    </h2>
                    <p className="mt-1 m-0 text-xs" style={{ color: 'var(--text-muted)' }}>
                      {activeBank ? activeBank.name : `${courseName} · 全部题库`}
                      {' · '}
                      {mode === 'study'
                        ? '点击题号可临时隐去单题答案自查；点击标签可按考点速筛。'
                        : '默认隐藏答案，点击题号或选项即可原地展开同题解析。'}
                    </p>
                  </div>
                  <div className="no-print flex items-center gap-2">
                    <Badge variant="neutral">共 {totalQuestions} 题</Badge>
                    <button
                      type="button"
                      onClick={() =>
                        handleModeChange(mode === 'study' ? 'self_test' : 'study')
                      }
                      className="text-xs font-semibold hover:underline"
                      style={{ color: 'var(--accent)' }}
                    >
                      {mode === 'study' ? '切至纯题自测 →' : '切至完整解析 →'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Grouped Sections */}
              <div className="space-y-8">
                {sections.map((sec) => (
                  <section key={sec.id} id={sec.id} className="editorial-section-anchor">
                    <div className="mb-4">
                      <h3
                        className="m-0 text-[17px] font-bold tracking-tight"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {sec.title}
                      </h3>
                      <p className="mt-0.5 m-0 text-xs" style={{ color: 'var(--text-muted)' }}>
                        {sec.subtitle}
                      </p>
                    </div>

                    <div>
                      {sec.items.map(({ question: q, globalIndex }) => {
                        const revealed =
                          mode === 'study'
                            ? !hiddenInStudy.has(q.id)
                            : revealedInSelfTest.has(q.id);
                        return (
                          <QuestionEditorialCard
                            key={q.id}
                            question={q}
                            globalIndex={(page - 1) * pageSize + globalIndex}
                            mode={mode}
                            revealed={revealed}
                            highlighted={highlightedId === q.id}
                            onToggleReveal={handleToggleReveal}
                            onFilterTag={handleFilterTag}
                            onEdit={onEditQuestion}
                            onDelete={onDeleteQuestion}
                            onCopy={handleCopyQuestion}
                          />
                        );
                      })}
                    </div>
                  </section>
                ))}
              </div>
            </div>
          )}

          {/* Pagination (40 rows/page in table mode, or >1000 items in reading mode) */}
          {displayTotalPages > 1 && (
            <div className="no-print mt-4 flex items-center justify-between text-xs">
              <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                第 {displayPage} / {displayTotalPages} 页 · 共 {totalQuestions} 题
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={displayPage <= 1}
                  onClick={() => {
                    if (mode === 'table') {
                      setTablePage((p) => Math.max(1, p - 1));
                    } else {
                      setPage((p) => Math.max(1, p - 1));
                    }
                    const el = readingAreaRef.current;
                    if (el) {
                      el.scrollIntoView({ behavior: 'instant' as ScrollBehavior, block: 'start' });
                    } else {
                      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
                    }
                  }}
                  className="btn-secondary px-3 py-1 text-xs"
                >
                  上一页
                </button>
                <button
                  type="button"
                  disabled={displayPage >= displayTotalPages}
                  onClick={() => {
                    if (mode === 'table') {
                      setTablePage((p) => Math.min(tableTotalPages, p + 1));
                    } else {
                      setPage((p) => Math.min(apiTotalPages, p + 1));
                    }
                    const el = readingAreaRef.current;
                    if (el) {
                      el.scrollIntoView({ behavior: 'instant' as ScrollBehavior, block: 'start' });
                    } else {
                      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
                    }
                  }}
                  className="btn-secondary px-3 py-1 text-xs"
                >
                  下一页
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right Sticky Jump & Number Navigator (persistent across study / self_test / table) */}
        <QuestionNavigatorRail
          sections={sections}
          questions={questions}
          activeQuestionId={activeQuestionId}
          activeDisplayNo={activeQuestionInfo?.displayNo || ''}
          activeIndex={activeQuestionInfo?.indexInList || 0}
          totalQuestions={totalQuestions}
          mode={mode}
          allRevealed={allRevealed}
          hasActiveFilters={hasActiveFilters}
          activeFilterCount={activeFilterCount}
          hasBankFilter={Boolean(filterBankId)}
          creatingPractice={creatingPractice}
          isInReadingZone={isInReadingZone}
          drawerOpen={navDrawerOpen}
          onDrawerOpenChange={setNavDrawerOpen}
          onJumpByQuery={handleJumpByQuery}
          onJumpToId={handleJumpToQuestion}
          onClearFiltersAndJump={handleClearFiltersAndJump}
          onReturnToSelection={handleReturnToSelection}
          onOpenFilterDrawer={() => setFilterDrawerOpen(true)}
          onModeChange={(nextMode) => handleModeChange(nextMode)}
          onToggleRevealAll={handleToggleRevealAll}
          onStartFilteredPractice={handleStartFilteredPractice}
        />
      </div>
    </div>
  );
};
