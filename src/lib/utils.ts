import type { Category, FileItem, Snapshot } from '../types';

export const cn = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');

export function formatSize(n: number): string {
  if (!n) return '—';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < u.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)} ${u[i]}`;
}

export function timeAgo(ts: number): string {
  if (!ts) return 'henüz taranmadı';
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 45) return 'az önce';
  if (s < 3600) return `${Math.round(s / 60)} dk önce`;
  if (s < 86400) return `${Math.round(s / 3600)} sa önce`;
  return `${Math.round(s / 86400)} gün önce`;
}

export function hexToRgb(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return '59,130,246';
  const n = parseInt(m[1], 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}

const norm = (s: string) => s.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');

export function searchItems(snap: Snapshot, q: string, limit = 40): FileItem[] {
  const terms = norm(q).split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const cats = new Map(snap.categories.map((c) => [c.id, c.name]));
  const scored: [number, FileItem][] = [];
  for (const it of snap.items) {
    const name = norm(it.name);
    const rest = norm([cats.get(it.category) || '', it.tags.join(' '), it.snippet || '', it.version || '', it.target || '', it.ext].join(' '));
    let score = 0;
    let ok = true;
    for (const t of terms) {
      if (name.startsWith(t)) score += 6;
      else if (name.includes(t)) score += 4;
      else if (rest.includes(t)) score += 1;
      else {
        ok = false;
        break;
      }
    }
    if (ok) scored.push([score, it]);
  }
  return scored.sort((a, b) => b[0] - a[0] || a[1].name.localeCompare(b[1].name, 'tr')).slice(0, limit).map((x) => x[1]);
}

export function groupByCategory(snap: Snapshot): Map<string, FileItem[]> {
  const m = new Map<string, FileItem[]>();
  for (const c of snap.categories) m.set(c.id, []);
  for (const it of snap.items) {
    if (!m.has(it.category)) m.set(it.category, []);
    m.get(it.category)!.push(it);
  }
  return m;
}

export function categoryName(cats: Category[], id: string): string {
  return cats.find((c) => c.id === id)?.name ?? id;
}

export const PALETTE = ['#3b82f6', '#06b6d4', '#10b981', '#84cc16', '#f59e0b', '#f97316', '#ef4444', '#ec4899', '#a855f7', '#8b5cf6', '#64748b'];
