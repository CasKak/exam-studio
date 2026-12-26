import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_APP_SETTINGS,
  type AppSettings,
  type BundleSource,
  type CourseSummary,
  type RuntimeMode,
} from '@shared/types';
import { api } from '../api/client';

interface AppContextValue {
  courses: CourseSummary[];
  activeCourseId: string;
  activeCourse: CourseSummary | null;
  setActiveCourseId: (id: string) => void;
  refreshCourses: () => Promise<CourseSummary[]>;
  settings: AppSettings;
  dataDir: string;
  dbPath: string;
  appVersion: string;
  shellVersion?: string;
  minShellVersion?: string;
  runtimeMode?: RuntimeMode;
  bundleSource?: BundleSource;
  hotUpdateSupported: boolean;
  fallbackNotice?: string;
  repoUrl: string;
  giteeRepoUrl: string;
  githubRepoUrl: string;
  refreshSettings: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  toggleTheme: () => Promise<void>;
  loading: boolean;
}

const AppContext = createContext<AppContextValue | null>(null);

const STORAGE_COURSE_KEY = 'exam_studio_active_course_id';

function applyTheme(theme: AppSettings['theme']): void {
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const useDark = theme === 'dark' || (theme === 'system' && prefersDark);
  document.documentElement.classList.toggle('dark', useDark);
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [activeCourseId, setActiveCourseIdState] = useState<string>(
    () => localStorage.getItem(STORAGE_COURSE_KEY) || '',
  );
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [dataDir, setDataDir] = useState('');
  const [dbPath, setDbPath] = useState('');
  const [appVersion, setAppVersion] = useState('');
  const [shellVersion, setShellVersion] = useState<string | undefined>(undefined);
  const [minShellVersion, setMinShellVersion] = useState<string | undefined>(undefined);
  const [runtimeMode, setRuntimeMode] = useState<RuntimeMode | undefined>(undefined);
  const [bundleSource, setBundleSource] = useState<BundleSource | undefined>(undefined);
  const [hotUpdateSupported, setHotUpdateSupported] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState<string | undefined>(undefined);
  const [repoUrl, setRepoUrl] = useState('');
  const [giteeRepoUrl, setGiteeRepoUrl] = useState('');
  const [githubRepoUrl, setGithubRepoUrl] = useState('');
  const [loading, setLoading] = useState(true);

  const setActiveCourseId = useCallback((id: string) => {
    setActiveCourseIdState(id);
    localStorage.setItem(STORAGE_COURSE_KEY, id);
  }, []);

  const refreshCourses = useCallback(async () => {
    const res = await api.listCourses();
    setCourses(res.courses);
    setActiveCourseIdState((prev) => {
      if (prev && res.courses.some((c) => c.id === prev)) return prev;
      const firstId = res.courses[0]?.id || '';
      if (firstId) localStorage.setItem(STORAGE_COURSE_KEY, firstId);
      return firstId;
    });
    return res.courses;
  }, []);

  const refreshSettings = useCallback(async () => {
    const res = await api.getSettings();
    setSettings(res.settings);
    setDataDir(res.dataDir);
    setDbPath(res.dbPath);
    if (res.appVersion) setAppVersion(res.appVersion);
    setShellVersion(res.shellVersion);
    setMinShellVersion(res.minShellVersion);
    setRuntimeMode(res.runtimeMode);
    setBundleSource(res.bundleSource);
    setHotUpdateSupported(Boolean(res.hotUpdateSupported));
    setFallbackNotice(res.fallbackNotice);
    if (res.repoUrl) setRepoUrl(res.repoUrl);
    if (res.giteeRepoUrl) setGiteeRepoUrl(res.giteeRepoUrl);
    if (res.githubRepoUrl) setGithubRepoUrl(res.githubRepoUrl);
    applyTheme(res.settings.theme);
  }, []);

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    const res = await api.updateSettings(patch);
    setSettings(res.settings);
    applyTheme(res.settings.theme);
    return res.settings;
  }, []);

  const toggleTheme = useCallback(async () => {
    const isDarkNow = document.documentElement.classList.contains('dark');
    await updateSettings({ theme: isDarkNow ? 'light' : 'dark' });
  }, [updateSettings]);

  useEffect(() => {
    Promise.all([refreshCourses(), refreshSettings()])
      .catch((err) => console.error('Initial load failed:', err))
      .finally(() => setLoading(false));
  }, [refreshCourses, refreshSettings]);

  const activeCourse = useMemo(
    () => courses.find((c) => c.id === activeCourseId) || courses[0] || null,
    [courses, activeCourseId],
  );

  return (
    <AppContext.Provider
      value={{
        courses,
        activeCourseId: activeCourse?.id || '',
        activeCourse,
        setActiveCourseId,
        refreshCourses,
        settings,
        dataDir,
        dbPath,
        appVersion,
        shellVersion,
        minShellVersion,
        runtimeMode,
        bundleSource,
        hotUpdateSupported,
        fallbackNotice,
        repoUrl,
        giteeRepoUrl,
        githubRepoUrl,
        refreshSettings,
        updateSettings,
        toggleTheme,
        loading,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
