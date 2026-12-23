import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, Check, Eye, EyeOff, Lock, LockKeyhole, ShieldOff } from 'lucide-react';
import { APP_NAME } from '../lib/constants';
import { isFirebaseConfigured } from '../lib/firebase';
import { isValidEmail } from '../lib/utils';
import { SparkLogo } from './SparkLogo';

const AD_BLOCK_TIP_STORAGE_KEY = 'spark_ad_block_tip_dismissed';

interface LoginScreenProps {
  status: 'unauthenticated' | 'verify-email' | 'password-setup';
  pendingEmail: string;
  error: string | null;
  info: string | null;
  onGoogleSignIn: () => Promise<void>;
  onEmailSignIn: (email: string, password: string) => Promise<void>;
  onEmailSignUp: (email: string, password: string, displayName?: string) => Promise<void>;
  onResetPassword: (email: string) => Promise<void>;
  onCheckVerified: () => Promise<void>;
  onResendVerification: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onEnterSandbox: () => void;
  onClearMessages: () => void;
  onEmailMagicLink?: (email: string) => Promise<void>;
  onSetPassword?: (password: string) => Promise<void>;
}

export function LoginScreen(props: LoginScreenProps) {
  const [email, setEmail] = useState(props.pendingEmail);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [showAdTip, setShowAdTip] = useState(() => {
    try {
      return window.localStorage.getItem(AD_BLOCK_TIP_STORAGE_KEY) !== 'true';
    } catch {
      return true;
    }
  });
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let frame = 0;
    let animation = 0;
    const particles = Array.from({ length: 44 }, (_, i) => ({
      x: (i * 83) % 900,
      y: (i * 137) % 600,
      r: 1 + (i % 3),
      s: 0.15 + (i % 5) * 0.04,
    }));
    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = rect.width * devicePixelRatio;
      canvas.height = rect.height * devicePixelRatio;
      ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      const gradient = ctx.createLinearGradient(0, 0, rect.width, rect.height);
      gradient.addColorStop(0, '#17233A');
      gradient.addColorStop(0.5, '#172E36');
      gradient.addColorStop(1, '#0B141A');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, rect.width, rect.height);
      frame += 0.006;
      particles.forEach((p, i) => {
        p.y -= p.s;
        if (p.y < -4) p.y = rect.height + 4;
        p.x += Math.sin(frame * 2 + i) * 0.12;
        ctx.beginPath();
        ctx.arc(p.x % rect.width, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = i % 4 === 0 ? 'rgba(88,216,255,.75)' : 'rgba(124,92,252,.38)';
        ctx.fill();
      });
      animation = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(animation);
  }, []);

  const handleMagicLink = async (e: FormEvent) => {
    e.preventDefault();
    if (!isValidEmail(email) || !props.onEmailMagicLink) return;
    setSubmitting(true);
    try {
      await props.onEmailMagicLink(email);
      setSent(true);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!props.onSetPassword || password.length < 6) return;
    setSubmitting(true);
    try {
      await props.onSetPassword(password);
    } finally {
      setSubmitting(false);
    }
  };

const dismissAdTip = () => {
    setShowAdTip(false);
    window.localStorage.setItem(AD_BLOCK_TIP_STORAGE_KEY, 'true');
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center p-4 overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]">
      <div className="pointer-events-none absolute left-[12%] top-[18%] h-64 w-64 rounded-full bg-[var(--accent-1)] blur-3xl opacity-20" />
      <div className="pointer-events-none absolute bottom-[12%] right-[10%] h-72 w-72 rounded-full bg-[var(--accent-3)] blur-3xl opacity-20" />
      <div className="relative z-10 grid w-full max-w-[780px] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] backdrop-blur-xl md:grid-cols-2">
        <section className="relative hidden min-h-[340px] items-center justify-center overflow-hidden p-6 md:flex">
          <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
          <div className="relative z-10 flex flex-col items-center px-10 text-center">
            <div className="mb-6 scale-[1.35]"><SparkLogo size="xl" /></div>
            <h1 className="bg-[var(--accent-gradient)] bg-clip-text text-3xl font-extrabold tracking-tight text-transparent">{APP_NAME}</h1>
            <p className="mt-2 text-[13px] text-[var(--text-primary)]">Connect instantly. Chat your way.</p>
          </div>
        </section>

        <section className="flex min-h-[340px] flex-col justify-center gap-3 p-6">
          <div className="mb-8 flex items-center gap-3 lg:hidden"><SparkLogo size="sm" /><span className="text-xl font-bold">{APP_NAME}</span></div>

          {props.status === 'password-setup' ? (
            <form onSubmit={handlePassword}>
              <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--spark-border)] bg-[var(--spark-surface)]"><LockKeyhole className="h-5 w-5" /></div>
              <h2 className="text-3xl font-bold">Set your password</h2>
              <p className="mt-2 text-sm text-[var(--spark-muted)]">Create a password for future sign-ins.</p>
              <div className="relative mt-6">
                <input type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} minLength={6} autoComplete="new-password" placeholder="At least 6 characters" className="h-12 w-full rounded-xl border border-[var(--spark-border)] bg-[#0E1117] px-4 pr-12 text-sm text-white focus:border-[var(--spark-accent)] focus:outline-none" />
                <button type="button" onClick={() => setShowPassword((value) => !value)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--spark-muted)]">{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
              </div>
              {props.error && <p className="mt-3 rounded-lg bg-[#291216] px-3 py-2 text-sm text-[#FCA5A5]">{props.error}</p>}
              <button type="submit" disabled={password.length < 6 || submitting} className="mt-4 h-12 w-full rounded-xl bg-[var(--spark-accent)] font-semibold disabled:opacity-45">{submitting ? 'Saving…' : 'Continue'}</button>
            </form>
          ) : props.status === 'verify-email' ? (
            <div>
              <button type="button" onClick={() => void props.onSignOut()} className="mb-6 inline-flex items-center gap-1 text-sm text-[var(--spark-muted)] hover:text-white"><ArrowLeft className="h-4 w-4" /> Back</button>
              <h2 className="text-3xl font-bold">Check your inbox</h2>
              <p className="mt-2 text-sm text-[var(--spark-muted)]">A verification link was sent to <strong className="text-white">{props.pendingEmail}</strong>.</p>
              <button type="button" onClick={() => void props.onCheckVerified()} className="mt-6 h-11 w-full rounded-xl bg-[var(--spark-accent)] font-semibold">I've opened the link</button>
              <button type="button" onClick={() => void props.onResendVerification()} className="mt-3 h-11 w-full rounded-xl border border-[var(--spark-border)] text-sm">Resend link</button>
            </div>
          ) : (
            <>
              <h2 className="text-xl font-bold">{sent ? 'Verification link sent' : 'Welcome back'}</h2>
              <p className="text-[13px] text-[var(--text-muted)]">{sent ? 'Open the link from your inbox to continue.' : 'Sign in or create your SPARK account.'}</p>

              {showAdTip && (
                <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#3b2f1f] bg-[#17120d] p-3 text-left">
                  <ShieldOff className="mt-0.5 h-4 w-4 shrink-0 text-[#fbbf24]" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11.5px] leading-relaxed text-[#d6d3d1]">
                      Having trouble signing in? Please pause your ad blocker / Brave Shields and allow pop-ups for Spark.
                    </p>
                    <button
                      type="button"
                      onClick={dismissAdTip}
                      className="mt-2 rounded-lg bg-[#241d14] px-2.5 py-1 text-[11px] font-semibold text-[#fbbf24] transition-colors hover:bg-[#31261a]"
                    >
                      Got it
                    </button>
                  </div>
                </div>
              )}

              <button type="button" onClick={() => void props.onGoogleSignIn()} disabled={submitting || !isFirebaseConfigured} className="mt-1 flex h-[38px] w-full items-center justify-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-white text-[13px] font-medium text-[#202124] transition-transform active:scale-[0.98] hover:bg-[#f4f4f4] disabled:opacity-50">
                <svg className="h-5 w-5" viewBox="0 0 24 24"><path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/><path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/><path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/><path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/></svg>
                Sign in with Google
              </button>

              <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)]"><span className="h-px flex-1 bg-[var(--border-subtle)]" />OR<span className="h-px flex-1 bg-[var(--border-subtle)]" /></div>

              <form onSubmit={handleMagicLink} className="space-y-3">
                <label className="block text-xs font-medium text-[var(--spark-muted)]">Email address</label>
                <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" className="h-[38px] w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[13px] text-[var(--text-primary)] focus:border-[var(--accent-2)] focus:outline-none" />
                {props.error && <p className="rounded-lg bg-[#291216] px-3 py-2 text-sm text-[#FCA5A5]">{props.error}</p>}
                {props.info && <p className="rounded-lg bg-[#0C3027] px-3 py-2 text-sm text-[#A7F3D0]">{props.info}</p>}
                <button type="submit" disabled={!isValidEmail(email) || submitting || !isFirebaseConfigured} className="flex h-[38px] w-full items-center justify-center gap-2 rounded-xl text-[13px] font-semibold text-white transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45" style={{ background: 'var(--accent-gradient)', boxShadow: 'var(--accent-glow)' }}>
                  {sent ? <><Check className="h-4 w-4" /> Sent</> : submitting ? 'Sending…' : 'Continue with email'}
                </button>
              </form>

              {!isFirebaseConfigured && import.meta.env.DEV && (
                <button
                  type="button"
                  onClick={props.onEnterSandbox}
                  className="mt-4 h-11 w-full rounded-xl border border-[var(--spark-border)] text-sm"
                >
                  Open local preview
                </button>
              )}

              <p className="mt-2 flex items-center justify-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                <Lock className="h-3.5 w-3.5" />
                Encrypted in transit
              </p>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
