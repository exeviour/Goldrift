import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { soundEngine } from '../lib/audio';

interface PWAInstallButtonProps {
  variant?: 'header' | 'sidebar' | 'menu';
  onAction?: () => void;
}

export function PWAInstallButton({
  variant = 'header',
  onAction,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;
  if (!isInstallable && !isIOS) return null;

  const handleClick = async () => {
    soundEngine.playClick();
    if (isInstallable) {
      await install();
      onAction?.();
      return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  const buttonClass =
    variant === 'sidebar'
      ? 'flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-[#F5B731] whitespace-nowrap transition hover:bg-[#F5B731]/10'
      : variant === 'menu'
        ? 'flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-[#F5B731] hover:bg-[#F5B731]/10'
        : 'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-[#F5B731]/35 bg-[#15202E] px-3 text-xs font-bold text-[#F5B731] whitespace-nowrap transition hover:border-[#F5B731]/70 hover:bg-[#1A2736] sm:px-3.5 sm:text-sm';

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClass}>
        {isIOS && !isInstallable ? (
          <Share className="h-4 w-4 shrink-0" />
        ) : (
          <Download className="h-4 w-4 shrink-0" />
        )}
        <span>{variant === 'header' ? 'Install' : 'Install Goldrift App'}</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="animate-gobet-pop w-full max-w-sm rounded-2xl border border-white/15 bg-[#15202E] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">
                Install Goldrift on iOS
              </h3>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white"
                aria-label="Close install instructions"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-slate-300">
              <li>
                1. Tap the <strong className="text-white">Share</strong> icon in Safari&apos;s toolbar.
              </li>
              <li>
                2. Scroll down and choose{' '}
                <strong className="text-[#F5B731]">Add to Home Screen</strong>.
              </li>
              <li>
                3. Tap <strong className="text-white">Add</strong> to launch Goldrift fullscreen like a native app.
              </li>
            </ol>
            <button
              type="button"
              onClick={() => {
                setShowIOSGuide(false);
                onAction?.();
              }}
              className="mt-6 h-10 w-full rounded-xl bg-[#F5B731] text-sm font-bold text-[#0B111A] hover:bg-amber-300"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
}
