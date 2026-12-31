import React, { useMemo, useState } from 'react';
import { Check, FolderInput, Loader2, Search, ShieldAlert, X } from 'lucide-react';
import {
  MAX_FILE_SIZE_BYTES,
  classifyFile,
  formatBytes,
} from '../lib/fileUtils';
import { uploadFileToVault } from '../lib/vaultService';
import { CATEGORY_META, CategoryIcon } from './CategoryIcons';

interface ScannedFile {
  name: string;
  handle: FileSystemFileHandle;
  file: File;
  selected: boolean;
  oversized: boolean;
}

interface MoveFromFolderModalProps {
  userId: string;
  folderId: string;
  onClose: () => void;
  onComplete: (movedCount: number, failedCount: number) => void;
  onError: (message: string) => void;
}

export const MoveFromFolderModal: React.FC<MoveFromFolderModalProps> = ({
  userId,
  folderId,
  onClose,
  onComplete,
  onError,
}) => {
  const [dirHandle, setDirHandle] = useState<FileSystemDirectoryHandle | null>(null);
  const [files, setFiles] = useState<ScannedFile[]>([]);
  const [filterText, setFilterText] = useState('');
  const [scanning, setScanning] = useState(false);
  const [moving, setMoving] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [progress, setProgress] = useState(0);

  const handlePickFolder = async () => {
    try {
      setScanning(true);
      const picker = (
        window as unknown as {
          showDirectoryPicker: (opts?: { mode?: 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
        }
      ).showDirectoryPicker;
      const handle = await picker({ mode: 'readwrite' });

      const found: ScannedFile[] = [];
      const iterable = handle as unknown as {
        values: () => AsyncIterable<FileSystemHandle>;
      };

      for await (const entry of iterable.values()) {
        if (entry.kind !== 'file') continue;
        const fileHandle = entry as FileSystemFileHandle;
        const file = await fileHandle.getFile();
        found.push({
          name: file.name,
          handle: fileHandle,
          file,
          selected: false,
          oversized: file.size > MAX_FILE_SIZE_BYTES,
        });
      }

      found.sort((a, b) => a.name.localeCompare(b.name));
      setDirHandle(handle);
      setFiles(found);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      onError(
        err instanceof Error
          ? err.message
          : 'Could not open folder with move permission.',
      );
    } finally {
      setScanning(false);
    }
  };

  const toggleFile = (name: string) => {
    setFiles((prev) =>
      prev.map((f) =>
        f.name === name && !f.oversized ? { ...f, selected: !f.selected } : f,
      ),
    );
  };

  const selectedFiles = files.filter((f) => f.selected && !f.oversized);
  const visibleFiles = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return files;
    return files.filter((f) => f.name.toLowerCase().includes(q));
  }, [files, filterText]);

  const handleMoveSelected = async () => {
    if (!dirHandle || selectedFiles.length === 0 || moving) return;
    setMoving(true);
    let movedCount = 0;
    let failedCount = 0;

    try {
      for (let i = 0; i < selectedFiles.length; i++) {
        const entry = selectedFiles[i];
        setStatusText(
          `Moving ${i + 1} of ${selectedFiles.length}: ${entry.name}…`,
        );
        setProgress(0);

        try {
          // 1. Upload to PocketSafe cloud vault first
          await uploadFileToVault(userId, entry.file, folderId, (pct) => {
            setProgress(pct);
          });

          // 2. Only AFTER verified cloud upload, remove original from device folder
          await (
            dirHandle as unknown as {
              removeEntry: (name: string) => Promise<void>;
            }
          ).removeEntry(entry.name);

          movedCount += 1;
        } catch {
          failedCount += 1;
        }
      }
      onComplete(movedCount, failedCount);
      onClose();
    } finally {
      setMoving(false);
      setStatusText('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm sm:p-4"
      onClick={() => !moving && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="move-folder-title"
        className="w-full sm:max-w-lg max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#121721] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h2
              id="move-folder-title"
              className="font-display text-lg font-semibold text-slate-900 dark:text-white"
            >
              Move specific file(s) into vault
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Select the folder containing your file, then tick only the file(s) you want moved and removed from your PC.
            </p>
          </div>
          <button
            type="button"
            disabled={moving}
            onClick={onClose}
            aria-label="Close move dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {!dirHandle ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/40 p-6 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-[#0f6e6b] dark:text-teal-300">
                <FolderInput className="h-6 w-6" />
              </div>
              <div className="space-y-2 text-left max-w-sm mx-auto text-xs text-slate-600 dark:text-slate-300">
                <p>
                  <strong className="text-slate-900 dark:text-white">Step 1:</strong> Windows/Mac asks you to select the <strong>folder</strong> (e.g. Downloads or Desktop). Browsers require folder permission to delete a file — <strong>nothing is moved in Step 1.</strong>
                </p>
                <p>
                  <strong className="text-slate-900 dark:text-white">Step 2:</strong> Next screen lists all files inside that folder so you can tick <strong>only the 1 file</strong> you want moved into PocketSafe.
                </p>
              </div>
              <button
                type="button"
                disabled={scanning}
                onClick={() => void handlePickFolder()}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0f6e6b] hover:bg-[#0b5a58] disabled:opacity-60 px-5 text-sm font-medium text-white transition-colors"
              >
                {scanning ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Reading folder…</span>
                  </>
                ) : (
                  <>
                    <FolderInput className="h-4 w-4" />
                    <span>Step 1: Select Folder</span>
                  </>
                )}
              </button>
            </div>
          ) : files.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              No files found in <strong>{dirHandle.name}</strong>.
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Step 2 — Pick file(s) in <span className="font-mono">{dirHandle.name}</span>
                </span>
                <button
                  type="button"
                  disabled={moving}
                  onClick={() => void handlePickFolder()}
                  className="text-[#0f6e6b] dark:text-teal-300 font-medium hover:underline"
                >
                  Change folder
                </button>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="search"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder="Find a specific file name…"
                  className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0f6e6b]"
                />
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 max-h-60 overflow-y-auto">
                {visibleFiles.map((item) => {
                  const cat = classifyFile(item.file.type, item.name);
                  const meta = CATEGORY_META[cat];
                  return (
                    <button
                      key={item.name}
                      type="button"
                      disabled={item.oversized || moving}
                      onClick={() => toggleFile(item.name)}
                      className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 disabled:opacity-50"
                    >
                      <div
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                          item.selected
                            ? 'bg-[#0f6e6b] border-[#0f6e6b] text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {item.selected && <Check className="h-3 w-3" />}
                      </div>
                      <div
                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${meta.iconBg} ${meta.tint}`}
                      >
                        <CategoryIcon category={cat} className="h-4 w-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                          {item.name}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatBytes(item.file.size)}
                          {item.oversized ? ' · Exceeds 15 MB limit' : ''}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-start gap-2.5 rounded-xl bg-teal-50 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-900/60 p-3 text-xs text-teal-900 dark:text-teal-100">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-[#0f6e6b] dark:text-teal-300" />
                <span>
                  Only the <strong>{selectedFiles.length} checked file{selectedFiles.length === 1 ? '' : 's'}</strong> will be removed from <strong>{dirHandle.name}</strong> after cloud upload succeeds. Unchecked files stay untouched.
                </span>
              </div>
            </>
          )}

          {moving && (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[#0f6e6b] dark:text-teal-300">
                {statusText}
              </p>
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-[#0f6e6b] transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-4 pb-safe border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={moving}
            onClick={onClose}
            className="min-h-[42px] rounded-xl px-4 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          {dirHandle && (
            <button
              type="button"
              disabled={moving || selectedFiles.length === 0}
              onClick={() => void handleMoveSelected()}
              className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#0f6e6b] hover:bg-[#0b5a58] disabled:opacity-50 px-5 text-sm font-medium text-white transition-colors"
            >
              <FolderInput className="h-4 w-4" />
              <span>
                {moving
                  ? 'Moving…'
                  : `Move ${selectedFiles.length} file${selectedFiles.length === 1 ? '' : 's'}`}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
