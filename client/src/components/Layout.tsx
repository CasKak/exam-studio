import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  BookBookmark,
  Books,
  ChartBar,
  Exam,
  GearSix,
  GraduationCap,
  List,
  Moon,
  Plus,
  Sun,
  TreeStructure,
  X,
} from '@phosphor-icons/react';
import { useApp } from '../context/AppContext';

const NAV_ITEMS = [
  { to: '/', label: '复习总览', icon: ChartBar, end: true },
  { to: '/mindmap', label: '知识导图', icon: TreeStructure, end: false },
  { to: '/banks', label: '题库阅读', icon: Books, end: false },
  { to: '/practice', label: '智能组卷', icon: Exam, end: false },
  { to: '/wrong-book', label: '错题本', icon: BookBookmark, end: false },
  { to: '/settings', label: '系统设置', icon: GearSix, end: false },
];

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { courses, activeCourse, activeCourseId, setActiveCourseId, settings, appVersion, toggleTheme } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const isExamFocusRoute = location.pathname.startsWith('/exam/');
  const isDark =
    settings.theme === 'dark' ||
    (settings.theme === 'system' &&
      typeof document !== 'undefined' &&
      document.documentElement.classList.contains('dark'));

  return (
    <div className="min-h-screen flex" style={{ backgroundColor: 'var(--bg-canvas)' }}>
      {/* Desktop Sidebar */}
      {!isExamFocusRoute && (
        <aside
          className="no-print hidden lg:flex lg:w-56 lg:flex-col lg:fixed lg:inset-y-0 border-r z-30"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-default)',
          }}
        >
          <div
            className="flex h-15 items-center gap-2.5 border-b px-4"
            style={{ borderColor: 'var(--border-default)' }}
          >
            <div
              className="flex h-8 w-8 items-center justify-center rounded-md text-white"
              style={{ backgroundColor: 'var(--accent-solid)' }}
            >
              <GraduationCap size={18} weight="fill" />
            </div>
            <div>
              <div className="text-[15px] font-bold tracking-tight leading-tight" style={{ color: 'var(--text-primary)' }}>
                ExamStudio
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                学术讲义 · 题库复习工作台
              </div>
            </div>
          </div>

          <nav className="flex-1 space-y-0.5 px-2.5 py-4" aria-label="主导航">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-md px-3 py-2.5 text-sm transition-colors ${
                    isActive ? 'font-semibold' : 'font-medium hover:bg-[var(--bg-subtle)]'
                  }`
                }
                style={({ isActive }) =>
                  isActive
                    ? {
                        backgroundColor: 'var(--bg-subtle)',
                        color: 'var(--accent)',
                        boxShadow: 'inset 3px 0 0 var(--accent)',
                      }
                    : {
                        color: 'var(--text-secondary)',
                      }
                }
              >
                <span className="flex items-center gap-2.5">
                  <Icon size={17} weight="duotone" />
                  {label}
                </span>
                {to === '/wrong-book' && (activeCourse?.activeWrongCount || 0) > 0 && (
                  <span
                    className="rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums"
                    style={{
                      backgroundColor: 'var(--warning-soft)',
                      color: 'var(--warning)',
                    }}
                  >
                    {activeCourse?.activeWrongCount}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>

          <div
            className="border-t p-3.5 text-xs"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            <div className="flex items-center justify-between">
              <span>离线本地 SQLite</span>
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ backgroundColor: 'var(--accent)' }}
                title="本地服务运行正常"
              />
            </div>
            <div className="mt-1 flex items-center justify-between text-[11px] opacity-85">
              <span>讲义精读 · 自动判卷</span>
              {appVersion && (
                <button
                  type="button"
                  onClick={() => navigate('/settings#updates')}
                  className="rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors hover:bg-[var(--bg-subtle)]"
                  style={{ color: 'var(--accent)' }}
                  title="查看软件版本并检查更新"
                >
                  v{appVersion}
                </button>
              )}
            </div>
          </div>
        </aside>
      )}

      {/* Mobile Drawer */}
      {mobileOpen && !isExamFocusRoute && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
          onClick={() => setMobileOpen(false)}
        >
          <aside
            className="flex h-full w-64 flex-col border-r"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-default)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="flex h-16 items-center justify-between border-b px-4"
              style={{ borderColor: 'var(--border-default)' }}
            >
              <div className="flex items-center gap-2 font-bold">
                <GraduationCap size={20} weight="fill" style={{ color: 'var(--accent)' }} />
                ExamStudio
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="btn-ghost p-1.5"
                aria-label="关闭导航菜单"
              >
                <X size={18} />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
                <NavLink
                  key={to}
                  to={to}
                  end={end}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium"
                  style={({ isActive }) =>
                    isActive
                      ? { backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }
                      : { color: 'var(--text-secondary)' }
                  }
                >
                  <span className="flex items-center gap-2.5">
                    <Icon size={18} weight="duotone" />
                    {label}
                  </span>
                </NavLink>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className={`flex flex-1 flex-col min-w-0 ${!isExamFocusRoute ? 'lg:pl-56' : ''}`}>
        {!isExamFocusRoute && (
          <header
            className="no-print sticky top-0 z-20 flex h-15 items-center justify-between gap-3 border-b px-4 sm:px-6"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-default)',
            }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="btn-ghost p-2 lg:hidden"
                aria-label="打开导航菜单"
              >
                <List size={20} />
              </button>

              <div className="flex items-center gap-2 min-w-0">
                <span className="hidden text-xs font-medium sm:inline" style={{ color: 'var(--text-muted)' }}>
                  当前课程
                </span>
                <div className="relative flex items-center">
                  <span
                    className="pointer-events-none absolute left-2.5 h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: activeCourse?.color || '#2563EB' }}
                  />
                  <select
                    aria-label="切换当前课程"
                    value={activeCourseId}
                    onChange={(e) => setActiveCourseId(e.target.value)}
                    className="input-field py-1.5 pl-7 pr-8 text-sm font-semibold max-w-[240px] sm:max-w-[300px]"
                  >
                    {courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}（{c.questionCount} 题）
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/banks?action=new-course')}
                  className="btn-ghost hidden sm:inline-flex text-xs"
                  title="创建新课程"
                >
                  <Plus size={14} weight="bold" />
                  新课程
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => navigate('/banks?tab=import')}
                className="btn-secondary hidden md:inline-flex py-1.5 text-xs"
              >
                导入题库
              </button>
              <button
                type="button"
                onClick={toggleTheme}
                className="btn-secondary p-2"
                aria-label={isDark ? '切换到浅色模式' : '切换到深色模式'}
                title={isDark ? '切换到浅色模式' : '切换到深色模式'}
              >
                {isDark ? <Sun size={17} weight="bold" /> : <Moon size={17} weight="bold" />}
              </button>
            </div>
          </header>
        )}

        <main className={isExamFocusRoute ? 'flex-1' : 'mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8'}>
          {children}
        </main>
      </div>
    </div>
  );
};
