import { soundEngine } from '../lib/audio';

interface BetControlProps {
  value: number;
  maxBalance: number;
  disabled?: boolean;
  onChange: (next: number) => void;
  presets?: number[];
  label?: string;
}

export function BetControl({
  value,
  maxBalance,
  disabled = false,
  onChange,
  presets = [1, 5, 10, 25, 50],
  label = 'Bet Amount',
}: BetControlProps) {
  const clamp = (n: number) =>
    Math.max(0.5, Math.round(Math.min(n, Math.max(0.5, maxBalance)) * 100) / 100);

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          {label}
        </label>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              soundEngine.playClick();
              onChange(clamp(value / 2));
            }}
            className="h-7 rounded-md bg-[#0B111A] px-2 font-mono text-[11px] font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
          >
            ½
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              soundEngine.playClick();
              onChange(clamp(value * 2));
            }}
            className="h-7 rounded-md bg-[#0B111A] px-2 font-mono text-[11px] font-semibold text-slate-300 transition hover:bg-white/10 hover:text-white disabled:opacity-40"
          >
            2×
          </button>
          <button
            type="button"
            disabled={disabled || maxBalance <= 0}
            onClick={() => {
              soundEngine.playClick();
              onChange(Math.max(0.5, Math.round(maxBalance * 100) / 100));
            }}
            className="h-7 rounded-md bg-[#0B111A] px-2 font-mono text-[11px] font-semibold text-[#F5B731] transition hover:bg-white/10 disabled:opacity-40"
          >
            Max
          </button>
        </div>
      </div>

      <div className="relative">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm font-bold text-slate-400">
          $
        </span>
        <input
          type="number"
          min="0.5"
          step="0.5"
          disabled={disabled}
          value={value}
          onChange={(e) => {
            const parsed = parseFloat(e.target.value);
            onChange(Number.isFinite(parsed) && parsed > 0 ? parsed : 0);
          }}
          className="h-11 w-full rounded-xl border border-white/10 bg-[#0B111A] pl-8 pr-4 font-mono text-base font-bold tabular-nums text-white focus:border-[#F5B731] focus:outline-none disabled:opacity-50"
        />
      </div>

      <div className="grid grid-cols-5 gap-1.5">
        {presets.map((p) => {
          const active = Math.abs(value - p) < 0.001;
          return (
            <button
              key={p}
              type="button"
              disabled={disabled}
              onClick={() => {
                soundEngine.playClick();
                onChange(p);
              }}
              className={`h-8 rounded-lg font-mono text-xs font-semibold tabular-nums transition disabled:opacity-40 ${
                active
                  ? 'bg-[#F5B731]/20 text-[#F5B731] ring-1 ring-[#F5B731]/50'
                  : 'bg-[#0B111A] text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              ${p}
            </button>
          );
        })}
      </div>
    </div>
  );
}
