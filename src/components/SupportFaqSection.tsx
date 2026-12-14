import { FormEvent, useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, ChevronDown, ChevronUp, ShieldAlert } from 'lucide-react';
import { FAQ_ITEMS } from '../data/placeholders';
import { useZoumForex } from '../context/ZoumForexContext';

interface SupportFaqSectionProps {
  onOpenAuth: () => void;
}

export function SupportFaqSection({ onOpenAuth }: SupportFaqSectionProps) {
  const { user, profile, submitSupportTicket } = useZoumForex();
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  const [fullName, setFullName] = useState(profile?.displayName || '');
  const [email, setEmail] = useState(profile?.email || '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [ticketSent, setTicketSent] = useState(false);
  const [sending, setSending] = useState(false);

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
      setErrorMsg('Please enter your name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
      setErrorMsg('Please enter a valid email.');
      return;
    }
    if (subject.trim().length < 3 || message.trim().length < 5) {
      setErrorMsg('Please enter both a subject and your question.');
      return;
    }

    setSending(true);
    try {
      await submitSupportTicket({
        fullName: nameVal,
        email: emailVal,
        subject: subject.trim(),
        message: message.trim(),
      });
      setTicketSent(true);
      setSubject('');
      setMessage('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send support ticket.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section
      id="support"
      className="border-b border-[var(--zf-border)] bg-[var(--zf-bg-alt)] py-16 lg:py-20"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* FAQ Accordion (6 cols) */}
          <div className="lg:col-span-6">
            <p className="text-xs font-medium text-[var(--zf-accent)]">
              Section 07 · Support Center &amp; FAQ
            </p>
            <h2
              className="mt-2 font-display text-3xl font-extrabold tracking-tight text-[var(--zf-text-primary)] sm:text-4xl"
              style={{ textWrap: 'balance' }}
            >
              Frequently asked questions.
            </h2>

            <div className="mt-8 divide-y divide-[var(--zf-border)] border-t border-b border-[var(--zf-border)]">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openIndex === idx;
                return (
                  <div key={item.question} className="py-4">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() => setOpenIndex(isOpen ? null : idx)}
                      className="flex min-h-[44px] w-full items-center justify-between gap-4 text-left text-sm font-semibold text-[var(--zf-text-primary)] hover:text-[var(--zf-accent)] sm:text-base"
                    >
                      <span>{item.question}</span>
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4 shrink-0 text-[var(--zf-accent)]" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-[var(--zf-text-muted)]" />
                      )}
                    </button>
                    {isOpen && (
                      <p className="mt-2 pb-2 text-sm leading-relaxed text-[var(--zf-text-secondary)]">
                        {item.answer}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="mt-8 rounded-2xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-accent-box)] p-5">
              <div className="flex items-start gap-3">
                <ShieldAlert
                  className="mt-0.5 h-5 w-5 shrink-0 text-[var(--zf-accent)]"
                  aria-hidden="true"
                />
                <div>
                  <h3 className="font-display text-sm font-bold text-[var(--zf-accent)]">
                    Trading Risk Warning
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--zf-text-secondary)]">
                    Trading foreign exchange on margin carries a high level of risk and may not be
                    suitable for all individuals. You could sustain a loss of some or all of your
                    initial capital. ZoumForex is strictly an educational brand and makes no
                    guarantees of financial profit.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Support Ticket Form (6 cols) */}
          <div className="lg:col-span-6">
            {ticketSent ? (
              <div className="flex h-full flex-col justify-center rounded-2xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-card)] p-8">
                <CheckCircle2 className="h-8 w-8 text-[var(--zf-accent)]" aria-hidden="true" />
                <h3 className="mt-4 font-display text-xl font-bold text-[var(--zf-text-primary)]">
                  Support Ticket Received
                </h3>
                <p className="mt-2 text-sm text-[var(--zf-text-secondary)]">
                  Your inquiry has been logged in the ZoumForex support center. Placeholder email:
                  support@zoumforex.com.
                </p>
                <button
                  type="button"
                  onClick={() => setTicketSent(false)}
                  className="btn-liquid-glass mt-6 inline-flex min-h-[44px] w-fit items-center justify-center px-5 py-2.5 text-xs font-semibold"
                >
                  Open Another Ticket
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => void handleSubmit(e)}
                noValidate
                className="rounded-2xl border border-[var(--zf-border)] bg-[var(--zf-bg-card)] p-6 sm:p-8"
              >
                <h3 className="font-display text-lg font-bold text-[var(--zf-text-primary)]">
                  Contact Support
                </h3>
                <p className="mt-1 text-xs text-[var(--zf-text-muted)]">
                  Need help with your account, course access, or billing? Send a message below.
                </p>

                <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="sup-name"
                      className="block text-xs font-medium text-[var(--zf-text-secondary)]"
                    >
                      Name
                    </label>
                    <input
                      id="sup-name"
                      type="text"
                      value={fullName || profile?.displayName || ''}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Your name"
                      className="mt-1.5 h-11 w-full rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3.5 text-sm text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="sup-email"
                      className="block text-xs font-medium text-[var(--zf-text-secondary)]"
                    >
                      Email
                    </label>
                    <input
                      id="sup-email"
                      type="email"
                      value={email || profile?.email || ''}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="mt-1.5 h-11 w-full rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3.5 text-sm text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="sup-subject"
                      className="block text-xs font-medium text-[var(--zf-text-secondary)]"
                    >
                      Subject
                    </label>
                    <input
                      id="sup-subject"
                      type="text"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Course access or account question"
                      className="mt-1.5 h-11 w-full rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3.5 text-sm text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="sup-message"
                      className="block text-xs font-medium text-[var(--zf-text-secondary)]"
                    >
                      Message
                    </label>
                    <textarea
                      id="sup-message"
                      rows={4}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="How can our support team help?"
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
                  disabled={sending}
                  className="btn-liquid-gold mt-6 inline-flex min-h-[46px] w-full items-center justify-center px-6 py-3 text-sm font-bold disabled:opacity-60"
                >
                  {!user || !user.emailVerified
                    ? 'Sign In to Send Support Ticket'
                    : sending
                    ? 'Sending...'
                    : 'Send Support Ticket'}
                </motion.button>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
