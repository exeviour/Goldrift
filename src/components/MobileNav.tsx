import { useState } from 'react';
import {
  Gamepad2,
  Trophy,
  Wallet,
  MoreHorizontal,
  Volume2,
  VolumeX,
  LogOut,
  LogIn,
  X,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import type { RouteView } from '../types';
import { soundEngine } from '../lib/audio';

interface MobileNavProps {
  currentView: RouteView;
  onNavigate: (view: RouteView) => void;
  onSignOut: () => void;
}

export function MobileNav({ currentView, onNavigate, onSignOut }: MobileNavProps) {
  const { isCloudSynced, isSigningIn, signInWithGoogle } = useStore();
  const { showToast, showError } = useToast();
  const [moreOpen, setMoreOpen] = useState(false);
  const [muted, setMuted] = useState(() => soundEngine.isMuted());

  const isGamesActive =
    currentView === 'dashboard' ||
    currentView === 'lobby' ||
    ['aviator', 'mines', 'wheel', 'plinko', 'coinflip', 'dice', 'rps'].includes(
      currentView
    );

  const navItems: { id: RouteView; label: string; icon: typeof Gamepad2; active: boolean }[] = [
    { id: 'dashboard', label: 'Games', icon: Gamepad2, active: isGamesActive },
    { id: 'leaderboard', label: 'Ranks', icon: Trophy, active: currentView === 'leaderboard' },
    { id: 'wallet', label: 'Wallet', icon: Wallet, active: currentView === 'wallet' },
  ];

  return (
    <>
      {moreOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="absolute bottom-16 left-0 right-0 rounded-t-2xl border-t border-white/10 bg-[#15202E] p-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="font-display text-sm font-bold text-white">Menu</span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              {!isCloudSynced && (
                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={async () => {
                    soundEngine.playClick();
                    setMoreOpen(false);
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
                  }}
                  className="flex h-11 w-full items-center gap-3 rounded-xl bg-white px-3 text-sm font-bold text-slate-900 disabled:opacity-70"
                >
                  <LogIn className="h-4 w-4" />
                  <span>{isSigningIn ? 'Signing in…' : 'Sign in with Google'}</span>
                </button>
              )}
              <PWAInstallButton variant="menu" onAction={() => setMoreOpen(false)} />
              <button
                type="button"
                onClick={() => {
                  const next = soundEngine.toggleMute();
                  setMuted(next);
                  if (!next) soundEngine.playClick();
                }}
                className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-slate-200 hover:bg-white/5"
              >
                {muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-[#F5B731]" />}
                <span>{muted ? 'Unmute Sound Effects' : 'Mute Sound Effects'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setMoreOpen(false);
                  onNavigate('aviator');
                }}
                className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-slate-200 hover:bg-white/5"
              >
                <Gamepad2 className="h-4 w-4 text-red-400" />
                <span>Jump to Aviator</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setMoreOpen(false);
                  onSignOut();
                }}
                className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-red-400 hover:bg-red-500/10"
              >
                <LogOut className="h-4 w-4" />
                <span>{isCloudSynced ? 'Sign Out' : 'Switch / Reset Account'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <nav
        className="fixed bottom-0 left-0 right-0 z-40 flex h-16 items-center justify-around border-t border-white/[0.08] bg-[#0B111A]/95 px-2 backdrop-blur-md lg:hidden"
        aria-label="Mobile navigation"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setMoreOpen(false);
                onNavigate(item.id);
              }}
              className={`flex h-12 min-w-[64px] flex-col items-center justify-center gap-0.5 rounded-xl px-3 text-[11px] font-semibold transition ${
                item.active ? 'text-[#F5B731]' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setMoreOpen((v) => !v);
          }}
          className={`flex h-12 min-w-[64px] flex-col items-center justify-center gap-0.5 rounded-xl px-3 text-[11px] font-semibold transition ${
            moreOpen ? 'text-[#F5B731]' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <MoreHorizontal className="h-5 w-5" />
          <span>More</span>
        </button>
      </nav>
    </>
  );
}
