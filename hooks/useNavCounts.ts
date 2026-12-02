'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** Bo'lim ro'yxati yangilanganda sanoqni darhol yangilash: detail = { page, count } */
export const NAV_COUNT_EVENT = 'nav-count';

export type NavCountLoaders = Record<string, () => Promise<number>>;
type ListRow = Record<string, unknown>;
type RowFilter = (row: ListRow) => boolean;

export function emitNavCount(page: string, count: number) {
  window.dispatchEvent(new CustomEvent(NAV_COUNT_EVENT, { detail: { page, count } }));
}

async function getJson(url: string): Promise<Record<string, unknown> | null> {
  const res = await fetch(url, { credentials: 'include', cache: 'no-store' });
  if (!res.ok) return null;
  return res.json().catch(() => null);
}

/** Javobdagi massiv uzunligi (masalan `documents`) */
export const countList =
  (url: string, key = 'documents', where?: RowFilter) =>
  async () => {
    const data = await getJson(url);
    const list = Array.isArray(data?.[key]) ? (data[key] as ListRow[]) : [];
    return where ? list.filter(where).length : list.length;
  };

/** Javobdagi tayyor son maydoni (masalan `total`, `totalDocuments`, `count`) */
export const countField = (url: string, key: string) => async () => {
  const data = await getJson(url);
  const n = data?.[key];
  return typeof n === 'number' ? n : 0;
};

/**
 * Menyu bo'limlaridagi hujjatlar soni. Har bir bo'lim o'z ro'yxati qaytaradigan API dan
 * sanaladi — shuning uchun son bo'lim ichida ko'rinadigan ro'yxat bilan bir xil bo'ladi.
 * Yangilanish: ochilganda, har daqiqada, oynaga qaytilganda va `reload()` chaqirilganda.
 */
export function useNavCounts(loaders: NavCountLoaders) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const loadersRef = useRef(loaders);
  useEffect(() => {
    loadersRef.current = loaders;
  });

  const reload = useCallback(() => {
    for (const [page, load] of Object.entries(loadersRef.current)) {
      load()
        .then((n) => setCounts((prev) => (prev[page] === n ? prev : { ...prev, [page]: n })))
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onCount = (e: Event) => {
      const d = (e as CustomEvent<{ page?: string; count?: number }>).detail;
      if (d && typeof d.page === 'string' && typeof d.count === 'number') {
        const { page, count } = d;
        setCounts((prev) => (prev[page] === count ? prev : { ...prev, [page]: count }));
      }
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') reload();
    };
    const first = window.setTimeout(reload, 0);
    const timer = window.setInterval(reload, 60_000);
    window.addEventListener(NAV_COUNT_EVENT, onCount);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      window.removeEventListener(NAV_COUNT_EVENT, onCount);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [reload]);

  return { counts, reload };
}
