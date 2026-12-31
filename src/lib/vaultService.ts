import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { generateSafeId, generateSaltHex, hashPin } from './crypto';
import {
  CHUNK_RAW_BYTES,
  MAX_FILE_SIZE_BYTES,
  MAX_FOLDER_NAME_LENGTH,
  MAX_ITEM_NAME_LENGTH,
  MAX_NOTE_LENGTH,
  base64ToUint8,
  classifyFile,
  detectDeviceLabel,
  generateThumbnailForFile,
  getExtension,
  sanitizeFilename,
  uint8ToBase64,
} from './fileUtils';
import { OperationType, db, handleFirestoreError } from './firebase';
import type { UserProfile, VaultFolder, VaultItem, VaultSecurity } from './types';

// Session in-memory blob cache so previews/downloads don't re-read chunks
const blobCache = new Map<string, Blob>();

export function clearVaultBlobCache(): void {
  blobCache.clear();
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}/private/profile`;
  const ref = doc(db, 'users', user.uid, 'private', 'profile');
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existing = snap.data() as UserProfile;
      const nextDisplay = (user.displayName || existing.displayName || 'Vault Owner').slice(0, 120);
      const nextEmail = (user.email || existing.email || '').slice(0, 200);
      const nextPhoto = (user.photoURL || existing.photoURL || '').slice(0, 500);
      if (
        nextDisplay !== existing.displayName ||
        nextEmail !== existing.email ||
        nextPhoto !== existing.photoURL
      ) {
        await updateDoc(ref, {
          displayName: nextDisplay,
          email: nextEmail,
          photoURL: nextPhoto,
          updatedAt: serverTimestamp(),
        });
      }
      return { ...existing, displayName: nextDisplay, email: nextEmail, photoURL: nextPhoto };
    }

    const payload = {
      ownerId: user.uid,
      displayName: (user.displayName || 'Vault Owner').slice(0, 120),
      email: (user.email || '').slice(0, 200),
      photoURL: (user.photoURL || '').slice(0, 500),
      totalItems: 0,
      totalBytes: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      ...payload,
      createdAt: null,
      updatedAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adjustProfileTotals(
  userId: string,
  deltaItems: number,
  deltaBytes: number,
): Promise<void> {
  const path = `users/${userId}/private/profile`;
  const ref = doc(db, 'users', userId, 'private', 'profile');
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const data = snap.data() as UserProfile;
    const totalItems = Math.max(0, Math.min(100000, Math.round((data.totalItems || 0) + deltaItems)));
    const totalBytes = Math.max(0, Math.min(10000000000, Math.round((data.totalBytes || 0) + deltaBytes)));
    await updateDoc(ref, {
      totalItems,
      totalBytes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchVaultSecurity(userId: string): Promise<VaultSecurity | null> {
  const path = `users/${userId}/private/security`;
  try {
    const snap = await getDoc(doc(db, 'users', userId, 'private', 'security'));
    if (!snap.exists()) return null;
    return snap.data() as VaultSecurity;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveVaultPin(userId: string, pin: string): Promise<VaultSecurity> {
  const path = `users/${userId}/private/security`;
  const ref = doc(db, 'users', userId, 'private', 'security');
  const salt = generateSaltHex(16);
  const pinHash = await hashPin(pin, salt);
  try {
    await setDoc(ref, {
      ownerId: userId,
      pinEnabled: true,
      pinHash,
      pinSalt: salt,
      updatedAt: serverTimestamp(),
    });
    return {
      ownerId: userId,
      pinEnabled: true,
      pinHash,
      pinSalt: salt,
      updatedAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function disableVaultPin(userId: string): Promise<VaultSecurity> {
  const path = `users/${userId}/private/security`;
  const ref = doc(db, 'users', userId, 'private', 'security');
  try {
    await setDoc(ref, {
      ownerId: userId,
      pinEnabled: false,
      pinHash: '',
      pinSalt: '',
      updatedAt: serverTimestamp(),
    });
    return {
      ownerId: userId,
      pinEnabled: false,
      pinHash: '',
      pinSalt: '',
      updatedAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function verifyVaultPin(security: VaultSecurity, candidatePin: string): Promise<boolean> {
  if (!security.pinEnabled || !security.pinHash || !security.pinSalt) return true;
  const computed = await hashPin(candidatePin, security.pinSalt);
  return computed === security.pinHash;
}

export async function createVaultFolder(userId: string, rawName: string): Promise<VaultFolder> {
  const name = rawName.trim().slice(0, MAX_FOLDER_NAME_LENGTH);
  if (!name) throw new Error('Folder name cannot be empty.');
  const folderId = generateSafeId('fld');
  const path = `users/${userId}/folders/${folderId}`;
  try {
    await setDoc(doc(db, 'users', userId, 'folders', folderId), {
      id: folderId,
      ownerId: userId,
      name,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: folderId,
      ownerId: userId,
      name,
      createdAt: null,
      updatedAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function renameVaultFolder(userId: string, folderId: string, rawName: string): Promise<void> {
  const name = rawName.trim().slice(0, MAX_FOLDER_NAME_LENGTH);
  if (!name) throw new Error('Folder name cannot be empty.');
  const path = `users/${userId}/folders/${folderId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'folders', folderId), {
      name,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVaultFolder(userId: string, folderId: string, itemsInFolder: VaultItem[]): Promise<void> {
  const path = `users/${userId}/folders/${folderId}`;
  try {
    if (itemsInFolder.length > 0) {
      const batch = writeBatch(db);
      for (const item of itemsInFolder.slice(0, 400)) {
        batch.update(doc(db, 'users', userId, 'vaultItems', item.id), {
          folderId: '',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    await deleteDoc(doc(db, 'users', userId, 'folders', folderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function uploadFileToVault(
  userId: string,
  file: File,
  folderId: string,
  onProgress: (percent: number) => void,
): Promise<VaultItem> {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error(`"${file.name}" exceeds the 15 MB cloud vault limit.`);
  }

  const itemId = generateSafeId('itm');
  const safeName = sanitizeFilename(file.name).slice(0, MAX_ITEM_NAME_LENGTH);
  const mimeType = (file.type || 'application/octet-stream').slice(0, 150);
  const extension = getExtension(safeName);
  const category = classifyFile(mimeType, safeName);
  const sourceDevice = detectDeviceLabel().slice(0, 60);

  onProgress(6);
  const [{ thumbnailDataUrl, width, height }, arrayBuffer] = await Promise.all([
    generateThumbnailForFile(file, category),
    file.arrayBuffer(),
  ]);

  const rawBytes = new Uint8Array(arrayBuffer);
  const totalChunks = Math.max(1, Math.ceil(rawBytes.length / CHUNK_RAW_BYTES));
  const itemPath = `users/${userId}/vaultItems/${itemId}`;
  const itemRef = doc(db, 'users', userId, 'vaultItems', itemId);

  try {
    await setDoc(itemRef, {
      id: itemId,
      ownerId: userId,
      name: safeName,
      category,
      mimeType,
      extension,
      sizeBytes: rawBytes.length,
      chunkCount: totalChunks,
      folderId: folderId || '',
      starred: false,
      note: '',
      thumbnailDataUrl,
      sourceDevice,
      lastRestoredTo: '',
      width,
      height,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, itemPath);
  }

  onProgress(15);

  const uploadedChunkIds: string[] = [];
  try {
    for (let i = 0; i < totalChunks; i += 2) {
      const indices = i + 1 < totalChunks ? [i, i + 1] : [i];
      await Promise.all(
        indices.map(async (chunkIndex) => {
          const start = chunkIndex * CHUNK_RAW_BYTES;
          const end = Math.min(rawBytes.length, start + CHUNK_RAW_BYTES);
          const slice = rawBytes.subarray(start, end);
          const base64Data = uint8ToBase64(slice);
          const chunkId = `chk_${String(chunkIndex).padStart(4, '0')}`;
          const chunkRef = doc(db, 'users', userId, 'vaultItems', itemId, 'chunks', chunkId);
          await setDoc(chunkRef, {
            ownerId: userId,
            itemId,
            index: chunkIndex,
            data: base64Data,
            sizeBytes: slice.length,
            createdAt: serverTimestamp(),
          });
          uploadedChunkIds.push(chunkId);
        }),
      );
      const doneCount = Math.min(totalChunks, i + 2);
      onProgress(15 + Math.round((doneCount / totalChunks) * 80));
    }
  } catch (error) {
    // Cleanup partial chunks and parent metadata so no broken item remains
    for (const chunkId of uploadedChunkIds) {
      try {
        await deleteDoc(doc(db, 'users', userId, 'vaultItems', itemId, 'chunks', chunkId));
      } catch {
        // ignore cleanup error
      }
    }
    try {
      await deleteDoc(itemRef);
    } catch {
      // ignore cleanup error
    }
    handleFirestoreError(error, OperationType.CREATE, `${itemPath}/chunks`);
  }

  // Warm session blob cache immediately
  blobCache.set(`${userId}:${itemId}`, new Blob([rawBytes], { type: mimeType }));

  await adjustProfileTotals(userId, 1, rawBytes.length);
  onProgress(100);

  return {
    id: itemId,
    ownerId: userId,
    name: safeName,
    category,
    mimeType,
    extension,
    sizeBytes: rawBytes.length,
    chunkCount: totalChunks,
    folderId: folderId || '',
    starred: false,
    note: '',
    thumbnailDataUrl,
    sourceDevice,
    lastRestoredTo: '',
    width,
    height,
    createdAt: null,
    updatedAt: null,
  };
}

export async function fetchItemBlob(userId: string, item: VaultItem): Promise<Blob> {
  const cacheKey = `${userId}:${item.id}`;
  const cached = blobCache.get(cacheKey);
  if (cached) return cached;

  const chunksPath = `users/${userId}/vaultItems/${item.id}/chunks`;
  try {
    const q = query(
      collection(db, 'users', userId, 'vaultItems', item.id, 'chunks'),
      where('ownerId', '==', userId),
      limit(50),
    );
    const snap = await getDocs(q);
    if (snap.empty) {
      throw new Error('File content could not be found in cloud storage.');
    }

    const parts: Uint8Array[] = [];
    let totalLen = 0;
    const sorted = snap.docs
      .map((d) => d.data() as { index: number; data: string })
      .sort((a, b) => a.index - b.index);

    for (const chunk of sorted) {
      const bytes = base64ToUint8(chunk.data);
      parts.push(bytes);
      totalLen += bytes.length;
    }

    const combined = new Uint8Array(totalLen);
    let offset = 0;
    for (const part of parts) {
      combined.set(part, offset);
      offset += part.length;
    }

    const blob = new Blob([combined], { type: item.mimeType || 'application/octet-stream' });
    blobCache.set(cacheKey, blob);
    return blob;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, chunksPath);
  }
}

export async function toggleItemStar(userId: string, itemId: string, starred: boolean): Promise<void> {
  const path = `users/${userId}/vaultItems/${itemId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'vaultItems', itemId), {
      starred,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function moveItemToFolder(userId: string, itemId: string, folderId: string): Promise<void> {
  const path = `users/${userId}/vaultItems/${itemId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'vaultItems', itemId), {
      folderId: folderId || '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateItemDetails(
  userId: string,
  itemId: string,
  name: string,
  note: string,
): Promise<void> {
  const safeName = sanitizeFilename(name).slice(0, MAX_ITEM_NAME_LENGTH);
  const safeNote = note.trim().slice(0, MAX_NOTE_LENGTH);
  const path = `users/${userId}/vaultItems/${itemId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'vaultItems', itemId), {
      name: safeName,
      note: safeNote,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordItemRestoredTo(
  userId: string,
  itemId: string,
  destinationPath: string,
): Promise<void> {
  const safeDest = destinationPath.trim().slice(0, 200);
  const path = `users/${userId}/vaultItems/${itemId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'vaultItems', itemId), {
      lastRestoredTo: safeDest,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteVaultItem(userId: string, item: VaultItem): Promise<void> {
  const chunksPath = `users/${userId}/vaultItems/${item.id}/chunks`;
  const itemPath = `users/${userId}/vaultItems/${item.id}`;
  try {
    // Delete child chunks FIRST so Master Gate parent lookup succeeds
    const q = query(
      collection(db, 'users', userId, 'vaultItems', item.id, 'chunks'),
      where('ownerId', '==', userId),
      limit(50),
    );
    const snap = await getDocs(q);
    if (!snap.empty) {
      const batch = writeBatch(db);
      snap.docs.forEach((d) => batch.delete(d.ref));
      await batch.commit();
    }
    await deleteDoc(doc(db, 'users', userId, 'vaultItems', item.id));
    blobCache.delete(`${userId}:${item.id}`);
    await adjustProfileTotals(userId, -1, -item.sizeBytes);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, itemPath || chunksPath);
  }
}
