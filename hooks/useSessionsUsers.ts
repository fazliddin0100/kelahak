import { IUserPopulated } from '@/types/user';
import { useCallback, useEffect, useState } from 'react';

export const useSessionsUsers = () => {
  const [users, setUsers] = useState<IUserPopulated[]>([]);
  // Admin: viloyati (hududlar ro'yxati uchun) va shahobchasi
  const [me, setMe] = useState<{ province: string; shahobcha: string } | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/users', {
        credentials: 'include',
      });
      const json = await res.json();
      if (res.ok) {
        setUsers(json.users || []);
        setMe(json.me ?? null);
      } else {
        setUsers([]);
      }
    } catch (err) {
      console.error(err);
      setUsers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { users, me, loading, refetch: fetchData };
};
