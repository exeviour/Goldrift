import { useMemo, useState } from 'react';
import { Trophy, TrendingUp, Percent } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { soundEngine } from '../lib/audio';
import { formatCurrency } from '../lib/gameEngine';

type SortTab = 'wins' | 'earnings' | 'winRate';

export function LeaderboardPanel() {
  const { leaderboard } = useStore();
  const [sortBy, setSortBy] = useState<SortTab>('wins');

  const ranked = useMemo(() => {
    const list = [...leaderboard];
    if (sortBy === 'wins') {
      list.sort((a, b) => b.wins - a.wins);
    } else if (sortBy === 'earnings') {
      list.sort((a, b) => b.totalEarnings - a.totalEarnings);
    } else {
      list.sort((a, b) => {
        const ga = a.wins + a.losses;
        const gb = b.wins + b.losses;
        const ra = ga >= 5 ? a.wins / ga : -1;
        const rb = gb >= 5 ? b.wins / gb : -1;
        return rb - ra;
      });
    }
    return list;
  }, [leaderboard, sortBy]);

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-2xl font-extrabold text-white">
            Leaderboard
          </h2>
          <p className="text-sm text-slate-400">
            Win rate rankings require at least 5 completed games.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-white/[0.08] bg-[#15202E] p-1">
          {[
            { id: 'wins' as const, label: 'Most Wins', icon: Trophy },
            { id: 'earnings' as const, label: 'Earnings', icon: TrendingUp },
            { id: 'winRate' as const, label: 'Win Rate', icon: Percent },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = sortBy === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setSortBy(tab.id);
                }}
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition sm:px-3.5 sm:text-sm ${
                  active
                    ? 'bg-[#F5B731] text-[#0B111A]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#15202E]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-white/[0.08] text-xs uppercase tracking-wider text-slate-400">
                <th className="px-4 py-3.5 font-semibold sm:px-6">Rank</th>
                <th className="px-4 py-3.5 font-semibold">Player</th>
                <th className="px-4 py-3.5 text-right font-semibold">Wins</th>
                <th className="hidden px-4 py-3.5 text-right font-semibold sm:table-cell">
                  Win Rate
                </th>
                <th className="px-4 py-3.5 text-right font-semibold sm:px-6">
                  Earnings
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05]">
              {ranked.map((entry, idx) => {
                const total = entry.wins + entry.losses;
                const rate = total >= 5 ? ((entry.wins / total) * 100).toFixed(1) : '—';
                const rankColor =
                  idx === 0
                    ? 'text-[#F5B731]'
                    : idx === 1
                      ? 'text-slate-200'
                      : idx === 2
                        ? 'text-amber-600'
                        : 'text-slate-500';
                return (
                  <tr
                    key={entry.id}
                    className={
                      entry.isCurrentUser
                        ? 'bg-[#F5B731]/[0.08]'
                        : 'hover:bg-white/[0.02]'
                    }
                  >
                    <td className={`px-4 py-3.5 font-mono text-sm font-bold tabular-nums sm:px-6 ${rankColor}`}>
                      #{idx + 1}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-white">
                      <span className="truncate">{entry.username}</span>
                      {entry.isCurrentUser && (
                        <span className="ml-2 text-xs font-semibold text-[#F5B731]">
                          You
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono tabular-nums text-slate-200">
                      {entry.wins}
                    </td>
                    <td className="hidden px-4 py-3.5 text-right font-mono tabular-nums text-slate-300 sm:table-cell">
                      {rate === '—' ? rate : `${rate}%`}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono font-semibold tabular-nums text-emerald-400 sm:px-6">
                      {formatCurrency(entry.totalEarnings)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
