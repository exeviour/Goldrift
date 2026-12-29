import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  MoreHorizontal,
  Minus,
  Plus,
  ShieldCheck,
  Volume2,
  VolumeX,
  X,
  RefreshCw,
} from 'lucide-react';
import { Confetti } from '../../components/Confetti';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import { soundEngine } from '../../lib/audio';
import {
  aviatorEngine,
  formatCurrency,
  type TopAviatorWin,
} from '../../lib/gameEngine';
import type { AviatorRoundInfo, FakeBet } from '../../types';

type Phase = 'waiting' | 'flying' | 'crashed';
type FeedTab = 'all' | 'previous' | 'top';
type TopMetric = 'x' | 'win' | 'rounds';
type TopPeriod = 'day' | 'month' | 'year';

interface AviatorProps {
  onBack: () => void;
  onOpenWallet: () => void;
}

interface BetPanelState {
  amount: number;
  mode: 'bet' | 'auto';
  autoBet: boolean;
  autoCashout: boolean;
  autoTarget: number;
  activeBet: number | null;
  queuedBet: number | null;
  cashedOutAt: number | null;
}

const WAIT_SECONDS = 5;
const CRASH_PAUSE_MS = 2800;
const QUICK_AMOUNTS = [1, 2, 5, 10];
const AVATAR_BG = [
  '#F59E0B',
  '#EF4444',
  '#38BDF8',
  '#10B981',
  '#A855F7',
  '#EC4899',
  '#F97316',
  '#14B8A6',
];

function multiplierColorClass(val: number): string {
  if (val >= 10) return 'text-[#C017B4]';
  if (val >= 2) return 'text-[#913EF8]';
  return 'text-[#34B4FF]';
}

function multiplierBgClass(val: number): string {
  if (val >= 10) return 'bg-[#C017B4]/20 text-[#F472B6] border-[#C017B4]/40';
  if (val >= 2) return 'bg-[#913EF8]/20 text-[#C084FC] border-[#913EF8]/40';
  return 'bg-[#34B4FF]/15 text-[#7DD3FC] border-[#34B4FF]/30';
}

function drawRedPropellerPlane(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  propPhase: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // Subtle crimson engine glow
  const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 42);
  glow.addColorStop(0, 'rgba(229, 25, 55, 0.35)');
  glow.addColorStop(1, 'rgba(229, 25, 55, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, 42, 0, Math.PI * 2);
  ctx.fill();

  // Scale plane nicely
  const s = 0.92;
  ctx.scale(s, s);

  // Back tail fin
  ctx.fillStyle = '#B9102A';
  ctx.beginPath();
  ctx.moveTo(-26, -2);
  ctx.lineTo(-34, -15);
  ctx.lineTo(-24, -15);
  ctx.lineTo(-14, -4);
  ctx.closePath();
  ctx.fill();

  // Lower landing gear wheel
  ctx.strokeStyle = '#7F1D1D';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(4, 6);
  ctx.lineTo(8, 13);
  ctx.stroke();
  ctx.fillStyle = '#1E293B';
  ctx.beginPath();
  ctx.arc(8, 14, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Fuselage main body
  ctx.fillStyle = '#E51937';
  ctx.beginPath();
  ctx.moveTo(28, 2);
  ctx.quadraticCurveTo(18, -9, -4, -6);
  ctx.lineTo(-30, -2);
  ctx.lineTo(-28, 4);
  ctx.quadraticCurveTo(-4, 10, 18, 7);
  ctx.quadraticCurveTo(26, 6, 28, 2);
  ctx.closePath();
  ctx.fill();

  // Crisp highlight stripe
  ctx.fillStyle = '#FF4D6A';
  ctx.beginPath();
  ctx.moveTo(20, -1);
  ctx.quadraticCurveTo(4, -5, -16, -2);
  ctx.lineTo(-14, 1);
  ctx.quadraticCurveTo(4, -1, 18, 2);
  ctx.closePath();
  ctx.fill();

  // Cockpit canopy
  ctx.fillStyle = '#0B111A';
  ctx.beginPath();
  ctx.ellipse(2, -4, 7, 3.5, -0.1, 0, Math.PI * 2);
  ctx.fill();

  // Main side wing
  ctx.fillStyle = '#FF2A4B';
  ctx.beginPath();
  ctx.moveTo(8, 2);
  ctx.lineTo(-14, 11);
  ctx.lineTo(-20, 8);
  ctx.lineTo(-4, 1);
  ctx.closePath();
  ctx.fill();

  // White "X" emblem on fuselage tail
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-12, -1.5);
  ctx.lineTo(-7, 2.5);
  ctx.moveTo(-7, -1.5);
  ctx.lineTo(-12, 2.5);
  ctx.stroke();

  // Nose hub
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(28, 2, 2.4, 0, Math.PI * 2);
  ctx.fill();

  // Spinning propeller blur
  const bladeH = 12 + Math.sin(propPhase) * 6;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(30, 2 - bladeH);
  ctx.lineTo(30, 2 + bladeH);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(30, -14);
  ctx.lineTo(30, 18);
  ctx.stroke();

  ctx.restore();
}

function initialPanel(defaultAmount: number, defaultAutoTarget = 2.0): BetPanelState {
  return {
    amount: defaultAmount,
    mode: 'bet',
    autoBet: false,
    autoCashout: false,
    autoTarget: defaultAutoTarget,
    activeBet: null,
    queuedBet: null,
    cashedOutAt: null,
  };
}

export function Aviator({ onBack, onOpenWallet }: AviatorProps) {
  const { account, placeBet, creditWin, recordLoss } = useStore();
  const { showWin, showError, showToast } = useToast();

  const [muted, setMuted] = useState(() => soundEngine.isMuted());
  const [phase, setPhase] = useState<Phase>('waiting');
  const [multiplier, setMultiplier] = useState(1.0);
  const [waitProgress, setWaitProgress] = useState(100);
  const [history, setHistory] = useState<number[]>(() => aviatorEngine.getHistory());
  const [historyOpen, setHistoryOpen] = useState(false);
  const [roundInfo, setRoundInfo] = useState<AviatorRoundInfo>(() =>
    aviatorEngine.nextRound()
  );

  // Dual Bet Panels
  const [showSecondPanel, setShowSecondPanel] = useState(true);
  const [panels, setPanels] = useState<[BetPanelState, BetPanelState]>([
    initialPanel(1, 2.0),
    initialPanel(1, 1.5),
  ]);

  // Bets Feed
  const [feedTab, setFeedTab] = useState<FeedTab>('all');
  const [topMetric, setTopMetric] = useState<TopMetric>('x');
  const [topPeriod, setTopPeriod] = useState<TopPeriod>('day');
  const [fakeBets, setFakeBets] = useState<FakeBet[]>(() =>
    aviatorEngine.generateFakeBets(14)
  );
  const [prevRound, setPrevRound] = useState<{
    crashPoint: number;
    bets: FakeBet[];
  } | null>(null);
  const [totalBettors, setTotalBettors] = useState(3818);

  const [showConfetti, setShowConfetti] = useState(false);
  const [fairOpen, setFairOpen] = useState(false);
  const [seedInput, setSeedInput] = useState(() => aviatorEngine.getClientSeed());

  // Refs to prevent stale closures in RAF loop
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number>(0);
  const phaseRef = useRef<Phase>('waiting');
  const roundRef = useRef<AviatorRoundInfo>(roundInfo);
  const multiplierRef = useRef<number>(1.0);
  const flightStartRef = useRef<number>(0);
  const crashStartRef = useRef<number>(0);
  const lastPlanePosRef = useRef<{ x: number; y: number; angle: number }>({
    x: 60,
    y: 220,
    angle: -0.25,
  });
  const rayAngleRef = useRef<number>(0);
  const panelsRef = useRef<[BetPanelState, BetPanelState]>(panels);
  const fakeBetsRef = useRef<FakeBet[]>(fakeBets);
  const balanceRef = useRef<number>(account?.balance ?? 0);

  useEffect(() => {
    panelsRef.current = panels;
  }, [panels]);

  useEffect(() => {
    fakeBetsRef.current = fakeBets;
  }, [fakeBets]);

  useEffect(() => {
    roundRef.current = roundInfo;
  }, [roundInfo]);

  useEffect(() => {
    balanceRef.current = account?.balance ?? 0;
  }, [account?.balance]);

  const updatePanel = useCallback(
    (index: 0 | 1, patch: Partial<BetPanelState>) => {
      setPanels((prev) => {
        const next: [BetPanelState, BetPanelState] = [
          index === 0 ? { ...prev[0], ...patch } : prev[0],
          index === 1 ? { ...prev[1], ...patch } : prev[1],
        ];
        panelsRef.current = next;
        return next;
      });
    },
    []
  );

  const performCashout = useCallback(
    (index: 0 | 1, multOverride?: number) => {
      const p = panelsRef.current[index];
      if (p.activeBet === null || p.cashedOutAt !== null) return;
      const m = multOverride ?? multiplierRef.current;
      const payout = Math.round(p.activeBet * m * 100) / 100;
      const net = Math.round((payout - p.activeBet) * 100) / 100;

      updatePanel(index, { cashedOutAt: m });
      creditWin(payout, p.activeBet, 'Aviator');

      if (m >= 5) {
        soundEngine.playJackpot();
        setShowConfetti(true);
        window.setTimeout(() => setShowConfetti(false), 2600);
      } else {
        soundEngine.playWin();
      }
      showWin(`Cashed out at ${m.toFixed(2)}x!`, net);
    },
    [creditWin, showWin, updatePanel]
  );

  const drawCanvas = useCallback(
    (
      currMult: number,
      currPhase: Phase,
      elapsedSec: number,
      nowMs: number,
      crashElapsedSec = 0
    ) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(280, Math.floor(rect.width));
      const height = Math.max(220, Math.floor(rect.height));

      if (
        canvas.width !== Math.floor(width * dpr) ||
        canvas.height !== Math.floor(height * dpr)
      ) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      // Origin at bottom-left
      const originX = 24;
      const originY = height - 22;

      // Dark base
      ctx.fillStyle = '#070709';
      ctx.fillRect(0, 0, width, height);

      // Rotating sunburst rays emanating from bottom-left (authentic Aviator look)
      ctx.save();
      ctx.translate(originX, originY);
      const rayCount = 22;
      const maxLen = Math.hypot(width, height) * 1.25;
      const baseRot = currPhase === 'flying' ? rayAngleRef.current : rayAngleRef.current * 0.25;
      for (let i = 0; i < rayCount; i++) {
        const a0 = baseRot + (i * Math.PI * 2) / rayCount;
        const a1 = a0 + Math.PI / rayCount;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, maxLen, a0, a1);
        ctx.closePath();
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.032)' : 'rgba(0,0,0,0.22)';
        ctx.fill();
      }
      ctx.restore();

      // Dynamic multiplier glow behind curve
      const glowColor =
        currPhase === 'crashed'
          ? 'rgba(229, 25, 55, 0.22)'
          : currMult >= 10
            ? 'rgba(192, 23, 180, 0.34)'
            : currMult >= 2
              ? 'rgba(145, 62, 248, 0.30)'
              : 'rgba(52, 180, 255, 0.20)';
      const bgGlow = ctx.createRadialGradient(
        width * 0.48,
        height * 0.56,
        10,
        width * 0.48,
        height * 0.56,
        Math.max(width, height) * 0.6
      );
      bgGlow.addColorStop(0, glowColor);
      bgGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = bgGlow;
      ctx.fillRect(0, 0, width, height);

      // Subtle axes dotted ticks
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      for (let i = 1; i <= 7; i++) {
        ctx.beginPath();
        ctx.arc(originX - 10, originY - (i * (height - 46)) / 7, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 1; i <= 9; i++) {
        ctx.beginPath();
        ctx.arc(originX + (i * (width - 44)) / 9, originY + 10, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }

      if (currPhase === 'waiting') {
        // Plane parked bottom-left idling with gentle prop spin
        drawRedPropellerPlane(ctx, originX + 42, originY - 14, -0.06, nowMs * 0.045);
        return;
      }

      if (currPhase === 'crashed') {
        // Zoom plane rapidly off top-right!
        const last = lastPlanePosRef.current;
        const flyDist = crashElapsedSec * 980;
        const exitX = last.x + Math.cos(last.angle) * flyDist;
        const exitY = last.y + Math.sin(last.angle) * flyDist;
        if (exitX < width + 120 && exitY > -120) {
          drawRedPropellerPlane(ctx, exitX, exitY, last.angle - 0.12, nowMs * 0.08);
        }
        return;
      }

      // Flying curve
      const plotW = width - originX - 44;
      const plotH = height - 62;
      const reach = Math.min(1, elapsedSec / 7.5);
      const bobX = elapsedSec > 7.5 ? Math.sin(elapsedSec * 1.4) * 10 : 0;
      const bobY = elapsedSec > 7.5 ? Math.cos(elapsedSec * 1.9) * 12 : 0;

      const xEnd = originX + 16 + plotW * (0.14 + 0.78 * (1 - Math.exp(-elapsedSec * 0.34))) + bobX;
      const yProgress = Math.min(0.86, 0.08 + 0.78 * reach * (1 - Math.exp(-elapsedSec * 0.28)));
      const yEnd = Math.max(46, originY - yProgress * plotH + bobY);

      const cpX = originX + (xEnd - originX) * 0.62;
      const cpY = originY - (originY - yEnd) * 0.14;

      // Translucent crimson fill under curve
      const areaGrad = ctx.createLinearGradient(0, yEnd, 0, originY);
      areaGrad.addColorStop(0, 'rgba(229, 25, 55, 0.50)');
      areaGrad.addColorStop(1, 'rgba(229, 25, 55, 0.06)');

      ctx.beginPath();
      ctx.moveTo(originX, originY);
      ctx.quadraticCurveTo(cpX, cpY, xEnd, yEnd);
      ctx.lineTo(xEnd, originY);
      ctx.closePath();
      ctx.fillStyle = areaGrad;
      ctx.fill();

      // Bold crimson curve line
      ctx.beginPath();
      ctx.moveTo(originX, originY);
      ctx.quadraticCurveTo(cpX, cpY, xEnd, yEnd);
      ctx.strokeStyle = '#E51937';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Compute tangent angle at curve end
      const angle = Math.max(-0.55, Math.min(-0.12, Math.atan2(yEnd - cpY, xEnd - cpX)));
      lastPlanePosRef.current = { x: xEnd, y: yEnd, angle };

      drawRedPropellerPlane(ctx, xEnd, yEnd - 8, angle, nowMs * 0.06);
    },
    []
  );

  const startWaitingPhase = useCallback(() => {
    window.cancelAnimationFrame(rafRef.current);
    const next = aviatorEngine.nextRound();
    roundRef.current = next;
    setRoundInfo(next);

    const freshFakes = aviatorEngine.generateFakeBets(14);
    fakeBetsRef.current = freshFakes;
    setFakeBets(freshFakes);
    setTotalBettors(3400 + Math.floor(Math.random() * 1400));

    // Reset active/cashed states for both panels cleanly
    setPanels((prev) => {
      const nextPanels: [BetPanelState, BetPanelState] = [
        { ...prev[0], activeBet: null, cashedOutAt: null },
        { ...prev[1], activeBet: null, cashedOutAt: null },
      ];
      panelsRef.current = nextPanels;
      return nextPanels;
    });

    phaseRef.current = 'waiting';
    setPhase('waiting');
    multiplierRef.current = 1.0;
    setMultiplier(1.0);
    setWaitProgress(100);
  }, []);

  // Round lifecycle loop
  useEffect(() => {
    let crashTimer: number | undefined;
    let lastFrame = performance.now();

    if (phase === 'waiting') {
      const waitStart = performance.now();
      const waitMs = WAIT_SECONDS * 1000;

      // Auto-bet promotion during waiting phase
      ([0, 1] as const).forEach((idx) => {
        const p = panelsRef.current[idx];
        if (p.autoBet && p.activeBet === null && p.queuedBet === null && balanceRef.current >= p.amount) {
          if (placeBet(p.amount, 'Aviator')) {
            updatePanel(idx, { activeBet: p.amount });
          }
        }
      });

      const tickWait = (now: number) => {
        if (phaseRef.current !== 'waiting') return;
        const dt = (now - lastFrame) / 1000;
        lastFrame = now;
        rayAngleRef.current += dt * 0.2;

        const elapsed = now - waitStart;
        const pct = Math.max(0, 100 - (elapsed / waitMs) * 100);
        setWaitProgress(pct);
        drawCanvas(1, 'waiting', 0, now);

        if (elapsed >= waitMs) {
          // Promote queued bets automatically
          ([0, 1] as const).forEach((idx) => {
            const p = panelsRef.current[idx];
            if (p.queuedBet !== null) {
              const qAmt = p.queuedBet;
              updatePanel(idx, { queuedBet: null });
              if (balanceRef.current >= qAmt && placeBet(qAmt, 'Aviator')) {
                updatePanel(idx, { activeBet: qAmt });
              } else {
                showError(`Insufficient balance for queued bet on panel ${idx + 1}.`);
              }
            }
          });
          phaseRef.current = 'flying';
          setPhase('flying');
          return;
        }
        rafRef.current = window.requestAnimationFrame(tickWait);
      };

      rafRef.current = window.requestAnimationFrame(tickWait);
    } else if (phase === 'flying') {
      flightStartRef.current = performance.now();
      lastFrame = performance.now();
      const targetCrash = roundRef.current.crashPoint;
      soundEngine.startPlaneLoop();

      const tickFly = (now: number) => {
        if (phaseRef.current !== 'flying') return;
        const dt = Math.min(0.05, (now - lastFrame) / 1000);
        lastFrame = now;
        rayAngleRef.current += dt * 0.38;

        const elapsed = (now - flightStartRef.current) / 1000;
        const nextMult = Math.floor(Math.exp(0.125 * elapsed) * 100) / 100;

        // Update fake bets auto-cashouts
        let changedFake = false;
        const nextFakes = fakeBetsRef.current.map((fb) => {
          if (
            fb.cashedOutAt === null &&
            nextMult >= fb.autoCashout &&
            fb.autoCashout < targetCrash
          ) {
            changedFake = true;
            return {
              ...fb,
              cashedOutAt: fb.autoCashout,
              profit: Math.round(fb.amount * fb.autoCashout * 100) / 100,
            };
          }
          return fb;
        });
        if (changedFake) {
          fakeBetsRef.current = nextFakes;
          setFakeBets(nextFakes);
        }

        // Handle player auto-cashouts
        if (nextMult < targetCrash) {
          ([0, 1] as const).forEach((idx) => {
            const p = panelsRef.current[idx];
            if (
              p.autoCashout &&
              p.activeBet !== null &&
              p.cashedOutAt === null &&
              nextMult >= p.autoTarget
            ) {
              performCashout(idx, p.autoTarget);
            }
          });
        }

        if (nextMult >= targetCrash) {
          multiplierRef.current = targetCrash;
          setMultiplier(targetCrash);
          phaseRef.current = 'crashed';
          crashStartRef.current = performance.now();
          setPhase('crashed');
          soundEngine.stopPlaneLoop();
          soundEngine.playFlewAway();

          setPrevRound({
            crashPoint: targetCrash,
            bets: [...fakeBetsRef.current],
          });

          aviatorEngine.recordCrash(targetCrash);
          setHistory(aviatorEngine.getHistory());

          // Record losses for any active un-cashed bets
          let lostAny = false;
          ([0, 1] as const).forEach((idx) => {
            const p = panelsRef.current[idx];
            if (p.activeBet !== null && p.cashedOutAt === null) {
              lostAny = true;
              recordLoss(p.activeBet, 'Aviator');
            }
          });
          if (lostAny) soundEngine.playLoss();
          return;
        }

        multiplierRef.current = nextMult;
        setMultiplier(nextMult);
        soundEngine.updatePlaneLoop(nextMult);
        drawCanvas(nextMult, 'flying', elapsed, now);
        rafRef.current = window.requestAnimationFrame(tickFly);
      };

      rafRef.current = window.requestAnimationFrame(tickFly);
    } else if (phase === 'crashed') {
      const tickCrash = (now: number) => {
        if (phaseRef.current !== 'crashed') return;
        const ce = (now - crashStartRef.current) / 1000;
        drawCanvas(multiplierRef.current, 'crashed', 0, now, ce);
        if (ce < 1.0) {
          rafRef.current = window.requestAnimationFrame(tickCrash);
        }
      };
      rafRef.current = window.requestAnimationFrame(tickCrash);

      crashTimer = window.setTimeout(() => {
        startWaitingPhase();
      }, CRASH_PAUSE_MS);
    }

    return () => {
      window.cancelAnimationFrame(rafRef.current);
      if (crashTimer !== undefined) window.clearTimeout(crashTimer);
      soundEngine.stopPlaneLoop();
    };
  }, [phase, drawCanvas, placeBet, recordLoss, performCashout, showError, startWaitingPhase, updatePanel]);

  const handlePanelAction = (index: 0 | 1) => {
    const p = panelsRef.current[index];
    const balance = account?.balance ?? 0;

    // 1. Flying + active bet -> Cash Out
    if (phase === 'flying' && p.activeBet !== null && p.cashedOutAt === null) {
      performCashout(index);
      return;
    }

    // 2. Cancel queued bet during flight or crash
    if (p.queuedBet !== null && (phase === 'flying' || phase === 'crashed')) {
      soundEngine.playClick();
      updatePanel(index, { queuedBet: null });
      return;
    }

    // 3. Validate bet amount
    if (!Number.isFinite(p.amount) || p.amount < 0.5) {
      showError('Minimum bet is $0.50.');
      return;
    }
    if (p.amount > balance) {
      showError('Insufficient balance. Tap Deposit to top up play credits.');
      return;
    }

    // 4. Waiting -> place bet now
    if (phase === 'waiting' && p.activeBet === null) {
      soundEngine.playAction();
      if (placeBet(p.amount, 'Aviator')) {
        updatePanel(index, { activeBet: p.amount });
      }
      return;
    }

    // 5. Flying/Crashed -> queue bet for next round
    if (phase === 'flying' || phase === 'crashed') {
      soundEngine.playClick();
      updatePanel(index, { queuedBet: p.amount });
      showToast(`Queued ${formatCurrency(p.amount)} for next round.`, 'info');
    }
  };

  const totalRoundWin = useMemo(() => {
    let sum = fakeBets.reduce((acc, b) => acc + (b.cashedOutAt ? b.profit : 0), 0);
    panels.forEach((p) => {
      if (p.activeBet !== null && p.cashedOutAt !== null) {
        sum += p.activeBet * p.cashedOutAt;
      }
    });
    return sum;
  }, [fakeBets, panels]);

  const cashedCount = useMemo(
    () => fakeBets.filter((b) => b.cashedOutAt !== null).length,
    [fakeBets]
  );

  const topWins: TopAviatorWin[] = useMemo(
    () => aviatorEngine.getTopWins(topMetric, topPeriod),
    [topMetric, topPeriod]
  );

  const renderBetPanel = (index: 0 | 1) => {
    const p = panels[index];
    const canCashout =
      phase === 'flying' && p.activeBet !== null && p.cashedOutAt === null;
    const isQueued = p.queuedBet !== null && (phase === 'flying' || phase === 'crashed');
    const isWaitingLocked = phase === 'waiting' && p.activeBet !== null;
    const livePayout = p.activeBet ? p.activeBet * multiplier : 0;

    return (
      <div
        key={index}
        className="relative rounded-2xl border border-white/[0.08] bg-[#1B1C1D] p-3.5 shadow-xl"
      >
        {/* Top Row: Bet / Auto Segmented Switch + Collapse Toggle */}
        <div className="mb-3 flex items-center justify-center relative">
          <div className="inline-flex rounded-full bg-[#141516] p-0.5 border border-white/[0.06]">
            {(['bet', 'auto'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  updatePanel(index, { mode: tab });
                }}
                className={`h-7 rounded-full px-5 text-xs font-semibold capitalize transition ${
                  p.mode === tab
                    ? 'bg-[#2C2D30] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          {index === 0 && !showSecondPanel && (
            <button
              type="button"
              onClick={() => setShowSecondPanel(true)}
              className="absolute right-0 flex h-7 w-7 items-center justify-center rounded-full bg-[#2C2D30] text-emerald-400 hover:bg-[#3A3B3F]"
              title="Show second bet panel"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          )}
          {index === 1 && (
            <button
              type="button"
              onClick={() => setShowSecondPanel(false)}
              className="absolute right-0 flex h-7 w-7 items-center justify-center rounded-full bg-[#2C2D30] text-slate-300 hover:bg-[#3A3B3F]"
              title="Hide second bet panel"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Main Controls: Stepper + Quick Grid on Left, Action Button on Right */}
        <div className="grid grid-cols-12 gap-2.5 items-center">
          <div className="col-span-7 flex flex-col gap-1.5">
            {/* Stepper */}
            <div className="flex h-9 items-center justify-between rounded-full border border-white/10 bg-[#101112] px-1">
              <button
                type="button"
                disabled={isWaitingLocked}
                onClick={() => {
                  soundEngine.playClick();
                  updatePanel(index, {
                    amount: Math.max(0.5, Math.round((p.amount - 0.5) * 100) / 100),
                  });
                }}
                className="flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#1B1C1D] text-slate-200 hover:bg-white/10 disabled:opacity-40"
                aria-label="Decrease bet"
              >
                <Minus className="h-3 w-3" />
              </button>
              <input
                type="number"
                min="0.5"
                step="0.5"
                disabled={isWaitingLocked}
                value={p.amount}
                onChange={(e) => {
                  const v = parseFloat(e.target.value);
                  updatePanel(index, {
                    amount: Number.isFinite(v) && v >= 0 ? v : 0,
                  });
                }}
                className="w-full bg-transparent text-center font-mono text-sm font-bold tabular-nums text-white focus:outline-none disabled:opacity-50"
              />
              <button
                type="button"
                disabled={isWaitingLocked}
                onClick={() => {
                  soundEngine.playClick();
                  updatePanel(index, {
                    amount: Math.round((p.amount + 0.5) * 100) / 100,
                  });
                }}
                className="flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#1B1C1D] text-slate-200 hover:bg-white/10 disabled:opacity-40"
                aria-label="Increase bet"
              >
                <Plus className="h-3 w-3" />
              </button>
            </div>

            {/* 4 Quick Chips */}
            <div className="grid grid-cols-4 gap-1">
              {QUICK_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  disabled={isWaitingLocked}
                  onClick={() => {
                    soundEngine.playClick();
                    updatePanel(index, { amount: val });
                  }}
                  className="h-7 rounded-full bg-[#141516] font-mono text-[11px] font-semibold tabular-nums text-slate-300 transition hover:bg-[#2C2D30] hover:text-white disabled:opacity-40"
                >
                  {val}
                </button>
              ))}
            </div>
          </div>

          {/* Compact Bet / Cancel / Cash Out Button */}
          <div className="col-span-5">
            <button
              type="button"
              disabled={isWaitingLocked}
              onClick={() => handlePanelAction(index)}
              className={`flex h-[68px] w-full flex-col items-center justify-center rounded-xl border px-2 text-center transition active:scale-[0.98] disabled:cursor-default ${
                canCashout
                  ? 'border-amber-300/60 bg-gradient-to-b from-[#F59E0B] to-[#D97706] text-white shadow-[0_4px_16px_rgba(245,158,11,0.3)] hover:brightness-110'
                  : isQueued
                    ? 'border-red-400/60 bg-gradient-to-b from-[#DC2626] to-[#B91C1C] text-white hover:brightness-110'
                    : isWaitingLocked
                      ? 'border-emerald-400/40 bg-[#1F3A20] text-emerald-200'
                      : 'border-[#4ADE80]/40 bg-gradient-to-b from-[#28A909] to-[#1E8A05] text-white shadow-[0_4px_14px_rgba(40,169,9,0.22)] hover:brightness-110'
              }`}
            >
              {canCashout ? (
                <>
                  <span className="font-display text-xs font-extrabold uppercase tracking-wide">
                    Cash Out
                  </span>
                  <span className="font-mono text-sm font-bold tabular-nums leading-tight">
                    {livePayout.toFixed(2)} USD
                  </span>
                </>
              ) : isQueued ? (
                <>
                  <span className="font-display text-sm font-extrabold uppercase tracking-wide">
                    Cancel
                  </span>
                  <span className="text-[10px] opacity-90">Queued</span>
                </>
              ) : isWaitingLocked ? (
                <>
                  <span className="font-display text-xs font-extrabold uppercase tracking-wide">
                    Bet Placed
                  </span>
                  <span className="font-mono text-xs tabular-nums text-emerald-300">
                    {(p.activeBet ?? 0).toFixed(2)} USD
                  </span>
                </>
              ) : (
                <>
                  <span className="font-display text-sm font-extrabold leading-tight">
                    Bet
                  </span>
                  <span className="font-mono text-sm font-bold tabular-nums leading-tight">
                    {p.amount.toFixed(2)}{' '}
                    <span className="text-[10px] font-semibold opacity-90">USD</span>
                  </span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Auto Options Row */}
        {p.mode === 'auto' && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.08] pt-3 text-xs">
            <label className="inline-flex cursor-pointer items-center gap-2 text-slate-300">
              <button
                type="button"
                role="switch"
                aria-checked={p.autoBet}
                onClick={() => updatePanel(index, { autoBet: !p.autoBet })}
                className={`relative h-5 w-9 rounded-full transition ${
                  p.autoBet ? 'bg-emerald-500' : 'bg-[#2C2D30]'
                }`}
              >
                <span
                  className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${
                    p.autoBet ? 'left-4.5' : 'left-0.5'
                  }`}
                />
              </button>
              <span className="font-medium">Auto Bet</span>
            </label>

            <div className="flex items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-slate-300">
                <button
                  type="button"
                  role="switch"
                  aria-checked={p.autoCashout}
                  onClick={() => updatePanel(index, { autoCashout: !p.autoCashout })}
                  className={`relative h-5 w-9 rounded-full transition ${
                    p.autoCashout ? 'bg-emerald-500' : 'bg-[#2C2D30]'
                  }`}
                >
                  <span
                    className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${
                      p.autoCashout ? 'left-4.5' : 'left-0.5'
                    }`}
                  />
                </button>
                <span className="font-medium">Auto Cash Out</span>
              </label>
              <div className="flex items-center rounded-full border border-white/10 bg-[#101112] px-2.5 py-1">
                <input
                  type="number"
                  min="1.05"
                  max="100"
                  step="0.1"
                  value={p.autoTarget}
                  onChange={(e) => {
                    const v = parseFloat(e.target.value);
                    updatePanel(index, {
                      autoTarget: Number.isFinite(v) && v >= 1.05 ? v : 1.05,
                    });
                  }}
                  className="w-12 bg-transparent text-center font-mono text-xs font-bold tabular-nums text-white focus:outline-none"
                />
                <span className="font-mono text-xs text-slate-400">×</span>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0E0F10] pb-20 text-white lg:pb-8">
      <Confetti active={showConfetti} />

      {/* Top Lobby / Deposit Strip (authentic MWOS Aviator style) */}
      <div className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#0B0C0D]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-3 py-2 sm:px-5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onBack();
            }}
            className="inline-flex h-8 items-center gap-1 text-sm font-medium text-slate-200 hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" />
            Lobby
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onOpenWallet();
            }}
            className="h-8 rounded-md border border-[#4ADE80]/80 bg-[#28A909]/15 px-5 text-xs font-bold text-[#4ADE80] transition hover:bg-[#28A909]/25"
          >
            Deposit
          </button>
        </div>

        {/* Aviator Brand & Balance Bar */}
        <div className="mx-auto flex max-w-6xl items-center justify-between border-t border-white/[0.05] px-3 py-2 sm:px-5">
          <div className="flex items-center gap-2.5">
            <span className="font-display text-xl font-black italic tracking-tight text-[#E51937]">
              Aviator
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="font-mono text-sm font-bold tabular-nums text-white">
              {(account?.balance ?? 0).toFixed(2)}{' '}
              <span className="text-xs font-semibold text-slate-400">USD</span>
            </span>
            <button
              type="button"
              onClick={() => {
                const next = soundEngine.toggleMute();
                setMuted(next);
                if (!next) {
                  soundEngine.playClick();
                  if (phaseRef.current === 'flying') {
                    soundEngine.startPlaneLoop();
                  }
                }
              }}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1B1C1D] text-slate-300 hover:text-white"
              aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setSeedInput(aviatorEngine.getClientSeed());
                setFairOpen(true);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1B1C1D] text-emerald-400 hover:text-emerald-300"
              aria-label="Provably fair settings"
            >
              <ShieldCheck className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      <main className="mx-auto flex w-full min-w-0 max-w-6xl flex-1 flex-col gap-3 overflow-x-hidden px-2.5 py-2.5 sm:px-5 sm:py-4">
        {/* Multiplier History Strip */}
        <div className="relative flex min-w-0 items-center gap-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto py-1 pr-2">
            {history.slice(0, 18).map((val, i) => (
              <span
                key={`${i}-${val}`}
                className={`shrink-0 font-mono text-xs font-bold tabular-nums ${multiplierColorClass(val)}`}
              >
                {val.toFixed(2)}x
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setHistoryOpen((v) => !v);
            }}
            className="flex h-7 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-[#1B1C1D] text-slate-300 hover:text-white"
            aria-label="Expand round history"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>

          {historyOpen && (
            <div className="absolute right-0 top-9 z-30 w-full max-w-md rounded-2xl border border-white/15 bg-[#1B1C1D] p-3.5 shadow-2xl">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                  Round History
                </span>
                <button
                  type="button"
                  onClick={() => setHistoryOpen(false)}
                  className="text-slate-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {history.map((val, i) => (
                  <span
                    key={`${i}-${val}`}
                    className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold tabular-nums ${multiplierBgClass(val)}`}
                  >
                    {val.toFixed(2)}x
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Flight Stage */}
        <div className="relative h-[240px] w-full overflow-hidden rounded-2xl border border-white/[0.08] bg-[#070709] sm:h-[340px]">
          <canvas ref={canvasRef} className="h-full w-full" />

          {/* Center Phase Overlay */}
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            {phase === 'waiting' && (
              <div className="flex flex-col items-center gap-3 px-6 text-center">
                <p className="font-display text-sm font-extrabold uppercase tracking-[0.2em] text-slate-200 sm:text-base">
                  Waiting for next round
                </p>
                <div className="h-1.5 w-48 overflow-hidden rounded-full bg-white/15 sm:w-56">
                  <div
                    className="h-full rounded-full bg-[#E51937] transition-[width] duration-75"
                    style={{ width: `${waitProgress}%` }}
                  />
                </div>
              </div>
            )}

            {phase === 'flying' && (
              <p className="font-mono text-5xl font-black tabular-nums tracking-tight text-white drop-shadow-[0_6px_28px_rgba(0,0,0,0.65)] sm:text-7xl">
                {multiplier.toFixed(2)}x
              </p>
            )}

            {phase === 'crashed' && (
              <div className="animate-gobet-pop text-center">
                <p className="font-display text-xl font-black uppercase tracking-wider text-white sm:text-2xl">
                  Flew Away!
                </p>
                <p className="mt-0.5 font-mono text-5xl font-black tabular-nums text-[#E51937] sm:text-6xl">
                  {multiplier.toFixed(2)}x
                </p>
              </div>
            )}
          </div>

          {/* Bottom-right active bettors badge */}
          <div className="pointer-events-none absolute bottom-3 right-3 inline-flex items-center gap-2 rounded-full bg-black/60 px-3 py-1 backdrop-blur-xs">
            <div className="flex -space-x-1.5">
              {AVATAR_BG.slice(0, 3).map((bg, i) => (
                <span
                  key={i}
                  className="h-4.5 w-4.5 rounded-full border border-black"
                  style={{ backgroundColor: bg }}
                />
              ))}
            </div>
            <span className="font-mono text-xs font-bold tabular-nums text-white">
              {totalBettors.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Dual Bet Panels */}
        <div
          className={`grid gap-3 ${
            showSecondPanel ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
          }`}
        >
          {renderBetPanel(0)}
          {showSecondPanel && renderBetPanel(1)}
        </div>

        {/* Tabbed Live Feed (All Bets / Previous / Top) */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#1B1C1D] p-3 sm:p-4">
          {/* Feed Tabs */}
          <div className="mb-3 flex rounded-full bg-[#141516] p-1">
            {(
              [
                { id: 'all', label: 'All Bets' },
                { id: 'previous', label: 'Previous' },
                { id: 'top', label: 'Top' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setFeedTab(tab.id);
                }}
                className={`h-8 flex-1 rounded-full text-xs font-semibold transition ${
                  feedTab === tab.id
                    ? 'bg-[#2C2D30] text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {feedTab === 'all' && (
            <div className="space-y-2.5">
              {/* Summary Bar */}
              <div className="flex items-center justify-between gap-4 border-b border-white/[0.06] pb-2.5">
                <div>
                  <div className="flex -space-x-1.5 mb-1">
                    {AVATAR_BG.slice(0, 3).map((bg, i) => (
                      <span
                        key={i}
                        className="h-5 w-5 rounded-full border border-[#1B1C1D]"
                        style={{ backgroundColor: bg }}
                      />
                    ))}
                  </div>
                  <p className="font-mono text-xs font-bold tabular-nums text-white">
                    {cashedCount + (panels.some((p) => p.cashedOutAt !== null) ? 1 : 0)}/{fakeBets.length + panels.filter((p) => p.activeBet !== null).length}{' '}
                    <span className="font-sans font-normal text-slate-400">Bets</span>
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono text-base font-bold tabular-nums text-white">
                    {totalRoundWin.toFixed(2)}
                  </p>
                  <p className="text-[11px] text-slate-400">Total win USD</p>
                </div>
              </div>

              {/* Column Header */}
              <div className="grid grid-cols-12 px-2 text-[11px] font-medium text-slate-400">
                <span className="col-span-5">Player</span>
                <span className="col-span-2 text-right">Bet USD</span>
                <span className="col-span-2 text-center">X</span>
                <span className="col-span-3 text-right">Win USD</span>
              </div>

              {/* Rows */}
              <div className="space-y-1 max-h-[340px] overflow-y-auto pr-0.5">
                {panels.map((p, idx) =>
                  p.activeBet !== null ? (
                    <div
                      key={`me-${idx}`}
                      className={`grid grid-cols-12 items-center rounded-xl border px-2 py-1.5 text-xs ${
                        p.cashedOutAt !== null
                          ? 'border-[#28A909]/50 bg-[#123405] text-white'
                          : 'border-[#F5B731]/35 bg-[#F5B731]/10 text-white'
                      }`}
                    >
                      <div className="col-span-5 flex items-center gap-2 min-w-0">
                        <span className="h-6 w-6 shrink-0 rounded-full bg-[#F5B731] flex items-center justify-center font-display text-[10px] font-black text-[#0B111A]">
                          Y
                        </span>
                        <span className="truncate font-semibold">
                          {account?.username ?? 'You'}
                        </span>
                      </div>
                      <span className="col-span-2 text-right font-mono tabular-nums">
                        {p.activeBet.toFixed(2)}
                      </span>
                      <span className="col-span-2 text-center font-mono font-bold tabular-nums">
                        {p.cashedOutAt !== null ? (
                          <span className={multiplierColorClass(p.cashedOutAt)}>
                            {p.cashedOutAt.toFixed(2)}x
                          </span>
                        ) : (
                          '—'
                        )}
                      </span>
                      <span className="col-span-3 text-right font-mono font-bold tabular-nums text-emerald-300">
                        {p.cashedOutAt !== null
                          ? (p.activeBet * p.cashedOutAt).toFixed(2)
                          : ''}
                      </span>
                    </div>
                  ) : null
                )}

                {fakeBets.map((fb, i) => {
                  const won = fb.cashedOutAt !== null;
                  return (
                    <div
                      key={fb.id}
                      className={`grid grid-cols-12 items-center rounded-xl border px-2 py-1.5 text-xs ${
                        won
                          ? 'border-[#28A909]/35 bg-[#123405]/70'
                          : 'border-transparent bg-[#101112]'
                      }`}
                    >
                      <div className="col-span-5 flex items-center gap-2 min-w-0">
                        <span
                          className="h-6 w-6 shrink-0 rounded-full"
                          style={{ backgroundColor: AVATAR_BG[i % AVATAR_BG.length] }}
                        />
                        <span className="truncate font-medium text-slate-300">
                          {fb.username}
                        </span>
                      </div>
                      <span className="col-span-2 text-right font-mono tabular-nums text-slate-300">
                        {fb.amount.toFixed(2)}
                      </span>
                      <span className="col-span-2 text-center font-mono font-bold tabular-nums">
                        {won ? (
                          <span className={multiplierColorClass(fb.cashedOutAt!)}>
                            {fb.cashedOutAt!.toFixed(2)}x
                          </span>
                        ) : (
                          ''
                        )}
                      </span>
                      <span className="col-span-3 text-right font-mono font-bold tabular-nums text-white">
                        {won ? fb.profit.toFixed(2) : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {feedTab === 'previous' && (
            <div className="space-y-3">
              {prevRound ? (
                <>
                  <div className="rounded-xl bg-[#101112] py-3 text-center">
                    <p className="text-xs text-slate-400">Round Result</p>
                    <p
                      className={`mt-0.5 font-mono text-2xl font-black tabular-nums ${multiplierColorClass(prevRound.crashPoint)}`}
                    >
                      {prevRound.crashPoint.toFixed(2)}x
                    </p>
                  </div>
                  <div className="space-y-1 max-h-[300px] overflow-y-auto">
                    {prevRound.bets.map((fb, i) => {
                      const won = fb.cashedOutAt !== null;
                      return (
                        <div
                          key={fb.id}
                          className={`grid grid-cols-12 items-center rounded-xl px-2 py-1.5 text-xs ${
                            won ? 'bg-[#123405]/70' : 'bg-[#101112]'
                          }`}
                        >
                          <div className="col-span-5 flex items-center gap-2">
                            <span
                              className="h-6 w-6 shrink-0 rounded-full"
                              style={{ backgroundColor: AVATAR_BG[i % AVATAR_BG.length] }}
                            />
                            <span className="text-slate-300">{fb.username}</span>
                          </div>
                          <span className="col-span-2 text-right font-mono tabular-nums text-slate-300">
                            {fb.amount.toFixed(2)}
                          </span>
                          <span className="col-span-2 text-center font-mono font-bold tabular-nums">
                            {won ? (
                              <span className={multiplierColorClass(fb.cashedOutAt!)}>
                                {fb.cashedOutAt!.toFixed(2)}x
                              </span>
                            ) : (
                              '—'
                            )}
                          </span>
                          <span className="col-span-3 text-right font-mono font-bold tabular-nums text-white">
                            {won ? fb.profit.toFixed(2) : ''}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </>
              ) : (
                <p className="py-8 text-center text-sm text-slate-400">
                  Complete the current round to see previous results.
                </p>
              )}
            </div>
          )}

          {feedTab === 'top' && (
            <div className="space-y-3">
              {/* Sub-filter Pills */}
              <div className="space-y-1.5">
                <div className="grid grid-cols-3 rounded-full bg-[#141516] p-0.5">
                  {(['x', 'win', 'rounds'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setTopMetric(m)}
                      className={`h-7 rounded-full text-xs font-semibold capitalize transition ${
                        topMetric === m ? 'bg-[#2C2D30] text-white' : 'text-slate-400'
                      }`}
                    >
                      {m === 'x' ? 'X' : m === 'win' ? 'Win' : 'Rounds'}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-3 rounded-full bg-[#141516] p-0.5">
                  {(['day', 'month', 'year'] as const).map((per) => (
                    <button
                      key={per}
                      type="button"
                      onClick={() => setTopPeriod(per)}
                      className={`h-7 rounded-full text-xs font-semibold capitalize transition ${
                        topPeriod === per ? 'bg-[#2C2D30] text-white' : 'text-slate-400'
                      }`}
                    >
                      {per}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                {topWins.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-xl border border-white/[0.06] bg-[#101112] p-3"
                  >
                    <div className="mb-2 flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-8 w-8 rounded-full"
                          style={{ backgroundColor: entry.avatarColor }}
                        />
                        <div>
                          <p className="text-xs font-bold text-white">{entry.player}</p>
                          <p className="font-mono text-[10px] text-slate-500">{entry.date}</p>
                        </div>
                      </div>
                      <ShieldCheck className="h-4 w-4 text-slate-500" />
                    </div>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Bet USD</span>
                        <span className="font-mono tabular-nums text-white">
                          {entry.bet.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Result</span>
                        <span className="font-mono font-bold tabular-nums text-[#C017B4]">
                          {entry.mult.toFixed(2)}x
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Win USD</span>
                        <span className="font-mono tabular-nums text-white">
                          {entry.win.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Round max.</span>
                        <span className="font-mono font-bold tabular-nums text-[#C017B4]">
                          {entry.roundMax.toFixed(2)}x
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Provably Fair Footer */}
          <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3 text-xs text-slate-400">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setSeedInput(aviatorEngine.getClientSeed());
                setFairOpen(true);
              }}
              className="inline-flex items-center gap-1.5 hover:text-white"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
              Provably Fair Game
            </button>
            <span className="font-mono text-[11px] text-slate-500">
              Round #{roundInfo.roundId}
            </span>
          </div>
        </section>
      </main>

      {/* Provably Fair Modal */}
      {fairOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setFairOpen(false)}
        >
          <div
            className="animate-gobet-pop w-full max-w-md rounded-2xl border border-white/15 bg-[#1B1C1D] p-6 shadow-2xl"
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
                    onClick={() => {
                      aviatorEngine.rotateServerSeed();
                      setRoundInfo((prev) => ({
                        ...prev,
                        serverSeedHash: aviatorEngine.getServerSeedHash(),
                      }));
                      soundEngine.playClick();
                      showToast('Server seed rotated.', 'info');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#F5B731] hover:text-amber-300"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Rotate
                  </button>
                </div>
                <p className="mt-1.5 break-all rounded-xl border border-white/10 bg-[#101112] p-3 font-mono text-xs text-slate-300">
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
                  className="mt-1.5 h-11 w-full rounded-xl border border-white/15 bg-[#101112] px-3 font-mono text-sm text-white focus:border-[#F5B731] focus:outline-none"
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
                onClick={() => {
                  aviatorEngine.setClientSeed(seedInput);
                  setSeedInput(aviatorEngine.getClientSeed());
                  setFairOpen(false);
                  soundEngine.playClick();
                  showToast('Client seed saved for upcoming rounds.', 'success');
                }}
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
