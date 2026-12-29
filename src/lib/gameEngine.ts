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
  'TinasheM',
  'Kuda_Z',
  'RudoV',
  'Chipo99',
  'BlessingK',
  'PanasheX',
  'Nyasha_G',
  'SimbaR',
  'Takudzwa',
  'Farai88',
  'Anesu_D',
  'MunasheP',
  'VimbaiJ',
  'Tafadzwa',
  'KudzaiW',
  'ShingiT',
];

function computeCrashPoint(serverSeed: string, clientSeed: string, roundId: number): number {
  const rng = createSeededRng(`${serverSeed}:${clientSeed}:${roundId}`);
  const r = rng();
  // ~4% instant crash at 1.00x, standard heavy-tail distribution up to 100x
  if (r < 0.04) return 1.0;
  const raw = 0.96 / (1 - r);
  return Math.min(100, Math.max(1.01, Math.floor(raw * 100) / 100));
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
    for (let i = 18; i >= 1; i--) {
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
    this.history = [crashPoint, ...this.history].slice(0, 20);
  }

  public generateFakeBets(count = 8): FakeBet[] {
    const shuffled = [...FAKE_NAMES].sort(() => Math.random() - 0.5);
    const amounts = [2, 5, 10, 15, 25, 50, 75, 100, 150, 200];
    return shuffled.slice(0, count).map((name, i) => {
      const amount = amounts[Math.floor(Math.random() * amounts.length)];
      const autoCashout =
        Math.round((1.2 + Math.pow(Math.random(), 1.9) * 8.5) * 100) / 100;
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
