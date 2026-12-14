import { FormEvent, useState } from 'react';
import { motion } from 'motion/react';
import { BarChart2, Image as ImageIcon, MessageSquare, Send, Trash2, X } from 'lucide-react';
import { useZoumForex } from '../context/ZoumForexContext';

interface TraderAnalysisSectionProps {
  onOpenAuth: () => void;
}

const FOREX_PAIRS = ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD (Gold)', 'AUDUSD', 'US30', 'BTCUSD', 'EURJPY'];

const PRESET_CHARTS = [
  {
    label: 'EURUSD Long Support Bounce',
    url: 'https://images.unsplash.com/photo-1611974789855-9c2a0a7236a3?auto=format&fit=crop&w=800&q=80',
  },
  {
    label: 'GBPUSD Resistance Rejection',
    url: 'https://images.unsplash.com/photo-1642543492481-44e81e3914a7?auto=format&fit=crop&w=800&q=80',
  },
  {
    label: 'Gold (XAUUSD) Bullish Flag',
    url: 'https://images.unsplash.com/photo-1610375461246-83df859d849d?auto=format&fit=crop&w=800&q=80',
  },
];

export function TraderAnalysisSection({ onOpenAuth }: TraderAnalysisSectionProps) {
  const { user, isAdmin, communityMessages, sendChatMessage, deleteChatMessage } = useZoumForex();

  const [selectedPair, setSelectedPair] = useState('EURUSD');
  const [direction, setDirection] = useState<'LONG' | 'SHORT'>('LONG');
  const [reasonText, setReasonText] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [showImagePicker, setShowImagePicker] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanReason = reasonText.trim();
    if (!cleanReason) {
      setErrorMsg('Fadlan soo qor sharaxaad ku saabsan falanqayntaada (Why this setup?).');
      return;
    }

    setSending(true);
    try {
      // Format structured title prefix: [EURUSD - LONG (Blue/Green)] + Reason + optional photo
      const headerPrefix = `📈 [${selectedPair} — ${direction}]`;
      const fullMessageText = `${headerPrefix}\n\n${cleanReason}`;
      await sendChatMessage(fullMessageText, 'community', imageUrl.trim() || undefined);
      setReasonText('');
      setImageUrl('');
      setShowImagePicker(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to publish setup.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section
      id="analysis"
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
            Publish Pair Analysis, Long &amp; Short Setups.
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[var(--zf-text-secondary)]">
            Select your forex pair, pick Long (Buy) or Short (Sell), explain your reasoning, and
            attach your chart analysis photo.
          </p>
        </div>

        {/* Publish Setup Card */}
        <div className="mt-8 rounded-2xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-card)] p-6 shadow-xl">
          <div className="flex items-center gap-2.5 border-b border-[var(--zf-border)] pb-4">
            <BarChart2 className="h-5 w-5 text-[var(--zf-accent)]" aria-hidden="true" />
            <h3 className="font-display text-base font-bold text-[var(--zf-text-primary)]">
              Create New Trade Analysis Setup
            </h3>
          </div>

          {!user || !user.emailVerified ? (
            <div className="py-8 text-center">
              <p className="text-sm text-[var(--zf-text-secondary)]">
                Sign in to publish your pair analysis, Long/Short direction, and chart screenshots.
              </p>
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={onOpenAuth}
                className="btn-liquid-gold mt-4 inline-flex min-h-[44px] items-center justify-center px-6 py-2.5 text-sm font-bold"
              >
                Sign In to Publish Analysis
              </motion.button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="mt-6 space-y-5">
              {errorMsg && (
                <p role="alert" className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {errorMsg}
                </p>
              )}

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                {/* 1. Select Pair */}
                <div>
                  <label
                    htmlFor="pair-select"
                    className="block text-xs font-semibold text-[var(--zf-text-secondary)]"
                  >
                    1. Select Currency / Asset Pair
                  </label>
                  <select
                    id="pair-select"
                    value={selectedPair}
                    onChange={(e) => setSelectedPair(e.target.value)}
                    className="mt-1.5 h-12 w-full rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-4 text-sm font-bold text-[var(--zf-text-primary)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                  >
                    {FOREX_PAIRS.map((pair) => (
                      <option key={pair} value={pair}>
                        {pair}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 2. Direction: LONG (Blue/Green) vs SHORT (Red) */}
                <div>
                  <label className="block text-xs font-semibold text-[var(--zf-text-secondary)]">
                    2. Select Trade Direction (Long / Short)
                  </label>
                  <div className="mt-1.5 grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setDirection('LONG')}
                      className={`flex h-12 items-center justify-center gap-2 rounded-xl border font-display text-sm font-extrabold transition-all ${
                        direction === 'LONG'
                          ? 'border-emerald-500 bg-emerald-600 text-white shadow-[0_4px_16px_rgba(16,185,129,0.35)]'
                          : 'border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] text-[var(--zf-text-secondary)] hover:border-emerald-400'
                      }`}
                    >
                      <span>📈 LONG (BUY)</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDirection('SHORT')}
                      className={`flex h-12 items-center justify-center gap-2 rounded-xl border font-display text-sm font-extrabold transition-all ${
                        direction === 'SHORT'
                          ? 'border-rose-500 bg-rose-600 text-white shadow-[0_4px_16px_rgba(225,29,72,0.35)]'
                          : 'border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] text-[var(--zf-text-secondary)] hover:border-rose-400'
                      }`}
                    >
                      <span>📉 SHORT (SELL)</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* 3. Reason / Explanation */}
              <div>
                <label
                  htmlFor="reason-input"
                  className="block text-xs font-semibold text-[var(--zf-text-secondary)]"
                >
                  3. Sharaxaxaadda Sababta (Why this setup? Entry, TP, SL &amp; Market Structure)
                </label>
                <textarea
                  id="reason-input"
                  required
                  rows={4}
                  value={reasonText}
                  onChange={(e) => setReasonText(e.target.value)}
                  placeholder="Share your technical reasoning e.g., Price rejected key daily support zone at 1.0850, forming double bottom with bullish RSI divergence..."
                  className="mt-1.5 w-full rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-input)] p-4 text-sm text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                />
              </div>

              {/* 4. Chart Photo Attachment */}
              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-[var(--zf-text-secondary)]">
                    4. Attach Chart Analysis Photo (Optional)
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowImagePicker((prev) => !prev)}
                    className="text-xs font-semibold text-[var(--zf-accent)] hover:underline"
                  >
                    {showImagePicker ? 'Close Gallery' : 'Pick Sample Chart / Add URL'}
                  </button>
                </div>

                {imageUrl && (
                  <div className="mt-2.5 flex items-center justify-between rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] p-2.5">
                    <div className="flex items-center gap-3">
                      <img
                        src={imageUrl}
                        alt="Chart preview"
                        className="h-12 w-16 rounded object-cover"
                      />
                      <span className="text-xs font-medium text-[var(--zf-text-primary)]">
                        Chart Photo Attached Successfully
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
                  <div className="mt-2.5 rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] p-3">
                    <p className="text-xs font-bold text-[var(--zf-text-primary)]">
                      Select sample chart photo or paste direct image URL:
                    </p>
                    <div className="mt-2 grid grid-cols-3 gap-2">
                      {PRESET_CHARTS.map((chart) => (
                        <button
                          key={chart.label}
                          type="button"
                          onClick={() => {
                            setImageUrl(chart.url);
                            setShowImagePicker(false);
                          }}
                          className="group overflow-hidden rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-card)] p-1 text-left hover:border-[var(--zf-accent)]"
                        >
                          <img
                            src={chart.url}
                            alt={chart.label}
                            className="h-16 w-full rounded object-cover"
                          />
                          <p className="mt-1 truncate px-1 text-[10px] font-semibold text-[var(--zf-text-primary)]">
                            {chart.label}
                          </p>
                        </button>
                      ))}
                    </div>
                    <div className="mt-3 flex items-center gap-2">
                      <input
                        type="url"
                        value={imageUrl}
                        onChange={(e) => setImageUrl(e.target.value)}
                        placeholder="Paste image URL (https://...)"
                        className="h-9 flex-1 rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-xs text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowImagePicker(false)}
                        className="btn-liquid-glass px-3 py-1.5 text-xs font-semibold"
                      >
                        Select
                      </button>
                    </div>
                  </div>
                )}
              </div>

              <motion.button
                type="submit"
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                disabled={sending}
                className="btn-liquid-gold inline-flex min-h-[48px] w-full items-center justify-center gap-2 px-6 py-3 text-sm font-bold disabled:opacity-60"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>{sending ? 'Publishing Setup...' : 'Publish Trade Setup to Community Feed'}</span>
              </motion.button>
            </form>
          )}
        </div>

        {/* Live Community Feed of Published Setups */}
        <div className="mt-12">
          <div className="flex items-center justify-between border-b border-[var(--zf-border)] pb-4">
            <h3 className="font-display text-xl font-bold text-[var(--zf-text-primary)]">
              Live Community Trade Feed ({communityMessages.length})
            </h3>
            <span className="text-xs text-[var(--zf-text-muted)]">
              Real-time member analysis &amp; chart breakdowns
            </span>
          </div>

          <div className="mt-6 space-y-4">
            {communityMessages.length === 0 ? (
              <div className="rounded-2xl border border-[var(--zf-border)] bg-[var(--zf-bg-card)] p-12 text-center">
                <BarChart2 className="mx-auto h-10 w-10 text-[var(--zf-text-muted)]" />
                <p className="mt-3 font-display text-base font-bold text-[var(--zf-text-primary)]">
                  No trade setups published yet.
                </p>
                <p className="mt-1 text-xs text-[var(--zf-text-muted)]">
                  Use the form above to share your first EURUSD Long or Short analysis!
                </p>
              </div>
            ) : (
              communityMessages.map((msg) => {
                const isLong = msg.text.includes('— LONG') || msg.text.includes('LONG');
                const isShort = msg.text.includes('— SHORT') || msg.text.includes('SHORT');
                return (
                  <div
                    key={msg.id}
                    className={`rounded-2xl border bg-[var(--zf-bg-card)] p-5 transition-shadow ${
                      isLong
                        ? 'border-emerald-500/40 shadow-[0_4px_20px_rgba(16,185,129,0.08)]'
                        : isShort
                        ? 'border-rose-500/40 shadow-[0_4px_20px_rgba(225,29,72,0.08)]'
                        : 'border-[var(--zf-border)]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--zf-border)] pb-3">
                      <div className="flex items-center gap-2.5">
                        <span
                          className={`inline-flex items-center rounded-full px-3 py-1 font-display text-xs font-extrabold text-white ${
                            isLong ? 'bg-emerald-600' : isShort ? 'bg-rose-600' : 'bg-blue-600'
                          }`}
                        >
                          {isLong ? '📈 LONG SETUP' : isShort ? '📉 SHORT SETUP' : '📊 ANALYSIS'}
                        </span>
                        <span className="font-display text-sm font-bold text-[var(--zf-text-primary)]">
                          {msg.authorName}
                        </span>
                        <span className="font-mono text-[11px] font-semibold text-[var(--zf-accent)]">
                          · {msg.authorTier.toUpperCase()}
                        </span>
                      </div>

                      {(isAdmin || msg.authorId === user?.uid) && (
                        <button
                          type="button"
                          aria-label="Delete setup"
                          onClick={() => void deleteChatMessage(msg.id)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--zf-text-muted)] hover:bg-[var(--zf-glass-hover)] hover:text-rose-500"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>

                    <div className="mt-4 whitespace-pre-wrap text-sm leading-relaxed text-[var(--zf-text-secondary)]">
                      {msg.text}
                    </div>

                    {msg.imageUrl && (
                      <div className="mt-4 overflow-hidden rounded-xl border border-[var(--zf-border)] bg-black/40">
                        <img
                          src={msg.imageUrl}
                          alt="Chart analysis setup"
                          referrerPolicy="no-referrer"
                          className="max-h-[420px] w-full object-cover"
                        />
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
