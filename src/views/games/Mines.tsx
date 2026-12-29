import { useMemo, useState } from 'react';
import { Bomb, Gem } from 'lucide-react';
import { BetControl } from '../../components/BetControl';
import { Confetti } from '../../components/Confetti';
import { GameHeader } from '../../components/GameHeader';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import { soundEngine } from '../../lib/audio';
import {
  calculateMinesMultiplier,
  formatCurrency,
  generateMinePositions,
  generateServerSeed,
} from '../../lib/gameEngine';

interface MinesProps {
  onBack: () => void;
  onOpenWallet: () => void;
}

const TOTAL_TILES = 25;
const MINE_COUNTS = [1, 3, 5, 10, 15, 20];

type GamePhase = 'idle' | 'playing' | 'cashed' | 'busted';

export function Mines({ onBack, onOpenWallet }: MinesProps) {
  const { account, placeBet, creditWin, recordLoss } = useStore();
  const { showWin, showError } = useToast();

  const [betAmount, setBetAmount] = useState(5);
  const [mineCount, setMineCount] = useState(3);
  const [phase, setPhase] = useState<GamePhase>('idle');
  const [activeWager, setActiveWager] = useState(0);
  const [mines, setMines] = useState<Set<number>>(() => new Set());
  const [revealed, setRevealed] = useState<Set<number>>(() => new Set());
  const [hitMineIndex, setHitMineIndex] = useState<number | null>(null);
  const [confetti, setConfetti] = useState(false);

  const safeFound = useMemo(() => {
    let count = 0;
    revealed.forEach((idx) => {
      if (!mines.has(idx)) count += 1;
    });
    return count;
  }, [revealed, mines]);

  const currentMultiplier = useMemo(
    () => calculateMinesMultiplier(TOTAL_TILES, mineCount, safeFound),
    [mineCount, safeFound]
  );

  const nextMultiplier = useMemo(
    () => calculateMinesMultiplier(TOTAL_TILES, mineCount, safeFound + 1),
    [mineCount, safeFound]
  );

  const maxSafeTiles = TOTAL_TILES - mineCount;
  const potentialPayout = Math.round(activeWager * currentMultiplier * 100) / 100;

  const handleStart = () => {
    const balance = account?.balance ?? 0;
    if (!Number.isFinite(betAmount) || betAmount < 0.5) {
      showError('Minimum bet is $0.50.');
      return;
    }
    if (betAmount > balance) {
      showError('Insufficient balance for this bet.');
      return;
    }
    if (!placeBet(betAmount, 'Mines')) return;

    soundEngine.playAction();
    const seed = generateServerSeed();
    setMines(generateMinePositions(TOTAL_TILES, mineCount, seed));
    setRevealed(new Set());
    setHitMineIndex(null);
    setActiveWager(betAmount);
    setPhase('playing');
  };

  const handleCashout = (finalSafeCount = safeFound) => {
    if (phase !== 'playing' || finalSafeCount <= 0) return;
    const mult = calculateMinesMultiplier(TOTAL_TILES, mineCount, finalSafeCount);
    const payout = Math.round(activeWager * mult * 100) / 100;
    creditWin(payout, activeWager, 'Mines');
    setPhase('cashed');
    if (mult >= 3) {
      soundEngine.playJackpot();
      setConfetti(true);
      window.setTimeout(() => setConfetti(false), 2400);
    } else {
      soundEngine.playWin();
    }
    showWin(`Cashed out ${finalSafeCount} gem${finalSafeCount > 1 ? 's' : ''} (${mult.toFixed(2)}x)!`, payout - activeWager);
  };

  const handleTileClick = (index: number) => {
    if (phase !== 'playing' || revealed.has(index)) return;

    const nextRevealed = new Set(revealed);
    nextRevealed.add(index);
    setRevealed(nextRevealed);

    if (mines.has(index)) {
      soundEngine.playLoss();
      setHitMineIndex(index);
      setPhase('busted');
      recordLoss(activeWager, 'Mines');
      return;
    }

    soundEngine.playGem();
    const newSafe = safeFound + 1;
    if (newSafe >= maxSafeTiles) {
      handleCashout(newSafe);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0B111A] pb-20 lg:pb-6">
      <Confetti active={confetti} />
      <GameHeader
        title="Mines"
        subtitle="Uncover gems, avoid mines · 98% RTP"
        onBack={onBack}
        onOpenWallet={onOpenWallet}
      />

      <main className="mx-auto grid w-full max-w-5xl flex-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12 lg:items-start">
        {/* Control Panel */}
        <section className="space-y-5 rounded-2xl border border-white/[0.08] bg-[#15202E] p-5 lg:col-span-4">
          <BetControl
            value={betAmount}
            maxBalance={account?.balance ?? 0}
            disabled={phase === 'playing'}
            onChange={setBetAmount}
          />

          <div className="space-y-2">
            <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Mine Count
            </label>
            <div className="grid grid-cols-6 gap-1.5">
              {MINE_COUNTS.map((count) => {
                const active = mineCount === count;
                return (
                  <button
                    key={count}
                    type="button"
                    disabled={phase === 'playing'}
                    onClick={() => {
                      soundEngine.playClick();
                      setMineCount(count);
                    }}
                    className={`h-10 rounded-lg font-mono text-xs font-bold tabular-nums transition disabled:opacity-40 ${
                      active
                        ? 'bg-red-500/20 text-red-300 ring-1 ring-red-500/50'
                        : 'bg-[#0B111A] text-slate-300 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    {count}
                  </button>
                );
              })}
            </div>
          </div>

          {phase === 'playing' && (
            <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-white/[0.08] bg-[#0B111A] p-3.5">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-500">
                  Current
                </p>
                <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-emerald-400">
                  {currentMultiplier.toFixed(2)}x
                </p>
              </div>
              <div className="text-right">
                <p className="text-[11px] uppercase tracking-wider text-slate-500">
                  Next Gem
                </p>
                <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-[#F5B731]">
                  {nextMultiplier.toFixed(2)}x
                </p>
              </div>
            </div>
          )}

          {phase === 'playing' ? (
            <button
              type="button"
              disabled={safeFound === 0}
              onClick={() => handleCashout()}
              className="flex h-13 w-full flex-col items-center justify-center rounded-xl bg-[#F5B731] px-4 font-extrabold text-[#0B111A] transition hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span className="text-xs uppercase tracking-wider">
                {safeFound === 0 ? 'Pick a Tile' : 'Cash Out'}
              </span>
              {safeFound > 0 && (
                <span className="font-mono text-sm tabular-nums">
                  {formatCurrency(potentialPayout)}
                </span>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStart}
              className="h-12 w-full rounded-xl bg-emerald-500 text-sm font-extrabold uppercase tracking-wider text-[#0B111A] transition hover:bg-emerald-400 active:scale-[0.98]"
            >
              {phase === 'idle' ? 'Start Round' : 'Play Again'}
            </button>
          )}
        </section>

        {/* 5x5 Tile Grid */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#15202E] p-4 sm:p-6 lg:col-span-8">
          <div className="mx-auto grid max-w-[460px] grid-cols-5 gap-2.5 sm:gap-3">
            {Array.from({ length: TOTAL_TILES }, (_, i) => {
              const isRevealed = revealed.has(i);
              const isMine = mines.has(i);
              const showMine = isMine && (isRevealed || phase === 'busted' || phase === 'cashed');
              const showGem = !isMine && (isRevealed || phase === 'cashed');
              const isHitMine = hitMineIndex === i;

              let tileClass =
                'border-white/[0.08] bg-[#1F2E40] hover:border-white/25 hover:bg-[#273A50]';
              if (isHitMine) {
                tileClass = 'border-red-500 bg-red-500/30 animate-gobet-shake';
              } else if (showMine) {
                tileClass = isRevealed
                  ? 'border-red-500/60 bg-red-500/20'
                  : 'border-red-500/25 bg-[#121B26] opacity-75';
              } else if (showGem) {
                tileClass = isRevealed
                  ? 'border-emerald-400/60 bg-emerald-500/20 animate-gobet-pop'
                  : 'border-emerald-500/20 bg-[#121B26] opacity-55';
              }

              return (
                <button
                  key={i}
                  type="button"
                  disabled={phase !== 'playing' || isRevealed}
                  onClick={() => handleTileClick(i)}
                  className={`flex aspect-square items-center justify-center rounded-xl border transition active:scale-[0.94] disabled:cursor-default ${tileClass}`}
                  aria-label={`Tile ${i + 1}`}
                >
                  {showMine ? (
                    <Bomb
                      className={`h-6 w-6 sm:h-7 sm:w-7 ${
                        isHitMine ? 'text-red-400' : 'text-red-500/80'
                      }`}
                    />
                  ) : showGem ? (
                    <Gem className="h-6 w-6 text-emerald-400 sm:h-7 sm:w-7" />
                  ) : null}
                </button>
              );
            })}
          </div>
          {phase === 'busted' && (
            <p className="mt-5 text-center font-display text-sm font-bold text-red-400">
              Mine hit — wager of {formatCurrency(activeWager)} lost. Try another board.
            </p>
          )}
          {phase === 'cashed' && (
            <p className="mt-5 text-center font-display text-sm font-bold text-emerald-400">
              Collected {formatCurrency(potentialPayout)} at {currentMultiplier.toFixed(2)}x!
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
