import type { RestorePreset, VaultCategory } from './types';

export const MAX_FILE_SIZE_BYTES = 15 * 1024 * 1024; // 15 MB per file
export const CHUNK_RAW_BYTES = 380 * 1024; // 380 KiB -> ~518 KiB base64 (safely under 1 MiB doc limit)
export const MAX_THUMBNAIL_URL_LENGTH = 88000;
export const MAX_ITEM_NAME_LENGTH = 200;
export const MAX_NOTE_LENGTH = 500;
export const MAX_FOLDER_NAME_LENGTH = 60;

export const RESTORE_PRESETS: RestorePreset[] = [
  {
    id: 'pictures',
    label: 'Pictures / Gallery',
    path: 'Pictures/PocketSafe',
    description: 'Best for photos and screenshots on mobile',
    categories: ['photos'],
  },
  {
    id: 'dcim',
    label: 'DCIM / Camera',
    path: 'DCIM/Camera',
    description: 'Appears in your main Camera album',
    categories: ['photos', 'videos'],
  },
  {
    id: 'movies',
    label: 'Movies / Videos',
    path: 'Movies/PocketSafe',
    description: 'Best for restored video clips',
    categories: ['videos'],
  },
  {
    id: 'music',
    label: 'Music / Audio',
    path: 'Music/PocketSafe',
    description: 'Voice notes, songs, and recordings',
    categories: ['audio'],
  },
  {
    id: 'documents',
    label: 'Documents',
    path: 'Documents/PocketSafe',
    description: 'PDFs, IDs, contracts, and text files',
    categories: ['documents'],
  },
  {
    id: 'downloads',
    label: 'Downloads',
    path: 'Downloads',
    description: 'Default shared Downloads folder',
    categories: ['photos', 'videos', 'documents', 'audio', 'other'],
  },
];

export function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Web browser';
  const ua = navigator.userAgent;
  if (/android/i.test(ua)) return 'Android mobile';
  if (/iphone/i.test(ua)) return 'iPhone';
  if (/ipad/i.test(ua)) return 'iPad';
  if (/macintosh|mac os x/i.test(ua)) return 'Mac desktop';
  if (/windows/i.test(ua)) return 'Windows PC';
  if (/linux/i.test(ua)) return 'Linux desktop';
  return 'Web browser';
}

export function isMobileBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);
}

export function getExtension(filename: string): string {
  const parts = filename.split('.');
  if (parts.length < 2) return '';
  return parts[parts.length - 1].toLowerCase().slice(0, 24);
}

export function classifyFile(mimeType: string, filename: string): VaultCategory {
  const mime = (mimeType || '').toLowerCase();
  const ext = getExtension(filename);

  if (
    mime.startsWith('image/') ||
    ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'heic', 'heif', 'svg', 'avif', 'tiff'].includes(ext)
  ) {
    return 'photos';
  }
  if (
    mime.startsWith('video/') ||
    ['mp4', 'mov', 'webm', 'mkv', 'avi', 'm4v', '3gp', 'wmv'].includes(ext)
  ) {
    return 'videos';
  }
  if (
    mime.startsWith('audio/') ||
    ['mp3', 'wav', 'ogg', 'm4a', 'flac', 'aac', 'opus', 'amr', 'wma'].includes(ext)
  ) {
    return 'audio';
  }
  if (
    mime === 'application/pdf' ||
    mime.startsWith('text/') ||
    mime.includes('word') ||
    mime.includes('excel') ||
    mime.includes('spreadsheet') ||
    mime.includes('presentation') ||
    mime.includes('powerpoint') ||
    mime.includes('json') ||
    [
      'pdf',
      'doc',
      'docx',
      'txt',
      'md',
      'csv',
      'xls',
      'xlsx',
      'ppt',
      'pptx',
      'rtf',
      'odt',
      'json',
      'xml',
    ].includes(ext)
  ) {
    return 'documents';
  }
  return 'other';
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${idx === 0 ? Math.round(value) : value.toFixed(value >= 10 ? 1 : 2)} ${units[idx]}`;
}

export function formatDateShort(ts: { toDate?: () => Date } | Date | null): string {
  if (!ts) return 'Just now';
  const date = ts instanceof Date ? ts : ts.toDate ? ts.toDate() : null;
  if (!date) return 'Just now';
  const now = new Date();
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    const slice = bytes.subarray(i, i + step);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function sanitizeFilename(name: string): string {
  const trimmed = name.trim().slice(0, MAX_ITEM_NAME_LENGTH);
  return trimmed || 'untitled_file';
}

export function supportsDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function';
}

export function supportsSaveFilePicker(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as { showSaveFilePicker?: unknown }).showSaveFilePicker === 'function';
}

export function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 1500);
}

export async function generateThumbnailForFile(
  file: File,
  category: VaultCategory,
): Promise<{ thumbnailDataUrl: string; width: number; height: number }> {
  if (category === 'photos' && file.type !== 'image/svg+xml') {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const maxSide = 320;
          const ratio = Math.min(1, maxSide / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
          const targetW = Math.max(1, Math.round((img.naturalWidth || 1) * ratio));
          const targetH = Math.max(1, Math.round((img.naturalHeight || 1) * ratio));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            URL.revokeObjectURL(url);
            resolve({ thumbnailDataUrl: '', width: img.naturalWidth || 0, height: img.naturalHeight || 0 });
            return;
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          let dataUrl = canvas.toDataURL('image/jpeg', 0.62);
          if (dataUrl.length > MAX_THUMBNAIL_URL_LENGTH) {
            dataUrl = canvas.toDataURL('image/jpeg', 0.42);
          }
          if (dataUrl.length > MAX_THUMBNAIL_URL_LENGTH) {
            dataUrl = '';
          }
          URL.revokeObjectURL(url);
          resolve({
            thumbnailDataUrl: dataUrl,
            width: img.naturalWidth || 0,
            height: img.naturalHeight || 0,
          });
        } catch {
          URL.revokeObjectURL(url);
          resolve({ thumbnailDataUrl: '', width: 0, height: 0 });
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve({ thumbnailDataUrl: '', width: 0, height: 0 });
      };
      img.src = url;
    });
  }

  if (category === 'videos') {
    return new Promise((resolve) => {
      const url = URL.createObjectURL(file);
      const video = document.createElement('video');
      video.muted = true;
      video.playsInline = true;
      video.preload = 'metadata';

      let settled = false;
      const done = (result: { thumbnailDataUrl: string; width: number; height: number }) => {
        if (settled) return;
        settled = true;
        URL.revokeObjectURL(url);
        resolve(result);
      };

      const timeout = setTimeout(() => done({ thumbnailDataUrl: '', width: 0, height: 0 }), 3500);

      video.onloadedmetadata = () => {
        video.currentTime = Math.min(0.8, (video.duration || 0) * 0.15);
      };
      video.onseeked = () => {
        clearTimeout(timeout);
        try {
          const vw = video.videoWidth || 320;
          const vh = video.videoHeight || 180;
          const maxSide = 320;
          const ratio = Math.min(1, maxSide / Math.max(vw, vh));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(vw * ratio));
          canvas.height = Math.max(1, Math.round(vh * ratio));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            done({ thumbnailDataUrl: '', width: vw, height: vh });
            return;
          }
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          let dataUrl = canvas.toDataURL('image/jpeg', 0.58);
          if (dataUrl.length > MAX_THUMBNAIL_URL_LENGTH) dataUrl = '';
          done({ thumbnailDataUrl: dataUrl, width: vw, height: vh });
        } catch {
          done({ thumbnailDataUrl: '', width: 0, height: 0 });
        }
      };
      video.onerror = () => {
        clearTimeout(timeout);
        done({ thumbnailDataUrl: '', width: 0, height: 0 });
      };
      video.src = url;
    });
  }

  return { thumbnailDataUrl: '', width: 0, height: 0 };
}

export async function saveBlobToDirectory(
  dirHandle: FileSystemDirectoryHandle,
  blob: Blob,
  filename: string,
): Promise<void> {
  const fileHandle = await dirHandle.getFileHandle(filename, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(blob);
  await writable.close();
}

export async function saveBlobWithPicker(blob: Blob, filename: string, mimeType: string): Promise<'saved' | 'cancelled'> {
  try {
    const ext = getExtension(filename);
    const picker = (window as unknown as {
      showSaveFilePicker: (opts: {
        suggestedName: string;
        types?: { description: string; accept: Record<string, string[]> }[];
      }) => Promise<FileSystemFileHandle>;
    }).showSaveFilePicker;
    const opts: {
      suggestedName: string;
      types?: { description: string; accept: Record<string, string[]> }[];
    } = { suggestedName: filename };
    if (ext && mimeType && mimeType.includes('/')) {
      opts.types = [{ description: ext.toUpperCase() + ' file', accept: { [mimeType]: [`.${ext}`] } }];
    }
    const handle = await picker(opts);
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    return 'saved';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'cancelled';
    }
    throw err;
  }
}

export function canShareFiles(files: File[]): boolean {
  if (typeof navigator === 'undefined' || !navigator.canShare || !navigator.share) return false;
  try {
    return navigator.canShare({ files });
  } catch {
    return false;
  }
}
