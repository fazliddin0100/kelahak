'use client';

import { DocumentType } from '@/types/document';
import { useCallback, useEffect, useState } from 'react';
import { emitNavCount } from '@/hooks/useNavCounts';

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
      emitNavCount('kel', list.length);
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
