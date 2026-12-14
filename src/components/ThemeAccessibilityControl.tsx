import { useEffect, useRef, useState } from 'react';
import { Accessibility, Check, Moon, Sparkles, Sun } from 'lucide-react';
import { ThemeMode, useTheme } from '../context/ThemeContext';

const THEME_OPTIONS: Array<{
  id: ThemeMode;
  label: string;
  description: string;
  icon: typeof Moon;
}> = [
  {
    id: 'midnight',
    label: 'Midnight',
    description: 'Deep navy & electric blue',
    icon: Sparkles,
  },
  {
    id: 'dark',
    label: 'Dark',
    description: 'Obsidian neutral dark',
    icon: Moon,
  },
  {
    id: 'light',
    label: 'Light',
    description: 'Crisp high-contrast daylight',
    icon: Sun,
  },
];

export function ThemeAccessibilityControl() {
  const {
    theme,
    setTheme,
    largeText,
    setLargeText,
    highContrast,
    setHighContrast,
    reduceMotion,
    setReduceMotion,
  } = useTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const ActiveIcon = theme === 'light' ? Sun : theme === 'dark' ? Moon : Sparkles;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Accessibility and theme settings (Current: ${theme})`}
        onClick={() => setOpen((prev) => !prev)}
        className="btn-liquid-glass inline-flex h-8 min-h-[32px] items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]"
      >
        <ActiveIcon className="h-3.5 w-3.5 text-[var(--zf-accent)]" aria-hidden="true" />
        <span className="hidden sm:inline capitalize">{theme}</span>
        <Accessibility className="h-3.5 w-3.5 opacity-80" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Accessibility and Theme Options"
          className="absolute right-0 z-50 mt-2 w-72 rounded-2xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-card)] p-4 text-[var(--zf-text-primary)] shadow-2xl"
        >
          <div className="flex items-center justify-between border-b border-[var(--zf-border)] pb-2.5">
            <span className="font-display text-xs font-bold tracking-wide text-[var(--zf-accent)]">
              Accessibility &amp; Theme
            </span>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-xs font-medium text-[var(--zf-text-muted)] hover:text-[var(--zf-text-primary)]"
            >
              Done
            </button>
          </div>

          <div className="mt-3">
            <p className="text-[11px] font-semibold text-[var(--zf-text-muted)]">
              Color Theme (2 Dark Options + Light)
            </p>
            <div role="radiogroup" aria-label="Color Theme" className="mt-2 space-y-1.5">
              {THEME_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const selected = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setTheme(opt.id)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6] ${
                      selected
                        ? 'border-[#3B82F6] bg-[#3B82F6]/15 text-[var(--zf-text-primary)]'
                        : 'border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] text-[var(--zf-text-secondary)] hover:border-[#3B82F6]/45'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0 text-[var(--zf-accent)]" aria-hidden="true" />
                      <div>
                        <p className="text-xs font-bold">{opt.label}</p>
                        <p className="text-[11px] text-[var(--zf-text-muted)]">
                          {opt.description}
                        </p>
                      </div>
                    </div>
                    {selected && (
                      <Check className="h-4 w-4 shrink-0 text-[var(--zf-accent)]" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 space-y-2 border-t border-[var(--zf-border)] pt-3">
            <p className="text-[11px] font-semibold text-[var(--zf-text-muted)]">
              Accessibility Controls
            </p>

            <button
              type="button"
              role="switch"
              aria-checked={largeText}
              onClick={() => setLargeText(!largeText)}
              className="flex w-full items-center justify-between rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] px-3 py-2 text-xs font-medium text-[var(--zf-text-primary)]"
            >
              <span>Larger Text Size</span>
              <span className="font-mono text-[11px] font-bold text-[var(--zf-accent)]">
                {largeText ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={highContrast}
              onClick={() => setHighContrast(!highContrast)}
              className="flex w-full items-center justify-between rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] px-3 py-2 text-xs font-medium text-[var(--zf-text-primary)]"
            >
              <span>High Contrast Borders</span>
              <span className="font-mono text-[11px] font-bold text-[var(--zf-accent)]">
                {highContrast ? 'ON' : 'OFF'}
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={reduceMotion}
              onClick={() => setReduceMotion(!reduceMotion)}
              className="flex w-full items-center justify-between rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] px-3 py-2 text-xs font-medium text-[var(--zf-text-primary)]"
            >
              <span>Reduce Motion</span>
              <span className="font-mono text-[11px] font-bold text-[var(--zf-accent)]">
                {reduceMotion ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
