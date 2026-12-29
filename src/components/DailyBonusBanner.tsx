import { Gift } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { useToast } from '../context/ToastContext';
import { soundEngine } from '../lib/audio';
import { formatCurrency } from '../lib/gameEngine';

export function DailyBonusBanner() {
  const { canClaimDailyBonus, dailyBonusAmount, claimDailyBonus } = useStore();
  const { showWin } = useToast();

  if (!canClaimDailyBonus) return null;

  const handleClaim = () => {
    soundEngine.playJackpot();
    const ok = claimDailyBonus();
    if (ok) {
      showWin('Daily credit bonus claimed!', dailyBonusAmount);
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-[#F5B731]/30 bg-gradient-to-r from-[#F5B731]/12 via-[#15202E] to-[#15202E] p-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <div className="flex items-center gap-3.5">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#F5B731]/20 text-[#F5B731]">
          <Gift className="h-5 w-5" />
        </div>
        <div>
          <h3 className="font-display text-base font-bold text-white">
            Daily Bonus Ready
          </h3>
          <p className="text-sm text-slate-300">
            Claim <span className="font-mono font-semibold tabular-nums text-[#F5B731]">{formatCurrency(dailyBonusAmount)}</span> in free play credits for today.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={handleClaim}
        className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-[#F5B731] px-5 text-sm font-bold text-[#0B111A] whitespace-nowrap transition hover:bg-amber-300 active:scale-[0.98]"
      >
        Claim Bonus
      </button>
    </div>
  );
}
