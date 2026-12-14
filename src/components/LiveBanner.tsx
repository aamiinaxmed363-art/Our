import { Radio, X } from 'lucide-react';
import { useZoumForex } from '../context/ZoumForexContext';

interface LiveBannerProps {
  onWatchLive: () => void;
}

export function LiveBanner({ onWatchLive }: LiveBannerProps) {
  const { liveStatus, liveToast, dismissLiveToast } = useZoumForex();

  return (
    <>
      {liveStatus.isLive && (
        <div className="border-b border-[var(--zf-border-strong)] bg-[var(--zf-bg-accent-box)] px-4 py-2.5 text-[var(--zf-text-primary)]">
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs sm:text-sm">
              <span className="inline-flex items-center gap-1.5 rounded bg-rose-600 px-2 py-0.5 font-mono text-[11px] font-bold tracking-wider text-white">
                <Radio className="h-3.5 w-3.5" aria-hidden="true" />
                LIVE NOW
              </span>
              <span className="font-semibold text-[var(--zf-text-primary)]">{liveStatus.title}</span>
              <span className="text-[var(--zf-text-secondary)]">
                · {liveStatus.accessLevel === 'premium' ? 'Premium Members Only' : 'Free Access'}
              </span>
            </div>

            <button
              type="button"
              onClick={onWatchLive}
              className="btn-liquid-gold inline-flex min-h-[36px] items-center justify-center px-4 py-1.5 text-xs font-bold whitespace-nowrap shrink-0"
            >
              Watch Live
            </button>
          </div>
        </div>
      )}

      {liveToast && (
        <div
          role="status"
          className="fixed right-4 bottom-20 z-50 max-w-sm rounded-2xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-card)]/90 p-4 text-[var(--zf-text-primary)] shadow-2xl backdrop-blur-2xl md:bottom-6"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-mono text-xs font-bold text-rose-500">LIVE NOW NOTIFICATION</p>
              <p className="mt-1 text-sm font-semibold text-[var(--zf-text-primary)]">
                {liveToast.title}
              </p>
              <p className="mt-0.5 text-xs text-[var(--zf-text-secondary)]">
                Access:{' '}
                {liveToast.accessLevel === 'premium' ? 'Premium members only' : 'Open to everyone'}
              </p>
            </div>
            <button
              type="button"
              aria-label="Dismiss live notification"
              onClick={dismissLiveToast}
              className="btn-liquid-glass inline-flex h-8 w-8 items-center justify-center"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              dismissLiveToast();
              onWatchLive();
            }}
            className="btn-liquid-gold mt-3 inline-flex min-h-[38px] w-full items-center justify-center px-4 py-2 text-xs font-bold"
          >
            Join Live Room Now
          </button>
        </div>
      )}
    </>
  );
}
