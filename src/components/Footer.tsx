import { ThemeMode, useTheme } from '../context/ThemeContext';

export function Footer() {
  const { theme, setTheme, logoSrc } = useTheme();
  const themes: Array<{ id: ThemeMode; label: string }> = [
    { id: 'midnight', label: 'Midnight' },
    { id: 'dark', label: 'Dark' },
    { id: 'light', label: 'Light' },
  ];

  return (
    <footer className="bg-[var(--zf-bg-canvas)] pt-12 pb-24 text-[var(--zf-text-muted)] md:pb-12">
      <div className="mx-auto max-w-[1280px] px-4 sm:px-8">
        <div className="flex flex-col justify-between gap-8 border-b border-[var(--zf-border)] pb-8 md:flex-row md:items-center">
          <div>
            <a
              href="#home"
              className="inline-flex items-center gap-2 font-display text-lg font-extrabold tracking-[-0.03em] text-[var(--zf-accent)]"
            >
              <img
                src={logoSrc}
                alt="ZoumForex logo"
                referrerPolicy="no-referrer"
                className="h-8 w-auto bg-transparent object-contain"
              />
              <span>ZOUMFOREX</span>
            </a>
            <p className="mt-1.5 text-xs text-[var(--zf-text-muted)]">
              Forex Trading Education · Placeholder Portal (www.zoumforex.com)
            </p>
          </div>

          <nav
            aria-label="Footer"
            className="flex flex-wrap items-center gap-6 text-xs font-medium text-[var(--zf-text-secondary)]"
          >
            <a href="#home" className="hover:text-[var(--zf-accent)]">
              Home
            </a>
            <a href="#free-courses" className="hover:text-[var(--zf-accent)]">
              Free Courses
            </a>
            <a href="#premium-courses" className="hover:text-[var(--zf-accent)]">
              Premium Courses
            </a>
            <a href="#live" className="hover:text-[var(--zf-accent)]">
              Live
            </a>
            <a href="#chat" className="hover:text-[var(--zf-accent)]">
              Chat
            </a>
            <a href="#coaching" className="hover:text-[var(--zf-accent)]">
              Coaching
            </a>
            <a href="#support" className="hover:text-[var(--zf-accent)]">
              Support &amp; FAQ
            </a>
          </nav>
        </div>

        <div className="mt-8 space-y-4 text-xs leading-relaxed text-[var(--zf-text-muted)]">
          <p>
            Trading Risk Warning: Foreign exchange trading on margin carries a high level of risk
            and may not be suitable for all investors. Before deciding to trade foreign exchange,
            carefully consider your objectives, experience level, and risk tolerance. ZoumForex
            provides educational content only and makes no promises or guarantees of profit.
          </p>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <span>© {new Date().getFullYear()} ZoumForex. All rights reserved.</span>

            <div
              role="group"
              aria-label="Theme switcher"
              className="flex items-center gap-1.5"
            >
              <span className="mr-1 text-[11px] font-medium">Theme:</span>
              {themes.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={theme === t.id}
                  onClick={() => setTheme(t.id)}
                  className={`min-h-[32px] px-3 py-1 text-[11px] font-semibold ${
                    theme === t.id ? 'btn-liquid-gold' : 'btn-liquid-glass'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <span>Placeholder Support Email: support@zoumforex.com</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
