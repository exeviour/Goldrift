import { useRef, useState } from 'react';
import { BetControl } from '../../components/BetControl';
import { Confetti } from '../../components/Confetti';
import { GameHeader } from '../../components/GameHeader';
import { useStore } from '../../context/StoreContext';
import { useToast } from '../../context/ToastContext';
import { soundEngine } from '../../lib/audio';
import { formatCurrency, spinWheelResult, WHEEL_SEGMENTS } from '../../lib/gameEngine';
import type { WheelSegment } from '../../types';

interface WheelProps {
  onBack: () => void;
  onOpenWallet: () => void;
}

const SLICE_COUNT = WHEEL_SEGMENTS.length;
const SLICE_ANGLE = 360 / SLICE_COUNT;

function describeArcSlice(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const startRad = ((startDeg - 90) * Math.PI) / 180;
  const endRad = ((endDeg - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(startRad);
  const y1 = cy + r * Math.sin(startRad);
  const x2 = cx + r * Math.cos(endRad);
  const y2 = cy + r * Math.sin(endRad);
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2} Z`;
}

export function Wheel({ onBack, onOpenWallet }: WheelProps) {
  const { account, placeBet, creditWin, recordLoss } = useStore();
  const { showWin, showError } = useToast();

  const [betAmount, setBetAmount] = useState(5);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [lastResult, setLastResult] = useState<WheelSegment | null>(null);
  const [confetti, setConfetti] = useState(false);
  const rotationRef = useRef(0);

  const handleSpin = () => {
    if (spinning) return;
    const balance = account?.balance ?? 0;
    if (!Number.isFinite(betAmount) || betAmount < 0.5) {
      showError('Minimum bet is $0.50.');
      return;
    }
    if (betAmount > balance) {
      showError('Insufficient balance for this spin.');
      return;
    }
    if (!placeBet(betAmount, 'Wheel')) return;

    const wager = betAmount;
    const { segment, index } = spinWheelResult();
    soundEngine.playAction();
    setSpinning(true);
    setLastResult(null);

    // Align target segment center to top (0 deg pointer)
    const segCenter = index * SLICE_ANGLE + SLICE_ANGLE / 2;
    const jitter = (Math.random() - 0.5) * (SLICE_ANGLE * 0.65);
    const currentMod = ((rotationRef.current % 360) + 360) % 360;
    const targetMod = (360 - segCenter + jitter + 360) % 360;
    const delta = 360 * 6 + ((targetMod - currentMod + 360) % 360);
    const nextRotation = rotationRef.current + delta;
    rotationRef.current = nextRotation;
    setRotation(nextRotation);

    window.setTimeout(() => {
      setSpinning(false);
      setLastResult(segment);
      const payout = Math.round(wager * segment.multiplier * 100) / 100;
      if (segment.multiplier > 0) {
        creditWin(payout, wager, 'Wheel');
        if (segment.multiplier >= 5) {
          soundEngine.playJackpot();
          setConfetti(true);
          window.setTimeout(() => setConfetti(false), 2600);
        } else {
          soundEngine.playWin();
        }
        if (segment.multiplier > 1) {
          showWin(`Landed on ${segment.label}!`, payout - wager);
        }
      } else {
        soundEngine.playLoss();
        recordLoss(wager, 'Wheel');
      }
    }, 4100);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0B111A] pb-20 lg:pb-6">
      <Confetti active={confetti} />
      <GameHeader
        title="Fortune Wheel"
        subtitle="7 segments · Up to 20x multiplier"
        onBack={onBack}
        onOpenWallet={onOpenWallet}
      />

      <main className="mx-auto grid w-full max-w-5xl flex-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12 lg:items-center">
        {/* Control Panel */}
        <section className="space-y-5 rounded-2xl border border-white/[0.08] bg-[#15202E] p-5 lg:col-span-4">
          <BetControl
            value={betAmount}
            maxBalance={account?.balance ?? 0}
            disabled={spinning}
            onChange={setBetAmount}
          />

          <button
            type="button"
            disabled={spinning}
            onClick={handleSpin}
            className="h-12 w-full rounded-xl bg-[#F5B731] text-sm font-extrabold uppercase tracking-wider text-[#0B111A] transition hover:bg-amber-300 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55"
          >
            {spinning ? 'Spinning…' : 'Spin Wheel'}
          </button>

          {/* Odds Legend */}
          <div className="border-t border-white/[0.08] pt-4">
            <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
              Segment Odds
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              {WHEEL_SEGMENTS.map((seg) => (
                <div
                  key={seg.label}
                  className="flex items-center justify-between rounded-lg bg-[#0B111A] px-2.5 py-1.5 text-xs"
                >
                  <span className="flex items-center gap-2 font-mono font-bold text-white">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: seg.color }}
                    />
                    {seg.label}
                  </span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {Math.round(seg.probability * 100)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Wheel Stage */}
        <section className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-[#15202E] p-6 lg:col-span-8">
          <div className="relative flex items-center justify-center">
            {/* Pointer */}
            <div
              className="absolute -top-2.5 z-20 h-0 w-0 border-l-[14px] border-r-[14px] border-t-[26px] border-l-transparent border-r-transparent border-t-[#F5B731] drop-shadow-[0_4px_8px_rgba(0,0,0,0.6)]"
              aria-hidden="true"
            />

            {/* Rotating SVG Wheel */}
            <div
              className="h-[290px] w-[290px] rounded-full border-[6px] border-[#263547] shadow-[0_0_50px_rgba(0,0,0,0.45)] sm:h-[340px] sm:w-[340px]"
              style={{
                transform: `rotate(${rotation}deg)`,
                transition: spinning
                  ? 'transform 4s cubic-bezier(0.14, 0.85, 0.2, 1)'
                  : 'none',
              }}
            >
              <svg viewBox="0 0 300 300" className="h-full w-full">
                {WHEEL_SEGMENTS.map((seg, i) => {
                  const start = i * SLICE_ANGLE;
                  const end = (i + 1) * SLICE_ANGLE;
                  const midRad = ((start + SLICE_ANGLE / 2 - 90) * Math.PI) / 180;
                  const tx = 150 + 98 * Math.cos(midRad);
                  const ty = 150 + 98 * Math.sin(midRad);
                  return (
                    <g key={seg.label}>
                      <path
                        d={describeArcSlice(150, 150, 146, start, end)}
                        fill={seg.color}
                        stroke="#0B111A"
                        strokeWidth="2.5"
                      />
                      <text
                        x={tx}
                        y={ty}
                        fill={seg.textColor}
                        fontSize="22"
                        fontWeight="800"
                        fontFamily="JetBrains Mono, monospace"
                        textAnchor="middle"
                        dominantBaseline="middle"
                        transform={`rotate(${start + SLICE_ANGLE / 2}, ${tx}, ${ty})`}
                      >
                        {seg.label}
                      </text>
                    </g>
                  );
                })}
                <circle cx="150" cy="150" r="24" fill="#0B111A" stroke="#F5B731" strokeWidth="4" />
              </svg>
            </div>
          </div>

          <div className="mt-6 h-12 text-center">
            {lastResult ? (
              <div className="animate-gobet-pop">
                <p
                  className={`font-display text-2xl font-black ${
                    lastResult.multiplier > 1
                      ? 'text-emerald-400'
                      : lastResult.multiplier === 1
                        ? 'text-slate-200'
                        : 'text-red-400'
                  }`}
                >
                  {lastResult.multiplier > 1
                    ? `${lastResult.label} Win — ${formatCurrency(betAmount * lastResult.multiplier)}`
                    : lastResult.multiplier === 1
                      ? '1x — Bet Returned'
                      : '0x — Better Luck Next Spin'}
                </p>
              </div>
            ) : (
              <p className="text-sm text-slate-400">
                {spinning ? 'Good luck!' : 'Choose your wager and spin the wheel.'}
              </p>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}
