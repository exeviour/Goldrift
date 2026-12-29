import { useState } from 'react';
import { ArrowLeft, ArrowRight, Gift, Loader2 } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useStore } from '../context/StoreContext';
import { soundEngine } from '../lib/audio';

interface SetupAccountProps {
  onComplete: (username: string) => void;
  onGoogleSignIn: () => Promise<void>;
  onBack: () => void;
}

function GoogleMark() {
  return (
    <svg className="h-4.5 w-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function SetupAccount({ onComplete, onGoogleSignIn, onBack }: SetupAccountProps) {
  const { isSigningIn } = useStore();
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = username.trim();
    if (clean.length < 2) {
      setError('Pick a player name with at least 2 characters.');
      return;
    }
    soundEngine.playJackpot();
    onComplete(clean);
  };

  const handleQuickStart = () => {
    const guestName = `Player${Math.floor(100 + Math.random() * 900)}`;
    soundEngine.playJackpot();
    onComplete(guestName);
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#0B111A] px-5 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onBack();
            }}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/10 bg-[#15202E] px-3.5 text-sm font-medium text-slate-300 transition hover:bg-[#1E2D3F] hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>
          <BrandLogo compact />
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#15202E] p-7 shadow-2xl">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#F5B731]/15 text-[#F5B731]">
            <Gift className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-extrabold text-white">
            Sign in to Goldrift
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Sync your balance, history, and global leaderboard rank across devices. New players start with{' '}
            <span className="font-mono font-semibold tabular-nums text-[#F5B731]">$100.00</span>{' '}
            in free play credits.
          </p>

          <button
            type="button"
            disabled={isSigningIn}
            onClick={() => {
              soundEngine.playClick();
              void onGoogleSignIn();
            }}
            className="mt-6 inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-white px-5 text-sm font-bold text-slate-900 shadow-lg transition hover:bg-slate-100 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isSigningIn ? (
              <Loader2 className="h-4.5 w-4.5 animate-spin text-slate-700" />
            ) : (
              <GoogleMark />
            )}
            {isSigningIn ? 'Signing in…' : 'Continue with Google'}
          </button>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-white/10" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              or play locally as guest
            </span>
            <div className="h-px flex-1 bg-white/10" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor="gobet-username"
                className="text-xs font-semibold uppercase tracking-wider text-slate-400"
              >
                Guest Display Name
              </label>
              <input
                id="gobet-username"
                type="text"
                maxLength={20}
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  if (error) setError('');
                }}
                placeholder="e.g. AceRoller"
                className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#0B111A] px-4 text-sm text-white placeholder:text-slate-500 focus:border-[#F5B731] focus:outline-none"
              />
              {error && <p className="mt-1.5 text-xs font-medium text-red-400">{error}</p>}
            </div>

            <button
              type="submit"
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#F5B731]/40 bg-[#F5B731]/15 px-5 text-sm font-bold text-[#F5B731] whitespace-nowrap transition hover:bg-[#F5B731] hover:text-[#0B111A] active:scale-[0.98]"
            >
              Play as Guest
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-3.5 text-center">
            <button
              type="button"
              onClick={handleQuickStart}
              className="text-xs font-medium text-slate-400 transition hover:text-white"
            >
              Instant random guest seat →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
