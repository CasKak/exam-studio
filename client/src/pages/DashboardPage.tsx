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
  const [busy, setBusy] = useState(false);

  const loadData = async (courseId: string) => {
    if (!courseId) return;
    try {
      const [chRes, bkRes, sessRes] = await Promise.all([
        api.listChapters(courseId),
        api.listBanks(courseId),
        api.listSessions(courseId, 12),
      ]);
      setChapters(chRes.chapters);
      setBanks(bkRes.banks);
      setSessions(sessRes.sessions);
    } catch (err) {
      notify((err as Error).message, 'error');
    }
  };

  useEffect(() => {
    if (activeCourseId) {
      loadData(activeCourseId);
    }
  }, [activeCourseId]);

  const handleQuickMockExam = async () => {
    if (!activeCourse) return;
    setBusy(true);
    try {
      const blueprintId = activeCourse.code === 'SE-2026' ? 'se_final_a' : 'general_balanced';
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
              onClick={() => navigate('/banks')}
              className="btn-secondary"
            >
              <BookOpenText size={16} />
              讲义读题
            </button>
            <button
              type="button"
              disabled={busy || activeCourse.questionCount === 0}
              onClick={handleQuickMockExam}
              className="btn-primary"
            >
              <Play size={15} weight="fill" />
              一键模拟考
            </button>
            <button
              type="button"
              onClick={() => navigate('/practice')}
              className="btn-secondary"
            >
              <SlidersHorizontal size={15} />
              自定义组卷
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
        <div className="flex items-center justify-between">
          <h2 className="m-0 text-base font-bold">最近练习与模拟考记录</h2>
          <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
            未交卷记录可随时继续作答
          </span>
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
