import React, { useState } from 'react';
import {
  Info,
  KeyRound,
  Lock,
  LogOut,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import { formatBytes } from '../lib/fileUtils';
import { disableVaultPin, saveVaultPin } from '../lib/vaultService';
import type { UserProfile, VaultSecurity } from '../lib/types';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsPanelProps {
  userId: string;
  profile: UserProfile | null;
  security: VaultSecurity | null;
  totalItems: number;
  totalBytes: number;
  dark: boolean;
  onToggleTheme: () => void;
  onSecurityChange: (next: VaultSecurity) => void;
  onLockNow: () => void;
  onSignOut: () => void;
  onToast: (title: string, description?: string, tone?: 'success' | 'info' | 'error') => void;
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  userId,
  profile,
  security,
  totalItems,
  totalBytes,
  dark,
  onToggleTheme,
  onSecurityChange,
  onLockNow,
  onSignOut,
  onToast,
}) => {
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [savingPin, setSavingPin] = useState(false);
  const [pinError, setPinError] = useState('');
  const [avatarFailed, setAvatarFailed] = useState(false);

  const handleEnablePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError('');
    if (!/^\d{4}$/.test(newPin)) {
      setPinError('PIN must be exactly 4 digits.');
      return;
    }
    if (newPin !== confirmPin) {
      setPinError('PIN entries do not match.');
      return;
    }
    setSavingPin(true);
    try {
      const updated = await saveVaultPin(userId, newPin);
      onSecurityChange(updated);
      setNewPin('');
      setConfirmPin('');
      onToast('Vault PIN enabled', 'You can lock your vault anytime from the header.', 'success');
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Could not save PIN.');
    } finally {
      setSavingPin(false);
    }
  };

  const handleDisablePin = async () => {
    setSavingPin(true);
    setPinError('');
    try {
      const updated = await disableVaultPin(userId);
      onSecurityChange(updated);
      onToast('Vault PIN removed', 'Your Google login still protects your vault.', 'info');
    } catch (err) {
      setPinError(err instanceof Error ? err.message : 'Could not remove PIN.');
    } finally {
      setSavingPin(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6 pb-8">
      {/* Account card */}
      <section className="rounded-2xl bg-white dark:bg-[#121721] border border-slate-200 dark:border-slate-800 p-5">
        <div className="flex items-center gap-4">
          {profile?.photoURL && !avatarFailed ? (
            <img
              src={profile.photoURL}
              alt={profile.displayName || 'Account avatar'}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="h-12 w-12 rounded-full object-cover shrink-0 bg-slate-200 dark:bg-slate-800"
            />
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-teal-50 dark:bg-teal-950/60 text-[#0f6e6b] dark:text-teal-300 font-display font-semibold">
              {(profile?.displayName || 'V').slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
              {profile?.displayName || 'Vault Owner'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {profile?.email || ''}
            </p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              {totalItems} stored {totalItems === 1 ? 'file' : 'files'} · {formatBytes(totalBytes)} used
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap gap-2.5">
          {security?.pinEnabled && (
            <button
              type="button"
              onClick={onLockNow}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <Lock className="h-4 w-4" />
              <span>Lock Vault Now</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleTheme}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-sm font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            <span>{dark ? 'Light Mode' : 'Dark Mode'}</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-rose-200 dark:border-rose-900/60 px-4 text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors whitespace-nowrap"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </section>

      {/* Install mobile app */}
      <section className="rounded-2xl bg-white dark:bg-[#121721] border border-slate-200 dark:border-slate-800 p-5">
        <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
          Install as mobile or desktop app
        </h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          Install PocketSafe on your phone home screen for one-tap launch, full-screen viewing, and sign in with the same account on your PC whenever your phone is not nearby.
        </p>
        <div className="mt-4 max-w-xs">
          <PWAInstallButton variant="full" />
        </div>
      </section>

      {/* Optional 4-digit Vault Lock PIN */}
      <section className="rounded-2xl bg-white dark:bg-[#121721] border border-slate-200 dark:border-slate-800 p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 dark:bg-teal-950/60 text-[#0f6e6b] dark:text-teal-300">
            <KeyRound className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              4-digit App Lock PIN
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {security?.pinEnabled
                ? 'Active — PocketSafe asks for your 4-digit PIN when opened or locked.'
                : 'Optional extra lock screen on top of your Google sign-in.'}
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleEnablePin(e)} className="mt-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder={security?.pinEnabled ? 'New 4-digit PIN' : 'Enter 4-digit PIN'}
              className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm font-mono tabular-nums tracking-widest text-slate-900 dark:text-slate-100 placeholder:tracking-normal placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-[#0f6e6b]/30 focus:border-[#0f6e6b]"
            />
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={confirmPin}
              onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="Confirm 4-digit PIN"
              className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm font-mono tabular-nums tracking-widest text-slate-900 dark:text-slate-100 placeholder:tracking-normal placeholder:font-sans focus:outline-none focus:ring-2 focus:ring-[#0f6e6b]/30 focus:border-[#0f6e6b]"
            />
          </div>

          {pinError && (
            <p className="text-xs text-rose-600 dark:text-rose-400" role="alert">
              {pinError}
            </p>
          )}

          <div className="flex flex-wrap gap-2.5">
            <button
              type="submit"
              disabled={savingPin}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#0f6e6b] hover:bg-[#0b5a58] disabled:opacity-60 px-4 text-sm font-medium text-white transition-colors"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>{security?.pinEnabled ? 'Update PIN' : 'Enable PIN Lock'}</span>
            </button>

            {security?.pinEnabled && (
              <button
                type="button"
                disabled={savingPin}
                onClick={() => void handleDisablePin()}
                className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 px-4 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 transition-colors"
              >
                Remove PIN
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Honest privacy & behavior guide */}
      <section className="rounded-2xl bg-white dark:bg-[#121721] border border-slate-200 dark:border-slate-800 p-5">
        <div className="flex items-start gap-3">
          <Info className="h-4 w-4 text-[#0f6e6b] dark:text-teal-400 mt-0.5 shrink-0" />
          <div className="space-y-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              How mobile hiding and PC downloads work
            </h3>
            <p>
              <strong>Hide from phone gallery:</strong> Files uploaded into PocketSafe are stored privately in your cloud vault and never appear in your phone Gallery. Web browsers cannot silently delete your original copy on device storage, so after uploading simply delete the original photo or video from your phone Gallery.
            </p>
            <p>
              <strong>Restore to a chosen location:</strong> Tap Restore on any file to pick the exact folder on your mobile or PC (using the browser folder picker or mobile Share sheet). You choose whether to keep a cloud backup or remove it from the vault after restoring.
            </p>
            <p>
              <strong>PC Copy Downloads:</strong> Using Download copy on PC (or mobile) saves a copy to your computer and never moves or removes the item from your PocketSafe vault.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
