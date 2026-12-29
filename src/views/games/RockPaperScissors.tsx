import { useEffect, useRef, useState } from 'react';
import { Flame, Hand, Scissors, Square, Bot, Timer } from 'lucide-react';
import { BetControl } from '../../components/BetControl';
import { Confetti } from '../../components/Confetti';
import { GameHeader } from '../../components/GameHeader';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import { soundEngine } from '../../lib/audio';
import {
  formatCurrency,
  HOUSE_EDGE,
  pickRpsBotMove,
  resolveRps,
} from '../../lib/gameEngine';
import type { RpsChoice } from '../../types';

interface RpsProps {
  onBack: () => void;
  onOpenWallet: () => void;
}

type RpsPhase = 'setup' | 'choosing' | 'reveal';

const MOVE_META: Record<
  RpsChoice,
  { label: string; icon: typeof Hand; ring: string }
> = {
  rock: { label: 'Rock', icon: Square, ring: 'border-amber-400/60 bg-amber-500/15 text-amber-300' },
  paper: { label: 'Paper', icon: Hand, ring: 'border-sky-400/60 bg-sky-500/15 text-sky-300' },
  scissors: { label: 'Scissors', icon: Scissors, ring: 'border-rose-400/60 bg-rose-500/15 text-rose-300' },
};

const OPPONENT_NAMES = ['Tafadzwa_Bot', 'HouseAce', 'Vimbai_AI', 'KudzaiBot'];

export function RockPaperScissors({ onBack, onOpenWallet }: RpsProps) {
  const { account, placeBet, creditWin, recordLoss, recordDraw } = useStore();
  const { showWin, showError, showToast } = useToast();

  const [betAmount, setBetAmount] = useState(5);
  const [phase, setPhase] = useState<RpsPhase>('setup');
  const [activeWager, setActiveWager] = useState(0);
  const [opponentName, setOpponentName] = useState('HouseAce');
  const [timeLeft, setTimeLeft] = useState(10);
  const [playerMove, setPlayerMove] = useState<RpsChoice | null>(null);
  const [botMove, setBotMove] = useState<RpsChoice | null>(null);
  const [roundResult, setRoundResult] = useState<'win' | 'loss' | 'draw' | null>(null);
  const [streak, setStreak] = useState(0);
  const [confetti, setConfetti] = useState(false);

  const historyRef = useRef<RpsChoice[]>([]);

  const handleResolveMove = (chosen: RpsChoice) => {
    const bot = pickRpsBotMove(historyRef.current);
    historyRef.current = [...historyRef.current, chosen].slice(-12);

    const outcome = resolveRps(chosen, bot);
    setPlayerMove(chosen);
    setBotMove(bot);
    setRoundResult(outcome);
    setPhase('reveal');

    const winPayout = Math.round(activeWager * 2 * (1 - HOUSE_EDGE.rpsRake) * 100) / 100;

    if (outcome === 'win') {
      creditWin(winPayout, activeWager, 'RPS');
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      if (nextStreak >= 3) {
        soundEngine.playJackpot();
        setConfetti(true);
        window.setTimeout(() => setConfetti(false), 2400);
      } else {
        soundEngine.playWin();
      }
      showWin(`You beat ${opponentName}!`, winPayout - activeWager);
    } else if (outcome === 'draw') {
      soundEngine.playCoin();
      recordDraw(activeWager, 'RPS');
      showToast('Draw — your wager has been refunded.', 'info');
    } else {
      soundEngine.playLoss();
      setStreak(0);
      recordLoss(activeWager, 'RPS');
    }
  };

  // 10s choosing countdown
  useEffect(() => {
    if (phase !== 'choosing') return;
    if (timeLeft <= 0) {
      const autoChoices: RpsChoice[] = ['rock', 'paper', 'scissors'];
      const fallback = autoChoices[Math.floor(Math.random() * 3)];
      handleResolveMove(fallback);
      return;
    }
    const id = window.setTimeout(() => setTimeLeft((t) => t - 1), 1000);
    return () => window.clearTimeout(id);
  }, [phase, timeLeft]);

  const handleStartMatch = () => {
    const balance = account?.balance ?? 0;
    if (!Number.isFinite(betAmount) || betAmount < 0.5) {
      showError('Minimum bet is $0.50.');
      return;
    }
    if (betAmount > balance) {
      showError('Insufficient balance for this match.');
      return;
    }
    if (!placeBet(betAmount, 'RPS')) return;

    soundEngine.playAction();
    setActiveWager(betAmount);
    setOpponentName(OPPONENT_NAMES[Math.floor(Math.random() * OPPONENT_NAMES.length)]);
    setPlayerMove(null);
    setBotMove(null);
    setRoundResult(null);
    setTimeLeft(10);
    setPhase('choosing');
  };

  const potentialWin = Math.round(
    (phase === 'setup' ? betAmount : activeWager) * 2 * (1 - HOUSE_EDGE.rpsRake) * 100
  ) / 100;

  return (
    <div className="flex min-h-screen flex-col bg-[#0B111A] pb-20 lg:pb-6">
      <Confetti active={confetti} />
      <GameHeader
        title="Rock Paper Scissors"
        subtitle="1v1 vs adaptive bot · 10% pot rake (1.80x payout)"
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

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 py-6 sm:px-6">
        {phase === 'setup' && (
          <div className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#15202E] p-6 sm:p-8">
            <div className="text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-500/15 text-orange-400">
                <Hand className="h-7 w-7" />
              </div>
              <h2 className="mt-4 font-display text-2xl font-extrabold text-white">
                Challenge the House Bot
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                Win pays <span className="font-mono font-semibold text-emerald-400">1.80x</span> · Draws refund your stake immediately.
              </p>
            </div>

            <BetControl
              value={betAmount}
              maxBalance={account?.balance ?? 0}
              onChange={setBetAmount}
            />

            <div className="flex items-center justify-between rounded-xl bg-[#0B111A] px-4 py-3 text-sm">
              <span className="text-slate-400">Pot Payout (after 10% rake)</span>
              <span className="font-mono font-bold tabular-nums text-emerald-400">
                {formatCurrency(potentialWin)}
              </span>
            </div>

            <button
              type="button"
              onClick={handleStartMatch}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#F5B731] text-sm font-extrabold uppercase tracking-wider text-[#0B111A] transition hover:bg-amber-300 active:scale-[0.98]"
            >
              <Bot className="h-4.5 w-4.5" />
              Play vs Bot
            </button>
          </div>
        )}

        {phase === 'choosing' && (
          <div className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#15202E] p-6 sm:p-8">
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
              <div>
                <p className="text-xs uppercase tracking-wider text-slate-400">
                  Opponent
                </p>
                <p className="font-display text-lg font-bold text-white">
                  {opponentName}
                </p>
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B111A] px-3 py-1.5 font-mono text-base font-bold tabular-nums text-[#F5B731]">
                <Timer className="h-4 w-4" />
                {timeLeft}s
              </div>
            </div>

            <div className="text-center">
              <p className="text-sm text-slate-400">Stake locked: <span className="font-mono font-bold text-white">{formatCurrency(activeWager)}</span></p>
              <h2 className="mt-1 font-display text-2xl font-extrabold text-white">
                Make Your Throw
              </h2>
            </div>

            <div className="grid grid-cols-3 gap-3 sm:gap-4">
              {(['rock', 'paper', 'scissors'] as const).map((move) => {
                const meta = MOVE_META[move];
                const Icon = meta.icon;
                return (
                  <button
                    key={move}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      handleResolveMove(move);
                    }}
                    className={`flex flex-col items-center justify-center gap-3 rounded-2xl border border-white/10 bg-[#0B111A] py-7 transition hover:-translate-y-0.5 hover:border-[#F5B731]/60 hover:bg-[#1A2736] active:scale-[0.96]`}
                  >
                    <div className={`flex h-14 w-14 items-center justify-center rounded-xl border ${meta.ring}`}>
                      <Icon className="h-7 w-7" />
                    </div>
                    <span className="font-display text-base font-bold text-white">
                      {meta.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {phase === 'reveal' && playerMove && botMove && roundResult && (
          <div className="space-y-6 rounded-2xl border border-white/[0.08] bg-[#15202E] p-6 text-center sm:p-8">
            <p
              className={`font-display text-3xl font-black ${
                roundResult === 'win'
                  ? 'text-emerald-400'
                  : roundResult === 'draw'
                    ? 'text-[#F5B731]'
                    : 'text-red-400'
              }`}
            >
              {roundResult === 'win'
                ? `Victory! +${formatCurrency(potentialWin - activeWager)}`
                : roundResult === 'draw'
                  ? 'Draw — Stake Refunded'
                  : 'House Takes the Round'}
            </p>

            <div className="grid grid-cols-3 items-center gap-3">
              <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/10 bg-[#0B111A] p-5">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  You
                </p>
                {(() => {
                  const Icon = MOVE_META[playerMove].icon;
                  return (
                    <div className={`flex h-16 w-16 items-center justify-center rounded-2xl border ${MOVE_META[playerMove].ring}`}>
                      <Icon className="h-8 w-8" />
                    </div>
                  );
                })()}
                <p className="font-display text-sm font-bold text-white">
                  {MOVE_META[playerMove].label}
                </p>
              </div>

              <span className="font-display text-xl font-black text-slate-500">
                VS
              </span>

              <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/10 bg-[#0B111A] p-5">
                <p className="truncate text-xs font-semibold uppercase tracking-wider text-slate-400">
                  {opponentName}
                </p>
                {(() => {
                  const Icon = MOVE_META[botMove].icon;
                  return (
                    <div className={`flex h-16 w-16 items-center justify-center rounded-2xl border ${MOVE_META[botMove].ring}`}>
                      <Icon className="h-8 w-8" />
                    </div>
                  );
                })()}
                <p className="font-display text-sm font-bold text-white">
                  {MOVE_META[botMove].label}
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setPhase('setup');
                }}
                className="h-12 flex-1 rounded-xl border border-white/15 text-sm font-semibold text-slate-300 transition hover:bg-white/5 hover:text-white"
              >
                Change Bet
              </button>
              <button
                type="button"
                onClick={handleStartMatch}
                className="h-12 flex-1 rounded-xl bg-[#F5B731] text-sm font-extrabold uppercase tracking-wider text-[#0B111A] transition hover:bg-amber-300 active:scale-[0.98]"
              >
                Rematch ({formatCurrency(betAmount)})
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
