import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Plane,
  Bomb,
  CircleDot,
  Coins,
  ShieldCheck,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { soundEngine } from '../lib/audio';
import type { GameId } from '../types';

interface LandingProps {
  onStart: (targetGame?: GameId) => void;
  hasAccount: boolean;
}

const FEATURED_GAMES: {
  id: GameId;
  name: string;
  tagline: string;
  metric: string;
  icon: typeof Plane;
  accent: string;
}[] = [
  {
    id: 'aviator',
    name: 'Aviator',
    tagline: 'Ride the rising multiplier and bail out before the curve snaps.',
    metric: 'Up to 100x',
    icon: Plane,
    accent: 'text-red-400 bg-red-500/15 border-red-500/25',
  },
  {
    id: 'mines',
    name: 'Mines',
    tagline: 'Uncover hidden gems across a 5x5 grid. One mine clears the board.',
    metric: '98% RTP',
    icon: Bomb,
    accent: 'text-emerald-400 bg-emerald-500/15 border-emerald-500/25',
  },
  {
    id: 'plinko',
    name: 'Plinko',
    tagline: 'Drop balls down a 16-row peg pyramid toward high-risk edge slots.',
    metric: 'Up to 110x',
    icon: CircleDot,
    accent: 'text-sky-400 bg-sky-500/15 border-sky-500/25',
  },
  {
    id: 'coinflip',
    name: 'Coinflip',
    tagline: 'Pure 50/50 toss with crisp 3D motion and instant streak tracking.',
    metric: '1.95x Payout',
    icon: Coins,
    accent: 'text-[#F5B731] bg-[#F5B731]/15 border-[#F5B731]/25',
  },
];

export function Landing({ onStart, hasAccount }: LandingProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [jackpot, setJackpot] = useState(125847.4);
  const [infoOpen, setInfoOpen] = useState(false);

  // Subtle ambient gold/slate particles on canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = window.innerWidth;
    let height = Math.max(window.innerHeight, 720);

    const resize = () => {
      width = window.innerWidth;
      height = Math.max(window.innerHeight, 720);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const particles = Array.from({ length: 44 }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 1.2 + (i % 4) * 0.7,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -0.15 - Math.random() * 0.25,
      alpha: 0.14 + Math.random() * 0.28,
      gold: i % 3 === 0,
    }));

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -10) {
          p.y = height + 10;
          p.x = Math.random() * width;
        }
        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.gold
          ? `rgba(245, 183, 49, ${p.alpha})`
          : `rgba(148, 163, 184, ${p.alpha * 0.7})`;
        ctx.fill();
      }
      animId = window.requestAnimationFrame(draw);
    };
    animId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  // Gentle jackpot ticker
  useEffect(() => {
    const id = window.setInterval(() => {
      setJackpot((prev) => prev + Math.random() * 1.45);
    }, 1800);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#0B111A]">
      {/* Ambient Background Canvas */}
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0 z-0 opacity-85"
        aria-hidden="true"
      />
      {/* Radial ambient glow */}
      <div
        className="pointer-events-none fixed -top-40 left-1/2 z-0 h-[520px] w-[820px] -translate-x-1/2 rounded-full bg-[#F5B731]/[0.07] blur-[120px]"
        aria-hidden="true"
      />

      {/* Top Nav */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-5 py-5 sm:px-8">
        <BrandLogo />
        <div className="flex items-center gap-2.5 sm:gap-3">
          <PWAInstallButton variant="header" />
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setInfoOpen(true);
            }}
            className="hidden h-10 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-slate-300 transition hover:bg-white/5 hover:text-white sm:inline-flex"
          >
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            Fair Play
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playAction();
              onStart();
            }}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#F5B731] px-5 text-sm font-bold text-[#0B111A] whitespace-nowrap transition hover:bg-amber-300 active:scale-[0.98]"
          >
            {hasAccount ? 'Open Lobby' : 'Play Now'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-5 pb-14 pt-6 sm:px-8 sm:pt-10">
        <div className="grid items-center gap-10 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <p className="font-mono text-xs font-semibold uppercase tracking-[0.22em] text-[#F5B731]">
              Provably Fair Casino Simulation
            </p>
            <h1 className="mt-4 font-display text-4xl font-black leading-[1.06] tracking-tight text-white sm:text-6xl">
              Seven games. <br />
              Instant action. <br />
              <span className="text-[#F5B731]">Transparent odds.</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
              Launch straight into Aviator, Mines, Wheel, Plinko, Coinflip, Dice, and Rock Paper Scissors with synthesized sound effects and $100 in free starting play credits.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playAction();
                  onStart();
                }}
                className="inline-flex h-12 items-center gap-2.5 rounded-xl bg-[#F5B731] px-7 text-base font-extrabold text-[#0B111A] whitespace-nowrap shadow-lg shadow-[#F5B731]/20 transition hover:bg-amber-300 active:scale-[0.98]"
              >
                {hasAccount ? 'Enter Game Lobby' : 'Start with $100 Free'}
                <ArrowRight className="h-4.5 w-4.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onStart('aviator');
                }}
                className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/15 bg-[#15202E]/85 px-6 text-base font-semibold text-white whitespace-nowrap transition hover:border-white/30 hover:bg-[#1E2D3F]"
              >
                <Plane className="h-4.5 w-4.5 text-red-400" />
                Fly Aviator
              </button>
            </div>
          </div>

          {/* Right Highlight: Community Jackpot Pool */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-white/10 bg-[#15202E]/90 p-6 shadow-2xl backdrop-blur-md sm:p-7">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                Simulated Jackpot Pool
              </p>
              <p className="mt-2 font-mono text-4xl font-bold tabular-nums tracking-tight text-[#F5B731] sm:text-5xl">
                ${Math.floor(jackpot).toLocaleString()}
              </p>
              <div className="mt-6 grid grid-cols-3 gap-4 border-t border-white/[0.08] pt-5">
                <div>
                  <p className="font-mono text-xl font-bold tabular-nums text-white">7</p>
                  <p className="mt-0.5 text-xs text-slate-400">Games</p>
                </div>
                <div>
                  <p className="font-mono text-xl font-bold tabular-nums text-emerald-400">99%</p>
                  <p className="mt-0.5 text-xs text-slate-400">Dice RTP</p>
                </div>
                <div>
                  <p className="font-mono text-xl font-bold tabular-nums text-white">$10</p>
                  <p className="mt-0.5 text-xs text-slate-400">Daily Bonus</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Featured Games Strip */}
        <section className="mt-14">
          <div className="mb-5 flex items-baseline justify-between">
            <h2 className="font-display text-xl font-extrabold text-white">
              Featured Games
            </h2>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onStart();
              }}
              className="text-sm font-semibold text-[#F5B731] transition hover:text-amber-300"
            >
              View all 7 →
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURED_GAMES.map((game) => {
              const Icon = game.icon;
              return (
                <button
                  key={game.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onStart(game.id);
                  }}
                  className="group flex flex-col items-start rounded-2xl border border-white/[0.08] bg-[#15202E]/85 p-5 text-left transition hover:-translate-y-0.5 hover:border-white/20 hover:bg-[#1A2736]"
                >
                  <div className={`flex h-11 w-11 items-center justify-center rounded-xl border ${game.accent}`}>
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 font-display text-lg font-bold text-white">
                    {game.name}
                  </h3>
                  <p className="mt-1.5 flex-1 text-sm leading-relaxed text-slate-400">
                    {game.tagline}
                  </p>
                  <span className="mt-4 font-mono text-xs font-semibold uppercase tracking-wider text-slate-300 transition group-hover:text-[#F5B731]">
                    {game.metric} · Play →
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </main>

      {/* Responsible Gaming Footer */}
      <footer className="relative z-10 border-t border-white/[0.07] bg-[#0B111A]/80 px-5 py-4 text-center text-xs text-slate-500">
        <span>
          Goldrift runs purely with simulated play credits stored locally in your browser — no real money wagering.
        </span>{' '}
        <button
          type="button"
          onClick={() => setInfoOpen(true)}
          className="font-medium text-slate-300 underline decoration-white/20 underline-offset-2 hover:text-white"
        >
          Responsible Gaming &amp; Fairness
        </button>
      </footer>

      {/* Optional Fairness Modal */}
      {infoOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          onClick={() => setInfoOpen(false)}
        >
          <div
            className="animate-gobet-pop w-full max-w-md rounded-2xl border border-white/15 bg-[#15202E] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="h-5 w-5 text-emerald-400" />
                <h3 className="font-display text-lg font-bold text-white">
                  Fairness &amp; Responsible Play
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setInfoOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm leading-relaxed text-slate-300">
              <p>
                Every game outcome uses cryptographic randomness (<code className="font-mono text-xs text-amber-300">crypto.getRandomValues</code>) or deterministic client/server seed hashing you can inspect and customize inside Aviator.
              </p>
              <p>
                All balances, deposits, withdrawals, and daily bonuses in this app are simulated play credits stored locally on your device. Please enjoy responsibly.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setInfoOpen(false)}
              className="mt-6 h-10 w-full rounded-xl bg-[#F5B731] text-sm font-bold text-[#0B111A] hover:bg-amber-300"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
