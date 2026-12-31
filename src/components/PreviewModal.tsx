import React, { useEffect, useState } from 'react';
import {
  Check,
  Download,
  FolderOutput,
  Loader2,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { formatBytes, formatDateShort, triggerBrowserDownload } from '../lib/fileUtils';
import {
  fetchItemBlob,
  moveItemToFolder,
  toggleItemStar,
  updateItemDetails,
} from '../lib/vaultService';
import type { VaultFolder, VaultItem } from '../lib/types';
import { CATEGORY_META, CategoryIcon } from './CategoryIcons';

interface PreviewModalProps {
  userId: string;
  item: VaultItem;
  folders: VaultFolder[];
  onClose: () => void;
  onRequestRestore: (item: VaultItem) => void;
  onDelete: (item: VaultItem) => Promise<void>;
  onToast: (title: string, description?: string, tone?: 'success' | 'info' | 'error') => void;
}

export const PreviewModal: React.FC<PreviewModalProps> = ({
  userId,
  item,
  folders,
  onClose,
  onRequestRestore,
  onDelete,
  onToast,
}) => {
  const [blob, setBlob] = useState<Blob | null>(null);
  const [objectUrl, setObjectUrl] = useState<string>('');
  const [textContent, setTextContent] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string>('');

  const [name, setName] = useState(item.name);
  const [note, setNote] = useState(item.note);
  const [folderId, setFolderId] = useState(item.folderId);
  const [starred, setStarred] = useState(item.starred);
  const [savingMeta, setSavingMeta] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const isTextPreview =
    item.mimeType.startsWith('text/') ||
    ['txt', 'md', 'json', 'csv', 'log', 'xml'].includes(item.extension);
  const isPdf = item.mimeType === 'application/pdf' || item.extension === 'pdf';

  useEffect(() => {
    setName(item.name);
    setNote(item.note);
    setFolderId(item.folderId);
    setStarred(item.starred);
    setConfirmDelete(false);
  }, [item]);

  useEffect(() => {
    let active = true;
    let localUrl = '';

    setLoading(true);
    setLoadError('');
    setBlob(null);
    setTextContent('');
    setObjectUrl('');

    fetchItemBlob(userId, item)
      .then(async (fetched) => {
        if (!active) return;
        setBlob(fetched);
        localUrl = URL.createObjectURL(fetched);
        setObjectUrl(localUrl);
        if (isTextPreview && fetched.size <= 350000) {
          const text = await fetched.text();
          if (active) setTextContent(text);
        }
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Unable to load file preview.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [userId, item.id, isTextPreview]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleDownloadCopy = async () => {
    try {
      const targetBlob = blob || (await fetchItemBlob(userId, item));
      triggerBrowserDownload(targetBlob, item.name);
      onToast(
        `Downloaded ${item.name}`,
        'Kept safely inside your PocketSafe vault.',
        'success',
      );
    } catch (err) {
      onToast(
        'Download failed',
        err instanceof Error ? err.message : 'Could not fetch file.',
        'error',
      );
    }
  };

  const handleSaveDetails = async () => {
    if (savingMeta) return;
    setSavingMeta(true);
    try {
      await updateItemDetails(userId, item.id, name, note);
      if (folderId !== item.folderId) {
        await moveItemToFolder(userId, item.id, folderId);
      }
      onToast('Saved file details', undefined, 'success');
    } catch (err) {
      onToast(
        'Save failed',
        err instanceof Error ? err.message : 'Unable to update item.',
        'error',
      );
    } finally {
      setSavingMeta(false);
    }
  };

  const handleStarToggle = async () => {
    const next = !starred;
    setStarred(next);
    try {
      await toggleItemStar(userId, item.id, next);
    } catch {
      setStarred(!next);
      onToast('Could not update star', undefined, 'error');
    }
  };

  const handleDeleteConfirmed = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await onDelete(item);
      onClose();
    } finally {
      setDeleting(false);
    }
  };

  const meta = CATEGORY_META[item.category];
  const hasDetailChanges =
    name.trim() !== item.name || note.trim() !== item.note || folderId !== item.folderId;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full h-full sm:h-[90vh] sm:max-w-5xl sm:rounded-2xl bg-white dark:bg-[#121721] border-0 sm:border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col lg:flex-row"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Left media stage */}
        <div className="relative flex-1 min-h-[42vh] lg:min-h-0 bg-slate-950 flex flex-col">
          {/* Top bar over stage */}
          <div className="flex items-center justify-between gap-3 px-4 h-14 bg-gradient-to-b from-black/70 to-transparent text-white shrink-0 z-10">
            <div className="min-w-0">
              <p className="text-sm font-medium truncate">{item.name}</p>
              <p className="text-[11px] text-white/70 tabular-nums">
                {meta.label} · {formatBytes(item.sizeBytes)}
              </p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => void handleStarToggle()}
                aria-label={starred ? 'Remove star' : 'Star file'}
                className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-white/15 transition-colors"
              >
                <Star className={`h-5 w-5 ${starred ? 'fill-amber-400 text-amber-400' : 'text-white'}`} />
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close preview"
                className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-white/15 transition-colors"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Media content */}
          <div className="flex-1 flex items-center justify-center p-4 overflow-auto">
            {loading && (
              <div className="flex flex-col items-center gap-3 text-white/80">
                <Loader2 className="h-7 w-7 animate-spin" />
                <p className="text-xs">Loading from your private vault…</p>
              </div>
            )}

            {!loading && loadError && (
              <div className="max-w-sm text-center text-white/90">
                <p className="text-sm font-medium">Preview unavailable</p>
                <p className="mt-1 text-xs text-white/60">{loadError}</p>
              </div>
            )}

            {!loading && !loadError && objectUrl && item.category === 'photos' && (
              <img
                src={objectUrl}
                alt={item.name}
                className="max-h-full max-w-full object-contain rounded-lg"
              />
            )}

            {!loading && !loadError && objectUrl && item.category === 'videos' && (
              <video
                src={objectUrl}
                controls
                playsInline
                className="max-h-full max-w-full rounded-lg bg-black"
              />
            )}

            {!loading && !loadError && objectUrl && item.category === 'audio' && (
              <div className="w-full max-w-md rounded-2xl bg-slate-900 border border-slate-800 p-6 text-center text-white">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-300">
                  <CategoryIcon category="audio" className="h-8 w-8" />
                </div>
                <p className="text-sm font-medium truncate mb-4">{item.name}</p>
                <audio src={objectUrl} controls className="w-full" />
              </div>
            )}

            {!loading && !loadError && objectUrl && isPdf && (
              <object
                data={objectUrl}
                type="application/pdf"
                className="w-full h-full min-h-[380px] rounded-lg bg-white"
              >
                <div className="p-8 text-center text-white">
                  <p className="text-sm mb-3">PDF inline preview is unavailable in this browser.</p>
                  <button
                    type="button"
                    onClick={() => void handleDownloadCopy()}
                    className="rounded-xl bg-[#0f6e6b] px-4 py-2 text-sm font-medium text-white"
                  >
                    Download Copy
                  </button>
                </div>
              </object>
            )}

            {!loading && !loadError && isTextPreview && !isPdf && textContent && (
              <pre className="w-full h-full max-h-full overflow-auto rounded-xl bg-slate-900 border border-slate-800 p-4 text-xs font-mono text-slate-200 whitespace-pre-wrap break-words">
                {textContent}
              </pre>
            )}

            {!loading &&
              !loadError &&
              item.category !== 'photos' &&
              item.category !== 'videos' &&
              item.category !== 'audio' &&
              !isPdf &&
              !textContent && (
                <div className="rounded-2xl bg-slate-900 border border-slate-800 p-8 text-center text-white max-w-sm">
                  <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-800 text-slate-300">
                    <CategoryIcon category={item.category} className="h-8 w-8" />
                  </div>
                  <p className="text-sm font-medium break-words">{item.name}</p>
                  <p className="mt-1 text-xs text-slate-400 font-mono uppercase">
                    {item.extension || item.category} · {formatBytes(item.sizeBytes)}
                  </p>
                  <p className="mt-3 text-xs text-slate-400">
                    Download a copy or restore to your device to open this file type.
                  </p>
                </div>
              )}
          </div>
        </div>

        {/* Right Inspector & Actions column */}
        <aside className="w-full lg:w-[340px] shrink-0 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 flex flex-col max-h-[48vh] lg:max-h-full overflow-hidden">
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {/* Primary actions: Download Copy (Safe) + Restore (Destination Picker) */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => void handleDownloadCopy()}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0f6e6b] hover:bg-[#0b5a58] text-white text-sm font-medium px-4 transition-colors"
              >
                <Download className="h-4 w-4 shrink-0" />
                <span>Download copy</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequestRestore(item);
                }}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm font-medium px-4 transition-colors"
              >
                <FolderOutput className="h-4 w-4 shrink-0" />
                <span>Restore (move to device)…</span>
              </button>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                Download copy keeps this file in the vault. Restore moves it to your chosen device location.
              </p>
            </div>

            {/* Editable metadata */}
            <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  File name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value.slice(0, 200))}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0f6e6b]/30 focus:border-[#0f6e6b]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Folder
                </label>
                <select
                  value={folderId}
                  onChange={(e) => setFolderId(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0f6e6b]/30 focus:border-[#0f6e6b]"
                >
                  <option value="">No folder (category only)</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Private note
                </label>
                <textarea
                  value={note}
                  onChange={(e) => setNote(e.target.value.slice(0, 500))}
                  rows={2}
                  placeholder="Optional reminder about this file"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0f6e6b]/30 focus:border-[#0f6e6b] resize-none"
                />
              </div>

              {hasDetailChanges && (
                <button
                  type="button"
                  disabled={savingMeta}
                  onClick={() => void handleSaveDetails()}
                  className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium hover:opacity-90 disabled:opacity-60 transition-opacity"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>{savingMeta ? 'Saving…' : 'Save changes'}</span>
                </button>
              )}
            </div>

            {/* File details */}
            <dl className="space-y-2 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Category</dt>
                <dd className="text-slate-900 dark:text-slate-100 font-medium">{meta.plural}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Size</dt>
                <dd className="text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                  {formatBytes(item.sizeBytes)}
                </dd>
              </div>
              {item.width > 0 && item.height > 0 && (
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Dimensions</dt>
                  <dd className="text-slate-900 dark:text-slate-100 font-mono tabular-nums">
                    {item.width} × {item.height}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">Uploaded</dt>
                <dd className="text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatDateShort(item.createdAt)}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-slate-500 dark:text-slate-400">From device</dt>
                <dd className="text-slate-900 dark:text-slate-100 truncate">{item.sourceDevice}</dd>
              </div>
              {item.lastRestoredTo && (
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400 shrink-0">Last restored</dt>
                  <dd className="text-slate-900 dark:text-slate-100 font-mono truncate">
                    {item.lastRestoredTo}
                  </dd>
                </div>
              )}
            </dl>
          </div>

          {/* Delete footer */}
          <div className="px-5 py-3 pb-safe border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40">
            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete permanently from vault</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmDelete(false)}
                  className="flex-1 min-h-[40px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleDeleteConfirmed()}
                  className="flex-1 min-h-[40px] rounded-xl bg-rose-600 hover:bg-rose-700 text-xs font-medium text-white disabled:opacity-60"
                >
                  {deleting ? 'Deleting…' : 'Confirm delete'}
                </button>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
