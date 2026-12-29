import { useCallback, useEffect, useRef, useState } from 'react';
import { BetControl } from '../../components/BetControl';
import { Confetti } from '../../components/Confetti';
import { GameHeader } from '../../components/GameHeader';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import { soundEngine } from '../../lib/audio';
import { cryptoRandom, formatCurrency, PLINKO_MULTIPLIERS } from '../../lib/gameEngine';

interface PlinkoProps {
  onBack: () => void;
  onOpenWallet: () => void;
}

const ROWS = 16;
const BUCKETS = PLINKO_MULTIPLIERS.length; // 17 buckets

interface PlinkoBall {
  id: number;
  wager: number;
  path: number[]; // length ROWS, each 0 (left) or 1 (right)
  bucketIndex: number;
  x: number;
  y: number;
  row: number;
  progress: number; // 0..1 interpolation between rows
  color: string;
}

function bucketStyle(mult: number): { fill: string; text: string; bgClass: string } {
  if (mult >= 41) return { fill: '#EF4444', text: '#FFFFFF', bgClass: 'bg-red-500 text-white' };
  if (mult >= 10) return { fill: '#F97316', text: '#FFFFFF', bgClass: 'bg-orange-500 text-white' };
  if (mult >= 3) return { fill: '#F5B731', text: '#0B111A', bgClass: 'bg-[#F5B731] text-[#0B111A]' };
  if (mult >= 1) return { fill: '#10B981', text: '#0B111A', bgClass: 'bg-emerald-500 text-[#0B111A]' };
  return { fill: '#334155', text: '#E2E8F0', bgClass: 'bg-slate-700 text-slate-200' };
}

export function Plinko({ onBack, onOpenWallet }: PlinkoProps) {
  const { account, placeBet, creditWin, recordLoss } = useStore();
  const { showWin, showError } = useToast();

  const [betAmount, setBetAmount] = useState(2);
  const [recentHits, setRecentHits] = useState<{ id: number; mult: number; profit: number }[]>([]);
  const [activeBucket, setActiveBucket] = useState<number | null>(null);
  const [activeCount, setActiveCount] = useState(0);
  const [confetti, setConfetti] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ballsRef = useRef<PlinkoBall[]>([]);
  const pegsRef = useRef<{ row: number; col: number; x: number; y: number; pulse: number }[]>([]);
  const nextIdRef = useRef(1);
  const dimsRef = useRef({ width: 620, height: 470, topPad: 28, spacingX: 30, spacingY: 25 });

  // Stable refs for callbacks inside RAF loop
  const creditWinRef = useRef(creditWin);
  const recordLossRef = useRef(recordLoss);
  const showWinRef = useRef(showWin);

  useEffect(() => {
    creditWinRef.current = creditWin;
    recordLossRef.current = recordLoss;
    showWinRef.current = showWin;
  }, [creditWin, recordLoss, showWin]);

  const computePegLayout = useCallback((width: number, height: number) => {
    const topPad = 26;
    const bottomPad = 32;
    const sidePad = 22;
    const usableW = width - sidePad * 2;
    const usableH = height - topPad - bottomPad;
    const spacingX = usableW / (ROWS + 1);
    const spacingY = usableH / (ROWS + 0.35);

    dimsRef.current = { width, height, topPad, spacingX, spacingY };

    const pegs: { row: number; col: number; x: number; y: number; pulse: number }[] = [];
    for (let r = 0; r < ROWS; r++) {
      const count = r + 3;
      const rowWidth = (count - 1) * spacingX;
      const startX = width / 2 - rowWidth / 2;
      const y = topPad + (r + 1) * spacingY;
      for (let c = 0; c < count; c++) {
        pegs.push({ row: r, col: c, x: startX + c * spacingX, y, pulse: 0 });
      }
    }
    pegsRef.current = pegs;
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(300, Math.floor(rect.width));
      const height = Math.max(320, Math.floor(rect.height));
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      computePegLayout(width, height);
    };

    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const { width, height, topPad, spacingX, spacingY } = dimsRef.current;
      ctx.clearRect(0, 0, width, height);

      // Draw pegs
      const pegRadius = Math.max(2.6, Math.min(4.2, spacingX * 0.13));
      for (const peg of pegsRef.current) {
        if (peg.pulse > 0) peg.pulse = Math.max(0, peg.pulse - dt * 3.5);
        ctx.beginPath();
        ctx.arc(peg.x, peg.y, pegRadius + peg.pulse * 2.2, 0, Math.PI * 2);
        ctx.fillStyle =
          peg.pulse > 0.05
            ? `rgba(245, 183, 49, ${0.45 + peg.pulse * 0.55})`
            : 'rgba(203, 213, 225, 0.72)';
        ctx.fill();
      }

      // Advance balls
      const finished: PlinkoBall[] = [];
      const activeBalls: PlinkoBall[] = [];

      for (const ball of ballsRef.current) {
        const speed = 5.4; // rows per second
        ball.progress += dt * speed;

        if (ball.progress >= 1) {
          ball.progress -= 1;
          ball.row += 1;

          // Pulse peg struck at this row
          const rightCount = ball.path.slice(0, ball.row).reduce((s, v) => s + v, 0);
          const peg = pegsRef.current.find(
            (p) => p.row === ball.row - 1 && p.col === rightCount + 1
          );
          if (peg) peg.pulse = 1;

          if (ball.row >= ROWS) {
            finished.push(ball);
            continue;
          }
        }

        // Compute parabolic bounce position between row and row+1
        const rightBefore = ball.path.slice(0, ball.row).reduce((s, v) => s + v, 0);
        const dir = ball.path[ball.row] ?? 0;
        const t = ball.progress;

        const rowWBefore = (ball.row + 1) * spacingX;
        const x0 = width / 2 - rowWBefore / 2 + (rightBefore + 0.5) * spacingX;
        const rowWAfter = (ball.row + 2) * spacingX;
        const x1 = width / 2 - rowWAfter / 2 + (rightBefore + dir + 0.5) * spacingX;

        const y0 = topPad + ball.row * spacingY;
        const y1 = topPad + (ball.row + 1) * spacingY;

        ball.x = x0 + (x1 - x0) * t;
        // Parabolic arc to mimic peg bounce
        const arc = Math.sin(t * Math.PI) * spacingY * 0.34;
        ball.y = y0 + (y1 - y0) * t - arc;

        // Draw ball glow + core
        const r = Math.max(5, Math.min(7.5, spacingX * 0.22));
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, r + 3.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(245, 183, 49, 0.22)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(ball.x, ball.y, r, 0, Math.PI * 2);
        ctx.fillStyle = ball.color;
        ctx.fill();
        ctx.strokeStyle = '#0B111A';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        activeBalls.push(ball);
      }

      ballsRef.current = activeBalls;

      if (finished.length > 0) {
        setActiveCount(activeBalls.length);
        for (const ball of finished) {
          const mult = PLINKO_MULTIPLIERS[ball.bucketIndex];
          const payout = Math.round(ball.wager * mult * 100) / 100;
          setActiveBucket(ball.bucketIndex);
          window.setTimeout(() => {
            setActiveBucket((curr) => (curr === ball.bucketIndex ? null : curr));
          }, 360);

          setRecentHits((prev) => [
            { id: ball.id, mult, profit: payout - ball.wager },
            ...prev,
          ].slice(0, 8));

          if (payout > 0) {
            creditWinRef.current(payout, ball.wager, 'Plinko');
          }
          if (mult >= 10) {
            soundEngine.playJackpot();
            setConfetti(true);
            window.setTimeout(() => setConfetti(false), 2400);
            showWinRef.current(`Plinko hit ${mult}x!`, payout - ball.wager);
          } else if (mult > 1) {
            soundEngine.playCoin();
          } else {
            soundEngine.playTick();
            if (mult < 1) recordLossRef.current(ball.wager, 'Plinko');
          }
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [computePegLayout]);

  const handleDrop = () => {
    const balance = account?.balance ?? 0;
    if (!Number.isFinite(betAmount) || betAmount < 0.5) {
      showError('Minimum bet is $0.50.');
      return;
    }
    if (betAmount > balance) {
      showError('Insufficient balance to drop another ball.');
      return;
    }
    if (!placeBet(betAmount, 'Plinko')) return;

    soundEngine.playAction();
    // Generate fair binomial path of length ROWS
    const path: number[] = [];
    let rightCount = 0;
    for (let i = 0; i < ROWS; i++) {
      const bit = cryptoRandom() < 0.5 ? 0 : 1;
      path.push(bit);
      rightCount += bit;
    }
    const ball: PlinkoBall = {
      id: nextIdRef.current++,
      wager: betAmount,
      path,
      bucketIndex: Math.min(BUCKETS - 1, Math.max(0, rightCount)),
      x: dimsRef.current.width / 2,
      y: dimsRef.current.topPad,
      row: 0,
      progress: 0,
      color: '#F5B731',
    };
    ballsRef.current = [...ballsRef.current, ball];
    setActiveCount(ballsRef.current.length);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0B111A] pb-20 lg:pb-6">
      <Confetti active={confetti} />
      <GameHeader
        title="Plinko"
        subtitle="16 rows · High-risk pyramid up to 110x"
        onBack={onBack}
        onOpenWallet={onOpenWallet}
      />

      <main className="mx-auto grid w-full max-w-6xl flex-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12 lg:items-start">
        {/* Controls */}
        <section className="space-y-5 rounded-2xl border border-white/[0.08] bg-[#15202E] p-5 lg:col-span-4">
          <BetControl
            value={betAmount}
            maxBalance={account?.balance ?? 0}
            onChange={setBetAmount}
            presets={[1, 2, 5, 10, 25]}
          />

          <button
            type="button"
            onClick={handleDrop}
            className="h-12 w-full rounded-xl bg-[#F5B731] text-sm font-extrabold uppercase tracking-wider text-[#0B111A] transition hover:bg-amber-300 active:scale-[0.98]"
          >
            Drop Ball ({formatCurrency(betAmount)})
          </button>

          <p className="text-center text-xs text-slate-400">
            {activeCount > 0
              ? `${activeCount} ball${activeCount > 1 ? 's' : ''} in flight — tap rapidly to multi-drop.`
              : 'Tap Drop Ball rapidly to release multiple balls at once.'}
          </p>

          {recentHits.length > 0 && (
            <div className="border-t border-white/[0.08] pt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                Recent Drops
              </p>
              <div className="flex flex-wrap gap-1.5">
                {recentHits.map((hit) => {
                  const st = bucketStyle(hit.mult);
                  return (
                    <span
                      key={hit.id}
                      className={`rounded-lg px-2 py-1 font-mono text-xs font-bold tabular-nums ${st.bgClass}`}
                    >
                      {hit.mult}x
                    </span>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Pyramid Canvas + Buckets */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#15202E] p-3 sm:p-5 lg:col-span-8">
          <div className="h-[360px] w-full sm:h-[440px]">
            <canvas ref={canvasRef} className="h-full w-full" />
          </div>

          {/* 17 Multiplier Buckets */}
          <div className="mt-1 grid grid-cols-[repeat(17,minmax(0,1fr))] gap-[3px] sm:gap-1">
            {PLINKO_MULTIPLIERS.map((mult, idx) => {
              const st = bucketStyle(mult);
              const isHit = activeBucket === idx;
              return (
                <div
                  key={idx}
                  className={`flex h-8 items-center justify-center rounded-md font-mono text-[9px] font-extrabold tabular-nums transition sm:h-9 sm:text-[11px] ${
                    st.bgClass
                  } ${isHit ? 'animate-gobet-plinko-pulse ring-2 ring-white' : ''}`}
                >
                  {mult >= 10 ? mult : `${mult}x`}
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
