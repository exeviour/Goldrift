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
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  sanitizeUsername,
} from '../lib/firebase';
import type { Account, LeaderboardEntry, WalletTransaction } from '../types';

const ACCOUNT_STORAGE_KEY = 'gobet_account_v1';
const DAILY_BONUS_AMOUNT = 10;
const STARTING_BALANCE = 100;
const SYNC_DEBOUNCE_MS = 1000;

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function clampNum(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, Math.round(val * 100) / 100));
}

function clampInt(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, Math.floor(val)));
}

function toMillis(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof ts === 'number' && Number.isFinite(ts)) return ts;
  return Date.now();
}

function safeTxId(): string {
  return `tx-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function makeGuestAccount(username: string): Account {
  const clean = sanitizeUsername(username);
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
    isCloud: false,
    transactions: [
      {
        id: safeTxId(),
        type: 'bonus',
        amount: STARTING_BALANCE,
        label: 'Welcome bonus credits',
        timestamp: Date.now(),
      },
    ],
  };
}

function loadLocalGuestAccount(): Account | null {
  try {
    const raw = localStorage.getItem(ACCOUNT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Account;
    if (!parsed || typeof parsed.balance !== 'number' || !parsed.username) {
      return null;
    }
    if (parsed.isCloud) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveLocalGuestAccount(acc: Account | null): void {
  try {
    if (acc && !acc.isCloud) {
      localStorage.setItem(ACCOUNT_STORAGE_KEY, JSON.stringify(acc));
    } else {
      localStorage.removeItem(ACCOUNT_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export interface SignInResult {
  ok: boolean;
  isNewUser?: boolean;
  importedLocal?: boolean;
  error?: string;
}

interface StoreContextValue {
  account: Account | null;
  authReady: boolean;
  firebaseUser: User | null;
  isCloudSynced: boolean;
  isSigningIn: boolean;
  leaderboardLoading: boolean;
  canClaimDailyBonus: boolean;
  dailyBonusAmount: number;
  leaderboard: LeaderboardEntry[];
  createAccount: (username: string) => void;
  signInWithGoogle: () => Promise<SignInResult>;
  updateUsername: (username: string) => void;
  signOut: () => Promise<void>;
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
): { list: WalletTransaction[]; entry: WalletTransaction } {
  const entry: WalletTransaction = {
    ...tx,
    label: (tx.label || 'Activity').trim().slice(0, 80) || 'Activity',
    id: safeTxId(),
    timestamp: Date.now(),
  };
  return { list: [entry, ...list].slice(0, 40), entry };
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null>(() => loadLocalGuestAccount());
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [cloudLeaderboard, setCloudLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(false);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const accountRef = useRef<Account | null>(account);
  const activeUidRef = useRef<string | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const dirtyStatsRef = useRef(false);

  const isCloudSynced = Boolean(firebaseUser && account?.isCloud);

  const commit = useCallback((updater: (prev: Account | null) => Account | null) => {
    const next = updater(accountRef.current);
    accountRef.current = next;
    setAccount(next);
    if (!activeUidRef.current) {
      saveLocalGuestAccount(next);
    }
    return next;
  }, []);

  const flushCloudStats = useCallback(async () => {
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    const uid = activeUidRef.current;
    const acc = accountRef.current;
    if (!uid || !acc || !acc.isCloud || !dirtyStatsRef.current) return;

    dirtyStatsRef.current = false;
    const userPath = `users/${uid}`;
    const lbPath = `leaderboard/${uid}`;

    try {
      await Promise.all([
        updateDoc(doc(db, 'users', uid), {
          balance: clampNum(acc.balance, 0, 10000000),
          wins: clampInt(acc.wins, 0, 10000000),
          losses: clampInt(acc.losses, 0, 10000000),
          draws: clampInt(acc.draws, 0, 10000000),
          totalWagered: clampNum(acc.totalWagered, 0, 100000000),
          totalEarnings: clampNum(acc.totalEarnings, 0, 100000000),
          biggestWin: clampNum(acc.biggestWin, 0, 10000000),
          currentStreak: clampInt(acc.currentStreak, 0, 100000),
          maxStreak: clampInt(acc.maxStreak, 0, 100000),
          lastDailyBonus: (acc.lastDailyBonus ?? '').slice(0, 10),
          updatedAt: serverTimestamp(),
        }),
        updateDoc(doc(db, 'leaderboard', uid), {
          username: sanitizeUsername(acc.username),
          wins: clampInt(acc.wins, 0, 10000000),
          losses: clampInt(acc.losses, 0, 10000000),
          totalEarnings: clampNum(acc.totalEarnings, 0, 100000000),
          biggestWin: clampNum(acc.biggestWin, 0, 10000000),
          updatedAt: serverTimestamp(),
        }),
      ]);
    } catch (err) {
      dirtyStatsRef.current = true;
      console.error('Failed to sync account stats:', err);
      try {
        handleFirestoreError(err, OperationType.UPDATE, `${userPath} | ${lbPath}`);
      } catch {
        // already logged structured context
      }
    }
  }, []);

  const scheduleCloudStatsSync = useCallback(
    (immediate = false) => {
      if (!activeUidRef.current || !accountRef.current?.isCloud) return;
      dirtyStatsRef.current = true;
      if (immediate) {
        void flushCloudStats();
        return;
      }
      if (syncTimerRef.current !== null) return;
      syncTimerRef.current = window.setTimeout(() => {
        syncTimerRef.current = null;
        void flushCloudStats();
      }, SYNC_DEBOUNCE_MS);
    },
    [flushCloudStats]
  );

  const writeCloudTransaction = useCallback(async (tx: WalletTransaction) => {
    const uid = activeUidRef.current;
    if (!uid) return;
    const path = `users/${uid}/transactions/${tx.id}`;
    try {
      await setDoc(doc(db, 'users', uid, 'transactions', tx.id), {
        userId: uid,
        type: tx.type,
        amount: clampNum(tx.amount, -10000000, 10000000),
        label: (tx.label || 'Activity').trim().slice(0, 80) || 'Activity',
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      try {
        handleFirestoreError(err, OperationType.CREATE, path);
      } catch {
        // logged cleanly without crashing active game round
      }
    }
  }, []);

  const hydrateCloudAccount = useCallback(
    async (user: User): Promise<{ isNewUser: boolean; importedLocal: boolean }> => {
      const uid = user.uid;
      const userDocRef = doc(db, 'users', uid);
      const lbDocRef = doc(db, 'leaderboard', uid);

      const snap = await getDoc(userDocRef);
      let isNewUser = false;
      let importedLocal = false;
      let hydrated: Account;

      if (!snap.exists()) {
        isNewUser = true;
        const localGuest = loadLocalGuestAccount();
        const seedBalance = localGuest
          ? clampNum(localGuest.balance, 0, 10000000)
          : STARTING_BALANCE;
        const seedName = sanitizeUsername(localGuest?.username || user.displayName);
        const seedWins = localGuest ? clampInt(localGuest.wins, 0, 10000000) : 0;
        const seedLosses = localGuest ? clampInt(localGuest.losses, 0, 10000000) : 0;
        const seedDraws = localGuest ? clampInt(localGuest.draws, 0, 10000000) : 0;
        const seedWagered = localGuest ? clampNum(localGuest.totalWagered, 0, 100000000) : 0;
        const seedEarnings = localGuest ? clampNum(localGuest.totalEarnings, 0, 100000000) : 0;
        const seedBiggest = localGuest ? clampNum(localGuest.biggestWin, 0, 10000000) : 0;
        const seedStreak = localGuest ? clampInt(localGuest.currentStreak, 0, 100000) : 0;
        const seedMaxStreak = localGuest ? clampInt(localGuest.maxStreak, 0, 100000) : 0;
        const seedBonusDate = localGuest?.lastDailyBonus
          ? localGuest.lastDailyBonus.slice(0, 10)
          : '';
        importedLocal = Boolean(localGuest);

        await setDoc(userDocRef, {
          userId: uid,
          username: seedName,
          balance: seedBalance,
          wins: seedWins,
          losses: seedLosses,
          draws: seedDraws,
          totalWagered: seedWagered,
          totalEarnings: seedEarnings,
          biggestWin: seedBiggest,
          currentStreak: seedStreak,
          maxStreak: seedMaxStreak,
          lastDailyBonus: seedBonusDate,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await setDoc(lbDocRef, {
          userId: uid,
          username: seedName,
          wins: seedWins,
          losses: seedLosses,
          totalEarnings: seedEarnings,
          biggestWin: seedBiggest,
          isPublic: true,
          updatedAt: serverTimestamp(),
        });

        const welcomeTx: WalletTransaction = {
          id: safeTxId(),
          type: 'bonus',
          amount: seedBalance,
          label: importedLocal ? 'Imported guest balance' : 'Welcome bonus credits',
          timestamp: Date.now(),
        };

        await setDoc(doc(db, 'users', uid, 'transactions', welcomeTx.id), {
          userId: uid,
          type: welcomeTx.type,
          amount: clampNum(welcomeTx.amount, -10000000, 10000000),
          label: welcomeTx.label.slice(0, 80),
          createdAt: serverTimestamp(),
        });

        saveLocalGuestAccount(null);

        hydrated = {
          id: uid,
          username: seedName,
          balance: seedBalance,
          wins: seedWins,
          losses: seedLosses,
          draws: seedDraws,
          totalWagered: seedWagered,
          totalEarnings: seedEarnings,
          biggestWin: seedBiggest,
          currentStreak: seedStreak,
          maxStreak: seedMaxStreak,
          lastDailyBonus: seedBonusDate || null,
          createdAt: Date.now(),
          photoURL: user.photoURL,
          isCloud: true,
          transactions: [welcomeTx],
        };
      } else {
        const data = snap.data();

        // Ensure leaderboard entry exists for returning accounts
        const lbSnap = await getDoc(lbDocRef);
        if (!lbSnap.exists()) {
          await setDoc(lbDocRef, {
            userId: uid,
            username: sanitizeUsername(String(data.username || user.displayName)),
            wins: clampInt(Number(data.wins), 0, 10000000),
            losses: clampInt(Number(data.losses), 0, 10000000),
            totalEarnings: clampNum(Number(data.totalEarnings), 0, 100000000),
            biggestWin: clampNum(Number(data.biggestWin), 0, 10000000),
            isPublic: true,
            updatedAt: serverTimestamp(),
          });
        }

        // Load recent transactions (query guarded by userId == uid, sorted client-side)
        let loadedTxs: WalletTransaction[] = [];
        try {
          const txQuery = query(
            collection(db, 'users', uid, 'transactions'),
            where('userId', '==', uid),
            limit(30)
          );
          const txSnap = await getDocs(txQuery);
          loadedTxs = txSnap.docs
            .map((d) => {
              const t = d.data();
              return {
                id: d.id,
                type: (t.type as WalletTransaction['type']) || 'bonus',
                amount: Number(t.amount) || 0,
                label: String(t.label || 'Activity'),
                timestamp: toMillis(t.createdAt),
              };
            })
            .sort((a, b) => b.timestamp - a.timestamp);
        } catch (txErr) {
          console.error('Could not load transaction history:', txErr);
        }

        hydrated = {
          id: uid,
          username: sanitizeUsername(String(data.username || user.displayName)),
          balance: Number(data.balance) || 0,
          wins: Number(data.wins) || 0,
          losses: Number(data.losses) || 0,
          draws: Number(data.draws) || 0,
          totalWagered: Number(data.totalWagered) || 0,
          totalEarnings: Number(data.totalEarnings) || 0,
          biggestWin: Number(data.biggestWin) || 0,
          currentStreak: Number(data.currentStreak) || 0,
          maxStreak: Number(data.maxStreak) || 0,
          lastDailyBonus: data.lastDailyBonus ? String(data.lastDailyBonus) : null,
          createdAt: toMillis(data.createdAt),
          photoURL: user.photoURL,
          isCloud: true,
          transactions: loadedTxs,
        };
      }

      activeUidRef.current = uid;
      accountRef.current = hydrated;
      setAccount(hydrated);
      return { isNewUser, importedLocal };
    },
    []
  );

  // Flush pending cloud writes when tab hides/unloads
  useEffect(() => {
    const handleFlush = () => {
      if (dirtyStatsRef.current) {
        void flushCloudStats();
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') handleFlush();
    };
    window.addEventListener('beforeunload', handleFlush);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('beforeunload', handleFlush);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [flushCloudStats]);

  // Listen to Firebase Auth state (Auth Readiness Gate)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user && user.emailVerified) {
        try {
          if (activeUidRef.current !== user.uid || !accountRef.current?.isCloud) {
            await hydrateCloudAccount(user);
          }
        } catch (err) {
          try {
            handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
          } catch (wrapped) {
            setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
          }
        }
      } else {
        activeUidRef.current = null;
        dirtyStatsRef.current = false;
        setCloudLeaderboard([]);
        // Keep local guest session if present
        const guest = loadLocalGuestAccount();
        accountRef.current = guest;
        setAccount(guest);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [hydrateCloudAccount]);

  // Subscribe to live shared global leaderboard when authenticated
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified) {
      setCloudLeaderboard([]);
      setLeaderboardLoading(false);
      return;
    }

    setLeaderboardLoading(true);
    const lbQuery = query(
      collection(db, 'leaderboard'),
      where('isPublic', '==', true),
      limit(30)
    );

    const unsubscribe = onSnapshot(
      lbQuery,
      (snapshot) => {
        const rows: LeaderboardEntry[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            username: String(data.username || 'Player'),
            wins: Number(data.wins) || 0,
            losses: Number(data.losses) || 0,
            totalEarnings: Number(data.totalEarnings) || 0,
            biggestWin: Number(data.biggestWin) || 0,
            isCurrentUser: d.id === firebaseUser.uid,
          };
        });
        setCloudLeaderboard(rows);
        setLeaderboardLoading(false);
      },
      (err) => {
        setLeaderboardLoading(false);
        try {
          handleFirestoreError(err, OperationType.LIST, 'leaderboard');
        } catch {
          // structured error logged
        }
      }
    );

    return unsubscribe;
  }, [firebaseUser]);

  if (fatalError) {
    throw fatalError;
  }

  const canClaimDailyBonus = useMemo(() => {
    if (!account) return false;
    return account.lastDailyBonus !== todayKey();
  }, [account]);

  const createAccount = useCallback(
    (username: string) => {
      activeUidRef.current = null;
      commit(() => makeGuestAccount(username));
    },
    [commit]
  );

  const signInWithGoogle = useCallback(async (): Promise<SignInResult> => {
    setIsSigningIn(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (!cred.user.emailVerified) {
        await firebaseSignOut(auth);
        return {
          ok: false,
          error: 'Please use a verified Google account to sync your profile.',
        };
      }
      const { isNewUser, importedLocal } = await hydrateCloudAccount(cred.user);
      return { ok: true, isNewUser, importedLocal };
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return { ok: false };
      }
      console.error('Google Sign-In failed:', err);
      return {
        ok: false,
        error: 'Could not complete Google Sign-In. Please allow popups and try again.',
      };
    } finally {
      setIsSigningIn(false);
    }
  }, [hydrateCloudAccount]);

  const updateUsername = useCallback(
    (username: string) => {
      const clean = sanitizeUsername(username);
      if (clean.length < 2) return;
      commit((prev) => (prev ? { ...prev, username: clean } : prev));

      const uid = activeUidRef.current;
      if (uid && accountRef.current?.isCloud) {
        void Promise.all([
          updateDoc(doc(db, 'users', uid), {
            username: clean,
            updatedAt: serverTimestamp(),
          }),
          updateDoc(doc(db, 'leaderboard', uid), {
            username: clean,
            updatedAt: serverTimestamp(),
          }),
        ]).catch((err) => {
          try {
            handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
          } catch {
            // logged cleanly
          }
        });
      }
    },
    [commit]
  );

  const signOut = useCallback(async () => {
    if (dirtyStatsRef.current) {
      await flushCloudStats();
    }
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    if (auth.currentUser) {
      await firebaseSignOut(auth);
    }
    activeUidRef.current = null;
    saveLocalGuestAccount(null);
    commit(() => null);
  }, [commit, flushCloudStats]);

  const placeBet = useCallback(
    (amount: number, gameLabel = 'Game bet') => {
      if (!Number.isFinite(amount) || amount <= 0) return false;
      const curr = accountRef.current;
      if (!curr || curr.balance < amount - 1e-6) return false;
      let txEntry: WalletTransaction | null = null;
      commit((prev) => {
        if (!prev || prev.balance < amount - 1e-6) return prev;
        const nextBalance = clampNum(prev.balance - amount, 0, 10000000);
        const { list, entry } = pushTx(prev.transactions, {
          type: 'wager',
          amount: -clampNum(amount, 0, 10000000),
          label: `${gameLabel} wager`,
        });
        txEntry = entry;
        return {
          ...prev,
          balance: nextBalance,
          totalWagered: clampNum(prev.totalWagered + amount, 0, 100000000),
          transactions: list,
        };
      });
      if (txEntry && activeUidRef.current) {
        void writeCloudTransaction(txEntry);
        scheduleCloudStatsSync(false);
      }
      return true;
    },
    [commit, scheduleCloudStatsSync, writeCloudTransaction]
  );

  const creditWin = useCallback(
    (payout: number, wagered: number, gameLabel = 'Game win') => {
      if (!Number.isFinite(payout) || payout <= 0) return;
      let txEntry: WalletTransaction | null = null;
      commit((prev) => {
        if (!prev) return prev;
        const net = Math.round((payout - wagered) * 100) / 100;
        const isTrueWin = payout > wagered;
        const nextStreak = isTrueWin ? prev.currentStreak + 1 : prev.currentStreak;
        const { list, entry } = pushTx(prev.transactions, {
          type: 'win',
          amount: clampNum(payout, 0, 10000000),
          label: `${gameLabel} payout`,
        });
        txEntry = entry;
        return {
          ...prev,
          balance: clampNum(prev.balance + payout, 0, 10000000),
          wins: isTrueWin ? clampInt(prev.wins + 1, 0, 10000000) : prev.wins,
          totalEarnings: clampNum(prev.totalEarnings + Math.max(0, net), 0, 100000000),
          biggestWin: clampNum(Math.max(prev.biggestWin, Math.max(0, net)), 0, 10000000),
          currentStreak: clampInt(nextStreak, 0, 100000),
          maxStreak: clampInt(Math.max(prev.maxStreak, nextStreak), 0, 100000),
          transactions: list,
        };
      });
      if (txEntry && activeUidRef.current) {
        void writeCloudTransaction(txEntry);
        scheduleCloudStatsSync(false);
      }
    },
    [commit, scheduleCloudStatsSync, writeCloudTransaction]
  );

  const recordLoss = useCallback(
    (wagered: number, _gameLabel?: string) => {
      if (wagered <= 0) return;
      commit((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          losses: clampInt(prev.losses + 1, 0, 10000000),
          currentStreak: 0,
        };
      });
      if (activeUidRef.current) {
        scheduleCloudStatsSync(false);
      }
    },
    [commit, scheduleCloudStatsSync]
  );

  const recordDraw = useCallback(
    (refundAmount: number, gameLabel = 'RPS') => {
      let txEntry: WalletTransaction | null = null;
      commit((prev) => {
        if (!prev) return prev;
        const { list, entry } = pushTx(prev.transactions, {
          type: 'bonus',
          amount: clampNum(refundAmount, 0, 10000000),
          label: `${gameLabel} draw refund`,
        });
        txEntry = entry;
        return {
          ...prev,
          balance: clampNum(prev.balance + refundAmount, 0, 10000000),
          draws: clampInt(prev.draws + 1, 0, 10000000),
          transactions: list,
        };
      });
      if (txEntry && activeUidRef.current) {
        void writeCloudTransaction(txEntry);
        scheduleCloudStatsSync(false);
      }
    },
    [commit, scheduleCloudStatsSync, writeCloudTransaction]
  );

  const claimDailyBonus = useCallback(() => {
    const curr = accountRef.current;
    if (!curr || curr.lastDailyBonus === todayKey()) return false;
    let txEntry: WalletTransaction | null = null;
    commit((prev) => {
      if (!prev || prev.lastDailyBonus === todayKey()) return prev;
      const { list, entry } = pushTx(prev.transactions, {
        type: 'bonus',
        amount: DAILY_BONUS_AMOUNT,
        label: 'Daily free credit bonus',
      });
      txEntry = entry;
      return {
        ...prev,
        balance: clampNum(prev.balance + DAILY_BONUS_AMOUNT, 0, 10000000),
        lastDailyBonus: todayKey(),
        transactions: list,
      };
    });
    if (txEntry && activeUidRef.current) {
      void writeCloudTransaction(txEntry);
      scheduleCloudStatsSync(true);
    }
    return true;
  }, [commit, scheduleCloudStatsSync, writeCloudTransaction]);

  const deposit = useCallback(
    (amount: number, methodLabel = 'Instant top-up') => {
      if (!Number.isFinite(amount) || amount <= 0) return;
      let txEntry: WalletTransaction | null = null;
      commit((prev) => {
        if (!prev) return prev;
        const clean = clampNum(amount, 0, 10000000);
        const { list, entry } = pushTx(prev.transactions, {
          type: 'deposit',
          amount: clean,
          label: `Deposit · ${methodLabel}`,
        });
        txEntry = entry;
        return {
          ...prev,
          balance: clampNum(prev.balance + clean, 0, 10000000),
          transactions: list,
        };
      });
      if (txEntry && activeUidRef.current) {
        void writeCloudTransaction(txEntry);
        scheduleCloudStatsSync(true);
      }
    },
    [commit, scheduleCloudStatsSync, writeCloudTransaction]
  );

  const withdraw = useCallback(
    (amount: number, destination = 'ZimPay') => {
      if (!Number.isFinite(amount) || amount <= 0) return false;
      const curr = accountRef.current;
      if (!curr || curr.balance < amount) return false;
      let txEntry: WalletTransaction | null = null;
      commit((prev) => {
        if (!prev || prev.balance < amount) return prev;
        const clean = clampNum(amount, 0, 10000000);
        const { list, entry } = pushTx(prev.transactions, {
          type: 'withdraw',
          amount: -clean,
          label: `Withdraw · ${destination}`,
        });
        txEntry = entry;
        return {
          ...prev,
          balance: clampNum(prev.balance - clean, 0, 10000000),
          transactions: list,
        };
      });
      if (txEntry && activeUidRef.current) {
        void writeCloudTransaction(txEntry);
        scheduleCloudStatsSync(true);
      }
      return true;
    },
    [commit, scheduleCloudStatsSync, writeCloudTransaction]
  );

  const leaderboard = useMemo<LeaderboardEntry[]>(() => {
    if (firebaseUser && account?.isCloud) {
      const hasSelf = cloudLeaderboard.some((e) => e.id === account.id);
      if (hasSelf) {
        // Reflect live local stats immediately before debounced cloud sync lands
        return cloudLeaderboard.map((e) =>
          e.id === account.id
            ? {
                ...e,
                username: account.username,
                wins: account.wins,
                losses: account.losses,
                totalEarnings: account.totalEarnings,
                biggestWin: account.biggestWin,
                isCurrentUser: true,
              }
            : e
        );
      }
      return [
        ...cloudLeaderboard,
        {
          id: account.id,
          username: account.username,
          wins: account.wins,
          losses: account.losses,
          totalEarnings: account.totalEarnings,
          biggestWin: account.biggestWin,
          isCurrentUser: true,
        },
      ];
    }

    if (account) {
      return [
        {
          id: account.id,
          username: account.username,
          wins: account.wins,
          losses: account.losses,
          totalEarnings: account.totalEarnings,
          biggestWin: account.biggestWin,
          isCurrentUser: true,
        },
      ];
    }
    return [];
  }, [account, cloudLeaderboard, firebaseUser]);

  return (
    <StoreContext.Provider
      value={{
        account,
        authReady,
        firebaseUser,
        isCloudSynced,
        isSigningIn,
        leaderboardLoading,
        canClaimDailyBonus,
        dailyBonusAmount: DAILY_BONUS_AMOUNT,
        leaderboard,
        createAccount,
        signInWithGoogle,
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
