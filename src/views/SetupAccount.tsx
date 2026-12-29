import { useState } from 'react';
import { ArrowLeft, ArrowRight, Gift } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { soundEngine } from '../lib/audio';

interface SetupAccountProps {
  onComplete: (username: string) => void;
  onBack: () => void;
}

export function SetupAccount({ onComplete, onBack }: SetupAccountProps) {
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
            Claim Your Table Seat
          </h1>
          <p className="mt-1.5 text-sm text-slate-400">
            Choose a display name to start with <span className="font-mono font-semibold tabular-nums text-[#F5B731]">$100.00</span> in free play credits. Saved locally in your browser.
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="gobet-username"
                className="text-xs font-semibold uppercase tracking-wider text-slate-400"
              >
                Player Name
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
                className="mt-1.5 h-12 w-full rounded-xl border border-white/15 bg-[#0B111A] px-4 text-base text-white placeholder:text-slate-500 focus:border-[#F5B731] focus:outline-none"
                autoFocus
              />
              {error && <p className="mt-1.5 text-xs font-medium text-red-400">{error}</p>}
            </div>

            <button
              type="submit"
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#F5B731] px-5 text-sm font-extrabold text-[#0B111A] whitespace-nowrap transition hover:bg-amber-300 active:scale-[0.98]"
            >
              Start Playing
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-4 text-center">
            <button
              type="button"
              onClick={handleQuickStart}
              className="text-sm font-medium text-slate-400 transition hover:text-white"
            >
              Or jump right in as a guest →
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
