import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Download,
  Monitor,
  Share,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

type GuideTab = 'windows' | 'mac' | 'mobile';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'full' }> = ({
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  const defaultTab = useMemo<GuideTab>(() => {
    if (typeof navigator === 'undefined') return 'windows';
    const ua = navigator.userAgent.toLowerCase();
    if (isIOS || /android|mobile/.test(ua)) return 'mobile';
    if (/macintosh|mac os x/.test(ua)) return 'mac';
    return 'windows';
  }, [isIOS]);

  const [tab, setTab] = useState<GuideTab>(defaultTab);

  if (isInstalled) return null;

  const appUrl =
    typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = appUrl;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      textarea.remove();
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  const handlePrimaryClick = () => {
    if (isInstallable) {
      void install();
      return;
    }
    setTab(defaultTab);
    setShowGuide(true);
  };

  const modalContent =
    showGuide && typeof document !== 'undefined'
      ? createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm sm:p-4"
            onClick={() => setShowGuide(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="install-guide-title"
              className="w-full sm:max-w-md max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#121721] border border-slate-200 dark:border-slate-800 p-6 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3
                    id="install-guide-title"
                    className="font-display text-base font-semibold text-slate-900 dark:text-white"
                  >
                    Install PocketSafe as an App
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Your browser did not open the automatic installer — use the 2 steps below to run PocketSafe in its own app window.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowGuide(false)}
                  aria-label="Close install guide"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Platform switcher */}
              <div className="mt-4 grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
                {(
                  [
                    { id: 'windows', label: 'Windows PC', icon: Monitor },
                    { id: 'mac', label: 'Mac', icon: Monitor },
                    { id: 'mobile', label: 'Phone', icon: Smartphone },
                  ] as const
                ).map((t) => {
                  const Icon = t.icon;
                  const active = tab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTab(t.id)}
                      className={`min-h-[36px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-white dark:bg-[#121721] text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{t.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Steps */}
              <div className="mt-4 space-y-3 text-sm text-slate-600 dark:text-slate-300">
                {tab === 'windows' && (
                  <ol className="space-y-3">
                    <li className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-50 dark:bg-teal-950/60 font-mono text-xs font-semibold text-[#0f6e6b] dark:text-teal-300">
                        1
                      </span>
                      <span>
                        Make sure the app is open in a normal <strong>Chrome</strong> or <strong>Microsoft Edge</strong> tab (not inside a preview frame).
                      </span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-50 dark:bg-teal-950/60 font-mono text-xs font-semibold text-[#0f6e6b] dark:text-teal-300">
                        2
                      </span>
                      <span>
                        <strong>Chrome:</strong> top-right menu <code>⋮</code> → <strong>Cast, save, and share</strong> → <strong>Install page as app…</strong><br />
                        <strong>Edge:</strong> top-right menu <code>⋯</code> → <strong>Apps</strong> → <strong>Install this site as an app</strong>.
                      </span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-50 dark:bg-teal-950/60 font-mono text-xs font-semibold text-[#0f6e6b] dark:text-teal-300">
                        3
                      </span>
                      <span>
                        Click <strong>Install</strong> in the browser dialog — PocketSafe appears on your Desktop &amp; Start Menu and opens in its own standalone window.
                      </span>
                    </li>
                  </ol>
                )}

                {tab === 'mac' && (
                  <ol className="space-y-3">
                    <li className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-50 dark:bg-teal-950/60 font-mono text-xs font-semibold text-[#0f6e6b] dark:text-teal-300">
                        1
                      </span>
                      <span>
                        Open the app link in <strong>Safari</strong> (macOS Sonoma or newer) or <strong>Chrome</strong>.
                      </span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-50 dark:bg-teal-950/60 font-mono text-xs font-semibold text-[#0f6e6b] dark:text-teal-300">
                        2
                      </span>
                      <span>
                        <strong>Safari:</strong> click <strong>File → Add to Dock</strong>.<br />
                        <strong>Chrome:</strong> click <code>⋮</code> → <strong>Cast, save, and share</strong> → <strong>Install page as app…</strong>
                      </span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-50 dark:bg-teal-950/60 font-mono text-xs font-semibold text-[#0f6e6b] dark:text-teal-300">
                        3
                      </span>
                      <span>
                        Launch PocketSafe directly from your <strong>Dock</strong> as a standalone desktop app.
                      </span>
                    </li>
                  </ol>
                )}

                {tab === 'mobile' && (
                  <ol className="space-y-3">
                    <li className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-50 dark:bg-teal-950/60 font-mono text-xs font-semibold text-[#0f6e6b] dark:text-teal-300">
                        1
                      </span>
                      <span>
                        Open the app link in <strong>Chrome</strong> (Android) or <strong>Safari</strong> (iPhone/iPad).
                      </span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-50 dark:bg-teal-950/60 font-mono text-xs font-semibold text-[#0f6e6b] dark:text-teal-300">
                        2
                      </span>
                      <span className="flex flex-wrap items-center gap-1">
                        <strong>Android:</strong> tap <code>⋮</code> → <strong>Install app</strong> / <strong>Add to Home screen</strong>.<br />
                        <strong>iPhone:</strong> tap <Share className="h-3.5 w-3.5 text-[#0f6e6b]" /> <strong>Share</strong> → <strong>Add to Home Screen</strong>.
                      </span>
                    </li>
                    <li className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-teal-50 dark:bg-teal-950/60 font-mono text-xs font-semibold text-[#0f6e6b] dark:text-teal-300">
                        3
                      </span>
                      <span>
                        Sign in with the same Google account to sync with your PC vault.
                      </span>
                    </li>
                  </ol>
                )}
              </div>

              {/* Copy URL bar */}
              {appUrl && (
                <div className="mt-5 flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2">
                  <span className="flex-1 min-w-0 truncate text-xs font-mono text-slate-600 dark:text-slate-300">
                    {appUrl}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyUrl()}
                    className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#0f6e6b]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy link</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
              >
                Close
              </button>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={handlePrimaryClick}
        className={
          variant === 'full'
            ? 'inline-flex w-full min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#0f6e6b] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0b5a58] transition-colors whitespace-nowrap shrink-0'
            : 'inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#121721] px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0'
        }
      >
        <Download className="h-4 w-4 shrink-0" />
        {variant === 'full' ? (
          <span>Install Desktop / Phone App</span>
        ) : (
          <>
            <span className="hidden sm:inline">Install App</span>
            <span className="sm:hidden">Install</span>
          </>
        )}
      </button>
      {modalContent}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2 text-xs font-medium text-white shadow-lg whitespace-nowrap"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" />
      <span>Offline — Cached interface active</span>
    </div>
  );
};
