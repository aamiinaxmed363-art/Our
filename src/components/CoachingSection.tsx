import { FormEvent, useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, UserCheck } from 'lucide-react';
import { useZoumForex } from '../context/ZoumForexContext';

interface CoachingSectionProps {
  onOpenAuth: () => void;
}

export function CoachingSection({ onOpenAuth }: CoachingSectionProps) {
  const { user, profile, submitCoachingRequest } = useZoumForex();
  const [imgErr, setImgErr] = useState(false);

  const [fullName, setFullName] = useState(profile?.displayName || '');
  const [email, setEmail] = useState(profile?.email || '');
  const [topic, setTopic] = useState('');
  const [preferredSchedule, setPreferredSchedule] = useState('Weekdays · Evening');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!user || !user.emailVerified) {
      onOpenAuth();
      return;
    }

    const nameVal = (fullName || profile?.displayName || '').trim();
    const emailVal = (email || profile?.email || user.email || '').trim();

    if (nameVal.length < 2) {
      setErrorMsg('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (topic.trim().length < 3) {
      setErrorMsg('Please describe what you would like to focus on during coaching.');
      return;
    }

    setSubmitting(true);
    try {
      await submitCoachingRequest({
        fullName: nameVal,
        email: emailVal,
        topic: topic.trim(),
        preferredSchedule,
      });
      setSubmitted(true);
      setTopic('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send coaching request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="coaching"
      className="border-b border-[var(--zf-border)] bg-[var(--zf-bg-canvas)] py-16 lg:py-20"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-8">
        <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12">
          <div className="flex flex-col justify-between lg:col-span-5">
            <div>
              <p className="text-xs font-medium text-[var(--zf-accent)]">
                Section 06 · One-on-One Coaching
              </p>
              <h2
                className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[var(--zf-text-primary)] sm:text-4xl"
                style={{ textWrap: 'balance' }}
              >
                Private chart reviews tailored to your trading habits.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[var(--zf-text-secondary)] sm:text-base">
                Placeholder Coaching Overview: Work privately with a ZoumForex mentor to review
                your trade journal, refine risk sizing, and build consistent execution routines.
              </p>
            </div>

            <div className="mt-8 overflow-hidden rounded-2xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-card)]">
              {!imgErr ? (
                <img
                  src="/src/assets/images/trader_desk_setup_1797190575469.jpg"
                  alt="One-on-one forex coaching desk and trading journal"
                  referrerPolicy="no-referrer"
                  onError={() => setImgErr(true)}
                  className="h-56 w-full object-cover opacity-90"
                />
              ) : (
                <div className="flex h-48 items-center justify-center bg-[var(--zf-bg-elevated)]">
                  <UserCheck className="h-8 w-8 text-[var(--zf-accent)]" aria-hidden="true" />
                </div>
              )}
              <div className="p-5 text-xs text-[var(--zf-text-secondary)]">
                Placeholder Coach Profile · Price &amp; availability customizable by Admin.
                Educational coaching only—no profit guarantees.
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            {submitted ? (
              <div className="flex h-full flex-col justify-center rounded-2xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-card)] p-8">
                <CheckCircle2 className="h-8 w-8 text-[var(--zf-accent)]" aria-hidden="true" />
                <h3 className="mt-4 font-display text-xl font-bold text-[var(--zf-text-primary)]">
                  Coaching Request Sent
                </h3>
                <p className="mt-2 text-sm text-[var(--zf-text-secondary)]">
                  Your 1-on-1 coaching request is saved to your ZoumForex account. Our admin desk
                  will follow up with available session times.
                </p>
                <button
                  type="button"
                  onClick={() => setSubmitted(false)}
                  className="btn-liquid-glass mt-6 inline-flex min-h-[44px] w-fit items-center justify-center px-5 py-2.5 text-xs font-semibold"
                >
                  Submit Another Request
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleSubmit(e)}
                noValidate
                className="rounded-2xl border border-[var(--zf-border)] bg-[var(--zf-bg-card)] p-6 sm:p-8"
              >
                <h3 className="font-display text-lg font-bold text-[var(--zf-text-primary)]">
                  Request a Private Coaching Session
                </h3>
                <p className="mt-1 text-xs text-[var(--zf-text-muted)]">
                  {user && user.emailVerified
                    ? 'Fill out your focus areas below to submit directly.'
                    : 'Sign in first to save your coaching request to your account.'}
                </p>

                <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="coach-name"
                      className="block text-xs font-medium text-[var(--zf-text-secondary)]"
                    >
                      Your Name
                    </label>
                    <input
                      id="coach-name"
                      type="text"
                      value={fullName || profile?.displayName || ''}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Placeholder Name"
                      className="mt-1.5 h-11 w-full rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3.5 text-sm text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="coach-email"
                      className="block text-xs font-medium text-[var(--zf-text-secondary)]"
                    >
                      Email Address
                    </label>
                    <input
                      id="coach-email"
                      type="email"
                      value={email || profile?.email || ''}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="mt-1.5 h-11 w-full rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3.5 text-sm text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="coach-schedule"
                      className="block text-xs font-medium text-[var(--zf-text-secondary)]"
                    >
                      Preferred Session Window
                    </label>
                    <select
                      id="coach-schedule"
                      value={preferredSchedule}
                      onChange={(e) => setPreferredSchedule(e.target.value)}
                      className="mt-1.5 h-11 w-full rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3.5 text-sm text-[var(--zf-text-primary)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                    >
                      <option value="Weekdays · Morning">Weekdays · Morning</option>
                      <option value="Weekdays · Evening">Weekdays · Evening</option>
                      <option value="Weekend · Flexible">Weekend · Flexible</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label
                      htmlFor="coach-topic"
                      className="block text-xs font-medium text-[var(--zf-text-secondary)]"
                    >
                      What do you want help with?
                    </label>
                    <textarea
                      id="coach-topic"
                      rows={4}
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      placeholder="Example: Trade journal review, market structure entries, risk discipline..."
                      className="mt-1.5 w-full rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-input)] p-3.5 text-sm text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                    />
                  </div>
                </div>

                {errorMsg && (
                  <p role="alert" className="mt-4 text-xs font-medium text-rose-600 dark:text-rose-400">
                    {errorMsg}
                  </p>
                )}

                <motion.button
                  type="submit"
                  whileHover={{ scale: 1.01 }}
                  whileTap={{ scale: 0.98 }}
                  disabled={submitting}
                  className="btn-liquid-gold mt-6 inline-flex min-h-[46px] w-full items-center justify-center px-6 py-3 text-sm font-bold disabled:opacity-60"
                >
                  {!user || !user.emailVerified
                    ? 'Sign In to Request Coaching'
                    : submitting
                    ? 'Submitting...'
                    : 'Request 1-on-1 Coaching'}
                </motion.button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
