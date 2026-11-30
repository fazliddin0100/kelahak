'use client';

import { IUserPopulated } from '@/types/user';
import { useCallback, useEffect, useState } from 'react';

export type SuperAdminShahobcha = { id: string; name: string; province: string };

export function useSuperAdminUsers() {
  const [users, setUsers] = useState<IUserPopulated[]>([]);
  const [shahobchalar, setShahobchalar] = useState<SuperAdminShahobcha[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/superadmin/users', {
        credentials: 'include',
      });
      const json = await res.json();
      setUsers(res.ok ? json.users ?? [] : []);
      setShahobchalar(res.ok ? json.shahobchalar ?? [] : []);
    } catch {
      setUsers([]);
      setShahobchalar([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  return { users, shahobchalar, loading, refetch: fetchUsers };
}
