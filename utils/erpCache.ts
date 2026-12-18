import { mmkvClearByPrefix, mmkvGetJSON, mmkvSetJSON } from './mmkv';

const RESOURCE_PREFIX = 'erp_res_';
const OVERVIEW_PREFIX = 'erp_overview_';

function sanitizeResourceKey(key: string): string {
  return key.replace(/[^a-zA-Z0-9:_-]/g, '_');
}

export function saveErpResourceCache<T>(uid: string, resourceKey: string, data: T): void {
  if (!uid || !resourceKey) return;
  mmkvSetJSON(`${RESOURCE_PREFIX}${uid}_${sanitizeResourceKey(resourceKey)}`, {
    data,
    savedAt: Date.now(),
  });
}

export function loadErpResourceCache<T>(
  uid: string,
  resourceKey: string
): { data: T; savedAt: number } | null {
  if (!uid || !resourceKey) return null;
  const entry = mmkvGetJSON<{ data: T; savedAt: number }>(
    `${RESOURCE_PREFIX}${uid}_${sanitizeResourceKey(resourceKey)}`
  );
  if (!entry || entry.data === undefined || entry.data === null) return null;
  return entry;
}

export function saveErpOverviewCache<T>(uid: string, overview: T): void {
  if (!uid) return;
  mmkvSetJSON(`${OVERVIEW_PREFIX}${uid}`, {
    data: overview,
    savedAt: Date.now(),
  });
}

export function loadErpOverviewCache<T>(uid: string): { data: T; savedAt: number } | null {
  if (!uid) return null;
  const entry = mmkvGetJSON<{ data: T; savedAt: number }>(`${OVERVIEW_PREFIX}${uid}`);
  if (!entry || !entry.data) return null;
  return entry;
}

export function clearErpLocalState(): void {
  mmkvClearByPrefix('erp_');
}
