import React, { useEffect, useState } from 'react';
import { Delete, Lock, LogOut } from 'lucide-react';
import { verifyVaultPin } from '../lib/vaultService';
import type { VaultSecurity } from '../lib/types';

interface PinLockScreenProps {
  security: VaultSecurity;
  userEmail: string;
  onUnlock: () => void;
  onSignOut: () => void;
}

export const PinLockScreen: React.FC<PinLockScreenProps> = ({
  security,
  userEmail,
  onUnlock,
  onSignOut,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const submitPin = async (value: string) => {
    setChecking(true);
    setError('');
    try {
      const ok = await verifyVaultPin(security, value);
      if (ok) {
        onUnlock();
      } else {
        setError('Incorrect PIN. Please try again.');
        setPin('');
      }
    } finally {
      setChecking(false);
    }
  };

  const handleDigit = (digit: string) => {
    if (checking || pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    setError('');
    if (next.length === 4) {
      void submitPin(next);
    }
  };

  const handleBackspace = () => {
    if (checking) return;
    setPin((prev) => prev.slice(0, -1));
    setError('');
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        handleBackspace();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div className="min-h-[100dvh] pt-safe pb-safe flex items-center justify-center p-6 bg-[#f4f6f8] dark:bg-[#0b0e14] text-slate-900 dark:text-slate-100">
      <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#121721] border border-slate-200 dark:border-slate-800 p-7 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-[#0f6e6b] dark:text-teal-300">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="font-display text-xl font-semibold">Vault Locked</h1>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 truncate">{userEmail}</p>

        {/* PIN dot slots */}
        <div className="mt-6 mb-2 flex items-center justify-center gap-4" aria-label={`Entered ${pin.length} of 4 digits`}>
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`h-3.5 w-3.5 rounded-full transition-transform ${
                idx < pin.length
                  ? 'bg-[#0f6e6b] dark:bg-teal-400 scale-110'
                  : 'bg-slate-200 dark:bg-slate-700'
              }`}
            />
          ))}
        </div>

        <p className="h-5 text-xs text-rose-600 dark:text-rose-400 font-medium" role="alert">
          {error}
        </p>

        {/* Touch-friendly keypad */}
        <div className="mt-4 grid grid-cols-3 gap-3 font-mono tabular-nums">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
            <button
              key={digit}
              type="button"
              onClick={() => handleDigit(digit)}
              disabled={checking}
              className="h-14 rounded-2xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.97] text-lg font-medium text-slate-900 dark:text-slate-100 transition-all"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            onClick={onSignOut}
            aria-label="Sign out"
            className="h-14 rounded-2xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <LogOut className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => handleDigit('0')}
            disabled={checking}
            className="h-14 rounded-2xl bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.97] text-lg font-medium text-slate-900 dark:text-slate-100 transition-all"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Delete digit"
            disabled={checking || pin.length === 0}
            className="h-14 rounded-2xl flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors"
          >
            <Delete className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-5 text-[11px] text-slate-500 dark:text-slate-400">
          Forgot PIN? Tap sign-out to re-verify with your Google account.
        </p>
      </div>
    </div>
  );
};
