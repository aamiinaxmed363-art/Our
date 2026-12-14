import { useTheme } from '../context/ThemeContext';
import { useZoumForex } from '../context/ZoumForexContext';
import { ThemeAccessibilityControl } from './ThemeAccessibilityControl';

interface NavbarProps {
  onOpenAuth: () => void;
  onOpenAdmin: () => void;
}

export function Navbar({ onOpenAuth }: NavbarProps) {
  const { logoSrc } = useTheme();
  const { user, isPaidMember, logout } = useZoumForex();

  const navLinks = [
    { label: 'Home', href: '#home' },
    { label: 'Free Courses', href: '#free-courses' },
    { label: 'Premium', href: '#premium-courses' },
    { label: 'Live', href: '#live' },
    { label: 'Analysis', href: '#analysis' },
    { label: 'Chat', href: '#chat' },
  ];

  return (
    <header className="sticky top-2.5 z-40 mx-auto w-[96%] max-w-[1400px] transition-colors duration-200">
      <div className="flex h-11 sm:h-12 items-center justify-between gap-3 rounded-full border border-[var(--zf-border-strong)] bg-[var(--zf-bg-header)]/70 px-4 sm:px-6 shadow-[0_6px_28px_rgba(0,0,0,0.12)] backdrop-blur-2xl">
        <a
          href="#home"
          className="inline-flex items-center gap-2 font-display text-sm sm:text-base font-extrabold tracking-[-0.03em] text-[var(--zf-accent)] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3B82F6]"
        >
          <img
            src={logoSrc}
            alt="ZoumForex logo"
            referrerPolicy="no-referrer"
            className="h-6 w-auto bg-transparent object-contain sm:h-7"
          />
          <span>ZOUMFOREX</span>
        </a>

        <nav
          aria-label="Primary"
          className="hidden md:flex items-center gap-5 lg:gap-7 text-xs font-semibold text-[var(--zf-text-secondary)]"
        >
          {navLinks.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="whitespace-nowrap shrink-0 py-1 transition-colors duration-150 hover:text-[var(--zf-accent)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#3B82F6]"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-1.5 shrink-0 sm:gap-2.5">
          <ThemeAccessibilityControl />

          {user && user.emailVerified ? (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={onOpenAuth}
                className="btn-liquid-glass hidden sm:inline-flex h-8 min-h-[32px] items-center justify-center rounded-full px-3 py-1 text-xs font-semibold text-[var(--zf-accent)] whitespace-nowrap shrink-0"
              >
                {isPaidMember ? 'Premium' : 'Free Tier'}
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                className="btn-liquid-glass hidden lg:inline-flex h-8 min-h-[32px] items-center justify-center rounded-full px-3 py-1 text-xs font-medium whitespace-nowrap shrink-0"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="btn-liquid-gold inline-flex h-8 min-h-[32px] items-center justify-center rounded-full px-3.5 sm:px-4 py-1 text-xs font-bold whitespace-nowrap shrink-0"
            >
              Sign In
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
