import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  BookBookmark,
  BookOpenText,
  Books,
  CheckCircle,
  Clock,
  Exam,
  Play,
  SlidersHorizontal,
  Target,
  Trash,
  TreeStructure,
  UploadSimple,
} from '@phosphor-icons/react';
import type { ChapterStat, ExamSession, QuestionBank } from '@shared/types';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import { useToast } from '../components/Toast';
import { Badge } from '../components/Badge';

const MODE_LABELS: Record<string, string> = {
  mock_exam: '模拟考试',
  type_practice: '题型专项',
  chapter_practice: '章节练习',
  wrong_book: '错题巩固',
};

export const DashboardPage: React.FC = () => {
  const { activeCourse, activeCourseId, refreshCourses } = useApp();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [chapters, setChapters] = useState<ChapterStat[]>([]);
  const [banks, setBanks] = useState<QuestionBank[]>([]);
  const [sessions, setSessions] = useState<ExamSession[]>([]);
  const [totalSessionsCount, setTotalSessionsCount] = useState(0);
  const [showAllSessions, setShowAllSessions] = useState(false);
  const [busy, setBusy] = useState(false);

  const loadData = async (courseId: string, expandAll = false) => {
    if (!courseId) return;
    try {
      const [chRes, bkRes, sessRes] = await Promise.all([
        api.listChapters(courseId),
        api.listBanks(courseId),
        api.listSessions(courseId, expandAll ? 200 : 12),
      ]);
      setChapters(chRes.chapters);
      setBanks(bkRes.banks);
      setSessions(sessRes.sessions);
      setTotalSessionsCount(sessRes.totalCount ?? sessRes.sessions.length);
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  useEffect(() => {
    if (activeCourseId) {
      setShowAllSessions(false);
      loadData(activeCourseId, false);
    }
  }, [activeCourseId]);

  const handleToggleAllSessions = async () => {
    if (!activeCourseId) return;
    const next = !showAllSessions;
    setShowAllSessions(next);
    try {
      const res = await api.listSessions(activeCourseId, next ? 200 : 12);
      setSessions(res.sessions);
      setTotalSessionsCount(res.totalCount ?? res.sessions.length);
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  const handleRetakeSession = async (sessionId: string) => {
    setBusy(true);
    try {
      const res = await api.retakeSession(sessionId);
      await refreshCourses();
      navigate(`/exam/${res.session.id}`);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickMockExam = async (blueprintIdOverride?: string) => {
    if (!activeCourse) return;
    setBusy(true);
    try {
      const blueprintId =
        blueprintIdOverride || (activeCourse.code === 'SE-2026' ? 'se_exam2026_set1' : 'general_balanced');
      const res = await api.createSession({
        courseId: activeCourse.id,
        mode: 'mock_exam',
        feedbackMode: 'after_submit',
        blueprintId,
        strategy: 'unpracticed_first',
      });
      await refreshCourses();
      navigate(`/exam/${res.session.id}`);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleChapterPractice = async (chapter: string) => {
    if (!activeCourse) return;
    setBusy(true);
    try {
      const res = await api.createSession({
        courseId: activeCourse.id,
        title: `${chapter} · 专项练习`,
        mode: 'chapter_practice',
        feedbackMode: 'instant',
        chapters: [chapter],
        limit: 20,
        strategy: 'unpracticed_first',
      });
      await refreshCourses();
      navigate(`/exam/${res.session.id}`);
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    try {
      await api.deleteSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      setTotalSessionsCount((c) => Math.max(0, c - 1));
      await refreshCourses();
      notify('已删除练习记录', 'success');
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  if (!activeCourse) {
    return (
      <div className="surface-card p-10 text-center">
        <p className="text-base font-medium">正在加载课程数据...</p>
      </div>
    );
  }

  const coveragePct =
    activeCourse.questionCount > 0
      ? Math.round((activeCourse.practicedCount / activeCourse.questionCount) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Course Hero Header */}
      <section
        className="surface-card border-l-[3px] p-5 sm:p-6"
        style={{ borderLeftColor: 'var(--accent)' }}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: activeCourse.color }}
              />
              <h1 className="m-0 text-xl font-bold tracking-tight sm:text-2xl" style={{ color: 'var(--text-primary)' }}>
                {activeCourse.name}
              </h1>
              {activeCourse.code && <Badge variant="neutral">{activeCourse.code}</Badge>}
              {activeCourse.isBuiltin && <Badge variant="accent">预置精编库</Badge>}
            </div>
            <p className="m-0 max-w-3xl text-sm" style={{ color: 'var(--text-secondary)' }}>
              {activeCourse.description || '支持多题库包分类管理、讲义式精读、自动组卷、客观与主观离线自动判卷及错题巩固。'}
            </p>
            {banks.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1.5">
                {banks.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => navigate(`/banks?bankId=${encodeURIComponent(b.id)}`)}
                    className="inline-flex items-center gap-1.5 rounded border px-2.5 py-1 text-xs transition-colors hover:border-[var(--accent)]"
                    style={{
                      backgroundColor: 'var(--bg-subtle)',
                      borderColor: 'var(--border-default)',
                      color: 'var(--text-secondary)',
                    }}
                    title={`点击进入阅读「${b.name}」`}
                  >
                    <Books size={13} style={{ color: 'var(--accent)' }} />
                    {b.name}
                    <strong className="tabular-nums" style={{ color: 'var(--text-primary)' }}>
                      {b.questionCount ?? 0} 题
                    </strong>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate('/mindmap')}
              className="btn-secondary"
            >
              <TreeStructure size={16} />
              知识导图
            </button>
            <button
              type="button"
              onClick={() => navigate('/banks')}
              className="btn-secondary"
            >
              <BookOpenText size={16} />
              讲义读题
            </button>
            <button
              type="button"
              disabled={busy || activeCourse.questionCount === 0}
              onClick={() => handleQuickMockExam()}
              className="btn-primary"
            >
              <Play size={15} weight="fill" />
              一键模拟考
            </button>
            <button
              type="button"
              onClick={() => navigate('/practice?mode=chapter_score')}
              className="btn-secondary"
            >
              <SlidersHorizontal size={15} />
              按章节分值组卷
            </button>
          </div>
        </div>
      </section>

      {/* PDF Page 1 Style Divided KPI Stat Strip */}
      <section className="editorial-stat-strip grid-cols-2 rounded-md lg:grid-cols-4">
        <div className="px-4 py-4">
          <div className="flex items-center justify-between text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            <span>总题库量</span>
            <Books size={15} style={{ color: 'var(--accent)' }} />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {activeCourse.questionCount}
            </span>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              题 / {activeCourse.bankCount} 个题库包
            </span>
          </div>
        </div>

        <div className="border-l px-4 py-4" style={{ borderColor: 'var(--border-default)' }}>
          <div className="flex items-center justify-between text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            <span>已练覆盖率</span>
            <Target size={15} style={{ color: 'var(--accent)' }} />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {coveragePct}%
            </span>
            <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {activeCourse.practicedCount} / {activeCourse.questionCount}
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--border-subtle)' }}>
            <div
              className="h-full rounded-full transition-all"
              style={{ width: `${coveragePct}%`, backgroundColor: 'var(--accent)' }}
            />
          </div>
        </div>

        <div className="border-t px-4 py-4 lg:border-l lg:border-t-0" style={{ borderColor: 'var(--border-default)' }}>
          <div className="flex items-center justify-between text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            <span>综合得分率</span>
            <CheckCircle size={15} style={{ color: 'var(--success)' }} />
          </div>
          <div className="mt-2 flex items-baseline gap-1.5">
            <span className="text-2xl font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {activeCourse.practicedCount > 0 ? `${activeCourse.accuracy}%` : '—'}
            </span>
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {activeCourse.sessionCount} 次练习记录
            </span>
          </div>
        </div>

        <div className="border-l border-t px-4 py-4 lg:border-t-0" style={{ borderColor: 'var(--border-default)' }}>
          <div className="flex items-center justify-between text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            <span>待攻克错题</span>
            <BookBookmark size={15} style={{ color: 'var(--editorial-gold)' }} />
          </div>
          <div className="mt-2 flex items-baseline justify-between">
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {activeCourse.activeWrongCount}
              </span>
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>题待巩固</span>
            </div>
            <button
              type="button"
              onClick={() => navigate('/wrong-book')}
              className="text-xs font-semibold hover:underline"
              style={{ color: 'var(--accent)' }}
            >
              去复习
            </button>
          </div>
        </div>
      </section>

      {/* Quick Action Cards */}
      {activeCourse.code === 'SE-2026' && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="m-0 text-base font-bold">考纲 16 章分值精准模拟卷（100 分）</h2>
              <p className="m-0 text-xs" style={{ color: 'var(--text-muted)' }}>
                严格按第 13 章 25 分 · 第 6 章 15 分 · 第 5 章 11 分 · 第 7 章 9 分 · 第 3 章 8 分等权重编排（跳过第 11 章），六套精编卷主观题零重复（含新库卷四～六图示大题卷）
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/practice?mode=chapter_score')}
                className="text-xs font-semibold hover:underline"
                style={{ color: 'var(--accent)' }}
              >
                自定义章节分值组卷 →
              </button>
              <button
                type="button"
                onClick={() => navigate('/practice?mode=mock_exam')}
                className="text-xs font-medium hover:underline"
                style={{ color: 'var(--text-secondary)' }}
              >
                全部蓝图
              </button>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                id: 'se_exam2026_set1',
                tag: '2026真题仿真 · 卷一',
                title: '选20·填10·判10·简答25·综合(3×5+2×10)',
                desc: '前3道5分(选课用例/黑盒7点/CPM) · 压轴2道10分(机票DFD+E-R / 白盒C短路)',
                featured: true,
              },
              {
                id: 'se_exam2026_set2',
                tag: '2026真题仿真 · 卷二',
                title: '选20·填10·判10·简答25·综合(3×5+2×10)',
                desc: '前3道5分(银行用例/事务SC/Stub集成) · 压轴2道10分(ICU DFD+结构图 / 看图白盒)',
                featured: true,
              },
              {
                id: 'se_weighted_dynamic',
                tag: '2026双精准 · 随机卷',
                title: '选20·填10·判10·简答25·综合(3×5+2×10)',
                desc: '同时锁死 2026 题型分值(含3×5+2×10大题梯度)与 16 章考纲权重，无限换题',
                featured: true,
              },
              {
                id: 'se_weighted_set1',
                tag: '精编卷一',
                title: 'UML 建模与黑白盒测试核心卷',
                desc: '选课用例图 · 年级类图 · 白盒路径 + 黑盒边界值 · SCM 基线',
              },
              {
                id: 'se_weighted_set2',
                tag: '精编卷二',
                title: '过程模型与状态/结构化设计卷',
                desc: '瀑布模型 · 自助打印用例 · 状态图 · 逻辑覆盖 · 伪码/三角形 · 关键路径',
              },
              {
                id: 'se_weighted_set3',
                tag: '精编卷三',
                title: '顺序图、集成验证与估算卷',
                desc: '需求规格化 · 耗水日报顺序图 · OO 启发规则 · 桩/驱动集成 · COCOMO',
              },
              {
                id: 'se_weighted_set4',
                tag: '新库卷四',
                title: 'DFD/变换分析与看图白盒覆盖卷',
                desc: 'ICU 患者监护 DFD+结构图 · 病房用例图 · 流程/N-S/PAD · 看图五种逻辑覆盖',
              },
              {
                id: 'se_weighted_set5',
                tag: '新库卷五',
                title: 'UML 全栈建模与伪码结构化卷',
                desc: '银行储蓄用例 · 报刊类图 · 选课顺序图 · 作用域图 · 死分支诊断与 OO 集成',
              },
              {
                id: 'se_weighted_set6',
                tag: '新库卷六',
                title: '新库大题冲刺与高频必背综合卷',
                desc: '教材征订/实验室预约 DFD+E-R · 交替求和 N-S · 内聚/4+1/健壮七点/FP',
              },
            ].map((paper) => (
              <button
                key={paper.id}
                type="button"
                disabled={busy}
                onClick={() => handleQuickMockExam(paper.id)}
                className="surface-card group flex flex-col justify-between gap-2.5 p-4 text-left transition-all hover:border-[var(--accent)] hover:shadow-sm"
                style={paper.featured ? { borderColor: 'var(--accent)', backgroundColor: 'var(--accent-soft)' } : undefined}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={paper.id === 'se_weighted_dynamic' ? 'neutral' : 'accent'}>
                      {paper.tag}
                    </Badge>
                    <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      100 分 / 120 分钟
                    </span>
                  </div>
                  <div className="mt-2 text-sm font-semibold leading-snug" style={{ color: 'var(--text-primary)' }}>
                    {paper.title}
                  </div>
                  <p className="mt-1 m-0 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    {paper.desc}
                  </p>
                </div>
                <div
                  className="flex items-center justify-between pt-1 text-xs font-semibold"
                  style={{ color: 'var(--accent)' }}
                >
                  <span>立即开考</span>
                  <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            title: '按题型专项刷题',
            desc: '单选 / 填空 / 简答 / 综合分类练，支持即时判分',
            icon: Exam,
            accent: 'var(--accent)',
            onClick: () => navigate('/practice?mode=type_practice'),
          },
          {
            title: '按章节与题库包练',
            desc: '精准针对薄弱章节或仅刷未做新题',
            icon: Target,
            accent: 'var(--success)',
            onClick: () => navigate('/practice?mode=chapter_practice'),
          },
          {
            title: '错题本与巩固卷',
            desc: '查看自动收录错题、写笔记并一键生成重练卷',
            icon: BookBookmark,
            accent: 'var(--warning)',
            onClick: () => navigate('/wrong-book'),
          },
          {
            title: 'AI 整理模板导入',
            desc: '复制 AI 整理提示词，快速导入其他课程题库',
            icon: UploadSimple,
            accent: 'var(--accent)',
            onClick: () => navigate('/banks?tab=import'),
          },
        ].map((card) => (
          <button
            key={card.title}
            type="button"
            onClick={card.onClick}
            className="surface-card group flex items-start gap-3.5 p-4 text-left transition-all hover:shadow-sm"
          >
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
              style={{ backgroundColor: 'var(--bg-subtle)', color: card.accent }}
            >
              <card.icon size={20} weight="duotone" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1 text-sm font-semibold">
                <span className="truncate">{card.title}</span>
                <ArrowRight
                  size={14}
                  className="shrink-0 opacity-40 transition-transform group-hover:translate-x-0.5 group-hover:opacity-100"
                />
              </div>
              <p className="mt-1 m-0 text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {card.desc}
              </p>
            </div>
          </button>
        ))}
      </section>

      {/* Chapter Progress Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="m-0 text-base font-bold">章节与专题复习进度</h2>
            <p className="m-0 text-xs" style={{ color: 'var(--text-muted)' }}>
              点击任意章节即可直接开启该章「即时判分」专项练习
            </p>
          </div>
          <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
            共 {chapters.length} 个章节模块
          </span>
        </div>

        {chapters.length === 0 ? (
          <div className="surface-card p-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            当前课程暂无题目，请先前往「题库与导入」添加或上传题库。
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {chapters.map((ch) => {
              const pct = ch.total > 0 ? Math.round((ch.practiced / ch.total) * 100) : 0;
              return (
                <div
                  key={ch.chapter}
                  className="surface-card flex flex-col justify-between gap-3 p-4 transition-colors hover:border-[var(--accent-border)]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="m-0 text-sm font-semibold leading-snug">{ch.chapter}</h3>
                      {ch.wrongActive > 0 && (
                        <Badge variant="danger">{ch.wrongActive} 错题</Badge>
                      )}
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      <span>已练 {ch.practiced} / {ch.total} 题</span>
                      <span>{ch.practiced > 0 ? `得分率 ${ch.accuracy}%` : '未开始'}</span>
                    </div>
                    <div
                      className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full"
                      style={{ backgroundColor: 'var(--bg-subtle)' }}
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          backgroundColor: ch.accuracy >= 80 && ch.practiced > 0 ? 'var(--success)' : 'var(--accent)',
                        }}
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <div className="flex flex-wrap gap-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {ch.byType.single_choice ? <span>单选 {ch.byType.single_choice}</span> : null}
                      {ch.byType.fill_blank ? <span>· 填空 {ch.byType.fill_blank}</span> : null}
                      {ch.byType.true_false ? <span>· 判断 {ch.byType.true_false}</span> : null}
                      {(ch.byType.short_answer || 0) + (ch.byType.comprehensive || 0) + (ch.byType.term_definition || 0) > 0 ? (
                        <span>
                          · 主观 {(ch.byType.short_answer || 0) + (ch.byType.comprehensive || 0) + (ch.byType.term_definition || 0)}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => navigate(`/mindmap?chapter=${encodeURIComponent(ch.chapter)}`)}
                        className="btn-ghost px-2 py-1 text-xs font-medium"
                        style={{ color: 'var(--text-secondary)' }}
                        title="在知识导图中定位本章对应分支"
                      >
                        看导图
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/banks?chapter=${encodeURIComponent(ch.chapter)}`)}
                        className="btn-ghost px-2 py-1 text-xs font-medium"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        看本章题
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleChapterPractice(ch.chapter)}
                        className="btn-ghost px-2 py-1 text-xs font-semibold"
                        style={{ color: 'var(--accent)' }}
                      >
                        练本章
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Sessions */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="m-0 text-base font-bold">
              {showAllSessions ? '全部历史练习与模拟考记录' : '最近练习与模拟考记录'}
            </h2>
            {totalSessionsCount > 0 && (
              <Badge variant="neutral">共 {totalSessionsCount} 条</Badge>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
              未交卷记录可随时继续作答
            </span>
            {totalSessionsCount > 12 && (
              <button
                type="button"
                onClick={handleToggleAllSessions}
                className="text-xs font-semibold hover:underline"
                style={{ color: 'var(--accent)' }}
              >
                {showAllSessions ? '收起至最近 12 条' : `查看全部历史记录（${totalSessionsCount} 条）`}
              </button>
            )}
          </div>
        </div>

        {sessions.length === 0 ? (
          <div className="surface-card p-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            还没有作答记录，点击上方「一键期末模拟考」或任意章节开始第一轮复习吧。
          </div>
        ) : (
          <div className="surface-card overflow-x-auto">
            <table className="editorial-table">
              <thead>
                <tr>
                  <th>试卷名称</th>
                  <th>模式</th>
                  <th>进度 / 成绩</th>
                  <th>时间</th>
                  <th className="text-right">操作</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td className="font-medium" style={{ color: 'var(--text-primary)' }}>{s.title}</td>
                    <td>
                      <Badge variant={s.mode === 'mock_exam' ? 'accent' : 'neutral'}>
                        {MODE_LABELS[s.mode] || s.mode}
                      </Badge>
                    </td>
                    <td className="tabular-nums">
                      {s.status === 'submitted' ? (
                        <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {s.totalScore} / {s.maxScore} 分
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs" style={{ color: 'var(--warning)' }}>
                          <Clock size={14} />
                          进行中（已答 {s.answeredCount}/{s.questionCount}）
                        </span>
                      )}
                    </td>
                    <td className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      {new Date(s.startedAt).toLocaleString('zh-CN', {
                        month: '2-digit',
                        day: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => navigate(`/exam/${s.id}`)}
                          className="btn-secondary px-3 py-1 text-xs"
                        >
                          {s.status === 'submitted' ? '查看解析' : '继续作答'}
                        </button>
                        {s.status === 'submitted' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleRetakeSession(s.id)}
                            className="btn-ghost px-2.5 py-1 text-xs font-medium"
                            style={{ color: 'var(--accent)' }}
                            title="用完全相同的题目与分值重新作答一次"
                          >
                            同卷重考
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteSession(s.id)}
                          className="btn-ghost p-1.5 text-xs"
                          aria-label="删除该条记录"
                          title="删除记录"
                        >
                          <Trash size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
