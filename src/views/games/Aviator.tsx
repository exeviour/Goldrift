import { useCallback, useEffect, useRef, useState } from 'react';
import { ShieldCheck, X, Users, RefreshCw } from 'lucide-react';
import { BetControl } from '../../components/BetControl';
import { Confetti } from '../../components/Confetti';
import { GameHeader } from '../../components/GameHeader';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import { soundEngine } from '../../lib/audio';
import { aviatorEngine, formatCurrency } from '../../lib/gameEngine';
import type { AviatorRoundInfo, FakeBet } from '../../types';

type Phase = 'waiting' | 'flying' | 'crashed';

interface AviatorProps {
  onBack: () => void;
  onOpenWallet: () => void;
}

const WAIT_SECONDS = 5;
const CRASH_PAUSE_MS = 2600;

export function Aviator({ onBack, onOpenWallet }: AviatorProps) {
  const { account, placeBet, creditWin, recordLoss } = useStore();
  const { showWin, showError, showToast } = useToast();

  const [phase, setPhase] = useState<Phase>('waiting');
  const [multiplier, setMultiplier] = useState(1.0);
  const [countdown, setCountdown] = useState(WAIT_SECONDS);
  const [history, setHistory] = useState<number[]>(() => aviatorEngine.getHistory());
  const [roundInfo, setRoundInfo] = useState<AviatorRoundInfo>(() =>
    aviatorEngine.nextRound()
  );
  const [fakeBets, setFakeBets] = useState<FakeBet[]>(() =>
    aviatorEngine.generateFakeBets(9)
  );

  const [betAmount, setBetAmount] = useState(10);
  const [activeBet, setActiveBet] = useState<number | null>(null);
  const [queuedBet, setQueuedBet] = useState<number | null>(null);
  const [cashedOutAt, setCashedOutAt] = useState<number | null>(null);
  const [showConfetti, setShowConfetti] = useState(false);

  // Provably fair modal
  const [fairOpen, setFairOpen] = useState(false);
  const [seedInput, setSeedInput] = useState(() => aviatorEngine.getClientSeed());

  // Refs to prevent stale closures inside requestAnimationFrame & timers
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number>(0);
  const phaseRef = useRef<Phase>('waiting');
  const roundRef = useRef<AviatorRoundInfo>(roundInfo);
  const multiplierRef = useRef<number>(1.0);
  const flightStartRef = useRef<number>(0);
  const activeBetRef = useRef<number | null>(null);
  const queuedBetRef = useRef<number | null>(null);
  const cashedOutRef = useRef<number | null>(null);
  const fakeBetsRef = useRef<FakeBet[]>(fakeBets);
  const accountBalanceRef = useRef<number>(account?.balance ?? 0);

  useEffect(() => {
    accountBalanceRef.current = account?.balance ?? 0;
  }, [account?.balance]);

  useEffect(() => {
    activeBetRef.current = activeBet;
  }, [activeBet]);

  useEffect(() => {
    queuedBetRef.current = queuedBet;
  }, [queuedBet]);

  useEffect(() => {
    cashedOutRef.current = cashedOutAt;
  }, [cashedOutAt]);

  useEffect(() => {
    roundRef.current = roundInfo;
  }, [roundInfo]);

  useEffect(() => {
    fakeBetsRef.current = fakeBets;
  }, [fakeBets]);

  const drawGraph = useCallback((currMult: number, currPhase: Phase, elapsedSec: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(280, Math.floor(rect.width));
    const height = Math.max(240, Math.floor(rect.height));

    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // Subtle radar grid
    const padLeft = 42;
    const padBottom = 34;
    const padTop = 26;
    const padRight = 28;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padTop + (plotH * i) / 4;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(width - padRight, y);
      ctx.stroke();
    }
    for (let i = 0; i <= 5; i++) {
      const x = padLeft + (plotW * i) / 5;
      ctx.beginPath();
      ctx.moveTo(x, padTop);
      ctx.lineTo(x, height - padBottom);
      ctx.stroke();
    }

    // Axes
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.moveTo(padLeft, padTop);
    ctx.lineTo(padLeft, height - padBottom);
    ctx.lineTo(width - padRight, height - padBottom);
    ctx.stroke();

    // Axis labels
    ctx.fillStyle = 'rgba(148, 163, 184, 0.65)';
    ctx.font = '500 10px "JetBrains Mono", monospace';
    const maxAxisMult = Math.max(2, currMult * 1.15);
    for (let i = 0; i <= 4; i++) {
      const val = 1 + ((maxAxisMult - 1) * (4 - i)) / 4;
      const y = padTop + (plotH * i) / 4;
      ctx.fillText(`${val.toFixed(1)}x`, 6, y + 3);
    }

    if (currPhase === 'waiting') {
      return;
    }

    // Progress coordinates
    const timeScale = Math.max(8, elapsedSec * 1.12);
    const xEnd = padLeft + Math.min(plotW * 0.94, (elapsedSec / timeScale) * plotW);
    const yRatio = Math.min(0.95, Math.log(Math.max(1, currMult)) / Math.log(Math.max(2, maxAxisMult)));
    const yStart = height - padBottom;
    const yEnd = yStart - yRatio * plotH;

    const cpX = padLeft + (xEnd - padLeft) * 0.62;
    const cpY = yStart - (yStart - yEnd) * 0.14;

    const strokeColor = currPhase === 'crashed' ? '#EF4444' : '#F43F5E';
    const grad = ctx.createLinearGradient(0, yEnd, 0, yStart);
    if (currPhase === 'crashed') {
      grad.addColorStop(0, 'rgba(239, 68, 68, 0.25)');
      grad.addColorStop(1, 'rgba(239, 68, 68, 0.01)');
    } else {
      grad.addColorStop(0, 'rgba(244, 63, 94, 0.34)');
      grad.addColorStop(1, 'rgba(244, 63, 94, 0.02)');
    }

    // Area fill
    ctx.beginPath();
    ctx.moveTo(padLeft, yStart);
    ctx.quadraticCurveTo(cpX, cpY, xEnd, yEnd);
    ctx.lineTo(xEnd, yStart);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Curve stroke
    ctx.beginPath();
    ctx.moveTo(padLeft, yStart);
    ctx.quadraticCurveTo(cpX, cpY, xEnd, yEnd);
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Plane nose indicator (clean vector silhouette)
    if (currPhase === 'flying') {
      const dx = xEnd - cpX;
      const dy = yEnd - cpY;
      const angle = Math.atan2(dy, dx);
      ctx.save();
      ctx.translate(xEnd, yEnd);
      ctx.rotate(angle);
      // Glow dot
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(244, 63, 94, 0.28)';
      ctx.fill();
      // Stylized jet icon
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-10, -7);
      ctx.lineTo(-5, 0);
      ctx.lineTo(-10, 7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      // Crash marker
      ctx.beginPath();
      ctx.arc(xEnd, yEnd, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#EF4444';
      ctx.fill();
    }
  }, []);

  const startWaitingPhase = useCallback(() => {
    window.cancelAnimationFrame(rafRef.current);
    const next = aviatorEngine.nextRound();
    roundRef.current = next;
    setRoundInfo(next);
    const freshFakes = aviatorEngine.generateFakeBets(9);
    fakeBetsRef.current = freshFakes;
    setFakeBets(freshFakes);

    phaseRef.current = 'waiting';
    setPhase('waiting');
    multiplierRef.current = 1.0;
    setMultiplier(1.0);
    setCashedOutAt(null);
    cashedOutRef.current = null;
    setActiveBet(null);
    activeBetRef.current = null;
    setCountdown(WAIT_SECONDS);
    drawGraph(1, 'waiting', 0);
  }, [drawGraph]);

  // Round lifecycle loop
  useEffect(() => {
    let timerId: number | undefined;
    let intervalId: number | undefined;

    if (phase === 'waiting') {
      drawGraph(1, 'waiting', 0);
      let remaining = WAIT_SECONDS;
      setCountdown(remaining);

      intervalId = window.setInterval(() => {
        remaining -= 1;
        setCountdown(Math.max(0, remaining));
        if (remaining <= 0) {
          window.clearInterval(intervalId);
          // Promote queued bet automatically
          if (queuedBetRef.current !== null) {
            const qAmount = queuedBetRef.current;
            setQueuedBet(null);
            queuedBetRef.current = null;
            if (accountBalanceRef.current >= qAmount && placeBet(qAmount, 'Aviator')) {
              setActiveBet(qAmount);
              activeBetRef.current = qAmount;
            } else {
              showError('Insufficient balance for queued Aviator bet.');
            }
          }
          phaseRef.current = 'flying';
          setPhase('flying');
        }
      }, 1000);
    } else if (phase === 'flying') {
      flightStartRef.current = performance.now();
      const targetCrash = roundRef.current.crashPoint;

      const step = (now: number) => {
        if (phaseRef.current !== 'flying') return;
        const elapsed = (now - flightStartRef.current) / 1000;
        const nextMult = Math.floor(Math.exp(0.125 * elapsed) * 100) / 100;

        // Update fake bets auto-cashouts cleanly without stale closures
        let updatedAnyFake = false;
        const nextFakes = fakeBetsRef.current.map((fb) => {
          if (fb.cashedOutAt === null && nextMult >= fb.autoCashout && fb.autoCashout < targetCrash) {
            updatedAnyFake = true;
            return {
              ...fb,
              cashedOutAt: fb.autoCashout,
              profit: Math.round(fb.amount * fb.autoCashout * 100) / 100,
            };
          }
          return fb;
        });
        if (updatedAnyFake) {
          fakeBetsRef.current = nextFakes;
          setFakeBets(nextFakes);
        }

        if (nextMult >= targetCrash) {
          multiplierRef.current = targetCrash;
          setMultiplier(targetCrash);
          phaseRef.current = 'crashed';
          setPhase('crashed');
          drawGraph(targetCrash, 'crashed', elapsed);
          aviatorEngine.recordCrash(targetCrash);
          setHistory(aviatorEngine.getHistory());

          if (activeBetRef.current !== null && cashedOutRef.current === null) {
            soundEngine.playLoss();
            recordLoss(activeBetRef.current, 'Aviator');
          }
          return;
        }

        multiplierRef.current = nextMult;
        setMultiplier(nextMult);
        drawGraph(nextMult, 'flying', elapsed);
        rafRef.current = window.requestAnimationFrame(step);
      };

      rafRef.current = window.requestAnimationFrame(step);
    } else if (phase === 'crashed') {
      timerId = window.setTimeout(() => {
        startWaitingPhase();
      }, CRASH_PAUSE_MS);
    }

    return () => {
      window.cancelAnimationFrame(rafRef.current);
      if (timerId !== undefined) window.clearTimeout(timerId);
      if (intervalId !== undefined) window.clearInterval(intervalId);
    };
  }, [phase, drawGraph, placeBet, recordLoss, showError, startWaitingPhase]);

  const handlePrimaryAction = () => {
    const balance = account?.balance ?? 0;

    // Cashout active flight bet
    if (phase === 'flying' && activeBet !== null && cashedOutAt === null) {
      const m = multiplierRef.current;
      const payout = Math.round(activeBet * m * 100) / 100;
      setCashedOutAt(m);
      cashedOutRef.current = m;
      creditWin(payout, activeBet, 'Aviator');
      if (m >= 3) {
        soundEngine.playJackpot();
        setShowConfetti(true);
        window.setTimeout(() => setShowConfetti(false), 2600);
      } else {
        soundEngine.playWin();
      }
      showWin(`Cashed out at ${m.toFixed(2)}x!`, payout - activeBet);
      return;
    }

    // Cancel queued bet
    if (queuedBet !== null && (phase === 'flying' || phase === 'crashed' || (phase === 'waiting' && activeBet === null))) {
      soundEngine.playClick();
      setQueuedBet(null);
      queuedBetRef.current = null;
      return;
    }

    // Validate bet amount
    if (!Number.isFinite(betAmount) || betAmount < 0.5) {
      showError('Minimum bet is $0.50.');
      return;
    }
    if (betAmount > balance) {
      showError('Insufficient balance for this bet.');
      return;
    }

    // Place bet during waiting phase
    if (phase === 'waiting' && activeBet === null) {
      soundEngine.playAction();
      if (placeBet(betAmount, 'Aviator')) {
        setActiveBet(betAmount);
        activeBetRef.current = betAmount;
      }
      return;
    }

    // Queue bet for next round
    if (phase === 'flying' || phase === 'crashed') {
      soundEngine.playClick();
      setQueuedBet(betAmount);
      queuedBetRef.current = betAmount;
      showToast(`Queued ${formatCurrency(betAmount)} for the next round.`, 'info');
    }
  };

  const handleSaveSeed = () => {
    aviatorEngine.setClientSeed(seedInput);
    setSeedInput(aviatorEngine.getClientSeed());
    setFairOpen(false);
    soundEngine.playClick();
    showToast('Client seed saved for upcoming rounds.', 'success');
  };

  const handleRotateServerSeed = () => {
    aviatorEngine.rotateServerSeed();
    setRoundInfo((prev) => ({
      ...prev,
      serverSeedHash: aviatorEngine.getServerSeedHash(),
    }));
    soundEngine.playClick();
    showToast('Server seed rotated.', 'info');
  };

  const canCashout = phase === 'flying' && activeBet !== null && cashedOutAt === null;
  const potentialCashout = activeBet ? activeBet * multiplier : 0;

  return (
    <div className="flex min-h-screen flex-col bg-[#0B111A] pb-20 lg:pb-6">
      <Confetti active={showConfetti} />
      <GameHeader
        title="Aviator"
        subtitle={`Round #${roundInfo.roundId}`}
        onBack={onBack}
        onOpenWallet={onOpenWallet}
        rightSlot={
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setSeedInput(aviatorEngine.getClientSeed());
              setFairOpen(true);
            }}
            className="hidden h-10 items-center gap-1.5 rounded-xl border border-white/10 bg-[#15202E] px-3 text-xs font-semibold text-slate-300 transition hover:bg-[#1E2D3F] hover:text-white sm:inline-flex"
          >
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            Fairness
          </button>
        }
      />

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-5 sm:px-6">
        {/* Recent Crash History */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {history.map((val, i) => {
            const color =
              val >= 10
                ? 'bg-pink-500/20 text-pink-300 border-pink-500/35'
                : val >= 2
                  ? 'bg-violet-500/20 text-violet-300 border-violet-500/35'
                  : 'bg-sky-500/15 text-sky-300 border-sky-500/25';
            return (
              <span
                key={`${i}-${val}`}
                className={`shrink-0 rounded-lg border px-2.5 py-1 font-mono text-xs font-bold tabular-nums ${color}`}
              >
                {val.toFixed(2)}x
              </span>
            );
          })}
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          {/* Flight Canvas + Controls */}
          <div className="flex flex-col gap-4 lg:col-span-8">
            <div className="relative h-[300px] overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-b from-[#111A27] to-[#0B111A] sm:h-[380px]">
              <canvas ref={canvasRef} className="h-full w-full" />

              {/* Center Readout Overlay */}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                {phase === 'waiting' && (
                  <div className="text-center">
                    <p className="font-mono text-xs font-semibold uppercase tracking-[0.22em] text-slate-400">
                      Next Round In
                    </p>
                    <p className="mt-2 font-mono text-5xl font-bold tabular-nums text-[#F5B731] sm:text-6xl">
                      {countdown}s
                    </p>
                    {activeBet !== null && (
                      <p className="mt-3 text-sm font-semibold text-emerald-400">
                        Bet locked: {formatCurrency(activeBet)}
                      </p>
                    )}
                  </div>
                )}

                {phase === 'flying' && (
                  <div className="text-center">
                    <p className="font-mono text-5xl font-extrabold tabular-nums tracking-tight text-white drop-shadow-[0_6px_28px_rgba(244,63,94,0.45)] sm:text-7xl">
                      {multiplier.toFixed(2)}x
                    </p>
                    {cashedOutAt !== null && (
                      <p className="mt-2 rounded-lg bg-emerald-500/20 px-3 py-1 font-mono text-sm font-bold text-emerald-300">
                        Cashed Out @ {cashedOutAt.toFixed(2)}x
                      </p>
                    )}
                  </div>
                )}

                {phase === 'crashed' && (
                  <div className="animate-gobet-pop text-center">
                    <p className="font-display text-sm font-extrabold uppercase tracking-[0.22em] text-red-400">
                      Flew Away!
                    </p>
                    <p className="mt-1 font-mono text-5xl font-extrabold tabular-nums text-red-500 sm:text-6xl">
                      {multiplier.toFixed(2)}x
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Bet Controls */}
            <div className="grid gap-4 rounded-2xl border border-white/[0.08] bg-[#15202E] p-5 sm:grid-cols-12 sm:items-end">
              <div className="sm:col-span-7">
                <BetControl
                  value={betAmount}
                  maxBalance={account?.balance ?? 0}
                  disabled={activeBet !== null && phase === 'waiting'}
                  onChange={setBetAmount}
                  presets={[1, 5, 10, 25, 100]}
                />
              </div>
              <div className="sm:col-span-5">
                <button
                  type="button"
                  onClick={handlePrimaryAction}
                  disabled={phase === 'waiting' && activeBet !== null}
                  className={`flex h-14 w-full flex-col items-center justify-center rounded-xl px-5 font-extrabold transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-60 ${
                    canCashout
                      ? 'bg-[#F5B731] text-[#0B111A] shadow-lg shadow-[#F5B731]/25 hover:bg-amber-300'
                      : queuedBet !== null
                        ? 'bg-red-500/20 text-red-300 ring-1 ring-red-500/40 hover:bg-red-500/30'
                        : phase === 'waiting' && activeBet !== null
                          ? 'bg-emerald-500/20 text-emerald-300 ring-1 ring-emerald-500/40'
                          : 'bg-emerald-500 text-[#0B111A] hover:bg-emerald-400'
                  }`}
                >
                  {canCashout ? (
                    <>
                      <span className="text-xs uppercase tracking-wider">Cash Out</span>
                      <span className="font-mono text-base tabular-nums">
                        {formatCurrency(potentialCashout)}
                      </span>
                    </>
                  ) : queuedBet !== null ? (
                    <>
                      <span className="text-xs uppercase tracking-wider">Cancel Queued</span>
                      <span className="font-mono text-sm tabular-nums">
                        {formatCurrency(queuedBet)}
                      </span>
                    </>
                  ) : phase === 'waiting' && activeBet !== null ? (
                    <span className="text-sm uppercase tracking-wider">Waiting for Takeoff</span>
                  ) : phase === 'waiting' ? (
                    <>
                      <span className="text-sm uppercase tracking-wider">Place Bet</span>
                      <span className="font-mono text-xs tabular-nums opacity-85">
                        {formatCurrency(betAmount)}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-sm uppercase tracking-wider">Bet Next Round</span>
                      <span className="font-mono text-xs tabular-nums opacity-85">
                        {formatCurrency(betAmount)}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Simulated Live Bets Sidebar */}
          <aside className="rounded-2xl border border-white/[0.08] bg-[#15202E] p-4 lg:col-span-4">
            <div className="mb-3 flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-slate-400" />
                <h2 className="font-display text-sm font-bold text-white">
                  Round Bets
                </h2>
              </div>
              <span className="font-mono text-xs tabular-nums text-slate-400">
                {fakeBets.length + (activeBet ? 1 : 0)}
              </span>
            </div>

            <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
              {activeBet !== null && (
                <div className="flex items-center justify-between rounded-xl border border-[#F5B731]/30 bg-[#F5B731]/10 px-3 py-2 text-xs">
                  <div>
                    <p className="font-semibold text-[#F5B731]">
                      {account?.username ?? 'You'}
                    </p>
                    <p className="font-mono tabular-nums text-slate-300">
                      {formatCurrency(activeBet)}
                    </p>
                  </div>
                  <div className="text-right font-mono tabular-nums">
                    {cashedOutAt !== null ? (
                      <>
                        <p className="font-bold text-emerald-400">
                          {cashedOutAt.toFixed(2)}x
                        </p>
                        <p className="text-emerald-300">
                          +{formatCurrency(activeBet * cashedOutAt)}
                        </p>
                      </>
                    ) : phase === 'crashed' ? (
                      <p className="font-semibold text-red-400">Crashed</p>
                    ) : (
                      <p className="text-slate-400">Riding…</p>
                    )}
                  </div>
                </div>
              )}

              {fakeBets.map((fb) => {
                const won = fb.cashedOutAt !== null;
                return (
                  <div
                    key={fb.id}
                    className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs transition ${
                      won
                        ? 'bg-emerald-500/10 text-emerald-100'
                        : 'bg-[#0B111A]/60 text-slate-300'
                    }`}
                  >
                    <div>
                      <p className="font-medium text-slate-200">{fb.username}</p>
                      <p className="font-mono tabular-nums text-slate-400">
                        {formatCurrency(fb.amount)}
                      </p>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      {won ? (
                        <>
                          <p className="font-bold text-emerald-400">
                            {fb.cashedOutAt?.toFixed(2)}x
                          </p>
                          <p className="text-emerald-300">
                            {formatCurrency(fb.profit)}
                          </p>
                        </>
                      ) : phase === 'crashed' ? (
                        <p className="text-slate-500">—</p>
                      ) : (
                        <p className="text-slate-500">{fb.autoCashout.toFixed(2)}x</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>
        </div>
      </main>

      {/* Provably Fair Modal */}
      {fairOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setFairOpen(false)}
        >
          <div
            className="animate-gobet-pop w-full max-w-md rounded-2xl border border-white/15 bg-[#15202E] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-400" />
                <h3 className="font-display text-lg font-bold text-white">
                  Provably Fair Seeds
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setFairOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Server Seed Hash
                  </label>
                  <button
                    type="button"
                    onClick={handleRotateServerSeed}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#F5B731] hover:text-amber-300"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Rotate
                  </button>
                </div>
                <p className="mt-1.5 break-all rounded-xl border border-white/10 bg-[#0B111A] p-3 font-mono text-xs text-slate-300">
                  {roundInfo.serverSeedHash}
                </p>
              </div>

              <div>
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Your Client Seed
                </label>
                <input
                  type="text"
                  value={seedInput}
                  onChange={(e) => setSeedInput(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#0B111A] px-3 font-mono text-sm text-white focus:border-[#F5B731] focus:outline-none"
                />
              </div>
            </div>

            <div className="mt-6 flex gap-2.5">
              <button
                type="button"
                onClick={() => setFairOpen(false)}
                className="h-10 flex-1 rounded-xl border border-white/15 text-sm font-semibold text-slate-300 hover:bg-white/5"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveSeed}
                className="h-10 flex-1 rounded-xl bg-[#F5B731] text-sm font-bold text-[#0B111A] hover:bg-amber-300"
              >
                Save Seed
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
