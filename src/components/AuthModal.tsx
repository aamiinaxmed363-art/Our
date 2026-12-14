import { FormEvent, useState } from 'react';
import { motion } from 'motion/react';
import { Lock, LogOut, ShieldCheck, X } from 'lucide-react';
import { useZoumForex } from '../context/ZoumForexContext';
import { CourseItem } from '../types/zoumforex';

interface AuthModalProps {
  open: boolean;
  upgradeCourse: CourseItem | null;
  onClose: () => void;
  onOpenAdmin: () => void;
}

export function AuthModal({
  open,
  upgradeCourse,
  onClose,
  onOpenAdmin,
}: AuthModalProps) {
  const {
    user,
    profile,
    isAdmin,
    isPaidMember,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    logout,
  } = useZoumForex();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  const handleGoogle = async () => {
    setStatusMsg(null);
    setBusy(true);
    try {
      await signInWithGoogle();
      if (!upgradeCourse) {
        onClose();
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    setBusy(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email.trim(), password);
        onClose();
      } else {
        await signUpWithEmail(name.trim() || 'Member', email.trim(), password);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication error.';
      if (msg.includes('operation-not-allowed')) {
        setStatusMsg(
          'Email/Password sign-in is not yet enabled in Firebase Console (Authentication → Sign-in method). Use "Continue with Google" right above or enable Email/Password in Firebase.'
        );
      } else {
        setStatusMsg(msg);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ZoumForex Member Account"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-2xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-card)] p-6 text-[var(--zf-text-primary)] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[var(--zf-border)] pb-4">
          <h3 className="font-display text-lg font-bold text-[var(--zf-text-primary)]">
            {user && user.emailVerified ? 'Your ZoumForex Account' : 'Connect Account'}
          </h3>
          <button
            type="button"
            aria-label="Close account modal"
            onClick={onClose}
            className="btn-liquid-glass inline-flex h-9 w-9 items-center justify-center"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {user && user.emailVerified ? (
          <div className="mt-5 space-y-5">
            <div className="rounded-xl border border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] p-4">
              <p className="font-display text-base font-bold text-[var(--zf-text-primary)]">
                {profile?.displayName || user.displayName || 'ZoumForex Member'}
              </p>
              <p className="mt-0.5 font-mono text-xs text-[var(--zf-text-muted)]">{user.email}</p>
              <div className="mt-3 flex items-center gap-2 text-xs font-semibold text-[var(--zf-accent)]">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isAdmin
                    ? 'Admin Account (Full Access)'
                    : isPaidMember
                    ? 'Premium Paid Member'
                    : 'Free Member Account'}
                </span>
              </div>
            </div>

            {!isPaidMember && (
              <div className="rounded-xl border border-[var(--zf-border-strong)] bg-[var(--zf-bg-accent-box)] p-4">
                <div className="flex items-start gap-3">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[var(--zf-accent)]" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-bold text-[var(--zf-text-primary)]">
                      {upgradeCourse
                        ? `Unlock ${upgradeCourse.title} ($${upgradeCourse.priceUsd})`
                        : 'Upgrade to Premium Membership'}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--zf-text-secondary)]">
                      Only paid members can open Premium courses and Premium-only live streams.
                      Connect Stripe checkout to automate instant upgrades, or ask the ZoumForex
                      Admin to activate your paid tier in the Admin Dashboard.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {statusMsg && (
              <p role="alert" className="text-xs font-medium leading-relaxed text-[var(--zf-accent)]">
                {statusMsg}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-3">
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAdmin();
                  }}
                  className="btn-liquid-gold inline-flex min-h-[44px] flex-1 items-center justify-center px-4 py-2.5 text-xs font-bold whitespace-nowrap"
                >
                  Open Admin Dashboard
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleGoogle()}
                className="btn-liquid-glass inline-flex min-h-[44px] flex-1 items-center justify-center px-4 py-2.5 text-xs font-semibold text-[var(--zf-accent)] whitespace-nowrap disabled:opacity-60"
              >
                Switch Google Account
              </button>
              <button
                type="button"
                onClick={() => {
                  void logout();
                  onClose();
                }}
                className="btn-liquid-glass inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold whitespace-nowrap"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            <motion.button
              type="button"
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              disabled={busy}
              onClick={() => void handleGoogle()}
              className="btn-liquid-gold inline-flex min-h-[46px] w-full items-center justify-center px-4 py-2.5 text-sm font-bold disabled:opacity-60"
            >
              Connect Google · Choose Account
            </motion.button>

            <div className="flex items-center gap-3 text-xs text-[var(--zf-text-muted)]">
              <span className="h-px flex-1 bg-[var(--zf-border)]" />
              <span>or use email</span>
              <span className="h-px flex-1 bg-[var(--zf-border)]" />
            </div>

            <div className="grid grid-cols-2 gap-1 rounded-full border border-[var(--zf-border)] bg-[var(--zf-bg-elevated)] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setStatusMsg(null);
                }}
                className={`rounded-full py-2 text-xs font-semibold transition-all ${
                  mode === 'signin'
                    ? 'bg-[var(--zf-bg-card)] text-[var(--zf-text-primary)] shadow-sm'
                    : 'text-[var(--zf-text-muted)] hover:text-[var(--zf-text-primary)]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setStatusMsg(null);
                }}
                className={`rounded-full py-2 text-xs font-semibold transition-all ${
                  mode === 'signup'
                    ? 'bg-[var(--zf-bg-card)] text-[var(--zf-text-primary)] shadow-sm'
                    : 'text-[var(--zf-text-muted)] hover:text-[var(--zf-text-primary)]'
                }`}
              >
                Sign Up
              </button>
            </div>

            <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-3">
              {mode === 'signup' && (
                <div>
                  <label htmlFor="auth-name" className="block text-xs text-[var(--zf-text-secondary)]">
                    Full Name
                  </label>
                  <input
                    id="auth-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="mt-1 h-10 w-full rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-sm text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs text-[var(--zf-text-secondary)]">
                  Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1 h-10 w-full rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-sm text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="auth-pass" className="block text-xs text-[var(--zf-text-secondary)]">
                  Password
                </label>
                <input
                  id="auth-pass"
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="mt-1 h-10 w-full rounded-lg border border-[var(--zf-border)] bg-[var(--zf-bg-input)] px-3 text-sm text-[var(--zf-text-primary)] placeholder:text-[var(--zf-text-muted)] focus:border-[var(--zf-accent-soft)] focus:outline-none"
                />
              </div>

              {statusMsg && (
                <p role="alert" className="text-xs font-medium leading-relaxed text-[var(--zf-accent)]">
                  {statusMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="btn-liquid-glass inline-flex min-h-[44px] w-full items-center justify-center px-4 py-2.5 text-xs font-bold text-[var(--zf-accent)] disabled:opacity-60"
              >
                {mode === 'signin' ? 'Sign In with Email' : 'Create Free Account'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
