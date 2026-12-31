import {
  Archive,
  FileText,
  Film,
  Image as ImageIcon,
  Layers,
  Music,
  Star,
} from 'lucide-react';
import type { NavSection, VaultCategory } from '../lib/types';

export const CATEGORY_META: Record<
  VaultCategory,
  { label: string; plural: string; tint: string; iconBg: string }
> = {
  photos: {
    label: 'Photo',
    plural: 'Photos',
    tint: 'text-teal-700 dark:text-teal-300',
    iconBg: 'bg-teal-50 dark:bg-teal-950/60',
  },
  videos: {
    label: 'Video',
    plural: 'Videos',
    tint: 'text-sky-700 dark:text-sky-300',
    iconBg: 'bg-sky-50 dark:bg-sky-950/60',
  },
  documents: {
    label: 'Document',
    plural: 'Documents',
    tint: 'text-amber-700 dark:text-amber-300',
    iconBg: 'bg-amber-50 dark:bg-amber-950/60',
  },
  audio: {
    label: 'Audio',
    plural: 'Audio',
    tint: 'text-rose-700 dark:text-rose-300',
    iconBg: 'bg-rose-50 dark:bg-rose-950/60',
  },
  other: {
    label: 'File',
    plural: 'Other Files',
    tint: 'text-slate-700 dark:text-slate-300',
    iconBg: 'bg-slate-100 dark:bg-slate-800/80',
  },
};

export const NAV_SECTIONS: { id: NavSection; label: string }[] = [
  { id: 'all', label: 'All Files' },
  { id: 'photos', label: 'Photos' },
  { id: 'videos', label: 'Videos' },
  { id: 'documents', label: 'Documents' },
  { id: 'audio', label: 'Audio' },
  { id: 'other', label: 'Other Files' },
  { id: 'starred', label: 'Starred' },
];

export function CategoryIcon({
  category,
  className = 'h-5 w-5',
}: {
  category: VaultCategory | NavSection;
  className?: string;
}) {
  switch (category) {
    case 'photos':
      return <ImageIcon className={className} />;
    case 'videos':
      return <Film className={className} />;
    case 'documents':
      return <FileText className={className} />;
    case 'audio':
      return <Music className={className} />;
    case 'other':
      return <Archive className={className} />;
    case 'starred':
      return <Star className={className} />;
    default:
      return <Layers className={className} />;
  }
}
