import React, { useMemo, useState } from 'react';
import {
  Check,
  FolderOpen,
  FolderOutput,
  Share2,
  X,
} from 'lucide-react';
import {
  RESTORE_PRESETS,
  canShareFiles,
  formatBytes,
  saveBlobToDirectory,
  saveBlobWithPicker,
  supportsDirectoryPicker,
  supportsSaveFilePicker,
  triggerBrowserDownload,
} from '../lib/fileUtils';
import { deleteVaultItem, fetchItemBlob, recordItemRestoredTo } from '../lib/vaultService';
import type { VaultItem } from '../lib/types';

interface RestoreModalProps {
  userId: string;
  items: VaultItem[];
  onClose: () => void;
  onComplete: (message: string, description?: string) => void;
  onError: (message: string) => void;
}

export const RestoreModal: React.FC<RestoreModalProps> = ({
  userId,
  items,
  onClose,
  onComplete,
  onError,
}) => {
  const defaultPreset = useMemo(() => {
    const firstCat = items[0]?.category;
    const match = RESTORE_PRESETS.find((p) => firstCat && p.categories.includes(firstCat));
    return match || RESTORE_PRESETS[RESTORE_PRESETS.length - 1];
  }, [items]);

  const [selectedPresetId, setSelectedPresetId] = useState<string>(defaultPreset.id);
  const [customPath, setCustomPath] = useState<string>('');
  const [removeAfterRestore, setRemoveAfterRestore] = useState<boolean>(true);
  const [busy, setBusy] = useState<boolean>(false);
  const [progressText, setProgressText] = useState<string>('');

  const canPickDir = supportsDirectoryPicker();
  const canPickFile = supportsSaveFilePicker();
  const totalBytes = items.reduce((sum, it) => sum + it.sizeBytes, 0);

  const resolvedDestination =
    selectedPresetId === 'custom'
      ? customPath.trim() || 'Custom Folder'
      : RESTORE_PRESETS.find((p) => p.id === selectedPresetId)?.path || 'Downloads';

  const finalizeItemRecords = async (destLabel: string) => {
    for (const item of items) {
      if (removeAfterRestore) {
        await deleteVaultItem(userId, item);
      } else {
        await recordItemRestoredTo(userId, item.id, destLabel);
      }
    }
  };

  const handleRestoreToPickedFolder = async () => {
    if (busy) return;
    setBusy(true);
    try {
      let chosenLabel = resolvedDestination;

      if (items.length === 1 && canPickFile && !canPickDir) {
        const item = items[0];
        setProgressText(`Fetching ${item.name}…`);
        const blob = await fetchItemBlob(userId, item);
        const result = await saveBlobWithPicker(blob, item.name, item.mimeType);
        if (result === 'cancelled') {
          setBusy(false);
          setProgressText('');
          return;
        }
        chosenLabel = `Chosen location (${item.name})`;
      } else if (canPickDir) {
        const pickDir = (
          window as unknown as {
            showDirectoryPicker: (opts?: { mode?: 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
          }
        ).showDirectoryPicker;
        const dirHandle = await pickDir({ mode: 'readwrite' });
        chosenLabel = `${dirHandle.name || resolvedDestination}`;

        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          setProgressText(`Restoring ${i + 1} of ${items.length}: ${item.name}`);
          const blob = await fetchItemBlob(userId, item);
          await saveBlobToDirectory(dirHandle, blob, item.name);
        }
      } else if (items.length === 1 && canPickFile) {
        const item = items[0];
        setProgressText(`Fetching ${item.name}…`);
        const blob = await fetchItemBlob(userId, item);
        const result = await saveBlobWithPicker(blob, item.name, item.mimeType);
        if (result === 'cancelled') {
          setBusy(false);
          setProgressText('');
          return;
        }
        chosenLabel = `Selected folder`;
      }

      setProgressText('Updating vault…');
      await finalizeItemRecords(chosenLabel);

      onComplete(
        items.length === 1
          ? `Restored to ${chosenLabel}`
          : `Restored ${items.length} items to ${chosenLabel}`,
        removeAfterRestore
          ? 'Removed from PocketSafe vault after saving.'
          : 'Kept a backup copy inside PocketSafe vault.',
      );
      onClose();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setBusy(false);
        setProgressText('');
        return;
      }
      onError(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setBusy(false);
      setProgressText('');
    }
  };

  const handleRestoreViaDownload = async () => {
    if (busy) return;
    setBusy(true);
    try {
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        setProgressText(`Preparing ${i + 1} of ${items.length}: ${item.name}`);
        const blob = await fetchItemBlob(userId, item);
        triggerBrowserDownload(blob, item.name);
        if (items.length > 1) {
          await new Promise((r) => setTimeout(r, 250));
        }
      }
      await finalizeItemRecords(resolvedDestination);
      onComplete(
        items.length === 1
          ? `Saved ${items[0].name}`
          : `Saved ${items.length} items`,
        removeAfterRestore
          ? `Target folder: ${resolvedDestination}. Item removed from vault.`
          : `Target folder: ${resolvedDestination}. Move from browser Downloads if needed — backup kept in vault.`,
      );
      onClose();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Restore download failed.');
    } finally {
      setBusy(false);
      setProgressText('');
    }
  };

  const handleRestoreViaShareSheet = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const files: File[] = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        setProgressText(`Preparing ${i + 1} of ${items.length}…`);
        const blob = await fetchItemBlob(userId, item);
        files.push(new File([blob], item.name, { type: item.mimeType || 'application/octet-stream' }));
      }
      if (!canShareFiles(files)) {
        await handleRestoreViaDownload();
        return;
      }
      await navigator.share({
        files,
        title: items.length === 1 ? items[0].name : `${items.length} PocketSafe files`,
      });
      await finalizeItemRecords(`Shared to ${resolvedDestination}`);
      onComplete(
        items.length === 1 ? `Restored ${items[0].name}` : `Restored ${items.length} items`,
        removeAfterRestore ? 'Removed from vault.' : 'Copy kept in PocketSafe vault.',
      );
      onClose();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setBusy(false);
        setProgressText('');
        return;
      }
      onError(err instanceof Error ? err.message : 'Could not open device share sheet.');
    } finally {
      setBusy(false);
      setProgressText('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4"
      onClick={() => !busy && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="restore-title"
        className="w-full sm:max-w-lg max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#121721] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="h-1.5 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-5 pt-4 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2 id="restore-title" className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Restore to device
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {items.length === 1 ? items[0].name : `${items.length} selected items`} · {formatBytes(totalBytes)}
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close restore dialog"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          <div>
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              Where should we restore {items.length === 1 ? 'this file' : 'these files'}?
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {canPickDir || canPickFile
                ? 'Choose a target folder preset or tap “Choose exact folder on device” to save straight into any phone or PC folder.'
                : 'Select your target folder below. On mobile you can also use the Share sheet to save directly into Photos or Files.'}
            </p>
          </div>

          {/* Preset destination grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {RESTORE_PRESETS.map((preset) => {
              const active = selectedPresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setSelectedPresetId(preset.id)}
                  className={`flex items-start gap-3 rounded-xl p-3 text-left border transition-colors min-h-[56px] ${
                    active
                      ? 'border-[#0f6e6b] bg-teal-50/70 dark:bg-teal-950/40 dark:border-teal-500'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 hover:bg-slate-100/70 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                      active
                        ? 'border-[#0f6e6b] bg-[#0f6e6b] text-white'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    {active && <Check className="h-3 w-3" />}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                      {preset.label}
                    </p>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                      {preset.path}
                    </p>
                  </div>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setSelectedPresetId('custom')}
              className={`flex items-start gap-3 rounded-xl p-3 text-left border transition-colors min-h-[56px] sm:col-span-2 ${
                selectedPresetId === 'custom'
                  ? 'border-[#0f6e6b] bg-teal-50/70 dark:bg-teal-950/40 dark:border-teal-500'
                  : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 hover:bg-slate-100/70 dark:hover:bg-slate-800/50'
              }`}
            >
              <div
                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                  selectedPresetId === 'custom'
                    ? 'border-[#0f6e6b] bg-[#0f6e6b] text-white'
                    : 'border-slate-300 dark:border-slate-600'
                }`}
              >
                {selectedPresetId === 'custom' && <Check className="h-3 w-3" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">Custom location path</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Specify your own folder name (e.g. Internal Storage/Family/2026)
                </p>
              </div>
            </button>
          </div>

          {selectedPresetId === 'custom' && (
            <input
              type="text"
              value={customPath}
              onChange={(e) => setCustomPath(e.target.value.slice(0, 200))}
              placeholder="e.g. Internal Storage/DCIM/Restored"
              className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0f6e6b]/30 focus:border-[#0f6e6b]"
            />
          )}

          {/* Move vs Keep toggle */}
          <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
            <label className="flex items-start gap-3 cursor-pointer min-h-[40px]">
              <input
                type="radio"
                name="restoreMode"
                checked={removeAfterRestore}
                onChange={() => setRemoveAfterRestore(true)}
                className="mt-1 h-4 w-4 accent-[#0f6e6b]"
              />
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Move out of vault (default)
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Restores to your chosen location and removes the item from PocketSafe once saved.
                </p>
              </div>
            </label>
            <label className="flex items-start gap-3 cursor-pointer min-h-[40px]">
              <input
                type="radio"
                name="restoreMode"
                checked={!removeAfterRestore}
                onChange={() => setRemoveAfterRestore(false)}
                className="mt-1 h-4 w-4 accent-[#0f6e6b]"
              />
              <div>
                <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                  Keep backup copy in vault
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Restores to your chosen location while keeping a copy inside PocketSafe.
                </p>
              </div>
            </label>
          </div>

          {progressText && (
            <p className="text-xs font-medium text-[#0f6e6b] dark:text-teal-300" role="status">
              {progressText}
            </p>
          )}
        </div>

        {/* Sticky action footer */}
        <div className="px-5 py-4 pb-safe border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-[#121721] flex flex-col gap-2.5">
          {(canPickDir || canPickFile) && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRestoreToPickedFolder()}
              className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0f6e6b] hover:bg-[#0b5a58] disabled:opacity-60 text-white text-sm font-medium px-4 transition-colors"
            >
              <FolderOpen className="h-4 w-4 shrink-0" />
              <span>
                {busy
                  ? 'Restoring…'
                  : canPickDir
                    ? 'Choose exact folder on device'
                    : 'Choose save location on device'}
              </span>
            </button>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5">
            {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRestoreViaShareSheet()}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60 text-slate-900 dark:text-slate-100 text-sm font-medium px-4 transition-colors"
              >
                <Share2 className="h-4 w-4 shrink-0" />
                <span>Save via Share Sheet</span>
              </button>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleRestoreViaDownload()}
              className={`flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl text-sm font-medium px-4 transition-colors disabled:opacity-60 ${
                canPickDir || canPickFile
                  ? 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  : 'bg-[#0f6e6b] hover:bg-[#0b5a58] text-white'
              }`}
            >
              <FolderOutput className="h-4 w-4 shrink-0" />
              <span>Save to Downloads</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
