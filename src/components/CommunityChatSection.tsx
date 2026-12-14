import { FormEvent, useState } from 'react';
import { motion } from 'motion/react';
import { Image as ImageIcon, MessageSquare, Send, Trash2, X } from 'lucide-react';
import { useZoumForex } from '../context/ZoumForexContext';

interface CommunityChatSectionProps {
  onOpenAuth: () => void;
}

const PRESET_ANALYSIS_PHOTOS = [
  {
    label: 'EURUSD Long Setup',
    url: 'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?auto=format&fit=crop&w=800&q=80',
  },
  {
    label: 'GBPUSD Breakout',
    url: 'https://images.unsplash.com/photo-1642543492481-44e81e3914a7?auto=format&fit=crop&w=800&q=80',
  },
  {
    label: 'USDJPY Support Test',
    url: 'https://images.unsplash.com/photo-1590283603385-17ffb3a7f29f?auto=format&fit=crop&w=800&q=80',
  },
  {
    label: 'Gold (XAUUSD) Trend',
    url: 'https://images.unsplash.com/photo-1610375461246-83df859d849d?auto=format&fit=crop&w=800&q=80',
  },
];

export function CommunityChatSection({ onOpenAuth }: CommunityChatSectionProps) {
  const { user, isAdmin, communityMessages, sendChatMessage, deleteChatMessage } =
    useZoumForex();
  const [messageText, setMessageText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [showImagePicker, setShowImagePicker] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmedText = messageText.trim();
    const trimmedImg = imageUrl.trim();
    if (!trimmedText && !trimmedImg) return;

    setSending(true);
    try {
      await sendChatMessage(trimmedText || 'Market analysis setup 📊', 'community', trimmedImg);
      setMessageText('');
      setImageUrl('');
      setShowImagePicker(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to share analysis.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section
      id="chat"
      className="border-b border-[var(--zf-border)] bg-[var(--zf-bg-alt)] py-16 lg:py-20"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-medium text-[var(--zf-accent)]">
            Section 05 · Trader Analysis Floor
          </p>
          <h2
            className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[var(--zf-text-primary)] sm:text-4xl"
            style={{ textWrap: 'balance' }}
          >
            Share EURUSD, Gold &amp; Forex Setups.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[var(--zf-text-secondary)]">
            Post your trade ideas, long/short setups, chart photos, and market observations with
            fellow ZoumForex traders.
          </p>
        </div>

        <div className="mt-8 overflow-hidden rounded-2xl border border-[var(--zf-border)] bg-[var(--zf-bg-card)]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--zf-border)] px-5 py-4">
            <div className="flex items-center gap-2.5">
              <MessageSquare className="h-4 w-4 text-[var(--zf-accent)]" aria-hidden="true" />
              <span className="font-display text-sm font-bold text-[var(--zf-text-primary)]">
                Trader Analysis &amp; Ideas Feed
              </span>
            </div>
            <span className="text-xs text-[var(--zf-text-muted)]">
              EURUSD LONG · GBPUSD · XAUUSD · Forex Charts
            </span>
          </div>

          {!user || !user.emailVerified ? (
            <div className="p-10 text-center">
              <p className="text-sm text-[var(--zf-text-secondary)]">
                Sign in to share your chart analysis, photos, and trade ideas with the community.
              </p>
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={onOpenAuth}
                className="btn-liquid-gold mt-5 inline-flex min-h-[44px] items-center justify-center px-6 py-2.5 text-sm font-bold"
              >
                Sign In to Share Setups
              </motion.button>
            </div>
          ) : (
            <>
              <div className="h-[420px] space-y-4 overflow-y-auto p-5">
                {communityMessages.length === 0 ? (
                  <div className="py-16 text-center">
                    <ImageIcon className="mx-auto h-10 w-10 text-[var(--zf-text-muted)]" />
                    <p className="mt-3 text-sm font-medium text-[var(--zf-text-primary)]">
                      No analysis posts yet.
                    </p>
                    <p className="mt-1 text-xs text-[var(--zf-text-muted)]">
                      Be the first trader to share an EURUSD Long or chart setup below!
                    </p>
                  </div>
                ) : (
                  communityMessages.map((msg) => (
                    <div
                      key={msg.id}
                      className="rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-display font-bold text-[var(--zf-text-primary)]">
                            {msg.authorName}
                          </span>
                          <span className="font-mono text-[11px] font-semibold text-[var(--zf-accent)]">
                            · {msg.authorTier.toUpperCase()}
                          </span>
                        </div>
                        {(isAdmin || msg.authorId === user.uid) && (
                          <button
                            type="button"
                            aria-label="Delete analysis"
                            onClick={() => void deleteChatMessage(msg.id)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[var(--zf-text-muted)] hover:bg-[var(--zf-glass-hover)] hover:text-rose-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <p className="mt-2 text-sm leading-relaxed text-[var(--zf-text-secondary)]">
                        {msg.text}
                      </p>

                      {msg.imageUrl && (
                        <div className="mt-3 overflow-hidden rounded-lg border border-[var(--zf-border)] bg-black/40">
                          <img
                            src={msg.imageUrl}
                            alt="Trader chart analysis"
                            referrerPolicy="no-referrer"
                            className="max-h-[360px] w-full object-cover transition-transform hover:scale-[1.01]"
                          />
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={(e) => void handleSubmit(e)}
                className="border-t border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] p-4"
              >
                {errorMsg && (
                  <p className="mb-2 text-xs font-medium text-rose-600 dark:text-rose-400">
                    {errorMsg}
                  </p>
                )}

                {imageUrl && (
                  <div className="mb-3 flex items-center justify-between rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-card)] p-2.5">
                    <div className="flex items-center gap-3">
                      <img
                        src={imageUrl}
                        alt="Selected analysis preview"
                        className="h-12 w-16 rounded object-cover"
                      />
                      <span className="text-xs font-medium text-[var(--zf-text-primary)]">
                        Chart Photo Attached
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setImageUrl('')}
                      className="text-[var(--zf-text-muted)] hover:text-rose-500"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {showImagePicker && (
                  <div className="mb-3 rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-card)] p-3">
                    <p className="text-xs font-bold text-[var(--zf-text-primary)]">
                      Pick a Sample Chart Analysis Setup or Paste Custom Image URL:
                    </p>
                    <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {PRESET_ANALYSIS_PHOTOS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => {
                            setImageUrl(preset.url);
                            setShowImagePicker(false);
                          }}
                          className="group overflow-hidden rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] p-1 text-left transition-colors hover:border-[var(--zf-accent)]"
                        >
                          <img
                            src={preset.url}
                            alt={preset.label}
                            className="h-20 w-full rounded object-cover"
                          />
                          <p className="mt-1 truncate px-1 text-[11px] font-semibold text-[var(--zf-text-primary)]">
                            {preset.label}
                          </p>
                        </button>
                      ))}
                    </div>
                    <div className="mt-3 flex items-center gap-2">
                      <input
                        type="url"
                        value={imageUrl}
                        onChange={(e) => setImageUrl(e.target.value)}
                        placeholder="Or paste direct image URL (https://...)"
                        className="h-9 flex-1 rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-xs text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowImagePicker(false)}
                        className="btn-liquid-glass px-3 py-1.5 text-xs font-semibold"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    type="text"
                    value={messageText}
                    onChange={(e) => setMessageText(e.target.value)}
                    placeholder="Share analysis e.g. EURUSD Long bounce from 1.0850 support..."
                    maxLength={600}
                    className="h-11 flex-1 rounded-full border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-4 text-sm text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowImagePicker((prev) => !prev)}
                    className="btn-liquid-glass inline-flex min-h-[44px] items-center gap-1.5 px-4 py-2.5 text-xs font-semibold whitespace-nowrap"
                  >
                    <ImageIcon className="h-4 w-4 text-[var(--zf-accent)]" />
                    <span>Attach Photo</span>
                  </button>
                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.97 }}
                    disabled={sending}
                    className="btn-liquid-gold inline-flex min-h-[44px] items-center gap-2 px-5 py-2.5 text-xs font-bold whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>Share Setup</span>
                  </motion.button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
