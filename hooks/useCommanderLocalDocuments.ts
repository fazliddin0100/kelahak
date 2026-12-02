'use client';

import { DocumentType } from '@/types/document';
import { useCallback, useEffect, useState } from 'react';
import { emitNavCount } from '@/hooks/useNavCounts';

export function useCommanderLocalDocuments() {
  const [documents, setDocuments] = useState<DocumentType[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDocuments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/documents/commander-local', {
        credentials: 'include',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || 'Ma’lumot yuklanmadi');
      }
      const data = await res.json();
      const list = data.documents ?? [];
      setDocuments(list);
      emitNavCount('tayyrolangan', list.length);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xatolik');
      setDocuments([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  return { documents, loading, error, refetch: fetchDocuments };
}
