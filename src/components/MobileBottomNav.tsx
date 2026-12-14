import { motion } from 'motion/react';
import { BookOpen, Home, MessageSquare, Radio, User } from 'lucide-react';
import { useZoumForex } from '../context/ZoumForexContext';

interface MobileBottomNavProps {
  activeSection: string;
  onSelectSection: (sectionId: string) => void;
  onOpenAccount: () => void;
}

export function MobileBottomNav({
  activeSection,
  onSelectSection,
  onOpenAccount,
}: MobileBottomNavProps) {
  const { user, isAdmin, liveStatus } = useZoumForex();

  const items = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'free-courses', label: 'Courses', icon: BookOpen },
    { id: 'live', label: 'Live', icon: Radio },
    { id: 'chat', label: 'Chat', icon: MessageSquare },
    { id: 'account', label: isAdmin ? 'Admin' : 'Profile', icon: User },
  ];

  return (
    <div className="pointer-events-none fixed right-0 bottom-3 left-0 z-40 px-4 md:hidden">
      <nav
        aria-label="Mobile bottom navigation"
        className="pointer-events-auto mx-auto grid h-14 max-w-md grid-cols-5 items-center rounded-full border border-[var(--zf-glass-border)] bg-[var(--zf-bg-card)]/75 p-1 shadow-[inset_0_1px_1px_rgba(255,255,255,0.22),0_12px_32px_rgba(0,0,0,0.28)] backdrop-blur-2xl backdrop-saturate-150"
      >
        {items.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          const isLiveNow = item.id === 'live' && liveStatus.isLive;
          const isProfilePhoto = item.id === 'account' && Boolean(user?.photoURL);

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                if (item.id === 'account') {
                  onOpenAccount();
                } else {
                  onSelectSection(item.id);
                }
              }}
              className="relative flex min-h-[44px] flex-col items-center justify-center rounded-full px-1 py-1 transition-transform active:scale-95"
            >
              {isActive && (
                <motion.span
                  layoutId="mobile-dock-active-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-full border border-[var(--zf-border-strong)] bg-[#3B82F6]/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] backdrop-blur-md"
                />
              )}

              <span className="relative z-10 flex items-center justify-center">
                {isProfilePhoto && user?.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Profile'}
                    referrerPolicy="no-referrer"
                    className={`h-5 w-5 rounded-full object-cover ${
                      isActive ? 'ring-2 ring-[var(--zf-accent)]' : 'ring-1 ring-[var(--zf-border)]'
                    }`}
                  />
                ) : (
                  <Icon
                    className={`h-[19px] w-[19px] transition-colors ${
                      isActive
                        ? 'text-[var(--zf-accent)]'
                        : isLiveNow
                        ? 'text-rose-500'
                        : 'text-[var(--zf-text-secondary)]'
                    }`}
                    strokeWidth={isActive ? 2.4 : 1.9}
                    aria-hidden="true"
                  />
                )}
              </span>

              <span
                className={`relative z-10 mt-0.5 text-[10px] font-semibold tracking-tight ${
                  isActive
                    ? 'text-[var(--zf-accent)]'
                    : isLiveNow
                    ? 'text-rose-500'
                    : 'text-[var(--zf-text-secondary)]'
                }`}
              >
                {isLiveNow ? 'LIVE' : item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
