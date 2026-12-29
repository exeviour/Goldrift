import { ArrowLeft, Volume2, VolumeX, Wallet } from 'lucide-react';
import { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { soundEngine } from '../lib/audio';
import { formatCurrency } from '../lib/gameEngine';

interface GameHeaderProps {
  title: string;
  subtitle?: string;
  onBack: () => void;
  onOpenWallet?: () => void;
  rightSlot?: React.ReactNode;
}

export function GameHeader({
  title,
  subtitle,
  onBack,
  onOpenWallet,
  rightSlot,
}: GameHeaderProps) {
  const { account } = useStore();
  const [muted, setMuted] = useState(() => soundEngine.isMuted());

  const handleToggleMute = () => {
    const next = soundEngine.toggleMute();
    setMuted(next);
    if (!next) soundEngine.playClick();
  };

  return (
    <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0B111A]/90 px-4 py-3 backdrop-blur-md sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onBack();
          }}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#15202E] text-slate-200 transition hover:bg-[#1E2D3F] hover:text-white"
          aria-label="Back to games"
        >
          <ArrowLeft className="h-4.5 w-4.5" />
        </button>
        <div className="min-w-0">
          <h1 className="truncate font-display text-lg font-extrabold tracking-tight text-white sm:text-xl">
            {title}
          </h1>
          {subtitle && (
            <p className="hidden truncate text-xs text-slate-400 sm:block">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2 sm:gap-2.5">
        {rightSlot}
        <button
          type="button"
          onClick={handleToggleMute}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#15202E] text-slate-300 transition hover:bg-[#1E2D3F] hover:text-white"
          aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenWallet?.();
          }}
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border border-[#F5B731]/30 bg-[#15202E] px-3 text-sm font-bold text-[#F5B731] whitespace-nowrap transition hover:border-[#F5B731]/60 hover:bg-[#1A2736] sm:px-3.5"
        >
          <Wallet className="h-4 w-4 shrink-0" />
          <span className="font-mono tabular-nums">
            {formatCurrency(account?.balance ?? 0)}
          </span>
        </button>
      </div>
    </header>
  );
}
