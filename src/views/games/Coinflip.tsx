import { useRef, useState } from 'react';
import { Flame } from 'lucide-react';
import { BetControl } from '../../components/BetControl';
import { Confetti } from '../../components/Confetti';
import { GameHeader } from '../../components/GameHeader';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import { soundEngine } from '../../lib/audio';
import { cryptoRandom, formatCurrency, HOUSE_EDGE } from '../../lib/gameEngine';

interface CoinflipProps {
  onBack: () => void;
  onOpenWallet: () => void;
}

type Side = 'heads' | 'tails';

export function Coinflip({ onBack, onOpenWallet }: CoinflipProps) {
  const { account, placeBet, creditWin, recordLoss } = useStore();
  const { showWin, showError } = useToast();

  const [betAmount, setBetAmount] = useState(5);
  const [choice, setChoice] = useState<Side>('heads');
  const [flipping, setFlipping] = useState(false);
  const [coinAngle, setCoinAngle] = useState(0);
  const [result, setResult] = useState<{ side: Side; won: boolean; payout: number } | null>(null);
  const [streak, setStreak] = useState(0);
  const [confetti, setConfetti] = useState(false);
  const angleRef = useRef(0);

  const potentialPayout = Math.round(betAmount * HOUSE_EDGE.coinflipMultiplier * 100) / 100;

  const handleFlip = () => {
    if (flipping) return;
    const balance = account?.balance ?? 0;
    if (!Number.isFinite(betAmount) || betAmount < 0.5) {
      showError('Minimum bet is $0.50.');
      return;
    }
    if (betAmount > balance) {
      showError('Insufficient balance for this flip.');
      return;
    }
    if (!placeBet(betAmount, 'Coinflip')) return;

    const wager = betAmount;
    const picked = choice;
    const outcome: Side = cryptoRandom() < 0.5 ? 'heads' : 'tails';
    soundEngine.playAction();
    setFlipping(true);
    setResult(null);

    // 5 full rotations + land on target face (heads=0deg, tails=180deg)
    const currentMod = ((angleRef.current % 360) + 360) % 360;
    const desiredMod = outcome === 'heads' ? 0 : 180;
    const delta = 360 * 5 + ((desiredMod - currentMod + 360) % 360);
    const nextAngle = angleRef.current + delta;
    angleRef.current = nextAngle;
    setCoinAngle(nextAngle);

    window.setTimeout(() => {
      setFlipping(false);
      const won = outcome === picked;
      const payout = won ? Math.round(wager * HOUSE_EDGE.coinflipMultiplier * 100) / 100 : 0;
      setResult({ side: outcome, won, payout });

      if (won) {
        creditWin(payout, wager, 'Coinflip');
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        if (nextStreak >= 3) {
          soundEngine.playJackpot();
          setConfetti(true);
          window.setTimeout(() => setConfetti(false), 2400);
        } else {
          soundEngine.playWin();
        }
        showWin(`${outcome.toUpperCase()}! Won the toss.`, payout - wager);
      } else {
        soundEngine.playLoss();
        setStreak(0);
        recordLoss(wager, 'Coinflip');
      }
    }, 1500);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0B111A] pb-20 lg:pb-6">
      <Confetti active={confetti} />
      <GameHeader
        title="Coinflip"
        subtitle={`Pick Heads or Tails · ${HOUSE_EDGE.coinflipMultiplier}x payout`}
        onBack={onBack}
        onOpenWallet={onOpenWallet}
        rightSlot={
          streak > 0 ? (
            <div className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#F5B731]/30 bg-[#F5B731]/10 px-3 font-mono text-xs font-bold tabular-nums text-[#F5B731]">
              <Flame className="h-3.5 w-3.5" />
              {streak} Streak
            </div>
          ) : undefined
        }
      />

      <main className="mx-auto grid w-full max-w-4xl flex-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12 lg:items-center">
        {/* Controls */}
        <section className="space-y-5 rounded-2xl border border-white/[0.08] bg-[#15202E] p-5 lg:col-span-5">
          <BetControl
            value={betAmount}
            maxBalance={account?.balance ?? 0}
            disabled={flipping}
            onChange={setBetAmount}
          />

          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Choose Side
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {(['heads', 'tails'] as const).map((side) => {
                const active = choice === side;
                return (
                  <button
                    key={side}
                    type="button"
                    disabled={flipping}
                    onClick={() => {
                      soundEngine.playClick();
                      setChoice(side);
                    }}
                    className={`h-12 rounded-xl border text-sm font-bold uppercase tracking-wider transition disabled:opacity-50 ${
                      active
                        ? 'border-[#F5B731] bg-[#F5B731]/15 text-[#F5B731]'
                        : 'border-white/10 bg-[#0B111A] text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    {side}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-[#0B111A] px-3.5 py-2.5 text-sm">
            <span className="text-slate-400">Win Payout ({HOUSE_EDGE.coinflipMultiplier}x)</span>
            <span className="font-mono font-bold tabular-nums text-emerald-400">
              {formatCurrency(potentialPayout)}
            </span>
          </div>

          <button
            type="button"
            disabled={flipping}
            onClick={handleFlip}
            className="h-12 w-full rounded-xl bg-[#F5B731] text-sm font-extrabold uppercase tracking-wider text-[#0B111A] transition hover:bg-amber-300 active:scale-[0.98] disabled:opacity-55"
          >
            {flipping ? 'Flipping…' : `Flip ${choice.toUpperCase()}`}
          </button>
        </section>

        {/* 3D Coin Stage */}
        <section className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-[#15202E] p-10 lg:col-span-7">
          <div className="perspective-1000 flex h-56 w-56 items-center justify-center">
            <div
              className="preserve-3d relative h-48 w-48"
              style={{
                transform: `rotateY(${coinAngle}deg)`,
                transition: flipping
                  ? 'transform 1.45s cubic-bezier(0.2, 0.85, 0.25, 1)'
                  : 'none',
              }}
            >
              {/* Heads Face */}
              <div className="backface-hidden absolute inset-0 flex flex-col items-center justify-center rounded-full border-[8px] border-amber-300 bg-gradient-to-br from-[#FCD34D] via-[#F5B731] to-[#B45309] shadow-[0_12px_40px_rgba(245,183,49,0.3)]">
                <span className="font-display text-5xl font-black text-[#0B111A]">H</span>
                <span className="mt-1 font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#0B111A]/80">
                  Heads
                </span>
              </div>

              {/* Tails Face */}
              <div className="backface-hidden rotate-y-180 absolute inset-0 flex flex-col items-center justify-center rounded-full border-[8px] border-slate-300 bg-gradient-to-br from-slate-200 via-slate-400 to-slate-600 shadow-[0_12px_40px_rgba(148,163,184,0.28)]">
                <span className="font-display text-5xl font-black text-[#0B111A]">T</span>
                <span className="mt-1 font-mono text-xs font-bold uppercase tracking-[0.2em] text-[#0B111A]/80">
                  Tails
                </span>
              </div>
            </div>
          </div>

          <div className="mt-8 h-12 text-center">
            {result ? (
              <div className="animate-gobet-pop">
                <p
                  className={`font-display text-2xl font-black ${
                    result.won ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {result.won
                    ? `${result.side.toUpperCase()} — Won ${formatCurrency(result.payout)}`
                    : `${result.side.toUpperCase()} — Missed the Call`}
                </p>
              </div>
            ) : (
              <p className="text-sm text-slate-400">
                {flipping ? 'Coin is in the air…' : 'Call Heads or Tails and flip.'}
              </p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
