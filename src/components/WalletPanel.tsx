import { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  CreditCard,
  History,
  Pencil,
  Check,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { soundEngine } from '../lib/audio';
import { formatCurrency } from '../lib/gameEngine';

const QUICK_DEPOSITS = [25, 50, 100, 250, 500];

export function WalletPanel() {
  const { account, deposit, withdraw, updateUsername } = useStore();
  const { showToast, showError } = useToast();

  const [tab, setTab] = useState<'deposit' | 'withdraw'>('deposit');
  const [amountInput, setAmountInput] = useState('50');
  const [destination, setDestination] = useState('ZimPay Demo Wallet');
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(account?.username ?? '');

  if (!account) return null;

  const parsedAmount = parseFloat(amountInput);
  const isValidAmount = Number.isFinite(parsedAmount) && parsedAmount > 0;

  const handleDeposit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidAmount) {
      showError('Enter a valid deposit amount.');
      return;
    }
    const capped = Math.min(parsedAmount, 10000);
    soundEngine.playCoin();
    deposit(capped, 'Simulated Instant Top-Up');
    showToast(`Added ${formatCurrency(capped)} play credits to your balance.`, 'success');
  };

  const handleWithdraw = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidAmount) {
      showError('Enter a valid withdrawal amount.');
      return;
    }
    if (parsedAmount > account.balance) {
      showError('Insufficient balance for this withdrawal.');
      return;
    }
    const ok = withdraw(parsedAmount, destination.trim() || 'Demo Account');
    if (ok) {
      soundEngine.playAction();
      showToast(`Simulated withdrawal of ${formatCurrency(parsedAmount)} completed.`, 'info');
    } else {
      showError('Could not process withdrawal.');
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

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="grid gap-6 lg:grid-cols-5">
        {/* Platinum Virtual Card */}
        <div className="flex flex-col justify-between rounded-2xl border border-white/15 bg-gradient-to-br from-[#243447] via-[#15202E] to-[#0D141F] p-6 shadow-2xl lg:col-span-2">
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

          <div className="my-8">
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

        {/* Deposit / Withdraw Form */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#15202E] p-6 lg:col-span-3">
          <div className="flex rounded-xl bg-[#0B111A] p-1">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setTab('deposit');
              }}
              className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-semibold whitespace-nowrap transition ${
                tab === 'deposit'
                  ? 'bg-[#1F2F42] text-emerald-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ArrowDownLeft className="h-4 w-4" />
              Deposit Credits
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                setTab('withdraw');
              }}
              className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-lg text-sm font-semibold whitespace-nowrap transition ${
                tab === 'withdraw'
                  ? 'bg-[#1F2F42] text-amber-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ArrowUpRight className="h-4 w-4" />
              Withdraw
            </button>
          </div>

          {tab === 'deposit' ? (
            <form onSubmit={handleDeposit} className="mt-5 space-y-4">
              <div>
                <label className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  Amount (USD Play Credits)
                </label>
                <div className="relative mt-1.5">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-base font-bold text-slate-400">
                    $
                  </span>
                  <input
                    type="number"
                    min="1"
                    max="10000"
                    step="1"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0B111A] pl-8 pr-4 font-mono text-base font-semibold tabular-nums text-white focus:border-emerald-400 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                {QUICK_DEPOSITS.map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setAmountInput(String(val));
                    }}
                    className="h-9 rounded-lg border border-white/10 bg-[#1A2736] px-3 font-mono text-xs font-semibold tabular-nums text-slate-200 transition hover:border-emerald-400/50 hover:text-white"
                  >
                    +${val}
                  </button>
                ))}
              </div>

              <p className="text-xs leading-relaxed text-slate-400">
                This runs in local simulation mode — adding credits updates your browser balance immediately with no real money charged.
              </p>

              <button
                type="submit"
                className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-emerald-500 px-5 text-sm font-bold text-[#0B111A] whitespace-nowrap transition hover:bg-emerald-400 active:scale-[0.99]"
              >
                Add {isValidAmount ? formatCurrency(Math.min(parsedAmount, 10000)) : 'Credits'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleWithdraw} className="mt-5 space-y-4">
              <div>
                <label className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  Withdraw Amount
                </label>
                <div className="relative mt-1.5">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-base font-bold text-slate-400">
                    $
                  </span>
                  <input
                    type="number"
                    min="1"
                    step="0.01"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="h-11 w-full rounded-xl border border-white/10 bg-[#0B111A] pl-8 pr-16 font-mono text-base font-semibold tabular-nums text-white focus:border-[#F5B731] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setAmountInput(account.balance.toFixed(2))}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md bg-white/10 px-2 py-1 text-[11px] font-semibold uppercase text-slate-200 hover:bg-white/20"
                  >
                    Max
                  </button>
                </div>
              </div>

              <div>
                <label className="text-xs font-medium uppercase tracking-wider text-slate-400">
                  Destination Label
                </label>
                <input
                  type="text"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  className="mt-1.5 h-11 w-full rounded-xl border border-white/10 bg-[#0B111A] px-3.5 text-sm text-white focus:border-[#F5B731] focus:outline-none"
                  placeholder="e.g. ZimPay Demo Wallet"
                />
              </div>

              <button
                type="submit"
                className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[#F5B731] px-5 text-sm font-bold text-[#0B111A] whitespace-nowrap transition hover:bg-amber-300 active:scale-[0.99]"
              >
                Simulate Withdrawal
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Recent Transactions */}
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
