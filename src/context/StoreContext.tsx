import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Account, LeaderboardEntry, WalletTransaction } from '../types';

const ACCOUNT_STORAGE_KEY = 'gobet_account_v1';
const DAILY_BONUS_AMOUNT = 10;
const STARTING_BALANCE = 100;

const SEEDED_LEADERBOARD: LeaderboardEntry[] = [
  { id: 'lb-1', username: 'TinasheM', wins: 148, losses: 92, totalEarnings: 4820.5 },
  { id: 'lb-2', username: 'Nyasha_G', wins: 121, losses: 79, totalEarnings: 3695.25 },
  { id: 'lb-3', username: 'SimbaR', wins: 109, losses: 88, totalEarnings: 2940.0 },
  { id: 'lb-4', username: 'RudoV', wins: 96, losses: 61, totalEarnings: 2418.75 },
  { id: 'lb-5', username: 'Kuda_Z', wins: 84, losses: 74, totalEarnings: 1890.4 },
  { id: 'lb-6', username: 'PanasheX', wins: 73, losses: 69, totalEarnings: 1425.0 },
  { id: 'lb-7', username: 'Chipo99', wins: 62, losses: 58, totalEarnings: 980.6 },
  { id: 'lb-8', username: 'BlessingK', wins: 49, losses: 46, totalEarnings: 715.2 },
];

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function makeAccount(username: string): Account {
  const clean = username.trim().slice(0, 20) || 'Player';
  return {
    id: `acc-${Date.now()}`,
    username: clean,
    balance: STARTING_BALANCE,
    wins: 0,
    losses: 0,
    draws: 0,
    totalWagered: 0,
    totalEarnings: 0,
    biggestWin: 0,
    currentStreak: 0,
    maxStreak: 0,
    lastDailyBonus: null,
    createdAt: Date.now(),
    transactions: [
      {
        id: `tx-welcome-${Date.now()}`,
        type: 'bonus',
        amount: STARTING_BALANCE,
        label: 'Welcome bonus credits',
        timestamp: Date.now(),
      },
    ],
  };
}

function loadAccount(): Account | null {
  try {
    const raw = localStorage.getItem(ACCOUNT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Account;
    if (!parsed || typeof parsed.balance !== 'number' || !parsed.username) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

interface StoreContextValue {
  account: Account | null;
  canClaimDailyBonus: boolean;
  dailyBonusAmount: number;
  leaderboard: LeaderboardEntry[];
  createAccount: (username: string) => void;
  updateUsername: (username: string) => void;
  signOut: () => void;
  placeBet: (amount: number, gameLabel?: string) => boolean;
  creditWin: (payout: number, wagered: number, gameLabel?: string) => void;
  recordLoss: (wagered: number, gameLabel?: string) => void;
  recordDraw: (refundAmount: number, gameLabel?: string) => void;
  claimDailyBonus: () => boolean;
  deposit: (amount: number, methodLabel?: string) => void;
  withdraw: (amount: number, destination?: string) => boolean;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function pushTx(
  list: WalletTransaction[],
  tx: Omit<WalletTransaction, 'id' | 'timestamp'>
): WalletTransaction[] {
  return [
    {
      ...tx,
      id: `tx-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: Date.now(),
    },
    ...list,
  ].slice(0, 40);
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(() => loadAccount());
  const accountRef = useRef<Account | null>(account);

  const commit = useCallback((updater: (prev: Account | null) => Account | null) => {
    const next = updater(accountRef.current);
    accountRef.current = next;
    setAccount(next);
    return next;
  }, []);

  useEffect(() => {
    accountRef.current = account;
    try {
      if (account) {
        localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(account));
      } else {
        localStorage.removeItem(ACCOUNT_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [account]);

  const canClaimDailyBonus = useMemo(() => {
    if (!account) return false;
    return account.lastDailyBonus !== todayKey();
  }, [account]);

  const createAccount = useCallback(
    (username: string) => {
      commit(() => makeAccount(username));
    },
    [commit]
  );

  const updateUsername = useCallback(
    (username: string) => {
      const clean = username.trim().slice(0, 20);
      if (!clean) return;
      commit((prev) => (prev ? { ...prev, username: clean } : prev));
    },
    [commit]
  );

  const signOut = useCallback(() => {
    commit(() => null);
  }, [commit]);

  const placeBet = useCallback(
    (amount: number, gameLabel = 'Game bet') => {
      if (!Number.isFinite(amount) || amount <= 0) return false;
      const curr = accountRef.current;
      if (!curr || curr.balance < amount - 1e-6) return false;
      commit((prev) => {
        if (!prev || prev.balance < amount - 1e-6) return prev;
        const nextBalance = Math.max(
          0,
          Math.round((prev.balance - amount) * 100) / 100
        );
        return {
          ...prev,
          balance: nextBalance,
          totalWagered: Math.round((prev.totalWagered + amount) * 100) / 100,
          transactions: pushTx(prev.transactions, {
            type: 'wager',
            amount: -amount,
            label: `${gameLabel} wager`,
          }),
        };
      });
      return true;
    },
    [commit]
  );

  const creditWin = useCallback(
    (payout: number, wagered: number, gameLabel = 'Game win') => {
      if (!Number.isFinite(payout) || payout <= 0) return;
      commit((prev) => {
        if (!prev) return prev;
        const net = Math.round((payout - wagered) * 100) / 100;
        const isTrueWin = payout > wagered;
        const nextStreak = isTrueWin ? prev.currentStreak + 1 : prev.currentStreak;
        return {
          ...prev,
          balance: Math.round((prev.balance + payout) * 100) / 100,
          wins: isTrueWin ? prev.wins + 1 : prev.wins,
          totalEarnings:
            Math.round((prev.totalEarnings + Math.max(0, net)) * 100) / 100,
          biggestWin: Math.max(prev.biggestWin, Math.max(0, net)),
          currentStreak: nextStreak,
          maxStreak: Math.max(prev.maxStreak, nextStreak),
          transactions: pushTx(prev.transactions, {
            type: 'win',
            amount: Math.round(payout * 100) / 100,
            label: `${gameLabel} payout`,
          }),
        };
      });
    },
    [commit]
  );

  const recordLoss = useCallback(
    (wagered: number, _gameLabel?: string) => {
      if (wagered <= 0) return;
      commit((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          losses: prev.losses + 1,
          currentStreak: 0,
        };
      });
    },
    [commit]
  );

  const recordDraw = useCallback(
    (refundAmount: number, gameLabel = 'RPS') => {
      commit((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          balance: Math.round((prev.balance + refundAmount) * 100) / 100,
          draws: prev.draws + 1,
          transactions: pushTx(prev.transactions, {
            type: 'bonus',
            amount: Math.round(refundAmount * 100) / 100,
            label: `${gameLabel} draw refund`,
          }),
        };
      });
    },
    [commit]
  );

  const claimDailyBonus = useCallback(() => {
    const curr = accountRef.current;
    if (!curr || curr.lastDailyBonus === todayKey()) return false;
    commit((prev) => {
      if (!prev || prev.lastDailyBonus === todayKey()) return prev;
      return {
        ...prev,
        balance: Math.round((prev.balance + DAILY_BONUS_AMOUNT) * 100) / 100,
        lastDailyBonus: todayKey(),
        transactions: pushTx(prev.transactions, {
          type: 'bonus',
          amount: DAILY_BONUS_AMOUNT,
          label: 'Daily free credit bonus',
        }),
      };
    });
    return true;
  }, [commit]);

  const deposit = useCallback(
    (amount: number, methodLabel = 'Instant top-up') => {
      if (!Number.isFinite(amount) || amount <= 0) return;
      commit((prev) => {
        if (!prev) return prev;
        const clean = Math.round(amount * 100) / 100;
        return {
          ...prev,
          balance: Math.round((prev.balance + clean) * 100) / 100,
          transactions: pushTx(prev.transactions, {
            type: 'deposit',
            amount: clean,
            label: `Deposit · ${methodLabel}`,
          }),
        };
      });
    },
    [commit]
  );

  const withdraw = useCallback(
    (amount: number, destination = 'ZimPay') => {
      if (!Number.isFinite(amount) || amount <= 0) return false;
      const curr = accountRef.current;
      if (!curr || curr.balance < amount) return false;
      commit((prev) => {
        if (!prev || prev.balance < amount) return prev;
        const clean = Math.round(amount * 100) / 100;
        return {
          ...prev,
          balance: Math.round((prev.balance - clean) * 100) / 100,
          transactions: pushTx(prev.transactions, {
            type: 'withdraw',
            amount: -clean,
            label: `Withdraw · ${destination}`,
          }),
        };
      });
      return true;
    },
    [commit]
  );

  const leaderboard = useMemo<LeaderboardEntry[]>(() => {
    const entries = [...SEEDED_LEADERBOARD];
    if (account) {
      entries.push({
        id: account.id,
        username: account.username,
        wins: account.wins,
        losses: account.losses,
        totalEarnings: account.totalEarnings,
        isCurrentUser: true,
      });
    }
    return entries;
  }, [account]);

  return (
    <StoreContext.Provider
      value={{
        account,
        canClaimDailyBonus,
        dailyBonusAmount: DAILY_BONUS_AMOUNT,
        leaderboard,
        createAccount,
        updateUsername,
        signOut,
        placeBet,
        creditWin,
        recordLoss,
        recordDraw,
        claimDailyBonus,
        deposit,
        withdraw,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error('useStore must be used within a StoreProvider');
  }
  return ctx;
}
