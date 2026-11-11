// What this browser has watched. Nothing leaves the device.
const KEY = 'mx.progress.v1';

export interface Entry { t: number; d: number; done?: boolean; at: number }

export function readAll(): Record<string, Entry> {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch {
    return {};
  }
}

export function save(id: string, patch: Partial<Entry>) {
  try {
    const all = readAll();
    all[id] = { t: 0, d: 0, ...all[id], ...patch, at: Date.now() };
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {}
}

export const clock = (seconds: number) => {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const finePointer = () => matchMedia('(hover: hover) and (pointer: fine)').matches;
