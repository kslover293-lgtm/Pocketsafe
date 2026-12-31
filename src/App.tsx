import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  query,
  where,
} from 'firebase/firestore';
import {
  Check,
  CheckSquare,
  Download,
  Folder,
  FolderInput,
  FolderOutput,
  FolderPlus,
  Grid,
  List,
  Lock,
  Moon,
  Plus,
  Search,
  Settings,
  Star,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { CATEGORY_META, CategoryIcon, NAV_SECTIONS } from './components/CategoryIcons';
import { MoveFromFolderModal } from './components/MoveFromFolderModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { PinLockScreen } from './components/PinLockScreen';
import { PreviewModal } from './components/PreviewModal';
import { RestoreModal } from './components/RestoreModal';
import { SettingsPanel } from './components/SettingsPanel';
import { useTheme } from './hooks/useTheme';
import {
  MAX_FILE_SIZE_BYTES,
  formatBytes,
  formatDateShort,
  supportsDirectoryPicker,
  triggerBrowserDownload,
} from './lib/fileUtils';
import { OperationType, auth, db, handleFirestoreError } from './lib/firebase';
import type {
  NavSection,
  SortMode,
  ToastMessage,
  UploadTask,
  UserProfile,
  VaultCategory,
  VaultFolder,
  VaultItem,
  VaultSecurity,
  ViewMode,
} from './lib/types';
import {
  clearVaultBlobCache,
  createVaultFolder,
  deleteVaultFolder,
  deleteVaultItem,
  ensureUserProfile,
  fetchItemBlob,
  fetchVaultSecurity,
  moveItemToFolder,
  toggleItemStar,
  uploadFileToVault,
} from './lib/vaultService';

type MobileTab = 'vault' | 'categories' | 'folders' | 'settings';

export default function App() {
  const { dark, toggleTheme } = useTheme();

  // Auth & Vault Lock state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [security, setSecurity] = useState<VaultSecurity | null>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [loadingVault, setLoadingVault] = useState(true);

  // Data state
  const [items, setItems] = useState<VaultItem[]>([]);
  const [folders, setFolders] = useState<VaultFolder[]>([]);

  // Navigation & View state
  const [activeSection, setActiveSection] = useState<NavSection>('all');
  const [activeFolderId, setActiveFolderId] = useState<string>('');
  const [showSettings, setShowSettings] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileTab>('vault');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');

  // Selection & Modals
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [previewItem, setPreviewItem] = useState<VaultItem | null>(null);
  const [restoreItems, setRestoreItems] = useState<VaultItem[] | null>(null);
  const [showNewFolderModal, setShowNewFolderModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [moveMenuOpen, setMoveMenuOpen] = useState(false);
  const [confirmBatchDelete, setConfirmBatchDelete] = useState(false);

  // Upload state
  const [uploadTasks, setUploadTasks] = useState<UploadTask[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [showMoveFromFolder, setShowMoveFromFolder] = useState(false);
  const [lastUploadedNames, setLastUploadedNames] = useState<string[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const canMoveFromFolder = supportsDirectoryPicker();

  // Toasts
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (title: string, description?: string, tone: 'success' | 'info' | 'error' = 'info') => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, title, description, tone }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    [],
  );

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setProfile(null);
        setSecurity(null);
        setItems([]);
        setFolders([]);
        setSelectedIds(new Set());
        setUnlocked(false);
        setLoadingVault(false);
        clearVaultBlobCache();
        return;
      }

      setLoadingVault(true);
      try {
        const [prof, sec] = await Promise.all([
          ensureUserProfile(nextUser),
          fetchVaultSecurity(nextUser.uid),
        ]);
        setProfile(prof);
        setSecurity(sec);
        setUnlocked(!(sec?.pinEnabled));
      } catch (err) {
        pushToast(
          'Vault initialization failed',
          err instanceof Error ? err.message : 'Please reload and try again.',
          'error',
        );
        setUnlocked(true);
      } finally {
        setLoadingVault(false);
      }
    });
    return unsub;
  }, [pushToast]);

  // Firestore real-time subscriptions (gated on authReady && uid)
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;

    const itemsPath = `users/${uid}/vaultItems`;
    const itemsQuery = query(
      collection(db, 'users', uid, 'vaultItems'),
      where('ownerId', '==', uid),
      limit(250),
    );
    const unsubItems = onSnapshot(
      itemsQuery,
      (snapshot) => {
        const next = snapshot.docs
          .map((d) => d.data() as VaultItem)
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setItems(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, itemsPath);
      },
    );

    const foldersPath = `users/${uid}/folders`;
    const foldersQuery = query(
      collection(db, 'users', uid, 'folders'),
      where('ownerId', '==', uid),
      limit(50),
    );
    const unsubFolders = onSnapshot(
      foldersQuery,
      (snapshot) => {
        const next = snapshot.docs
          .map((d) => d.data() as VaultFolder)
          .sort((a, b) => a.name.localeCompare(b.name));
        setFolders(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, foldersPath);
      },
    );

    return () => {
      unsubItems();
      unsubFolders();
    };
  }, [authReady, uid]);

  // Keep previewItem synchronized with live snapshot updates
  useEffect(() => {
    if (!previewItem) return;
    const latest = items.find((i) => i.id === previewItem.id);
    if (latest) setPreviewItem(latest);
  }, [items, previewItem]);

  // Aggregate counts & storage totals
  const stats = useMemo(() => {
    const counts: Record<NavSection, number> = {
      all: items.length,
      photos: 0,
      videos: 0,
      documents: 0,
      audio: 0,
      other: 0,
      starred: 0,
    };
    const sizes: Record<VaultCategory, number> = {
      photos: 0,
      videos: 0,
      documents: 0,
      audio: 0,
      other: 0,
    };
    let totalBytes = 0;

    for (const item of items) {
      totalBytes += item.sizeBytes;
      counts[item.category] += 1;
      sizes[item.category] += item.sizeBytes;
      if (item.starred) counts.starred += 1;
    }

    return { counts, sizes, totalBytes };
  }, [items]);

  const folderCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of items) {
      if (item.folderId) {
        map[item.folderId] = (map[item.folderId] || 0) + 1;
      }
    }
    return map;
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = items.filter((item) => {
      if (activeFolderId) {
        if (item.folderId !== activeFolderId) return false;
      } else if (activeSection === 'starred') {
        if (!item.starred) return false;
      } else if (activeSection !== 'all') {
        if (item.category !== activeSection) return false;
      }

      if (q) {
        const hay = `${item.name} ${item.note} ${item.extension} ${item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      if (sortMode === 'name') return a.name.localeCompare(b.name);
      if (sortMode === 'size') return b.sizeBytes - a.sizeBytes;
      const ta = a.createdAt?.toMillis?.() ?? 0;
      const tb = b.createdAt?.toMillis?.() ?? 0;
      return sortMode === 'oldest' ? ta - tb : tb - ta;
    });

    return list;
  }, [items, activeFolderId, activeSection, searchQuery, sortMode]);

  const activeFolder = folders.find((f) => f.id === activeFolderId) || null;
  const pageTitle = showSettings
    ? 'Settings'
    : activeFolder
      ? activeFolder.name
      : NAV_SECTIONS.find((s) => s.id === activeSection)?.label || 'All Files';

  // Upload handler
  const handleFilesSelected = useCallback(
    async (fileList: FileList | File[]) => {
      if (!uid) return;
      const files = Array.from(fileList);
      if (files.length === 0) return;

      const targetFolder = activeFolderId || '';
      let uploadedCount = 0;

      for (const file of files) {
        const taskId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        if (file.size > MAX_FILE_SIZE_BYTES) {
          pushToast(
            `Skipped ${file.name}`,
            'Files must be 15 MB or smaller for cloud vault sync.',
            'error',
          );
          continue;
        }

        setUploadTasks((prev) => [
          ...prev,
          { id: taskId, name: file.name, sizeBytes: file.size, progress: 2, status: 'uploading' },
        ]);

        try {
          await uploadFileToVault(uid, file, targetFolder, (percent) => {
            setUploadTasks((prev) =>
              prev.map((t) => (t.id === taskId ? { ...t, progress: percent } : t)),
            );
          });
          setUploadTasks((prev) =>
            prev.map((t) => (t.id === taskId ? { ...t, progress: 100, status: 'done' } : t)),
          );
          uploadedCount += 1;
        } catch (err) {
          setUploadTasks((prev) =>
            prev.map((t) =>
              t.id === taskId
                ? {
                    ...t,
                    status: 'error',
                    error: err instanceof Error ? err.message : 'Upload failed',
                  }
                : t,
            ),
          );
          pushToast(
            `Upload failed: ${file.name}`,
            err instanceof Error ? err.message : 'Please check connection and retry.',
            'error',
          );
        }
      }

      if (uploadedCount > 0) {
        const uploadedNames = files
          .filter((f) => f.size <= MAX_FILE_SIZE_BYTES)
          .slice(0, uploadedCount)
          .map((f) => f.name);
        pushToast(
          uploadedCount === 1 ? 'Added to PocketSafe vault' : `Added ${uploadedCount} files to vault`,
          'Delete original from phone/PC if you want it hidden locally.',
          'success',
        );
        setLastUploadedNames(uploadedNames);
      }

      setTimeout(() => {
        setUploadTasks((prev) => prev.filter((t) => t.status === 'uploading'));
      }, 2600);
    },
    [uid, activeFolderId, pushToast],
  );

  // Drag & drop handlers for PC
  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current += 1;
    if (e.dataTransfer.types.includes('Files')) setIsDragging(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current -= 1;
    if (dragDepthRef.current <= 0) {
      dragDepthRef.current = 0;
      setIsDragging(false);
    }
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      void handleFilesSelected(e.dataTransfer.files);
    }
  };

  // Safe Download Copy (NEVER moves or removes from vault)
  const handleDownloadCopy = async (targets: VaultItem[]) => {
    if (!uid || targets.length === 0) return;
    try {
      for (let i = 0; i < targets.length; i++) {
        const item = targets[i];
        const blob = await fetchItemBlob(uid, item);
        triggerBrowserDownload(blob, item.name);
        if (targets.length > 1) {
          await new Promise((r) => setTimeout(r, 250));
        }
      }
      pushToast(
        targets.length === 1
          ? `Downloaded ${targets[0].name}`
          : `Downloaded ${targets.length} files`,
        'Copy saved to your device — items remain safely in your vault.',
        'success',
      );
    } catch (err) {
      pushToast(
        'Download failed',
        err instanceof Error ? err.message : 'Unable to download file.',
        'error',
      );
    }
  };

  const handleToggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedItems = useMemo(
    () => items.filter((item) => selectedIds.has(item.id)),
    [items, selectedIds],
  );

  const handleBatchMove = async (targetFolderId: string) => {
    if (!uid) return;
    setMoveMenuOpen(false);
    try {
      for (const item of selectedItems) {
        await moveItemToFolder(uid, item.id, targetFolderId);
      }
      const folderLabel = targetFolderId
        ? folders.find((f) => f.id === targetFolderId)?.name || 'folder'
        : 'no folder';
      pushToast(`Moved ${selectedItems.length} item(s) to ${folderLabel}`, undefined, 'success');
      setSelectedIds(new Set());
    } catch (err) {
      pushToast('Move failed', err instanceof Error ? err.message : undefined, 'error');
    }
  };

  const handleBatchDelete = async () => {
    if (!uid) return;
    setConfirmBatchDelete(false);
    try {
      for (const item of selectedItems) {
        await deleteVaultItem(uid, item);
      }
      pushToast(`Deleted ${selectedItems.length} item(s)`, undefined, 'info');
      setSelectedIds(new Set());
    } catch (err) {
      pushToast('Delete failed', err instanceof Error ? err.message : undefined, 'error');
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !newFolderName.trim()) return;
    try {
      const created = await createVaultFolder(uid, newFolderName);
      setNewFolderName('');
      setShowNewFolderModal(false);
      setActiveFolderId(created.id);
      setShowSettings(false);
      setMobileTab('vault');
      pushToast(`Created folder "${created.name}"`, undefined, 'success');
    } catch (err) {
      pushToast('Could not create folder', err instanceof Error ? err.message : undefined, 'error');
    }
  };

  const handleDeleteFolder = async (folder: VaultFolder) => {
    if (!uid) return;
    const inside = items.filter((i) => i.folderId === folder.id);
    try {
      await deleteVaultFolder(uid, folder.id, inside);
      if (activeFolderId === folder.id) setActiveFolderId('');
      pushToast(`Removed folder "${folder.name}"`, 'Files inside were kept in All Files.', 'info');
    } catch (err) {
      pushToast('Could not remove folder', err instanceof Error ? err.message : undefined, 'error');
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      pushToast('Signed out', undefined, 'info');
    } catch {
      pushToast('Could not sign out', undefined, 'error');
    }
  };

  const navigateToSection = (section: NavSection) => {
    setActiveSection(section);
    setActiveFolderId('');
    setShowSettings(false);
    setSelectedIds(new Set());
    setMobileTab('vault');
  };

  const navigateToFolder = (folderId: string) => {
    setActiveFolderId(folderId);
    setActiveSection('all');
    setShowSettings(false);
    setSelectedIds(new Set());
    setMobileTab('vault');
  };

  // Loading gate
  if (!authReady || (user && loadingVault)) {
    return (
      <div className="min-h-[100dvh] pt-safe pb-safe flex items-center justify-center bg-[#f4f6f8] dark:bg-[#0b0e14] text-slate-600 dark:text-slate-400">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0f6e6b] text-white">
            <Lock className="h-5 w-5" />
          </div>
          <p className="text-sm font-medium">Opening PocketSafe…</p>
        </div>
      </div>
    );
  }

  // Unauthenticated gate
  if (!user) {
    return (
      <>
        <AuthScreen dark={dark} onToggleTheme={toggleTheme} />
        <OfflineIndicator />
      </>
    );
  }

  // Optional 4-digit PIN lock gate
  if (security?.pinEnabled && !unlocked) {
    return (
      <>
        <PinLockScreen
          security={security}
          userEmail={user.email || ''}
          onUnlock={() => setUnlocked(true)}
          onSignOut={() => void handleSignOut()}
        />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div
      className="min-h-[100dvh] bg-[#f4f6f8] dark:bg-[#0b0e14] text-slate-900 dark:text-slate-100 flex"
      onDragEnter={handleDragEnter}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Hidden universal file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="*/*"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) {
            void handleFilesSelected(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* Desktop Drag & Drop Overlay */}
      {isDragging && (
        <div className="fixed inset-0 z-50 bg-[#0f6e6b]/15 backdrop-blur-sm border-2 border-dashed border-[#0f6e6b] flex items-center justify-center pointer-events-none">
          <div className="rounded-2xl bg-white dark:bg-[#121721] px-8 py-6 text-center shadow-xl border border-slate-200 dark:border-slate-800">
            <Upload className="h-8 w-8 mx-auto text-[#0f6e6b] dark:text-teal-400 mb-2" />
            <p className="font-display text-base font-semibold">Drop files to store in vault</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Photos, videos, audio, PDFs, or any file up to 15 MB
            </p>
          </div>
        </div>
      )}

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121721] sticky top-0 h-screen">
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-100 dark:border-slate-800/80">
          <button
            type="button"
            onClick={() => navigateToSection('all')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap"
          >
            PocketSafe
          </button>
          {security?.pinEnabled && (
            <button
              type="button"
              onClick={() => setUnlocked(false)}
              title="Lock Vault"
              aria-label="Lock Vault"
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Lock className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="p-4 space-y-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0f6e6b] hover:bg-[#0b5a58] text-white text-sm font-medium px-4 transition-colors whitespace-nowrap"
          >
            <Upload className="h-4 w-4" />
            <span>Upload Files</span>
          </button>
          {canMoveFromFolder && (
            <button
              type="button"
              onClick={() => setShowMoveFromFolder(true)}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-xs font-medium px-3 transition-colors whitespace-nowrap"
            >
              <FolderInput className="h-4 w-4 text-[#0f6e6b] dark:text-teal-300" />
              <span>Move File(s)</span>
            </button>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto px-3 pb-4 space-y-6">
          {/* Categories */}
          <div className="space-y-0.5">
            <p className="px-3 mb-1.5 text-xs font-medium text-slate-400 dark:text-slate-500">
              Categories
            </p>
            {NAV_SECTIONS.map((sec) => {
              const active = !showSettings && !activeFolderId && activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => navigateToSection(sec.id)}
                  className={`w-full min-h-[40px] flex items-center justify-between gap-2 rounded-xl px-3 text-sm transition-colors ${
                    active
                      ? 'bg-teal-50 dark:bg-teal-950/50 text-[#0f6e6b] dark:text-teal-300 font-medium'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <CategoryIcon category={sec.id} className="h-4 w-4 shrink-0" />
                    <span className="truncate">{sec.label}</span>
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500">
                    {stats.counts[sec.id]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Custom folders */}
          <div className="space-y-0.5">
            <div className="px-3 mb-1.5 flex items-center justify-between">
              <p className="text-xs font-medium text-slate-400 dark:text-slate-500">Folders</p>
              <button
                type="button"
                onClick={() => setShowNewFolderModal(true)}
                aria-label="Create folder"
                className="flex h-6 w-6 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>
            {folders.length === 0 ? (
              <p className="px-3 py-1 text-xs text-slate-400 dark:text-slate-500">
                No custom folders yet
              </p>
            ) : (
              folders.map((folder) => {
                const active = !showSettings && activeFolderId === folder.id;
                return (
                  <button
                    key={folder.id}
                    type="button"
                    onClick={() => navigateToFolder(folder.id)}
                    className={`w-full min-h-[38px] flex items-center justify-between gap-2 rounded-xl px-3 text-sm transition-colors ${
                      active
                        ? 'bg-teal-50 dark:bg-teal-950/50 text-[#0f6e6b] dark:text-teal-300 font-medium'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Folder className="h-4 w-4 shrink-0" />
                      <span className="truncate">{folder.name}</span>
                    </span>
                    <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500">
                      {folderCounts[folder.id] || 0}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </nav>

        {/* Bottom storage + settings */}
        <div className="p-3 border-t border-slate-100 dark:border-slate-800/80 space-y-2">
          <div className="px-3 py-2">
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {stats.counts.all} {stats.counts.all === 1 ? 'item' : 'items'} · {formatBytes(stats.totalBytes)}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowSettings(true)}
              className={`flex-1 min-h-[40px] flex items-center gap-2 rounded-xl px-3 text-sm transition-colors ${
                showSettings
                  ? 'bg-teal-50 dark:bg-teal-950/50 text-[#0f6e6b] dark:text-teal-300 font-medium'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Settings className="h-4 w-4 shrink-0" />
              <span>Settings</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={dark ? 'Light mode' : 'Dark mode'}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {dark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </aside>

      {/* Main content area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact sticky top header (56px mobile cap-friendly) */}
        <header className="sticky top-0 z-30 pt-safe min-h-[3.5rem] lg:min-h-[4rem] px-3 sm:px-6 bg-white/90 dark:bg-[#121721]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => navigateToSection('all')}
              className="lg:hidden font-display text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
            >
              PocketSafe
            </button>
            <h1 className="hidden lg:block font-display text-lg font-semibold text-slate-900 dark:text-white truncate">
              {pageTitle}
            </h1>
            {!showSettings && (
              <span className="hidden sm:inline text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500 whitespace-nowrap">
                {filteredItems.length} {filteredItems.length === 1 ? 'item' : 'items'}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton />
            {security?.pinEnabled && (
              <button
                type="button"
                onClick={() => setUnlocked(false)}
                aria-label="Lock vault"
                className="lg:hidden flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Lock className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#0f6e6b] hover:bg-[#0b5a58] text-white text-xs sm:text-sm font-medium px-3 sm:px-4 transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="h-4 w-4" />
              <span>Upload</span>
            </button>
          </div>
        </header>

        {/* Scrollable body */}
        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 pt-4 pb-24 lg:pb-10">
          {/* Mobile Tab Views: Categories */}
          {mobileTab === 'categories' && (
            <div className="lg:hidden space-y-4">
              <h2 className="font-display text-lg font-semibold">Categories</h2>
              <div className="grid grid-cols-2 gap-3">
                {NAV_SECTIONS.map((sec) => {
                  const catSize =
                    sec.id === 'all'
                      ? stats.totalBytes
                      : sec.id === 'starred'
                        ? items.filter((i) => i.starred).reduce((s, i) => s + i.sizeBytes, 0)
                        : stats.sizes[sec.id];
                  const tint =
                    sec.id === 'all' || sec.id === 'starred'
                      ? 'bg-teal-50 dark:bg-teal-950/50 text-[#0f6e6b] dark:text-teal-300'
                      : `${CATEGORY_META[sec.id].iconBg} ${CATEGORY_META[sec.id].tint}`;

                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => navigateToSection(sec.id)}
                      className="rounded-2xl bg-white dark:bg-[#121721] border border-slate-200 dark:border-slate-800 p-4 text-left hover:border-[#0f6e6b]/50 transition-colors min-h-[112px] flex flex-col justify-between"
                    >
                      <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${tint}`}>
                        <CategoryIcon category={sec.id} className="h-5 w-5" />
                      </div>
                      <div className="mt-3">
                        <p className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                          {sec.label}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {stats.counts[sec.id]} · {formatBytes(catSize)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Mobile Tab Views: Folders */}
          {mobileTab === 'folders' && (
            <div className="lg:hidden space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-lg font-semibold">Custom Folders</h2>
                <button
                  type="button"
                  onClick={() => setShowNewFolderModal(true)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#0f6e6b] px-3.5 text-xs font-medium text-white"
                >
                  <FolderPlus className="h-4 w-4" />
                  <span>New Folder</span>
                </button>
              </div>
              {folders.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#121721] border border-slate-200 dark:border-slate-800 p-8 text-center">
                  <Folder className="h-8 w-8 mx-auto text-slate-400 mb-2" />
                  <p className="text-sm font-medium">No folders yet</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Organize hidden items into folders like Family, IDs, or Work.
                  </p>
                </div>
              ) : (
                <div className="rounded-2xl bg-white dark:bg-[#121721] border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
                  {folders.map((folder) => (
                    <div key={folder.id} className="flex items-center gap-2 pr-2">
                      <button
                        type="button"
                        onClick={() => navigateToFolder(folder.id)}
                        className="flex-1 min-h-[60px] flex items-center gap-3 px-4 text-left"
                      >
                        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          <Folder className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{folder.name}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                            {folderCounts[folder.id] || 0} files
                          </p>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteFolder(folder)}
                        aria-label={`Remove ${folder.name}`}
                        className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Settings view */}
          {(showSettings || mobileTab === 'settings') && (
            <div className={mobileTab === 'settings' ? 'block' : 'hidden lg:block'}>
              <SettingsPanel
                userId={user.uid}
                profile={profile}
                security={security}
                totalItems={stats.counts.all}
                totalBytes={stats.totalBytes}
                dark={dark}
                onToggleTheme={toggleTheme}
                onSecurityChange={setSecurity}
                onLockNow={() => {
                  setShowSettings(false);
                  setMobileTab('vault');
                  setUnlocked(false);
                }}
                onSignOut={() => void handleSignOut()}
                onToast={pushToast}
              />
            </div>
          )}

          {/* Main Vault Files Workspace */}
          {!showSettings && mobileTab === 'vault' && (
            <div className="space-y-5">
              {/* Calm post-upload confirmation listing exact files to remove from device */}
              {lastUploadedNames.length > 0 && (
                <div className="rounded-2xl bg-teal-50 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-900/70 p-4 flex items-start gap-3">
                  <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0f6e6b] text-white mt-0.5">
                    <Check className="h-3 w-3" />
                  </div>
                  <div className="flex-1 min-w-0 text-xs text-teal-950 dark:text-teal-100 leading-relaxed space-y-1">
                    <p className="font-semibold">
                      Upload complete — saved in your PocketSafe vault
                    </p>
                    <p className="text-teal-900/80 dark:text-teal-200/80">
                      To hide {lastUploadedNames.length === 1 ? 'this file' : 'these files'} on your device, delete the original copy from your phone Gallery or PC{canMoveFromFolder ? ' (or use "Move File(s)" on PC to auto-remove originals after upload).' : '.'}
                    </p>
                    <p className="font-mono text-[11px] text-teal-900 dark:text-teal-200 truncate">
                      {lastUploadedNames.slice(0, 4).join(', ')}
                      {lastUploadedNames.length > 4 ? ` +${lastUploadedNames.length - 4} more` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLastUploadedNames([])}
                    aria-label="Dismiss notice"
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/50"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}

              {/* Category Summary Strip on All Files (when not in folder) */}
              {activeSection === 'all' && !activeFolderId && !searchQuery && (
                <section className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3">
                  {(['photos', 'videos', 'documents', 'audio', 'other'] as VaultCategory[]).map(
                    (cat) => {
                      const meta = CATEGORY_META[cat];
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => navigateToSection(cat)}
                          className="rounded-2xl bg-white dark:bg-[#121721] border border-slate-200 dark:border-slate-800 p-3.5 text-left hover:border-[#0f6e6b]/50 transition-colors flex items-center gap-3 min-h-[68px]"
                        >
                          <div
                            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${meta.iconBg} ${meta.tint}`}
                          >
                            <CategoryIcon category={cat} className="h-5 w-5" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                              {meta.plural}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
                              {stats.counts[cat]} · {formatBytes(stats.sizes[cat])}
                            </p>
                          </div>
                        </button>
                      );
                    },
                  )}
                </section>
              )}

              {/* Active folder header bar */}
              {activeFolder && (
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-semibold truncate">{activeFolder.name}</h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {filteredItems.length} files in folder
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDeleteFolder(activeFolder)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 whitespace-nowrap"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Remove folder</span>
                  </button>
                </div>
              )}

              {/* Search, sort & view toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={`Search ${pageTitle.toLowerCase()}…`}
                    className="w-full min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121721] pl-10 pr-4 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0f6e6b]/25 focus:border-[#0f6e6b]"
                  />
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <select
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                    aria-label="Sort files"
                    className="min-h-[42px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121721] px-3 text-xs sm:text-sm text-slate-700 dark:text-slate-200 focus:outline-none focus:border-[#0f6e6b]"
                  >
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                    <option value="name">Name (A–Z)</option>
                    <option value="size">Largest first</option>
                  </select>

                  <div className="flex items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121721] p-1">
                    <button
                      type="button"
                      onClick={() => setViewMode('grid')}
                      aria-label="Grid view"
                      className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                        viewMode === 'grid'
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                          : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      <Grid className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      aria-label="List view"
                      className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                        viewMode === 'list'
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white'
                          : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      <List className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Mobile quick category filter strip */}
              <div className="lg:hidden flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
                {NAV_SECTIONS.map((sec) => {
                  const active = !activeFolderId && activeSection === sec.id;
                  return (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => navigateToSection(sec.id)}
                      className={`min-h-[36px] rounded-xl px-3.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                          : 'bg-white dark:bg-[#121721] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {sec.label}
                    </button>
                  );
                })}
              </div>

              {/* Multi-select action bar */}
              {selectedIds.size > 0 && (
                <div className="sticky top-16 lg:top-[72px] z-20 rounded-2xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-lg">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedIds(new Set())}
                      aria-label="Clear selection"
                      className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-white/15 dark:hover:bg-black/10"
                    >
                      <X className="h-4 w-4" />
                    </button>
                    <span className="text-sm font-medium tabular-nums">
                      {selectedIds.size} selected
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 relative">
                    <button
                      type="button"
                      onClick={() => void handleDownloadCopy(selectedItems)}
                      className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-white/15 dark:bg-black/10 hover:bg-white/25 px-3 text-xs font-medium whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download Copy</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRestoreItems(selectedItems)}
                      className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-[#0f6e6b] hover:bg-[#0b5a58] text-white px-3 text-xs font-medium whitespace-nowrap"
                    >
                      <FolderOutput className="h-3.5 w-3.5" />
                      <span>Restore…</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMoveMenuOpen((prev) => !prev)}
                      className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-white/15 dark:bg-black/10 hover:bg-white/25 px-3 text-xs font-medium whitespace-nowrap"
                    >
                      <Folder className="h-3.5 w-3.5" />
                      <span>Move</span>
                    </button>
                    {!confirmBatchDelete ? (
                      <button
                        type="button"
                        onClick={() => setConfirmBatchDelete(true)}
                        className="min-h-[36px] inline-flex items-center gap-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 dark:text-rose-700 px-3 text-xs font-medium whitespace-nowrap"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Delete</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleBatchDelete()}
                        className="min-h-[36px] rounded-xl bg-rose-600 text-white px-3 text-xs font-medium whitespace-nowrap"
                      >
                        Confirm Delete
                      </button>
                    )}

                    {moveMenuOpen && (
                      <div className="absolute right-0 top-11 w-52 rounded-xl bg-white dark:bg-[#121721] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 shadow-xl py-1.5 z-30">
                        <button
                          type="button"
                          onClick={() => void handleBatchMove('')}
                          className="w-full px-3.5 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          No folder (category only)
                        </button>
                        {folders.map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => void handleBatchMove(f.id)}
                            className="w-full px-3.5 py-2 text-left text-xs hover:bg-slate-100 dark:hover:bg-slate-800 truncate"
                          >
                            {f.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Empty state */}
              {filteredItems.length === 0 ? (
                <div className="rounded-3xl bg-white dark:bg-[#121721] border border-slate-200 dark:border-slate-800 px-6 py-16 text-center">
                  <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-50 dark:bg-teal-950/60 text-[#0f6e6b] dark:text-teal-300">
                    <CategoryIcon category={activeSection} className="h-6 w-6" />
                  </div>
                  <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    {searchQuery
                      ? 'No matching files'
                      : `No ${pageTitle.toLowerCase()} yet`}
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                    {searchQuery
                      ? 'Try a different file name, extension, or note.'
                      : 'Upload photos, videos, audio, documents, or any file from your mobile or PC to keep them hidden and accessible anywhere.'}
                  </p>
                  {!searchQuery && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-6 min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-[#0f6e6b] hover:bg-[#0b5a58] text-white text-sm font-medium px-6 transition-colors"
                    >
                      <Upload className="h-4 w-4" />
                      <span>Upload to Vault</span>
                    </button>
                  )}
                </div>
              ) : viewMode === 'grid' ? (
                /* Grid view */
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
                  {filteredItems.map((item) => {
                    const selected = selectedIds.has(item.id);
                    const meta = CATEGORY_META[item.category];
                    return (
                      <article
                        key={item.id}
                        className={`group rounded-2xl bg-white dark:bg-[#121721] border overflow-hidden transition-all ${
                          selected
                            ? 'border-[#0f6e6b] ring-2 ring-[#0f6e6b]/25'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        {/* Thumbnail area */}
                        <div className="relative aspect-[4/3] bg-slate-100 dark:bg-slate-800/70 overflow-hidden">
                          <button
                            type="button"
                            onClick={() =>
                              selectedIds.size > 0
                                ? handleToggleSelect(item.id)
                                : setPreviewItem(item)
                            }
                            className="w-full h-full flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f6e6b]"
                          >
                            {item.thumbnailDataUrl ? (
                              <img
                                src={item.thumbnailDataUrl}
                                alt={item.name}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className={`flex h-12 w-12 items-center justify-center rounded-2xl ${meta.iconBg} ${meta.tint}`}>
                                <CategoryIcon category={item.category} className="h-6 w-6" />
                              </div>
                            )}
                          </button>

                          {/* Video play indicator */}
                          {item.category === 'videos' && item.thumbnailDataUrl && (
                            <span className="pointer-events-none absolute bottom-2 right-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-mono text-white">
                              VIDEO
                            </span>
                          )}

                          {/* Select toggle */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleSelect(item.id);
                            }}
                            aria-label={selected ? `Deselect ${item.name}` : `Select ${item.name}`}
                            className={`absolute top-2 left-2 flex h-7 w-7 items-center justify-center rounded-lg border transition-opacity ${
                              selected
                                ? 'bg-[#0f6e6b] border-[#0f6e6b] text-white opacity-100'
                                : 'bg-white/90 dark:bg-slate-900/80 border-slate-300 dark:border-slate-600 text-transparent sm:opacity-0 sm:group-hover:opacity-100'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>

                          {/* Star toggle */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!uid) return;
                              void toggleItemStar(uid, item.id, !item.starred);
                            }}
                            aria-label={item.starred ? 'Unstar item' : 'Star item'}
                            className={`absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-lg bg-white/90 dark:bg-slate-900/80 transition-opacity ${
                              item.starred
                                ? 'opacity-100 text-amber-500'
                                : 'text-slate-400 sm:opacity-0 sm:group-hover:opacity-100'
                            }`}
                          >
                            <Star className={`h-3.5 w-3.5 ${item.starred ? 'fill-amber-500' : ''}`} />
                          </button>
                        </div>

                        {/* Unboxed metadata & quick actions */}
                        <div className="p-3">
                          <button
                            type="button"
                            onClick={() => setPreviewItem(item)}
                            className="w-full text-left"
                          >
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {item.name}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                              {formatBytes(item.sizeBytes)} · {formatDateShort(item.createdAt)}
                            </p>
                          </button>

                          <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1">
                            <button
                              type="button"
                              onClick={() => void handleDownloadCopy([item])}
                              title="Download copy (keeps item in vault)"
                              className="flex-1 min-h-[34px] inline-flex items-center justify-center gap-1 rounded-lg text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>Copy</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setRestoreItems([item])}
                              title="Restore to a chosen location on device"
                              className="flex-1 min-h-[34px] inline-flex items-center justify-center gap-1 rounded-lg text-[11px] font-medium text-[#0f6e6b] dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50 transition-colors whitespace-nowrap"
                            >
                              <FolderOutput className="h-3.5 w-3.5" />
                              <span>Restore</span>
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                /* List view */
                <div className="rounded-2xl bg-white dark:bg-[#121721] border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                  {filteredItems.map((item) => {
                    const selected = selectedIds.has(item.id);
                    const meta = CATEGORY_META[item.category];
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center gap-3 px-3 sm:px-4 min-h-[68px] transition-colors ${
                          selected
                            ? 'bg-teal-50/60 dark:bg-teal-950/30'
                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleSelect(item.id)}
                          aria-label={selected ? `Deselect ${item.name}` : `Select ${item.name}`}
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                            selected
                              ? 'text-[#0f6e6b] dark:text-teal-300'
                              : 'text-slate-300 dark:text-slate-600 hover:text-slate-500'
                          }`}
                        >
                          <CheckSquare className="h-4.5 w-4.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => setPreviewItem(item)}
                          className="flex-1 min-w-0 flex items-center gap-3 text-left py-2"
                        >
                          {item.thumbnailDataUrl ? (
                            <img
                              src={item.thumbnailDataUrl}
                              alt={item.name}
                              className="h-11 w-11 rounded-xl object-cover shrink-0 bg-slate-200 dark:bg-slate-800"
                            />
                          ) : (
                            <div
                              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${meta.iconBg} ${meta.tint}`}
                            >
                              <CategoryIcon category={item.category} className="h-5 w-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                              {item.name}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums truncate">
                              {meta.label} · {formatBytes(item.sizeBytes)} · {formatDateShort(item.createdAt)}
                            </p>
                          </div>
                        </button>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleDownloadCopy([item])}
                            title="Download copy (kept in vault)"
                            aria-label={`Download copy of ${item.name}`}
                            className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setRestoreItems([item])}
                            title="Restore to device"
                            aria-label={`Restore ${item.name}`}
                            className="flex h-10 w-10 items-center justify-center rounded-xl text-[#0f6e6b] dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50"
                          >
                            <FolderOutput className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Fixed Mobile Bottom Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 min-h-[60px] pt-1.5 pb-safe bg-white/95 dark:bg-[#121721]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-4"
      >
        {(
          [
            { id: 'vault', label: 'Vault', icon: Lock },
            { id: 'categories', label: 'Categories', icon: Grid },
            { id: 'folders', label: 'Folders', icon: Folder },
            { id: 'settings', label: 'Settings', icon: Settings },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = mobileTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setMobileTab(tab.id);
                setShowSettings(tab.id === 'settings');
              }}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors ${
                active
                  ? 'text-[#0f6e6b] dark:text-teal-300'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="text-[10px] font-medium tracking-tight">{tab.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Active Upload Progress Drawer */}
      {uploadTasks.length > 0 && (
        <div className="fixed bottom-20 lg:bottom-5 right-4 left-4 sm:left-auto sm:w-80 z-40 rounded-2xl bg-white dark:bg-[#121721] border border-slate-200 dark:border-slate-800 shadow-xl p-4 space-y-3">
          <p className="text-xs font-semibold text-slate-900 dark:text-white">
            Uploading to vault
          </p>
          {uploadTasks.slice(-3).map((task) => (
            <div key={task.id} className="space-y-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate text-slate-700 dark:text-slate-300">{task.name}</span>
                <span className="font-mono tabular-nums text-slate-500 shrink-0">
                  {task.status === 'error' ? 'Failed' : `${task.progress}%`}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full transition-all duration-150 ${
                    task.status === 'error' ? 'bg-rose-500' : 'bg-[#0f6e6b]'
                  }`}
                  style={{ width: `${task.progress}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Toast stack */}
      {toasts.length > 0 && (
        <div className="fixed top-16 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] sm:w-auto pointer-events-none">
          {toasts.map((t) => (
            <div
              key={t.id}
              role="status"
              className={`pointer-events-auto rounded-xl px-4 py-3 shadow-lg border text-xs ${
                t.tone === 'error'
                  ? 'bg-rose-600 text-white border-rose-700'
                  : t.tone === 'success'
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-800 dark:border-slate-200'
                    : 'bg-white dark:bg-[#121721] text-slate-900 dark:text-slate-100 border-slate-200 dark:border-slate-700'
              }`}
            >
              <p className="font-medium">{t.title}</p>
              {t.description && <p className="mt-0.5 opacity-80 leading-snug">{t.description}</p>}
            </div>
          ))}
        </div>
      )}

      {/* New Folder Modal */}
      {showNewFolderModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          onClick={() => setShowNewFolderModal(false)}
        >
          <form
            onSubmit={(e) => void handleCreateFolder(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#121721] border border-slate-200 dark:border-slate-800 p-5 shadow-xl space-y-4"
          >
            <h2 className="font-display text-base font-semibold">New folder</h2>
            <input
              type="text"
              autoFocus
              maxLength={60}
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="e.g. Family Photos, ID Cards"
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0f6e6b]/30 focus:border-[#0f6e6b]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewFolderModal(false)}
                className="min-h-[40px] rounded-xl px-4 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!newFolderName.trim()}
                className="min-h-[40px] rounded-xl bg-[#0f6e6b] hover:bg-[#0b5a58] disabled:opacity-50 px-4 text-sm font-medium text-white"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Item Preview Lightbox */}
      {previewItem && (
        <PreviewModal
          userId={user.uid}
          item={previewItem}
          folders={folders}
          onClose={() => setPreviewItem(null)}
          onRequestRestore={(item) => setRestoreItems([item])}
          onDelete={async (item) => {
            await deleteVaultItem(user.uid, item);
            pushToast(`Deleted ${item.name}`, undefined, 'info');
          }}
          onToast={pushToast}
        />
      )}

      {/* Restore Destination Sheet (moves out of vault by default) */}
      {restoreItems && (
        <RestoreModal
          userId={user.uid}
          items={restoreItems}
          onClose={() => setRestoreItems(null)}
          onComplete={(title, desc) => {
            pushToast(title, desc, 'success');
            setSelectedIds(new Set());
          }}
          onError={(msg) => pushToast('Restore failed', msg, 'error')}
        />
      )}

      {/* PC Move-from-Folder Modal (uploads then removes original from folder) */}
      {showMoveFromFolder && (
        <MoveFromFolderModal
          userId={user.uid}
          folderId={activeFolderId}
          onClose={() => setShowMoveFromFolder(false)}
          onComplete={(movedCount, failedCount) => {
            if (movedCount > 0) {
              pushToast(
                movedCount === 1
                  ? 'Moved 1 file into vault'
                  : `Moved ${movedCount} files into vault`,
                'Originals were removed from your selected PC folder.',
                'success',
              );
            }
            if (failedCount > 0) {
              pushToast(
                `${failedCount} file(s) could not be moved`,
                'Failed originals were kept untouched on your PC.',
                'error',
              );
            }
          }}
          onError={(msg) => pushToast('Move from folder failed', msg, 'error')}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
