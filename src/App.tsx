import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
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
  const { account, authReady, isCloudSynced, createAccount, signInWithGoogle, signOut } = useStore();
  const { showToast, showError } = useToast();
  const [view, setView] = useState<RouteView>('landing');
  const [pendingGame, setPendingGame] = useState<GameId | null>(null);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!authReady || initializedRef.current) return;
    initializedRef.current = true;
    if (account) {
      setView('dashboard');
    }
  }, [account, authReady]);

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

  const handleGoogleSignIn = useCallback(async () => {
    const res = await signInWithGoogle();
    if (!res.ok) {
      if (res.error) showError(res.error);
      return;
    }
    if (res.importedLocal) {
      showToast('Signed in! Your balance is now synced to the cloud.', 'success');
    } else if (res.isNewUser) {
      showToast('Welcome to Goldrift! $100.00 free credits added.', 'win', 100);
    } else {
      showToast('Welcome back! Cloud profile synced.', 'success');
    }
    setView(pendingGame ?? 'dashboard');
    setPendingGame(null);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [pendingGame, showError, showToast, signInWithGoogle]);

  const handleSignOut = useCallback(async () => {
    const wasCloud = isCloudSynced;
    await signOut();
    setPendingGame(null);
    setView('landing');
    showToast(
      wasCloud ? 'Signed out safely.' : 'Guest account reset. Ready for a fresh start.',
      'info'
    );
  }, [isCloudSynced, signOut, showToast]);

  if (!authReady) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#0B111A] text-slate-300">
        <Loader2 className="h-7 w-7 animate-spin text-[#F5B731]" />
      </div>
    );
  }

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
          onGoogleSignIn={handleGoogleSignIn}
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
          onSignOut={() => void handleSignOut()}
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
          onSignOut={() => void handleSignOut()}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <ToastProvider>
          <AppShell />
        </ToastProvider>
      </StoreProvider>
    </ErrorBoundary>
  );
}
