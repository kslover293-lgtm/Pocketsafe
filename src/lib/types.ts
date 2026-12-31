import type { Timestamp } from 'firebase/firestore';

export type VaultCategory = 'photos' | 'videos' | 'documents' | 'audio' | 'other';

export type NavSection =
  | 'all'
  | 'photos'
  | 'videos'
  | 'documents'
  | 'audio'
  | 'other'
  | 'starred';

export type ViewMode = 'grid' | 'list';
export type SortMode = 'newest' | 'oldest' | 'name' | 'size';

export interface UserProfile {
  ownerId: string;
  displayName: string;
  email: string;
  photoURL: string;
  totalItems: number;
  totalBytes: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface VaultSecurity {
  ownerId: string;
  pinEnabled: boolean;
  pinHash: string;
  pinSalt: string;
  updatedAt: Timestamp | null;
}

export interface VaultFolder {
  id: string;
  ownerId: string;
  name: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface VaultItem {
  id: string;
  ownerId: string;
  name: string;
  category: VaultCategory;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  chunkCount: number;
  folderId: string;
  starred: boolean;
  note: string;
  thumbnailDataUrl: string;
  sourceDevice: string;
  lastRestoredTo: string;
  width: number;
  height: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UploadTask {
  id: string;
  name: string;
  sizeBytes: number;
  progress: number;
  status: 'uploading' | 'done' | 'error';
  error?: string;
}

export interface RestorePreset {
  id: string;
  label: string;
  path: string;
  description: string;
  categories: VaultCategory[];
}

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  tone: 'success' | 'info' | 'error';
}
