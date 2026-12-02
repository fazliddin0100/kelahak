'use client';

import { DocumentType } from '@/types/document';
import { useCallback, useEffect, useState } from 'react';

/** Ro'yxatga olish navbati soni o'zgarganda yuboriladigan hodisa (detail: son) */
export const KOTIBIYAT_QUEUE_EVENT = 'kotibiyat-queue-count';

/** Ro'yxatga olish uchun kelgan (hali ro'yxatga olinmagan) hujjatlar soni — menyu nishoni uchun */
export function useKotibiyatQueueCount() {
  const [count, setCount] = useState(0);

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch('/api/documents/get-doc-kotibiyat?count=1', { credentials: 'include' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (alive && data && typeof data.count === 'number') setCount(data.count);
        })
        .catch(() => {});
    const onEvent = (e: Event) => {
      const n = (e as CustomEvent<number>).detail;
      if (typeof n === 'number') setCount(n);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    load();
    const timer = window.setInterval(load, 60_000);
    window.addEventListener(KOTIBIYAT_QUEUE_EVENT, onEvent);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener(KOTIBIYAT_QUEUE_EVENT, onEvent);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return count;
}

export function useGetDocumentsKotibiyat() {
  const [documents, setDocuments] = useState<DocumentType[]>([]);
  const [province, setProvince] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDocuments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/documents/get-doc-kotibiyat', {
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.message || 'Hujjatlarni olishda xatolik');
      }

      const list = Array.isArray(data.documents) ? data.documents : [];
      setDocuments(list);
      // Menyudagi «Ro'yxatga olish» sanog'ini darhol yangilash
      window.dispatchEvent(new CustomEvent(KOTIBIYAT_QUEUE_EVENT, { detail: list.length }));
      setProvince(data.province ?? '');
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Hujjatlarni yuklashda xatolik';
      setError(message);
      setDocuments([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  return { documents, province, loading, error, refetch: fetchDocuments };
}
