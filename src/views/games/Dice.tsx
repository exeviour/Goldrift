import { useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { BetControl } from '../../components/BetControl';
import { Confetti } from '../../components/Confetti';
import { GameHeader } from '../../components/GameHeader';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import { soundEngine } from '../../lib/audio';
import {
  calculateDiceMultiplier,
  formatCurrency,
  pickMessage,
  rollDice,
} from '../../lib/gameEngine';

interface DiceProps {
  onBack: () => void;
  onOpenWallet: () => void;
}

export function Dice({ onBack, onOpenWallet }: DiceProps) {
  const { account, placeBet, creditWin, recordLoss } = useStore();
  const { showWin, showError } = useToast();

  const [betAmount, setBetAmount] = useState(5);
  const [target, setTarget] = useState(50);
  const [mode, setMode] = useState<'over' | 'under'>('over');
  const [rolling, setRolling] = useState(false);
  const [rolledValue, setRolledValue] = useState<number | null>(null);
  const [outcome, setOutcome] = useState<{ won: boolean; note: string } | null>(null);
  const [confetti, setConfetti] = useState(false);

  const winChance = mode === 'over' ? 100 - target : target - 1;
  const safeWinChance = Math.max(1, Math.min(98, winChance));
  const multiplier = calculateDiceMultiplier(safeWinChance);
  const profitOnWin = Math.round((betAmount * multiplier - betAmount) * 100) / 100;

  const trackGradient =
    mode === 'under'
      ? `linear-gradient(to right, #10B981 0%, #10B981 ${target}%, #EF4444 ${target}%, #EF4444 100%)`
      : `linear-gradient(to right, #EF4444 0%, #EF4444 ${target}%, #10B981 ${target}%, #10B981 100%)`;

  const handleRoll = () => {
    if (rolling) return;
    const balance = account?.balance ?? 0;
    if (!Number.isFinite(betAmount) || betAmount < 0.5) {
      showError('Minimum bet is $0.50.');
      return;
    }
    if (betAmount > balance) {
      showError('Insufficient balance for this roll.');
      return;
    }
    if (!placeBet(betAmount, 'Dice')) return;

    const wager = betAmount;
    const finalRoll = rollDice();
    soundEngine.playAction();
    setRolling(true);
    setOutcome(null);

    let ticks = 0;
    const animId = window.setInterval(() => {
      ticks += 1;
      setRolledValue(Math.floor(Math.random() * 100) + 1);
      if (ticks >= 10) {
        window.clearInterval(animId);
        setRolling(false);
        setRolledValue(finalRoll);
        const won = mode === 'over' ? finalRoll > target : finalRoll < target;
        if (won) {
          const payout = Math.round(wager * multiplier * 100) / 100;
          creditWin(payout, wager, 'Dice');
          const msg = multiplier >= 4 ? pickMessage('bigWin') : pickMessage('win');
          setOutcome({ won: true, note: msg });
          if (multiplier >= 4) {
            soundEngine.playJackpot();
            setConfetti(true);
            window.setTimeout(() => setConfetti(false), 2400);
          } else {
            soundEngine.playWin();
          }
          showWin(`Rolled ${finalRoll}! ${msg}`, payout - wager);
        } else {
          soundEngine.playLoss();
          recordLoss(wager, 'Dice');
          const dist = Math.abs(finalRoll - target);
          const nearMiss = dist <= 4;
          setOutcome({
            won: false,
            note: nearMiss ? pickMessage('nearMiss') : pickMessage('lose'),
          });
        }
      }
    }, 55);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0B111A] pb-20 lg:pb-6">
      <Confetti active={confetti} />
      <GameHeader
        title="Dice"
        subtitle="Dial your target · 99% RTP"
        onBack={onBack}
        onOpenWallet={onOpenWallet}
      />

      <main className="mx-auto grid w-full max-w-5xl flex-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12 lg:items-start">
        {/* Controls */}
        <section className="space-y-5 rounded-2xl border border-white/[0.08] bg-[#15202E] p-5 lg:col-span-4">
          <BetControl
            value={betAmount}
            maxBalance={account?.balance ?? 0}
            disabled={rolling}
            onChange={setBetAmount}
          />

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={rolling}
              onClick={() => {
                soundEngine.playClick();
                setMode('over');
              }}
              className={`inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border text-sm font-bold transition ${
                mode === 'over'
                  ? 'border-emerald-400 bg-emerald-500/15 text-emerald-300'
                  : 'border-white/10 bg-[#0B111A] text-slate-300 hover:text-white'
              }`}
            >
              <ArrowUp className="h-4 w-4" />
              Roll Over
            </button>
            <button
              type="button"
              disabled={rolling}
              onClick={() => {
                soundEngine.playClick();
                setMode('under');
              }}
              className={`inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border text-sm font-bold transition ${
                mode === 'under'
                  ? 'border-emerald-400 bg-emerald-500/15 text-emerald-300'
                  : 'border-white/10 bg-[#0B111A] text-slate-300 hover:text-white'
              }`}
            >
              <ArrowDown className="h-4 w-4" />
              Roll Under
            </button>
          </div>

          <button
            type="button"
            disabled={rolling}
            onClick={handleRoll}
            className="h-12 w-full rounded-xl bg-[#F5B731] text-sm font-extrabold uppercase tracking-wider text-[#0B111A] transition hover:bg-amber-300 active:scale-[0.98] disabled:opacity-55"
          >
            {rolling ? 'Rolling…' : 'Roll Dice'}
          </button>
        </section>

        {/* Stage */}
        <section className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#15202E] p-6 lg:col-span-8">
          {/* Rolled Number Display */}
          <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.06] bg-[#0B111A] py-10">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
              {mode === 'over' ? `Roll > ${target}` : `Roll < ${target}`}
            </p>
            <p
              className={`mt-2 font-mono text-7xl font-black tabular-nums transition sm:text-8xl ${
                rolling
                  ? 'animate-gobet-shake text-slate-300'
                  : outcome?.won
                    ? 'text-emerald-400'
                    : outcome && !outcome.won
                      ? 'text-red-400'
                      : 'text-white'
              }`}
            >
              {rolledValue !== null ? rolledValue : '--'}
            </p>
            <p className="mt-2 h-5 text-sm font-medium text-slate-400">
              {outcome?.note ?? (rolling ? 'Rolling…' : 'Adjust the slider and test your odds.')}
            </p>
          </div>

          {/* Slider */}
          <div className="space-y-2.5 pt-2">
            <div className="relative flex items-center">
              <div
                className="pointer-events-none absolute inset-x-0 h-3 rounded-full"
                style={{ background: trackGradient }}
              />
              <input
                type="range"
                min={2}
                max={98}
                step={1}
                disabled={rolling}
                value={target}
                onChange={(e) => setTarget(Number(e.target.value))}
                className="gobet-slider relative z-10 w-full"
                aria-label="Target roll number"
              />
            </div>
            <div className="flex justify-between font-mono text-xs tabular-nums text-slate-500">
              <span>0</span>
              <span>25</span>
              <span>50</span>
              <span>75</span>
              <span>100</span>
            </div>
          </div>

          {/* Live Odds Readout */}
          <div className="grid grid-cols-3 gap-3 border-t border-white/[0.08] pt-5">
            <div className="rounded-xl bg-[#0B111A] p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-slate-500">
                Multiplier
              </p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-white">
                {multiplier.toFixed(2)}x
              </p>
            </div>
            <div className="rounded-xl bg-[#0B111A] p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-slate-500">
                Win Chance
              </p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-[#F5B731]">
                {safeWinChance}%
              </p>
            </div>
            <div className="rounded-xl bg-[#0B111A] p-3.5">
              <p className="text-[11px] uppercase tracking-wider text-slate-500">
                Profit on Win
              </p>
              <p className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-400">
                {formatCurrency(Math.max(0, profitOnWin))}
              </p>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
