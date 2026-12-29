export type GameId =
  | 'aviator'
  | 'mines'
  | 'wheel'
  | 'plinko'
  | 'coinflip'
  | 'dice'
  | 'rps';

export type RouteView =
  | 'landing'
  | 'setup'
  | 'dashboard'
  | 'lobby'
  | 'leaderboard'
  | 'wallet'
  | GameId;

export interface SessionStats {
  gamesPlayed: number;
  totalWagered: number;
  totalWon: number;
  biggestWin: number;
  currentStreak: number;
  maxStreak: number;
}

export interface WalletTransaction {
  id: string;
  type: 'deposit' | 'withdraw' | 'bonus' | 'win' | 'wager';
  amount: number;
  label: string;
  timestamp: number;
}

export interface Account {
  id: string;
  username: string;
  balance: number;
  wins: number;
  losses: number;
  draws: number;
  totalWagered: number;
  totalEarnings: number;
  biggestWin: number;
  currentStreak: number;
  maxStreak: number;
  lastDailyBonus: string | null; // YYYY-MM-DD
  createdAt: number;
  transactions: WalletTransaction[];
  photoURL?: string | null;
  isCloud?: boolean;
}

export interface LeaderboardEntry {
  id: string;
  username: string;
  wins: number;
  losses: number;
  totalEarnings: number;
  biggestWin?: number;
  isCurrentUser?: boolean;
}

export interface WheelSegment {
  label: string;
  multiplier: number;
  probability: number;
  color: string;
  textColor: string;
}

export type ToastKind = 'success' | 'error' | 'info' | 'win';

export interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
  amount?: number;
}

export type RpsChoice = 'rock' | 'paper' | 'scissors';

export interface AviatorRoundInfo {
  roundId: number;
  crashPoint: number;
  serverSeedHash: string;
  clientSeed: string;
}

export interface FakeBet {
  id: string;
  username: string;
  amount: number;
  autoCashout: number;
  cashedOutAt: number | null;
  profit: number;
}
