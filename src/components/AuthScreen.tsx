import React, { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { FolderOutput, HardDriveDownload, Lock, Moon, ShieldCheck, Smartphone, Sun } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthScreenProps {
  dark: boolean;
  onToggleTheme: () => void;
}

const HERO_IMAGE = '/src/assets/images/vault_hero_architectural_1798627223469.jpg';

export const AuthScreen: React.FC<AuthScreenProps> = ({ dark, onToggleTheme }) => {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState('');
  const [imgFailed, setImgFailed] = useState(false);

  const handleGoogleSignIn = async () => {
    setError('');
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setError('Sign-in was cancelled. Please try again when ready.');
      } else if (code === 'auth/popup-blocked') {
        setError('Pop-up was blocked by your browser. Please allow pop-ups and retry.');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to sign in right now.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-[100dvh] pb-safe bg-[#f4f6f8] dark:bg-[#0b0e14] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Compact single-row header */}
      <header className="w-full max-w-[1440px] mx-auto px-4 sm:px-8 pt-safe min-h-[4rem] flex items-center justify-between gap-4">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
          PocketSafe
        </span>
        <div className="flex items-center gap-3 shrink-0">
          <PWAInstallButton />
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121721] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main split layout */}
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-5 sm:px-8 py-6 sm:py-10 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          {/* Left Sign-In column */}
          <div className="lg:col-span-6 flex flex-col justify-center">
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight leading-[1.12] text-slate-900 dark:text-white [text-wrap:balance]">
              Your private vault for mobile and desktop.
            </h1>
            <p className="mt-4 text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-[52ch]">
              Move photos, videos, audio, and documents off your phone into categorized cloud storage. Restore any item to a folder of your choice, or download safe copies on PC without removing them from your vault.
            </p>

            {/* Primary Sign-In card */}
            <div className="mt-8 rounded-2xl bg-white dark:bg-[#121721] border border-slate-200 dark:border-slate-800 p-6 max-w-md shadow-sm">
              <div className="flex items-center gap-3 mb-5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 dark:bg-teal-950/60 text-[#0f6e6b] dark:text-teal-300 shrink-0">
                  <Lock className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Sign in to your vault
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Use the same account on your phone and PC
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={signingIn}
                onClick={() => void handleGoogleSignIn()}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-3 rounded-xl bg-[#0f6e6b] hover:bg-[#0b5a58] disabled:opacity-60 text-white text-sm font-medium px-5 py-3 transition-colors whitespace-nowrap"
              >
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>{signingIn ? 'Signing in…' : 'Continue with Google'}</span>
              </button>

              {error && (
                <p className="mt-3 text-xs text-rose-600 dark:text-rose-400 leading-snug" role="alert">
                  {error}
                </p>
              )}

              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Private by design · Only your verified account can read or download files in your vault.
              </p>
            </div>

            {/* Clean unboxed feature list */}
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-5 max-w-xl">
              <div>
                <Smartphone className="h-4 w-4 text-[#0f6e6b] dark:text-teal-400 mb-2" />
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Phone App Ready</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Install on your home screen with optional 4-digit PIN lock.
                </p>
              </div>
              <div>
                <FolderOutput className="h-4 w-4 text-[#0f6e6b] dark:text-teal-400 mb-2" />
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Choose Restore Path</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Pick the exact folder where restored items return on device.
                </p>
              </div>
              <div>
                <HardDriveDownload className="h-4 w-4 text-[#0f6e6b] dark:text-teal-400 mb-2" />
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Safe PC Downloads</p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Download copies anytime — files stay safely inside your vault.
                </p>
              </div>
            </div>
          </div>

          {/* Right visual panel */}
          <div className="hidden lg:block lg:col-span-6">
            <div className="relative h-full min-h-[520px] rounded-3xl overflow-hidden bg-slate-200 dark:bg-slate-800 border border-slate-200 dark:border-slate-800">
              {!imgFailed ? (
                <img
                  src={HERO_IMAGE}
                  alt="Minimal brushed aluminum and frosted glass safe cabinet"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-slate-200 via-teal-50 to-slate-300 dark:from-slate-900 dark:via-teal-950/50 dark:to-slate-950 flex flex-col items-center justify-center p-10 text-center">
                  <Lock className="h-14 w-14 text-[#0f6e6b] dark:text-teal-400 mb-4" />
                  <p className="font-display text-lg font-semibold text-slate-800 dark:text-slate-100">
                    PocketSafe Cloud Vault
                  </p>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/35 to-transparent p-8 text-white">
                <p className="font-display text-lg font-semibold">
                  Hidden from your gallery. Reachable from anywhere.
                </p>
                <p className="mt-1.5 text-sm text-white/80 max-w-md">
                  Categorized photos, videos, audio, and documents synced securely across your mobile and desktop browsers.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
