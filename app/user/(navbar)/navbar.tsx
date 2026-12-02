'use client';

import LogOutProfile from '@/components/LogOut';
import InstitutionalNavigation from '@/components/InstitutionalNavigation';
import { useTashkilot } from '@/hooks/useTashkilot';
import { countField, countList, useNavCounts } from '@/hooks/useNavCounts';
import { BookMarked, CalendarClock, FileText, Inbox, Library, MessageCircleMore } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

interface NavbarUserProps {
  setPage?: Dispatch<SetStateAction<string>>;
}

const NAV_ITEMS = [
  { page: 'file', label: 'Hujjat', Icon: FileText },
  { page: 'kel', label: 'Kel/hujjat', Icon: Inbox },
  { page: 'nomeklatura', label: 'Nomeklatura', Icon: Library },
  { page: 'controlni', label: 'Nazorat', Icon: CalendarClock },
  { page: 'buyruq', label: 'Buyruq', Icon: BookMarked },
  { page: 'chat', label: 'Chat', Icon: MessageCircleMore },
] as const;

// Bo'limlardagi hujjatlar soni — har biri o'z bo'limi ro'yxatini qaytaradigan API dan
const NAV_COUNT_LOADERS = {
  file: countField('/api/documents/get-documents-user?limit=1', 'totalDocuments'),
  kel: countList('/api/documents/forwarded-inbox'),
  nomeklatura: countField('/api/nameklatura/get-users-nomeklatura', 'total'),
};
const NAV_COUNT_TONE: Record<string, 'alert' | 'muted'> = { file: 'muted', nomeklatura: 'muted' };

const NavbarUser = ({ setPage }: NavbarUserProps) => {
  const [activePage, setActivePage] = useState('file');
  const { data } = useTashkilot();
  const { counts, reload } = useNavCounts(NAV_COUNT_LOADERS);
  const items = useMemo(
    () =>
      NAV_ITEMS.map((item) =>
        item.page in NAV_COUNT_LOADERS ?
          { ...item, badge: counts[item.page] ?? 0, badgeTone: NAV_COUNT_TONE[item.page] ?? 'alert' }
        : item
      ),
    [counts]
  );

  const handleClick = (page: string) => {
    setActivePage(page);
    setPage?.(page);
    reload();
  };

  return (
    <InstitutionalNavigation
      organization={data?.organ}
      role="Foydalanuvchi kabineti"
      activePage={activePage}
      items={items}
      onSelect={handleClick}
      profile={<LogOutProfile />}
    />
  );
};

export default NavbarUser;
