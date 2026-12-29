import { useState } from 'react';
import {
  Plane,
  Bomb,
  Disc3,
  CircleDot,
  Coins,
  Dices,
  Hand,
  Gamepad2,
  Trophy,
  Wallet,
  Volume2,
  VolumeX,
  LogOut,
  LogIn,
  ArrowRight,
  Flame,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { DailyBonusBanner } from '../components/DailyBonusBanner';
import { LeaderboardPanel } from '../components/LeaderboardPanel';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { WalletPanel } from '../components/WalletPanel';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { soundEngine } from '../lib/audio';
import { formatCurrency } from '../lib/gameEngine';
import type { GameId, RouteView } from '../types';

interface DashboardProps {
  activeSection: 'dashboard' | 'lobby' | 'leaderboard' | 'wallet';
  onNavigate: (view: RouteView) => void;
  onSignOut: () => void;
}

const ALL_GAMES: {
  id: GameId;
  title: string;
  description: string;
  payout: string;
  icon: typeof Plane;
  accentBg: string;
  accentText: string;
}[] = [
  {
    id: 'aviator',
    title: 'Aviator',
    description: 'Live crash curve with auto-updating bets and provably fair seeds.',
    payout: 'Up to 100x',
    icon: Plane,
    accentBg: 'bg-red-500/15 border-red-500/30',
    accentText: 'text-red-400',
  },
  {
    id: 'mines',
    title: 'Mines',
    description: 'Pick safe gems on a 5×5 board and cash out before hitting a bomb.',
    payout: '98% RTP',
    icon: Bomb,
    accentBg: 'bg-emerald-500/15 border-emerald-500/30',
    accentText: 'text-emerald-400',
  },
  {
    id: 'wheel',
    title: 'Wheel',
    description: 'Spin the 7-segment Fortune Wheel for multipliers up to 20x.',
    payout: 'Up to 20x',
    icon: Disc3,
    accentBg: 'bg-violet-500/15 border-violet-500/30',
    accentText: 'text-violet-400',
  },
  {
    id: 'plinko',
    title: 'Plinko',
    description: 'Launch multiple balls through 16 rows of pegs into high-value buckets.',
    payout: 'Up to 110x',
    icon: CircleDot,
    accentBg: 'bg-sky-500/15 border-sky-500/30',
    accentText: 'text-sky-400',
  },
  {
    id: 'coinflip',
    title: 'Coinflip',
    description: 'Call Heads or Tails with smooth 3D rotation and streak rewards.',
    payout: '1.95x',
    icon: Coins,
    accentBg: 'bg-[#F5B731]/15 border-[#F5B731]/30',
    accentText: 'text-[#F5B731]',
  },
  {
    id: 'dice',
    title: 'Dice',
    description: 'Dial in your exact Over/Under target and live win probability.',
    payout: '99% RTP',
    icon: Dices,
    accentBg: 'bg-cyan-500/15 border-cyan-500/30',
    accentText: 'text-cyan-400',
  },
  {
    id: 'rps',
    title: 'Rock Paper Scissors',
    description: 'Fast 1v1 showdown against an adaptive house bot with 10s rounds.',
    payout: '1.80x Pot',
    icon: Hand,
    accentBg: 'bg-orange-500/15 border-orange-500/30',
    accentText: 'text-orange-400',
  },
];

export function Dashboard({
  activeSection,
  onNavigate,
  onSignOut,
}: DashboardProps) {
  const { account, isCloudSynced, isSigningIn, signInWithGoogle } = useStore();
  const { showToast, showError } = useToast();
  const [muted, setMuted] = useState(() => soundEngine.isMuted());

  if (!account) return null;

  const handleUpgradeSignIn = async () => {
    soundEngine.playClick();
    const res = await signInWithGoogle();
    if (!res.ok) {
      if (res.error) showError(res.error);
      return;
    }
    showToast(
      res.importedLocal
        ? 'Signed in! Your balance is now synced to the cloud.'
        : 'Welcome back! Cloud profile synced.',
      'success'
    );
  };

  const isGamesView = activeSection === 'dashboard' || activeSection === 'lobby';

  const handleToggleMute = () => {
    const next = soundEngine.toggleMute();
    setMuted(next);
    if (!next) soundEngine.playClick();
  };

  const sidebarItems: {
    id: 'dashboard' | 'leaderboard' | 'wallet';
    label: string;
    icon: typeof Gamepad2;
    active: boolean;
  }[] = [
    { id: 'dashboard', label: 'Games', icon: Gamepad2, active: isGamesView },
    { id: 'leaderboard', label: 'Leaderboard', icon: Trophy, active: activeSection === 'leaderboard' },
    { id: 'wallet', label: 'Wallet', icon: Wallet, active: activeSection === 'wallet' },
  ];

  return (
    <div className="flex min-h-screen bg-[#0B111A] pb-20 lg:pb-0">
      {/* Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-white/[0.08] bg-[#0E1621] p-5 lg:flex">
        <div className="mb-8 px-1">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onNavigate('landing');
            }}
            className="text-left"
          >
            <BrandLogo />
          </button>
        </div>

        {/* Account Balance Card */}
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onNavigate('wallet');
          }}
          className="mb-6 w-full rounded-xl border border-[#F5B731]/25 bg-[#15202E] p-3.5 text-left transition hover:border-[#F5B731]/50"
        >
          <div className="flex items-center gap-2.5">
            {account.photoURL ? (
              <img
                src={account.photoURL}
                alt={account.username}
                referrerPolicy="no-referrer"
                className="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-white/15"
              />
            ) : (
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#F5B731]/20 text-xs font-extrabold text-[#F5B731]">
                {account.username.slice(0, 1).toUpperCase()}
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-bold text-slate-200">
                {account.username}
              </p>
              <p className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                {isCloudSynced ? 'Cloud Account' : 'Local Guest'}
              </p>
            </div>
          </div>
          <p className="mt-2.5 font-mono text-xl font-bold tabular-nums text-[#F5B731]">
            {formatCurrency(account.balance)}
          </p>
        </button>

        <nav className="flex-1 space-y-1.5" aria-label="Main navigation">
          {sidebarItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  onNavigate(item.id);
                }}
                className={`flex h-11 w-full items-center gap-3 rounded-xl px-3.5 text-sm font-semibold whitespace-nowrap transition ${
                  item.active
                    ? 'bg-[#F5B731] text-[#0B111A]'
                    : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <Icon className="h-4.5 w-4.5 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="mt-6 space-y-1.5 border-t border-white/[0.08] pt-4">
          {!isCloudSynced && (
            <button
              type="button"
              disabled={isSigningIn}
              onClick={() => void handleUpgradeSignIn()}
              className="flex h-10 w-full items-center gap-3 rounded-xl bg-white/95 px-3 text-sm font-bold text-slate-900 transition hover:bg-white disabled:opacity-70"
            >
              <LogIn className="h-4 w-4 shrink-0" />
              <span>{isSigningIn ? 'Signing in…' : 'Sign in with Google'}</span>
            </button>
          )}
          <PWAInstallButton variant="sidebar" />
          <button
            type="button"
            onClick={handleToggleMute}
            className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-slate-300 transition hover:bg-white/[0.05] hover:text-white"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 text-slate-400" />
            ) : (
              <Volume2 className="h-4 w-4 text-[#F5B731]" />
            )}
            <span>{muted ? 'Sound Off' : 'Sound On'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onSignOut();
            }}
            className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-slate-400 transition hover:bg-red-500/10 hover:text-red-400"
          >
            <LogOut className="h-4 w-4" />
            <span>{isCloudSynced ? 'Sign Out' : 'Reset Account'}</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/[0.08] bg-[#0B111A]/90 px-4 py-3 backdrop-blur-md lg:hidden">
          <button
            type="button"
            onClick={() => onNavigate('landing')}
            className="text-left"
          >
            <BrandLogo compact />
          </button>
          <div className="flex items-center gap-2">
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onNavigate('wallet');
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#F5B731]/30 bg-[#15202E] px-3 font-mono text-sm font-bold tabular-nums text-[#F5B731]"
            >
              <Wallet className="h-3.5 w-3.5" />
              {formatCurrency(account.balance)}
            </button>
          </div>
        </header>

        <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 overflow-x-hidden px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          {isGamesView && (
            <div className="space-y-7">
              {/* Greeting & Compact Stats */}
              <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <h1 className="font-display text-2xl font-black tracking-tight text-white sm:text-3xl">
                    Welcome back, {account.username}
                  </h1>
                  <p className="mt-1 text-sm text-slate-400">
                    Pick a table below — every round runs instantaneously with fair odds.
                  </p>
                </div>
                <div className="flex items-center gap-5 text-sm">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-slate-500">
                      Record
                    </p>
                    <p className="font-mono font-bold tabular-nums text-white">
                      {account.wins}W – {account.losses}L
                    </p>
                  </div>
                  <div className="h-7 w-px bg-white/10" />
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-slate-500">
                      Biggest Win
                    </p>
                    <p className="font-mono font-bold tabular-nums text-emerald-400">
                      {formatCurrency(account.biggestWin)}
                    </p>
                  </div>
                  {account.currentStreak > 0 && (
                    <>
                      <div className="h-7 w-px bg-white/10" />
                      <div>
                        <p className="text-[11px] uppercase tracking-wider text-slate-500">
                          Streak
                        </p>
                        <p className="inline-flex items-center gap-1 font-mono font-bold tabular-nums text-[#F5B731]">
                          <Flame className="h-3.5 w-3.5" />
                          {account.currentStreak}
                        </p>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Daily Bonus */}
              <DailyBonusBanner />

              {/* Hero Aviator Spotlight Banner */}
              <button
                type="button"
                onClick={() => {
                  soundEngine.playAction();
                  onNavigate('aviator');
                }}
                className="group relative flex w-full flex-col justify-between overflow-hidden rounded-2xl border border-red-500/30 bg-gradient-to-r from-[#2A1215] via-[#1C1924] to-[#15202E] p-6 text-left transition hover:border-red-500/55 sm:flex-row sm:items-center sm:p-7"
              >
                <div className="relative z-10 max-w-lg">
                  <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-red-400">
                    Featured Crash Game
                  </p>
                  <h2 className="mt-2 font-display text-3xl font-black text-white sm:text-4xl">
                    Aviator
                  </h2>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                    Watch the multiplier curve climb in real time. Lock in your cashout before the plane flies away — queue bets between rounds and customize your provably fair client seed.
                  </p>
                </div>
                <div className="relative z-10 mt-5 inline-flex h-12 shrink-0 items-center gap-2 self-start rounded-xl bg-red-500 px-6 text-sm font-extrabold text-white whitespace-nowrap shadow-lg shadow-red-500/25 transition group-hover:bg-red-400 sm:mt-0 sm:self-center">
                  <Plane className="h-4.5 w-4.5" />
                  Launch Aviator
                  <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                </div>
              </button>

              {/* All 7 Games Grid */}
              <section>
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold text-white">
                    All Casino Games
                  </h2>
                  <span className="font-mono text-xs tabular-nums text-slate-500">
                    7 playable
                  </span>
                </div>
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {ALL_GAMES.map((game) => {
                    const Icon = game.icon;
                    return (
                      <button
                        key={game.id}
                        type="button"
                        onClick={() => {
                          soundEngine.playClick();
                          onNavigate(game.id);
                        }}
                        className="group flex flex-col rounded-2xl border border-white/[0.08] bg-[#15202E] p-5 text-left transition hover:-translate-y-0.5 hover:border-white/20 hover:bg-[#1A2736]"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div
                            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${game.accentBg} ${game.accentText}`}
                          >
                            <Icon className="h-5 w-5" />
                          </div>
                          <span className="font-mono text-xs font-semibold tabular-nums text-slate-400">
                            {game.payout}
                          </span>
                        </div>
                        <h3 className="mt-4 font-display text-lg font-bold text-white">
                          {game.title}
                        </h3>
                        <p className="mt-1 flex-1 text-sm leading-relaxed text-slate-400">
                          {game.description}
                        </p>
                        <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[#F5B731] transition group-hover:translate-x-0.5">
                          Play Now <ArrowRight className="h-3.5 w-3.5" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
          )}

          {activeSection === 'leaderboard' && <LeaderboardPanel />}
          {activeSection === 'wallet' && <WalletPanel />}
        </main>
      </div>
    </div>
  );
}
