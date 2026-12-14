import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { AppState, Platform, useColorScheme } from 'react-native';
import type { ImageSource } from 'expo-image';
import bundledEnJson from '../../../data/content_en.json';
import bundledTeJson from '../../../data/content_te.json';
import bundledManifestJson from '../../../data/manifest.json';
import type {
  Language,
  ShrineDataset,
  ShrineManifest,
  ShrinePage,
} from '../types/shrine';
import { BUNDLED_ASSETS } from './bundledAssets';

const STORAGE_KEYS = {
  language: 'shrine_lang_v1',
  themeMode: 'shrine_theme_mode_v1',
  bookmarks: 'shrine_bookmarks_v1',
  fontScale: 'shrine_font_scale_v1',
  remoteManifest: 'shrine_remote_manifest_v1',
  remoteTe: 'shrine_remote_te_v1',
  remoteEn: 'shrine_remote_en_v1',
};

export type ThemeMode = 'system' | 'light' | 'dark';

const ENV_DATA_BASE_URL = (process.env.EXPO_PUBLIC_DATA_BASE_URL || '').replace(
  /\/+$/,
  ''
);

const BUNDLED_MANIFEST = bundledManifestJson as ShrineManifest;
const BUNDLED_TE = bundledTeJson as ShrineDataset;
const BUNDLED_EN = bundledEnJson as ShrineDataset;

interface ShrineContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  toggleLanguage: () => Language;
  themeMode: ThemeMode;
  isDark: boolean;
  setThemeMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
  getPairedPageId: (pageId: string) => string | null;
  manifest: ShrineManifest;
  pagesTe: ShrinePage[];
  pagesEn: ShrinePage[];
  activePages: ShrinePage[];
  getPageById: (id: string) => ShrinePage | undefined;
  bookmarks: string[];
  isBookmarked: (id: string) => boolean;
  toggleBookmark: (id: string) => void;
  fontScale: number;
  setFontScale: (next: number) => void;
  syncing: boolean;
  syncNow: () => Promise<boolean>;
  resolveAsset: (filename?: string | null) => ImageSource | number | null;
}

const ShrineContext = createContext<ShrineContextValue | null>(null);

export function ShrineProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [language, setLanguageState] = useState<Language>('te');
  const [themeMode, setThemeModeState] = useState<ThemeMode>('system');
  const [manifest, setManifest] = useState<ShrineManifest>(BUNDLED_MANIFEST);
  const [teData, setTeData] = useState<ShrineDataset>(BUNDLED_TE);
  const [enData, setEnData] = useState<ShrineDataset>(BUNDLED_EN);
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const [fontScale, setFontScaleState] = useState<number>(1);
  const [syncing, setSyncing] = useState<boolean>(false);

  const dataBaseUrl = ENV_DATA_BASE_URL;

  // Hydrate persisted preferences + cached remote updates on startup
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const [
          savedLang,
          savedTheme,
          savedBookmarks,
          savedScale,
          cachedManifest,
          cachedTe,
          cachedEn,
        ] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.language),
          AsyncStorage.getItem(STORAGE_KEYS.themeMode),
          AsyncStorage.getItem(STORAGE_KEYS.bookmarks),
          AsyncStorage.getItem(STORAGE_KEYS.fontScale),
          AsyncStorage.getItem(STORAGE_KEYS.remoteManifest),
          AsyncStorage.getItem(STORAGE_KEYS.remoteTe),
          AsyncStorage.getItem(STORAGE_KEYS.remoteEn),
        ]);
        if (!mounted) return;
        if (savedLang === 'te' || savedLang === 'en') setLanguageState(savedLang);
        if (
          savedTheme === 'system' ||
          savedTheme === 'light' ||
          savedTheme === 'dark'
        ) {
          setThemeModeState(savedTheme);
        }
        if (savedBookmarks) setBookmarks(JSON.parse(savedBookmarks));
        if (savedScale) {
          const parsed = Number(savedScale);
          if (!Number.isNaN(parsed) && parsed >= 0.85 && parsed <= 1.5) {
            setFontScaleState(parsed);
          }
        }
        if (cachedManifest && cachedTe && cachedEn) {
          const m = JSON.parse(cachedManifest) as ShrineManifest;
          setManifest(m);
          setTeData(JSON.parse(cachedTe) as ShrineDataset);
          setEnData(JSON.parse(cachedEn) as ShrineDataset);
        }
      } catch {
        // Fallback silently to bundled offline data
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const syncWithBaseUrl = useCallback(
    async (baseUrl: string, currentHash: string): Promise<boolean> => {
      if (!baseUrl) return false;
      setSyncing(true);
      try {
        const cacheBust = `t=${Date.now()}`;
        const mRes = await fetch(`${baseUrl}/manifest.json?${cacheBust}`);
        if (!mRes.ok) throw new Error(`HTTP ${mRes.status}`);
        const remoteManifest = (await mRes.json()) as ShrineManifest;
        if (
          remoteManifest.content_hash &&
          remoteManifest.content_hash === currentHash
        ) {
          setSyncing(false);
          return false;
        }
        const [teRes, enRes] = await Promise.all([
          fetch(`${baseUrl}/content_te.json?${cacheBust}`),
          fetch(`${baseUrl}/content_en.json?${cacheBust}`),
        ]);
        if (!teRes.ok || !enRes.ok) {
          throw new Error('Failed to fetch updated bilingual content');
        }
        const [remoteTe, remoteEn] = (await Promise.all([
          teRes.json(),
          enRes.json(),
        ])) as [ShrineDataset, ShrineDataset];

        setManifest(remoteManifest);
        setTeData(remoteTe);
        setEnData(remoteEn);

        await Promise.all([
          AsyncStorage.setItem(
            STORAGE_KEYS.remoteManifest,
            JSON.stringify(remoteManifest)
          ),
          AsyncStorage.setItem(STORAGE_KEYS.remoteTe, JSON.stringify(remoteTe)),
          AsyncStorage.setItem(STORAGE_KEYS.remoteEn, JSON.stringify(remoteEn)),
        ]);
        setSyncing(false);
        return true;
      } catch {
        setSyncing(false);
        return false;
      }
    },
    []
  );

  const syncNow = useCallback(async () => {
    if (dataBaseUrl) {
      return syncWithBaseUrl(dataBaseUrl, manifest.content_hash);
    }
    // On native iOS/Android without a configured GitHub Raw URL, check the live website
    // announcement banner directly whenever online (skipped on Web due to browser CORS).
    if (Platform.OS !== 'web') {
      try {
        const res = await fetch('https://www.stanthonyshrineguntur.com/');
        if (!res.ok) return false;
        const html = await res.text();
        const regionMatch = html.match(
          /<div[^>]*role="region"[^>]*jsname="NKtjmd"[^>]*>([\s\S]*?)<\/div>/i
        );
        if (regionMatch) {
          const stripped = regionMatch[1]
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          if (stripped && stripped !== manifest.annadanam.te) {
            const nextManifest: ShrineManifest = {
              ...manifest,
              annadanam: { ...manifest.annadanam, te: stripped },
              last_sync_at: new Date().toISOString(),
            };
            setManifest(nextManifest);
            await AsyncStorage.setItem(
              STORAGE_KEYS.remoteManifest,
              JSON.stringify(nextManifest)
            );
            return true;
          }
        }
      } catch {
        // Offline or unreachable; keep cached data
      }
    }
    return false;
  }, [dataBaseUrl, manifest, syncWithBaseUrl]);

  // Auto-check for site updates on launch, foreground resume, and whenever device comes online
  useEffect(() => {
    syncNow();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        syncNow();
      }
    });

    let onlineCleanup: (() => void) | undefined;
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      const onOnline = () => {
        syncNow();
      };
      window.addEventListener('online', onOnline);
      onlineCleanup = () => window.removeEventListener('online', onOnline);
    }

    // Periodic background check & offline recovery retry every 2 minutes while active
    const intervalId = setInterval(() => {
      syncNow();
    }, 120000);

    return () => {
      sub.remove();
      onlineCleanup?.();
      clearInterval(intervalId);
    };
  }, [syncNow]);

  const isDark = useMemo(() => {
    if (themeMode === 'dark') return true;
    if (themeMode === 'light') return false;
    return systemScheme === 'dark';
  }, [themeMode, systemScheme]);

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode);
    AsyncStorage.setItem(STORAGE_KEYS.themeMode, mode).catch(() => {});
  }, []);

  const toggleTheme = useCallback(() => {
    const next: ThemeMode = isDark ? 'light' : 'dark';
    setThemeMode(next);
  }, [isDark, setThemeMode]);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    AsyncStorage.setItem(STORAGE_KEYS.language, lang).catch(() => {});
  }, []);

  const toggleLanguage = useCallback(() => {
    const next: Language = language === 'te' ? 'en' : 'te';
    setLanguage(next);
    return next;
  }, [language, setLanguage]);

  const getPairedPageId = useCallback(
    (pageId: string) => manifest.paired_slugs?.[pageId] ?? null,
    [manifest.paired_slugs]
  );

  const allPagesMap = useMemo(() => {
    const map = new Map<string, ShrinePage>();
    for (const p of teData.pages) map.set(p.id, p);
    for (const p of enData.pages) map.set(p.id, p);
    return map;
  }, [teData.pages, enData.pages]);

  const getPageById = useCallback(
    (id: string) => allPagesMap.get(id),
    [allPagesMap]
  );

  const toggleBookmark = useCallback((id: string) => {
    setBookmarks((prev) => {
      const next = prev.includes(id)
        ? prev.filter((item) => item !== id)
        : [id, ...prev];
      AsyncStorage.setItem(STORAGE_KEYS.bookmarks, JSON.stringify(next)).catch(
        () => {}
      );
      return next;
    });
  }, []);

  const isBookmarked = useCallback(
    (id: string) => bookmarks.includes(id),
    [bookmarks]
  );

  const setFontScale = useCallback((next: number) => {
    const clamped = Math.min(1.45, Math.max(0.85, Number(next.toFixed(2))));
    setFontScaleState(clamped);
    AsyncStorage.setItem(STORAGE_KEYS.fontScale, String(clamped)).catch(
      () => {}
    );
  }, []);

  const resolveAsset = useCallback(
    (filename?: string | null): ImageSource | number | null => {
      if (!filename) return null;
      if (filename === 'shrine-logo.png') {
        return require('../../assets/images/shrine-logo.png');
      }
      if (BUNDLED_ASSETS[filename]) {
        return BUNDLED_ASSETS[filename];
      }
      if (dataBaseUrl) {
        return { uri: `${dataBaseUrl}/assets/${filename}` };
      }
      return null;
    },
    [dataBaseUrl]
  );

  const activePages = language === 'te' ? teData.pages : enData.pages;

  const value = useMemo<ShrineContextValue>(
    () => ({
      language,
      setLanguage,
      toggleLanguage,
      themeMode,
      isDark,
      setThemeMode,
      toggleTheme,
      getPairedPageId,
      manifest,
      pagesTe: teData.pages,
      pagesEn: enData.pages,
      activePages,
      getPageById,
      bookmarks,
      isBookmarked,
      toggleBookmark,
      fontScale,
      setFontScale,
      syncing,
      syncNow,
      resolveAsset,
    }),
    [
      language,
      setLanguage,
      toggleLanguage,
      themeMode,
      isDark,
      setThemeMode,
      toggleTheme,
      getPairedPageId,
      manifest,
      teData.pages,
      enData.pages,
      activePages,
      getPageById,
      bookmarks,
      isBookmarked,
      toggleBookmark,
      fontScale,
      setFontScale,
      syncing,
      syncNow,
      resolveAsset,
    ]
  );

  return (
    <ShrineContext.Provider value={value}>{children}</ShrineContext.Provider>
  );
}

export function useShrine() {
  const ctx = useContext(ShrineContext);
  if (!ctx) throw new Error('useShrine must be used within ShrineProvider');
  return ctx;
}
