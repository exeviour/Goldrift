import { useCallback, useState } from 'react';
import { MobileNav } from './components/MobileNav';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ToastContainer } from './components/ToastContainer';
import { StoreProvider, useStore } from './context/StoreContext';
import { ToastProvider, useToast } from './context/ToastContext';
import { Dashboard } from './views/Dashboard';
import { Landing } from './views/Landing';
import { SetupAccount } from './views/SetupAccount';
import { Aviator } from './views/games/Aviator';
import { Coinflip } from './views/games/Coinflip';
import { Dice } from './views/games/Dice';
import { Mines } from './views/games/Mines';
import { Plinko } from './views/games/Plinko';
import { RockPaperScissors } from './views/games/RockPaperScissors';
import { Wheel } from './views/games/Wheel';
import type { GameId, RouteView } from './types';

function AppShell() {
  const { account, createAccount, signOut } = useStore();
  const { showToast } = useToast();
  const [view, setView] = useState<RouteView>(() => (account ? 'dashboard' : 'landing'));
  const [pendingGame, setPendingGame] = useState<GameId | null>(null);

  const navigate = useCallback(
    (target: RouteView) => {
      if (target !== 'landing' && target !== 'setup' && !account) {
        if (
          target === 'aviator' ||
          target === 'mines' ||
          target === 'wheel' ||
          target === 'plinko' ||
          target === 'coinflip' ||
          target === 'dice' ||
          target === 'rps'
        ) {
          setPendingGame(target);
        }
        setView('setup');
        return;
      }
      setView(target);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [account]
  );

  const handleStartFromLanding = useCallback(
    (targetGame?: GameId) => {
      if (account) {
        setView(targetGame ?? 'dashboard');
      } else {
        setPendingGame(targetGame ?? null);
        setView('setup');
      }
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [account]
  );

  const handleSetupComplete = useCallback(
    (username: string) => {
      createAccount(username);
      showToast(`Welcome, ${username}! $100.00 free credits added.`, 'win', 100);
      setView(pendingGame ?? 'dashboard');
      setPendingGame(null);
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    },
    [createAccount, pendingGame, showToast]
  );

  const handleSignOut = useCallback(() => {
    signOut();
    setPendingGame(null);
    setView('landing');
    showToast('Account reset. Ready for a fresh start.', 'info');
  }, [signOut, showToast]);

  const showMobileNav =
    Boolean(account) && view !== 'landing' && view !== 'setup';

  const backToDashboard = () => navigate('dashboard');
  const goToWallet = () => navigate('wallet');

  return (
    <div className="min-h-screen bg-[#0B111A] text-slate-100">
      <ToastContainer />
      <OfflineIndicator />

      {view === 'landing' && (
        <Landing onStart={handleStartFromLanding} hasAccount={Boolean(account)} />
      )}

      {view === 'setup' && (
        <SetupAccount
          onComplete={handleSetupComplete}
          onBack={() => setView('landing')}
        />
      )}

      {(view === 'dashboard' ||
        view === 'lobby' ||
        view === 'leaderboard' ||
        view === 'wallet') && (
        <Dashboard
          activeSection={view}
          onNavigate={navigate}
          onSignOut={handleSignOut}
        />
      )}

      {view === 'aviator' && (
        <Aviator onBack={backToDashboard} onOpenWallet={goToWallet} />
      )}
      {view === 'mines' && (
        <Mines onBack={backToDashboard} onOpenWallet={goToWallet} />
      )}
      {view === 'wheel' && (
        <Wheel onBack={backToDashboard} onOpenWallet={goToWallet} />
      )}
      {view === 'plinko' && (
        <Plinko onBack={backToDashboard} onOpenWallet={goToWallet} />
      )}
      {view === 'coinflip' && (
        <Coinflip onBack={backToDashboard} onOpenWallet={goToWallet} />
      )}
      {view === 'dice' && (
        <Dice onBack={backToDashboard} onOpenWallet={goToWallet} />
      )}
      {view === 'rps' && (
        <RockPaperScissors onBack={backToDashboard} onOpenWallet={goToWallet} />
      )}

      {showMobileNav && (
        <MobileNav
          currentView={view}
          onNavigate={navigate}
          onSignOut={handleSignOut}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <ToastProvider>
        <AppShell />
      </ToastProvider>
    </StoreProvider>
  );
}
