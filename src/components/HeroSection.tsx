import { useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, GraduationCap, Radio } from 'lucide-react';
import { useZoumForex } from '../context/ZoumForexContext';

interface HeroSectionProps {
  onStartLearning: () => void;
  onGoToLive: () => void;
}

export function HeroSection({ onStartLearning, onGoToLive }: HeroSectionProps) {
  const { liveStatus } = useZoumForex();
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <section
      id="home"
      className="border-b border-[var(--zf-border)] bg-[var(--zf-bg-canvas)] pt-12 pb-16 sm:pt-16 sm:pb-20"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-8">
        <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="flex flex-col justify-between lg:col-span-6">
            <div>
              <p className="text-xs font-medium tracking-wide text-[var(--zf-accent)]">
                ZoumForex · Forex Trading Education
              </p>

              <h1
                className="mt-5 font-display font-extrabold tracking-[-0.03em] text-[var(--zf-text-primary)] leading-[1.06]"
                style={{
                  fontSize: 'clamp(2.5rem, 4.8vw, 4.25rem)',
                  textWrap: 'balance',
                }}
              >
                Learn forex structure with clarity and risk discipline.
              </h1>

              <p className="mt-6 max-w-xl text-base leading-relaxed text-[var(--zf-text-secondary)] sm:text-lg">
                ZoumForex brings structured free lessons, premium strategy courses, unscheduled live
                market streams, member community chat, and one-on-one coaching into one focused
                learning desk.
              </p>
            </div>

            <div className="mt-8 space-y-6">
              <div className="flex flex-wrap items-center gap-4">
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={onStartLearning}
                  className="btn-liquid-gold inline-flex min-h-[48px] items-center gap-2.5 px-7 py-3.5 text-sm font-bold whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3B82F6]"
                >
                  <span>Start learning</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </motion.button>

                <button
                  type="button"
                  onClick={onGoToLive}
                  className="btn-liquid-glass inline-flex min-h-[48px] items-center gap-2 px-5 py-3 text-sm font-semibold whitespace-nowrap shrink-0"
                >
                  <Radio
                    className={`h-4 w-4 ${liveStatus.isLive ? 'text-rose-500' : 'text-[var(--zf-accent)]'}`}
                    aria-hidden="true"
                  />
                  <span>
                    {liveStatus.isLive ? 'LIVE NOW · Enter Stream' : 'Live Desk: Not live right now'}
                  </span>
                </button>
              </div>

              <p className="border-t border-[var(--zf-border)] pt-5 text-xs leading-relaxed text-[var(--zf-text-muted)]">
                Trading Risk Warning: Forex trading involves substantial risk of loss and is not
                suitable for all investors. ZoumForex provides education only and makes no profit
                promises.
              </p>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[300px] overflow-hidden rounded-2xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-card)] sm:min-h-[400px]">
              {!imageFailed ? (
                <img
                  src="/src/assets/images/academy_mentor_portrait_1797190574599.jpg"
                  alt="ZoumForex trading desk and chart education showcase"
                  referrerPolicy="no-referrer"
                  onError={() => setImageFailed(true)}
                  className="h-full w-full object-cover opacity-95 lg:h-full"
                />
              ) : (
                <div className="flex h-full min-h-[320px] flex-col items-center justify-center bg-[var(--zf-bg-elevated)] p-8 text-center">
                  <GraduationCap className="h-10 w-10 text-[var(--zf-accent)]" aria-hidden="true" />
                  <p className="mt-4 font-display text-xl font-bold text-[var(--zf-text-primary)]">
                    ZoumForex
                  </p>
                  <p className="mt-1 text-sm text-[var(--zf-text-muted)]">
                    Structured Courses · Live Streams · Community
                  </p>
                </div>
              )}

              <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/45 to-transparent p-6">
                <p className="text-xs font-medium text-[#93C5FD]">
                  ZoumForex Learning Portal · Price Action &amp; Risk Management
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
