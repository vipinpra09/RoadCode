import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function getSafeUrl(
  url?: string | null,
  allowRelativeResources = true,
): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  const downloadPath = /^\/api\/v1\/(?:admin\/(?:notes|company-packs)|(?:study-material|company-packs)\/public)\/[0-9a-f-]{36}\/download(?:\?inline=true)?$/i;
  if (allowRelativeResources && (trimmed.startsWith('/resources/') || downloadPath.test(trimmed))) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return trimmed;
    }
  } catch {
    return null;
  }
  return null;
}

export function formatMinutes(totalMinutes: number): string {
  if (!totalMinutes || totalMinutes <= 0) return '0m';
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours === 0) return `${mins}m`;
  if (mins === 0) return `${hours}h`;
  return `${hours}h ${mins}m`;
}

export function formatRelativeDate(dateStr?: string | Date | null): string {
  if (!dateStr) return 'Never';
  const d = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;
  const diffMs = Date.now() - d.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return d.toLocaleDateString();
}

export const STATUS_LABELS: Record<string, string> = {
  NOT_STARTED: 'Not Started',
  IN_PROGRESS: 'In Progress',
  COMPLETED: 'Completed',
  ON_HOLD: 'On Hold',
  ACTIVE: 'Active',
  PAUSED: 'Paused',
  ARCHIVED: 'Archived',
};

export const DIFFICULTY_LABELS: Record<string, string> = {
  BEGINNER: 'Beginner',
  INTERMEDIATE: 'Intermediate',
  ADVANCED: 'Advanced',
  EXPERT: 'Expert',
};

export const RESOURCE_TYPE_LABELS: Record<string, string> = {
  DOCUMENTATION: 'Documentation',
  YOUTUBE: 'YouTube',
  COURSE: 'Course',
  ARTICLE: 'Article',
  GITHUB: 'GitHub Repo',
  BOOK: 'Book',
  OTHER: 'Other',
};
