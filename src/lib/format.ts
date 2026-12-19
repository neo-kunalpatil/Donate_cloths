import type { Timestamp } from 'firebase/firestore';
import type { ItemType } from '../types';

export function formatItemLabel(itemType: ItemType, quantity?: number): string {
  if (quantity === undefined) {
    return itemType === 'BLANKET' ? 'Blankets' : 'Jackets';
  }
  if (itemType === 'BLANKET') {
    return quantity === 1 ? 'Blanket' : 'Blankets';
  }
  return quantity === 1 ? 'Jacket' : 'Jackets';
}

export function formatDate(ts: Timestamp | null | undefined): string {
  if (!ts) return 'Just now';
  try {
    const date = typeof ts.toDate === 'function' ? ts.toDate() : new Date();
    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export function formatDateTime(ts: Timestamp | null | undefined): string {
  if (!ts) return 'Just now';
  try {
    const date = typeof ts.toDate === 'function' ? ts.toDate() : new Date();
    return date.toLocaleString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function formatStatusLabel(status: string): string {
  return status
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function shortId(id: string): string {
  if (!id) return '—';
  if (id.length <= 10) return id.toUpperCase();
  return id.slice(0, 8).toUpperCase();
}

export function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36).slice(-5);
  return `${prefix}_${ts}_${rand}`;
}

export function extractArea(address: string): string {
  const parts = address.split(',').map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return parts[parts.length - 1];
  }
  return address.slice(0, 48).trim() || 'Central District';
}
