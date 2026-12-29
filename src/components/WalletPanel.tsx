import { useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  History,
  Pencil,
  Check,
  X,
  Store,
  Copy,
  CheckCircle2,
  LogIn,
  Loader2,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { soundEngine } from '../lib/audio';
import { formatCurrency } from '../lib/gameEngine';

type MethodId = 'ecocash' | 'innbucks' | 'mukuru' | 'omari' | 'cash';

interface PaymentMethod {
  id: MethodId;
  name: string;
  min: number;
  max: number;
  kind: 'mobile' | 'code';
  prefix: string;
  locationLabel?: string;
}

const METHODS: PaymentMethod[] = [
  {
    id: 'ecocash',
    name: 'EcoCash',
    min: 1,
    max: 1000,
    kind: 'mobile',
    prefix: 'EC',
  },
  {
    id: 'innbucks',
    name: 'InnBucks',
    min: 1,
    max: 500,
    kind: 'code',
    prefix: 'IB',
    locationLabel: 'InnBucks Agent or App',
  },
  {
    id: 'mukuru',
    name: 'Mukuru',
    min: 1,
    max: 50,
    kind: 'code',
    prefix: 'MK',
    locationLabel: 'Mukuru Booth or Branch',
  },
  {
    id: 'omari',
    name: 'Omari',
    min: 1,
    max: 500,
    kind: 'mobile',
    prefix: 'OM',
  },
  {
    id: 'cash',
    name: 'Cash Deposit',
    min: 1,
    max: 2000,
    kind: 'code',
    prefix: 'CD',
    locationLabel: 'Goldrift Partner Counter',
  },
];

const ADD_CHIPS = [1, 5, 10, 50];

const PROMO_BONUSES: Record<string, number> = {
  GOLD10: 10,
  BONUS10: 10,
  WELCOME25: 25,
};

function MethodLogo({ id }: { id: MethodId }) {
  if (id === 'ecocash') {
    return (
      <span className="font-display text-sm font-black tracking-tight">
        <span className="text-[#0066B3]">Eco</span>
        <span className="text-[#E31837]">Cash</span>
      </span>
    );
  }
  if (id === 'innbucks') {
    return (
      <div className="flex flex-col items-center gap-0.5">
        <div className="grid grid-cols-2 gap-0.5">
          <span className="h-2 w-2 rounded-full bg-[#E11D48]" />
          <span className="h-2 w-2 rounded-full bg-[#2563EB]" />
          <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
          <span className="h-2 w-2 rounded-full bg-[#10B981]" />
        </div>
        <span className="text-[11px] font-extrabold text-slate-900 leading-none">
          InnBucks
        </span>
      </div>
    );
  }
  if (id === 'mukuru') {
    return (
      <div className="flex flex-col items-center gap-0.5">
        <span className="h-4 w-4 rounded-full border-[3px] border-dashed border-[#F97316]" />
        <span className="text-[11px] font-extrabold text-[#F97316] leading-none">
          mukuru
        </span>
      </div>
    );
  }
  if (id === 'omari') {
    return (
      <div className="flex items-center gap-1">
        <span className="h-4 w-4 rounded-full border-[3.5px] border-[#059669]" />
        <span className="font-display text-sm font-extrabold text-[#059669]">
          mari
        </span>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-0.5">
      <Store className="h-4 w-4 text-[#DC2626]" />
      <span className="text-[9px] font-black uppercase tracking-tight text-slate-900 leading-none">
        Cash Deposit
      </span>
    </div>
  );
}

interface PendingVoucher {
  code: string;
  amount: number;
  bonus: number;
  method: PaymentMethod;
}

export function WalletPanel() {
  const { account, isCloudSynced, isSigningIn, signInWithGoogle, deposit, withdraw, updateUsername } = useStore();
  const { showToast, showError, showWin } = useToast();

  const [tab, setTab] = useState<'deposit' | 'withdraw'>('deposit');
  const [selectedId, setSelectedId] = useState<MethodId>('ecocash');
  const [amountInput, setAmountInput] = useState('5');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [usedPromos, setUsedPromos] = useState<string[]>([]);
  const [pendingVoucher, setPendingVoucher] = useState<PendingVoucher | null>(null);
  const [pinStep, setPinStep] = useState<{ amount: number; bonus: number; method: PaymentMethod } | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(account?.username ?? '');
  const scrollerRef = useRef<HTMLDivElement | null>(null);

  if (!account) return null;

  const activeMethod = METHODS.find((m) => m.id === selectedId) ?? METHODS[0];
  const parsedAmount = parseFloat(amountInput);
  const isAmountNumeric = Number.isFinite(parsedAmount) && parsedAmount > 0;
  const withinLimits =
    isAmountNumeric &&
    parsedAmount >= activeMethod.min &&
    parsedAmount <= activeMethod.max;

  const scrollMethods = (dir: -1 | 1) => {
    soundEngine.playClick();
    scrollerRef.current?.scrollBy({ left: dir * 180, behavior: 'smooth' });
  };

  const handleAddChip = (addVal: number) => {
    soundEngine.playClick();
    const base = isAmountNumeric ? parsedAmount : 0;
    const next = Math.min(activeMethod.max, Math.round((base + addVal) * 100) / 100);
    setAmountInput(String(next));
  };

  const resolvePromoBonus = (): number => {
    const code = promoCode.trim().toUpperCase();
    if (!code) return 0;
    if (usedPromos.includes(code)) {
      showError(`Promo code ${code} has already been used.`);
      return 0;
    }
    const bonus = PROMO_BONUSES[code] ?? 0;
    if (bonus > 0) return bonus;
    showToast(`Promo code "${code}" not recognized — continuing without bonus.`, 'info');
    return 0;
  };

  const completeCredit = (amount: number, bonus: number, method: PaymentMethod) => {
    soundEngine.playCoin();
    deposit(amount, method.name);
    if (bonus > 0) {
      const code = promoCode.trim().toUpperCase();
      setUsedPromos((prev) => [...prev, code]);
      deposit(bonus, `Promo ${code}`);
      showWin(`Deposited ${formatCurrency(amount)} + ${formatCurrency(bonus)} promo!`, bonus);
    } else {
      showToast(`Added ${formatCurrency(amount)} via ${method.name} (demo).`, 'success');
    }
    setPromoCode('');
    setPendingVoucher(null);
    setPinStep(null);
    setPinInput('');
  };

  const handleDepositSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!withinLimits) {
      showError(
        `Enter an amount between $${activeMethod.min} and $${activeMethod.max} for ${activeMethod.name}.`
      );
      return;
    }

    const bonus = resolvePromoBonus();

    if (activeMethod.kind === 'mobile') {
      soundEngine.playAction();
      setPinStep({ amount: parsedAmount, bonus, method: activeMethod });
      setPinInput('');
      return;
    }

    // Booth / code payment method -> generate demo payment code voucher
    const randCode = `${activeMethod.prefix}-${Math.floor(100000 + Math.random() * 900000)}`;
    soundEngine.playAction();
    setPendingVoucher({
      code: randCode,
      amount: parsedAmount,
      bonus,
      method: activeMethod,
    });
    setCopiedCode(false);
  };

  const handleWithdrawSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAmountNumeric) {
      showError('Enter a valid withdrawal amount.');
      return;
    }
    if (parsedAmount > account.balance) {
      showError('Insufficient balance for this withdrawal.');
      return;
    }
    const ok = withdraw(parsedAmount, activeMethod.name);
    if (ok) {
      soundEngine.playAction();
      showToast(
        `Simulated withdrawal of ${formatCurrency(parsedAmount)} to ${activeMethod.name}.`,
        'info'
      );
    } else {
      showError('Could not process withdrawal.');
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      soundEngine.playClick();
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      showToast(`Code: ${code}`, 'info');
    }
  };

  const handleSaveName = () => {
    const clean = nameDraft.trim();
    if (clean.length >= 2) {
      updateUsername(clean);
      soundEngine.playClick();
      showToast('Display name updated.', 'success');
    }
    setEditingName(false);
  };

  const handleGoogleSync = async () => {
    soundEngine.playClick();
    const res = await signInWithGoogle();
    if (!res.ok) {
      if (res.error) showError(res.error);
      return;
    }
    showToast(
      res.importedLocal
        ? 'Balance & wallet history synced to your Google account!'
        : 'Connected to your cloud wallet.',
      'success'
    );
  };

  return (
    <div className="mx-auto w-full min-w-0 max-w-4xl space-y-6">
      {!isCloudSynced && (
        <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border border-[#F5B731]/25 bg-[#15202E] p-4 sm:flex-row sm:items-center">
          <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
            Playing locally as a guest. Sign in with Google to save your balance and wallet history across devices.
          </p>
          <button
            type="button"
            disabled={isSigningIn}
            onClick={() => void handleGoogleSync()}
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-xl bg-white px-4 text-xs font-bold text-slate-900 transition hover:bg-slate-100 disabled:opacity-70"
          >
            {isSigningIn ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <LogIn className="h-3.5 w-3.5" />}
            Sign in with Google
          </button>
        </div>
      )}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Platinum Vault Card */}
        <div className="flex min-w-0 flex-col justify-between rounded-2xl border border-white/15 bg-gradient-to-br from-[#243447] via-[#15202E] to-[#0D141F] p-5 shadow-2xl sm:p-6 lg:col-span-5">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
                Goldrift Vault
              </p>
              <p className="mt-1 font-display text-lg font-bold text-[#F5B731]">
                Play Credits Card
              </p>
            </div>
            <CreditCard className="h-6 w-6 text-slate-300" />
          </div>

          <div className="my-7">
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Available Balance
            </p>
            <p className="mt-1 font-mono text-3xl font-bold tabular-nums tracking-tight text-white">
              {formatCurrency(account.balance)}
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-4">
            <div className="min-w-0 flex-1">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">
                Account Holder
              </p>
              {editingName ? (
                <div className="mt-1 flex items-center gap-1.5">
                  <input
                    type="text"
                    value={nameDraft}
                    maxLength={20}
                    onChange={(e) => setNameDraft(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleSaveName()}
                    className="w-full rounded-lg border border-white/20 bg-[#0B111A] px-2.5 py-1 text-sm text-white focus:border-[#F5B731] focus:outline-none"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={handleSaveName}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F5B731] text-[#0B111A]"
                    aria-label="Save name"
                  >
                    <Check className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                <div className="mt-0.5 flex items-center gap-2">
                  <p className="truncate font-display text-base font-semibold text-white">
                    {account.username}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setNameDraft(account.username);
                      setEditingName(true);
                    }}
                    className="text-slate-400 transition hover:text-[#F5B731]"
                    aria-label="Edit display name"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
            <div className="text-right">
              <p className="text-[11px] uppercase tracking-wider text-slate-400">
                Record
              </p>
              <p className="font-mono text-sm font-semibold tabular-nums text-slate-200">
                {account.wins}W / {account.losses}L
              </p>
            </div>
          </div>
        </div>

        {/* Modern Cashier Deposit / Withdraw Card */}
        <div className="min-w-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#15202E] p-4 sm:p-6 lg:col-span-7">
          {/* Deposit / Withdraw Switch */}
          <div className="flex rounded-xl bg-[#0B111A] p-1">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setTab('deposit');
                setPendingVoucher(null);
                setPinStep(null);
              }}
              className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-semibold whitespace-nowrap transition ${
                tab === 'deposit'
                  ? 'bg-[#1F2F42] text-emerald-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ArrowDownLeft className="h-4 w-4" />
              Deposit
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setTab('withdraw');
                setPendingVoucher(null);
                setPinStep(null);
              }}
              className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-semibold whitespace-nowrap transition ${
                tab === 'withdraw'
                  ? 'bg-[#1F2F42] text-[#F5B731]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ArrowUpRight className="h-4 w-4" />
              Withdraw
            </button>
          </div>

          {/* Payment Method Carousel */}
          <div className="mt-5 min-w-0">
            <div className="flex min-w-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => scrollMethods(-1)}
                className="flex h-14 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#0B111A] text-slate-400 hover:text-white"
                aria-label="Scroll methods left"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <div
                ref={scrollerRef}
                className="flex min-w-0 flex-1 gap-2 overflow-x-auto scroll-smooth py-0.5"
              >
                {METHODS.map((method) => {
                  const selected = method.id === selectedId;
                  return (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setSelectedId(method.id);
                        setPendingVoucher(null);
                        setPinStep(null);
                        if (parsedAmount > method.max) {
                          setAmountInput(String(method.max));
                        }
                      }}
                      className={`flex h-14 min-w-[104px] shrink-0 items-center justify-center rounded-xl border-2 bg-white px-2.5 transition ${
                        selected
                          ? 'border-[#22C55E] ring-2 ring-[#22C55E]/30'
                          : 'border-transparent opacity-80 hover:opacity-100'
                      }`}
                    >
                      <MethodLogo id={method.id} />
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => scrollMethods(1)}
                className="flex h-14 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#0B111A] text-slate-400 hover:text-white"
                aria-label="Scroll methods right"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          {tab === 'deposit' ? (
            pendingVoucher ? (
              <div className="mt-5 space-y-4 rounded-xl border border-emerald-500/35 bg-[#0B111A] p-5 text-center">
                <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-400" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    {pendingVoucher.method.name} Demo Payment Code
                  </p>
                  <p className="mt-1 font-mono text-2xl font-black tracking-widest text-[#F5B731]">
                    {pendingVoucher.code}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Amount: <span className="font-mono font-bold text-white">{formatCurrency(pendingVoucher.amount)}</span>
                    {pendingVoucher.bonus > 0 && (
                      <> + <span className="font-mono font-bold text-emerald-400">{formatCurrency(pendingVoucher.bonus)} promo</span></>
                    )}
                  </p>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => handleCopyCode(pendingVoucher.code)}
                    className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/15 text-sm font-semibold text-slate-200 hover:bg-white/5"
                  >
                    {copiedCode ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                    {copiedCode ? 'Copied!' : 'Copy Code'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      completeCredit(
                        pendingVoucher.amount,
                        pendingVoucher.bonus,
                        pendingVoucher.method
                      )
                    }
                    className="h-10 flex-1 rounded-xl bg-[#22C55E] text-sm font-extrabold text-[#0B111A] hover:bg-emerald-400"
                  >
                    Simulate Payment Complete
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setPendingVoucher(null)}
                  className="text-xs text-slate-500 hover:text-slate-300"
                >
                  Cancel voucher
                </button>
              </div>
            ) : pinStep ? (
              <div className="mt-5 space-y-4 rounded-xl border border-emerald-500/35 bg-[#0B111A] p-5">
                <div className="text-center">
                  <p className="font-display text-base font-bold text-white">
                    Confirm {pinStep.method.name} Prompt (Demo)
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    Enter any 4 digits to simulate confirming{' '}
                    <span className="font-mono font-bold text-emerald-400">
                      {formatCurrency(pinStep.amount)}
                    </span>
                    {phoneNumber.trim() ? ` on ${phoneNumber.trim()}` : ''}.
                  </p>
                </div>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                  placeholder="• • • •"
                  className="h-12 w-full rounded-xl border border-white/15 bg-[#15202E] text-center font-mono text-2xl tracking-[0.5em] text-white focus:border-emerald-400 focus:outline-none"
                  autoFocus
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPinStep(null)}
                    className="h-11 flex-1 rounded-xl border border-white/15 text-sm font-semibold text-slate-300 hover:bg-white/5"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      completeCredit(pinStep.amount, pinStep.bonus, pinStep.method)
                    }
                    className="h-11 flex-1 rounded-xl bg-[#22C55E] text-sm font-extrabold text-[#0B111A] hover:bg-emerald-400"
                  >
                    Confirm &amp; Credit
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleDepositSubmit} className="mt-5 space-y-4">
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-white">
                      Amount{' '}
                      <span className="font-normal text-slate-400">
                        (Min: {activeMethod.min} – Max: {activeMethod.max})
                      </span>
                    </span>
                  </div>

                  {/* Additive Quick Chips (+1, +5, +10, +50) */}
                  <div className="mt-2.5 grid grid-cols-4 gap-2">
                    {ADD_CHIPS.map((add) => (
                      <button
                        key={add}
                        type="button"
                        onClick={() => handleAddChip(add)}
                        className="h-9 rounded-lg border border-white/10 bg-[#0B111A] font-mono text-xs font-bold tabular-nums text-slate-200 transition hover:border-emerald-400/50 hover:text-white"
                      >
                        +{add}
                      </button>
                    ))}
                  </div>

                  {/* Amount Input with USD prefix & Clear button */}
                  <div className="relative mt-2.5">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-slate-400">
                      USD
                    </span>
                    <input
                      type="number"
                      min={activeMethod.min}
                      max={activeMethod.max}
                      step="0.5"
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      placeholder="0.00"
                      className="h-11 w-full rounded-xl border border-white/15 bg-[#0B111A] pl-12 pr-10 font-mono text-base font-bold tabular-nums text-white focus:border-[#22C55E] focus:outline-none"
                    />
                    {amountInput && (
                      <button
                        type="button"
                        onClick={() => setAmountInput('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                        aria-label="Clear amount"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Optional Phone Input for Mobile Money */}
                {activeMethod.kind === 'mobile' && (
                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder={`Mobile number for ${activeMethod.name} (optional demo)`}
                    className="h-11 w-full rounded-xl border border-white/15 bg-[#0B111A] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#22C55E] focus:outline-none"
                  />
                )}

                {/* Optional Promo Code */}
                <input
                  type="text"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value)}
                  placeholder="Promotion Code (Optional — try GOLD10 or WELCOME25)"
                  className="h-11 w-full rounded-xl border border-white/15 bg-[#0B111A] px-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#22C55E] focus:outline-none"
                />

                <button
                  type="submit"
                  disabled={!withinLimits}
                  className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-[#22C55E] px-5 text-sm font-extrabold uppercase tracking-wider text-white shadow-lg shadow-[#22C55E]/20 transition hover:bg-emerald-500 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-600/60 disabled:text-slate-300 disabled:shadow-none"
                >
                  Deposit
                </button>

                {/* Numbered Method Instructions */}
                {activeMethod.kind === 'mobile' ? (
                  <ol className="space-y-1.5 text-xs leading-relaxed text-slate-400">
                    <li>
                      1. Enter your {activeMethod.name} mobile number (optional in demo mode).
                    </li>
                    <li>
                      2. Choose a deposit amount (${activeMethod.min}–${activeMethod.max}) and click{' '}
                      <strong className="text-slate-200">Deposit</strong>.
                    </li>
                    <li>
                      3. Confirm the simulated mobile money PIN prompt to add play credits.
                    </li>
                  </ol>
                ) : (
                  <ol className="space-y-1.5 text-xs leading-relaxed text-slate-400">
                    <li>
                      1. Choose a deposit amount (${activeMethod.min}–${activeMethod.max}) and click{' '}
                      <strong className="text-slate-200">Deposit</strong>.
                    </li>
                    <li>
                      2. You will receive a simulated payment code ({activeMethod.prefix}-XXXXXX).
                    </li>
                    <li>
                      3. Tap <strong className="text-slate-200">Simulate Payment Complete</strong> to credit your play-credit balance instantly (demo only — no real funds charged).
                    </li>
                  </ol>
                )}
              </form>
            )
          ) : (
            <form onSubmit={handleWithdrawSubmit} className="mt-5 space-y-4">
              <div>
                <label className="text-xs font-bold text-white">
                  Withdraw via {activeMethod.name}
                </label>
                <div className="relative mt-2">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-slate-400">
                    USD
                  </span>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="h-11 w-full rounded-xl border border-white/15 bg-[#0B111A] pl-12 pr-16 font-mono text-base font-bold tabular-nums text-white focus:border-[#F5B731] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setAmountInput(account.balance.toFixed(2))}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md bg-white/10 px-2.5 py-1 text-[11px] font-semibold uppercase text-slate-200 hover:bg-white/20"
                  >
                    Max
                  </button>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-slate-400">
                Simulated cashout — deducts from your play-credit balance and records it in Recent Activity below.
              </p>

              <button
                type="submit"
                className="inline-flex h-12 w-full items-center justify-center rounded-xl bg-[#F5B731] px-5 text-sm font-extrabold uppercase tracking-wider text-[#0B111A] transition hover:bg-amber-300 active:scale-[0.99]"
              >
                Simulate Withdrawal
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Recent Activity */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#15202E] p-6">
        <div className="mb-4 flex items-center gap-2">
          <History className="h-4.5 w-4.5 text-slate-400" />
          <h3 className="font-display text-base font-bold text-white">
            Recent Activity
          </h3>
        </div>
        {account.transactions.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">
            No transactions yet.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {account.transactions.slice(0, 12).map((tx) => {
              const positive = tx.amount >= 0;
              return (
                <div
                  key={tx.id}
                  className="flex items-center justify-between gap-4 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-200">{tx.label}</p>
                    <p className="text-xs text-slate-500">
                      {new Date(tx.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      · {new Date(tx.timestamp).toLocaleDateString()}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-sm font-bold tabular-nums ${
                      positive ? 'text-emerald-400' : 'text-slate-300'
                    }`}
                  >
                    {positive ? '+' : ''}
                    {formatCurrency(tx.amount)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
