import {
  ReactNode,
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react';

export type ThemeMode = 'midnight' | 'dark' | 'light';

interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (mode: ThemeMode) => void;
  largeText: boolean;
  setLargeText: (enabled: boolean) => void;
  highContrast: boolean;
  setHighContrast: (enabled: boolean) => void;
  reduceMotion: boolean;
  setReduceMotion: (enabled: boolean) => void;
  logoSrc: string;
}

const THEME_STORAGE_KEY = 'zoumforex_theme_mode';
const LARGE_TEXT_KEY = 'zoumforex_a11y_large_text';
const HIGH_CONTRAST_KEY = 'zoumforex_a11y_high_contrast';
const REDUCE_MOTION_KEY = 'zoumforex_a11y_reduce_motion';

export const LOGO_DARK_MODE =
  '/assets/aistudio/file_000000006ca48211b8afffe4a2d0e898_0f3f5494.png';
export const LOGO_LIGHT_MODE =
  '/assets/aistudio/file_00000000dd7482078e5bad0b95436369_a418e426.png';

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readStoredTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'midnight';
  const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  if (stored === 'midnight' || stored === 'dark' || stored === 'light') {
    return stored;
  }
  return 'midnight';
}

function readStoredBool(key: string): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(key) === 'true';
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<ThemeMode>(readStoredTheme);
  const [largeText, setLargeText] = useState<boolean>(() => readStoredBool(LARGE_TEXT_KEY));
  const [highContrast, setHighContrast] = useState<boolean>(() =>
    readStoredBool(HIGH_CONTRAST_KEY)
  );
  const [reduceMotion, setReduceMotion] = useState<boolean>(() =>
    readStoredBool(REDUCE_MOTION_KEY)
  );

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'theme-midnight', 'theme-dark', 'theme-light');

    if (theme === 'midnight') {
      root.classList.add('dark', 'theme-midnight');
    } else if (theme === 'dark') {
      root.classList.add('dark', 'theme-dark');
    } else {
      root.classList.add('theme-light');
    }

    root.dataset.theme = theme;
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.fontSize = largeText ? '112.5%' : '';
    window.localStorage.setItem(LARGE_TEXT_KEY, String(largeText));
  }, [largeText]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('zf-high-contrast', highContrast);
    window.localStorage.setItem(HIGH_CONTRAST_KEY, String(highContrast));
  }, [highContrast]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('zf-reduce-motion', reduceMotion);
    window.localStorage.setItem(REDUCE_MOTION_KEY, String(reduceMotion));
  }, [reduceMotion]);

  const logoSrc = theme === 'light' ? LOGO_LIGHT_MODE : LOGO_DARK_MODE;

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme,
        largeText,
        setLargeText,
        highContrast,
        setHighContrast,
        reduceMotion,
        setReduceMotion,
        logoSrc,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return ctx;
}
