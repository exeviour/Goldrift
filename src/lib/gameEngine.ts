import type {
  AviatorRoundInfo,
  FakeBet,
  RpsChoice,
  SessionStats,
  WheelSegment,
} from '../types';

export const HOUSE_EDGE = {
  diceRtp: 0.99,
  minesRtp: 0.98,
  coinflipMultiplier: 1.95,
  rpsRake: 0.1, // 10% rake on pot
};

export const BET_PRESETS = [1, 5, 10, 25, 50, 100, 250, 500, 1000];

export const PLINKO_MULTIPLIERS = [
  110, 41, 10, 5, 3, 1.5, 1, 0.5, 0.3, 0.5, 1, 1.5, 3, 5, 10, 41, 110,
];

export const WHEEL_SEGMENTS: WheelSegment[] = [
  { label: '0x', multiplier: 0, probability: 0.2, color: '#dc2626', textColor: '#ffffff' },
  { label: '1x', multiplier: 1, probability: 0.3, color: '#6d28d9', textColor: '#ffffff' },
  { label: '2x', multiplier: 2, probability: 0.25, color: '#2563eb', textColor: '#ffffff' },
  { label: '3x', multiplier: 3, probability: 0.12, color: '#0891b2', textColor: '#ffffff' },
  { label: '5x', multiplier: 5, probability: 0.08, color: '#059669', textColor: '#ffffff' },
  { label: '10x', multiplier: 10, probability: 0.04, color: '#d97706', textColor: '#ffffff' },
  { label: '20x', multiplier: 20, probability: 0.01, color: '#eab308', textColor: '#0b111a' },
];

export function formatCurrency(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function cryptoRandom(): number {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0] / 4294967296;
  }
  return Math.random();
}

export function generateServerSeed(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return Array.from({ length: 64 }, () =>
    Math.floor(Math.random() * 16).toString(16)
  ).join('');
}

/** Fast deterministic string hash returning a 32-bit unsigned integer */
export function hashString(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Pseudo-hex digest for provably fair display */
export function quickDigestHex(input: string): string {
  const h1 = hashString(input).toString(16).padStart(8, '0');
  const h2 = hashString(`gobet:${input}:v2`).toString(16).padStart(8, '0');
  const h3 = hashString(`fair:${input}:seed`).toString(16).padStart(8, '0');
  const h4 = hashString(`salt:${input}:round`).toString(16).padStart(8, '0');
  return `${h1}${h2}${h3}${h4}`;
}

/** Seeded PRNG (mulberry32) */
export function createSeededRng(seedStr: string): () => number {
  let a = hashString(seedStr) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Dice math */
export function calculateDiceMultiplier(winChance: number): number {
  const clamped = Math.max(1, Math.min(98, winChance));
  return Math.round(((100 / clamped) * HOUSE_EDGE.diceRtp) * 100) / 100;
}

export function rollDice(): number {
  return Math.floor(cryptoRandom() * 100) + 1;
}

/** Mines math */
export function calculateMinesMultiplier(
  totalTiles: number,
  mineCount: number,
  revealedSafe: number
): number {
  if (revealedSafe <= 0) return 1;
  let survivalProb = 1;
  for (let i = 0; i < revealedSafe; i++) {
    survivalProb *= (totalTiles - mineCount - i) / (totalTiles - i);
  }
  if (survivalProb <= 0) return 0;
  return Math.max(1, Math.round((HOUSE_EDGE.minesRtp / survivalProb) * 100) / 100);
}

export function generateMinePositions(
  totalTiles: number,
  mineCount: number,
  seed: string
): Set<number> {
  const indices = Array.from({ length: totalTiles }, (_, i) => i);
  const rng = createSeededRng(seed);
  // Fisher-Yates shuffle
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  return new Set(indices.slice(0, mineCount));
}

/** Wheel pick */
export function spinWheelResult(): { segment: WheelSegment; index: number } {
  const r = cryptoRandom();
  let acc = 0;
  for (let i = 0; i < WHEEL_SEGMENTS.length; i++) {
    acc += WHEEL_SEGMENTS[i].probability;
    if (r <= acc) {
      return { segment: WHEEL_SEGMENTS[i], index: i };
    }
  }
  return {
    segment: WHEEL_SEGMENTS[WHEEL_SEGMENTS.length - 1],
    index: WHEEL_SEGMENTS.length - 1,
  };
}

/** Session Stats */
export function createEmptySessionStats(): SessionStats {
  return {
    gamesPlayed: 0,
    totalWagered: 0,
    totalWon: 0,
    biggestWin: 0,
    currentStreak: 0,
    maxStreak: 0,
  };
}

export function updateSessionStats(
  prev: SessionStats,
  wagered: number,
  payout: number
): SessionStats {
  const won = payout > wagered;
  const netWin = Math.max(0, payout - wagered);
  const nextStreak = won ? prev.currentStreak + 1 : 0;
  return {
    gamesPlayed: prev.gamesPlayed + 1,
    totalWagered: prev.totalWagered + wagered,
    totalWon: prev.totalWon + payout,
    biggestWin: Math.max(prev.biggestWin, netWin),
    currentStreak: nextStreak,
    maxStreak: Math.max(prev.maxStreak, nextStreak),
  };
}

/** Motivational messages */
const WIN_MESSAGES = [
  'Clean hit! Keep the edge sharp.',
  'Nice cashout — momentum is yours.',
  'Solid win on the board.',
  'Right on target!',
];
const BIG_WIN_MESSAGES = [
  'Massive multiplier! What a run.',
  'Jackpot energy — incredible call!',
  'Big score locked in.',
];
const NEAR_MISS_MESSAGES = [
  'So close — just a breath away!',
  'Hairline miss. Next roll awaits.',
  'Almost nailed it — right on the edge.',
];
const LOSE_MESSAGES = [
  'Tough break. Shake it off.',
  'House took that one — next round is fresh.',
  'Play smart, chase the next spot.',
];

export function pickMessage(
  type: 'win' | 'bigWin' | 'nearMiss' | 'lose'
): string {
  const list =
    type === 'bigWin'
      ? BIG_WIN_MESSAGES
      : type === 'win'
        ? WIN_MESSAGES
        : type === 'nearMiss'
          ? NEAR_MISS_MESSAGES
          : LOSE_MESSAGES;
  return list[Math.floor(Math.random() * list.length)];
}

/** Aviator Provably Fair Engine */
const CLIENT_SEED_KEY = 'gobet_client_seed';
const SERVER_SEED_KEY = 'gobet_server_seed';

const FAKE_NAMES = [
  '6***2',
  '2***7',
  '9***n',
  'p***0',
  '1***8',
  '5***7',
  '3***8',
  '6***1',
  '6***4',
  '3***1',
  '8***k',
  '4***m',
  '7***9',
  '2***a',
  '5***d',
  '9***4',
];

const AVATAR_COLORS = [
  '#F59E0B',
  '#EF4444',
  '#3B82F6',
  '#10B981',
  '#A855F7',
  '#EC4899',
  '#06B6D4',
  '#F97316',
];

function computeCrashPoint(serverSeed: string, clientSeed: string, roundId: number): number {
  const rng = createSeededRng(`${serverSeed}:${clientSeed}:${roundId}`);
  const r = rng();
  // ~4% instant crash at 1.00x, standard heavy-tail distribution up to 1000x
  if (r < 0.04) return 1.0;
  const raw = 0.96 / (1 - r);
  return Math.min(1000, Math.max(1.01, Math.floor(raw * 100) / 100));
}

export interface TopAviatorWin {
  id: string;
  player: string;
  date: string;
  bet: number;
  win: number;
  mult: number;
  roundMax: number;
  avatarColor: string;
}

class AviatorEngine {
  private serverSeed: string;
  private clientSeed: string;
  private roundCounter: number;
  private history: number[];

  constructor() {
    this.serverSeed = this.readOrCreate(SERVER_SEED_KEY, generateServerSeed);
    this.clientSeed = this.readOrCreate(
      CLIENT_SEED_KEY,
      () => `player-${Math.random().toString(36).slice(2, 10)}`
    );
    this.roundCounter = 4120;
    this.history = [];
    for (let i = 28; i >= 1; i--) {
      this.history.push(
        computeCrashPoint(this.serverSeed, this.clientSeed, this.roundCounter - i)
      );
    }
  }

  private readOrCreate(key: string, factory: () => string): string {
    try {
      const existing = localStorage.getItem(key);
      if (existing && existing.trim()) return existing;
      const created = factory();
      localStorage.setItem(key, created);
      return created;
    } catch {
      return factory();
    }
  }

  public getClientSeed(): string {
    return this.clientSeed;
  }

  public setClientSeed(seed: string): void {
    const clean = seed.trim() || 'goldrift-default';
    this.clientSeed = clean;
    try {
      localStorage.setItem(CLIENT_SEED_KEY, clean);
    } catch {
      // ignore
    }
  }

  public rotateServerSeed(): void {
    this.serverSeed = generateServerSeed();
    try {
      localStorage.setItem(SERVER_SEED_KEY, this.serverSeed);
    } catch {
      // ignore
    }
  }

  public getServerSeedHash(): string {
    return quickDigestHex(this.serverSeed);
  }

  public getHistory(): number[] {
    return [...this.history];
  }

  public nextRound(): AviatorRoundInfo {
    this.roundCounter += 1;
    const crashPoint = computeCrashPoint(
      this.serverSeed,
      this.clientSeed,
      this.roundCounter
    );
    return {
      roundId: this.roundCounter,
      crashPoint,
      serverSeedHash: this.getServerSeedHash(),
      clientSeed: this.clientSeed,
    };
  }

  public recordCrash(crashPoint: number): void {
    this.history = [crashPoint, ...this.history].slice(0, 36);
  }

  public generateFakeBets(count = 14): FakeBet[] {
    const shuffled = [...FAKE_NAMES].sort(() => Math.random() - 0.5);
    const amounts = [0.5, 1, 2, 5, 10, 12, 13.5, 15, 16.62, 25, 50, 75, 100];
    return shuffled.slice(0, count).map((name, i) => {
      const amount = amounts[Math.floor(Math.random() * amounts.length)];
      const autoCashout =
        Math.round((1.18 + Math.pow(Math.random(), 2.0) * 6.5) * 100) / 100;
      return {
        id: `fb-${Date.now()}-${i}`,
        username: name,
        amount,
        autoCashout,
        cashedOutAt: null,
        profit: 0,
      };
    });
  }

  public getTopWins(
    metric: 'x' | 'win' | 'rounds',
    period: 'day' | 'month' | 'year'
  ): TopAviatorWin[] {
    const scale = period === 'year' ? 3.4 : period === 'month' ? 1.85 : 1;
    const today = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
    }).replace(/\//g, '.');
    const base: TopAviatorWin[] = [
      { id: 't1', player: '3***8', date: today, bet: 0.3, win: 209.49 * scale, mult: 698.33, roundMax: 763.4, avatarColor: AVATAR_COLORS[0] },
      { id: 't2', player: '6***1', date: today, bet: 0.5, win: 305.75 * scale, mult: 611.49, roundMax: 849.33, avatarColor: AVATAR_COLORS[1] },
      { id: 't3', player: '6***4', date: today, bet: 1.0, win: 596.45 * scale, mult: 596.45, roundMax: 763.4, avatarColor: AVATAR_COLORS[2] },
      { id: 't4', player: '3***1', date: today, bet: 1.0, win: 553.52 * scale, mult: 553.52, roundMax: 763.4, avatarColor: AVATAR_COLORS[3] },
      { id: 't5', player: '9***n', date: today, bet: 5.0, win: 1420.0 * scale, mult: 284.0, roundMax: 412.15, avatarColor: AVATAR_COLORS[4] },
      { id: 't6', player: 'p***0', date: today, bet: 10.0, win: 1985.5 * scale, mult: 198.55, roundMax: 244.8, avatarColor: AVATAR_COLORS[5] },
    ];
    if (metric === 'win') {
      return [...base].sort((a, b) => b.win - a.win);
    }
    if (metric === 'rounds') {
      return [...base].sort((a, b) => b.roundMax - a.roundMax);
    }
    return [...base].sort((a, b) => b.mult - a.mult);
  }
}

export const aviatorEngine = new AviatorEngine();

/** Rock Paper Scissors adaptive bot */
const COUNTER_MOVE: Record<RpsChoice, RpsChoice> = {
  rock: 'paper',
  paper: 'scissors',
  scissors: 'rock',
};

export function pickRpsBotMove(playerHistory: RpsChoice[]): RpsChoice {
  const choices: RpsChoice[] = ['rock', 'paper', 'scissors'];
  // First 3 rounds: slightly generous random choice
  if (playerHistory.length < 3) {
    return choices[Math.floor(cryptoRandom() * choices.length)];
  }
  // Adaptive pattern analysis: counter the player's most frequent recent move 55% of the time
  if (cryptoRandom() < 0.55) {
    const recent = playerHistory.slice(-5);
    const counts: Record<RpsChoice, number> = { rock: 0, paper: 0, scissors: 0 };
    for (const move of recent) counts[move] += 1;
    let dominant: RpsChoice = 'rock';
    if (counts.paper > counts[dominant]) dominant = 'paper';
    if (counts.scissors > counts[dominant]) dominant = 'scissors';
    return COUNTER_MOVE[dominant];
  }
  return choices[Math.floor(cryptoRandom() * choices.length)];
}

export function resolveRps(
  player: RpsChoice,
  opponent: RpsChoice
): 'win' | 'loss' | 'draw' {
  if (player === opponent) return 'draw';
  if (
    (player === 'rock' && opponent === 'scissors') ||
    (player === 'paper' && opponent === 'rock') ||
    (player === 'scissors' && opponent === 'paper')
  ) {
    return 'win';
  }
  return 'loss';
}
