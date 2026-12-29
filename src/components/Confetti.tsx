import { useMemo, type CSSProperties } from 'react';

interface ConfettiProps {
  active: boolean;
  count?: number;
}

const COLORS = ['#F5B731', '#10B981', '#38BDF8', '#EF4444', '#F8FAFC', '#A855F7'];

export function Confetti({ active, count = 42 }: ConfettiProps) {
  const pieces = useMemo(() => {
    return Array.from({ length: count }, (_, i) => {
      const left = ((i * 37) % 100) + (Math.sin(i * 12.9) * 3);
      const delay = (i % 10) * 0.06;
      const duration = 1.9 + (i % 5) * 0.35;
      const drift = (i % 2 === 0 ? 1 : -1) * (25 + (i % 6) * 14);
      const color = COLORS[i % COLORS.length];
      const size = 6 + (i % 4) * 2;
      return { id: i, left, delay, duration, drift, color, size };
    });
  }, [count]);

  if (!active) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden="true">
      {pieces.map((p) => {
        const style: CSSProperties = {
          left: `${Math.max(2, Math.min(98, p.left))}%`,
          top: '-16px',
          width: `${p.size}px`,
          height: `${p.size * 1.45}px`,
          backgroundColor: p.color,
          borderRadius: '2px',
          animation: `gobet-confetti ${p.duration}s cubic-bezier(0.25, 0.46, 0.45, 0.94) ${p.delay}s forwards`,
          ['--drift' as string]: `${p.drift}px`,
        };
        return <span key={p.id} className="absolute block" style={style} />;
      })}
    </div>
  );
}
