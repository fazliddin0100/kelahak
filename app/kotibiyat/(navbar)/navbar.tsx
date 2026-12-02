'use client';

import UserProfile from '@/components/UserProfile';
import InstitutionalNavigation from '@/components/InstitutionalNavigation';
import { useTashkilot } from '@/hooks/useTashkilot';
import { countField, countList, useNavCounts } from '@/hooks/useNavCounts';
import { BookMarked, CalendarClock, FileText, Inbox, Library, MessageCircleMore, NotebookPen, Printer } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Dispatch, SetStateAction } from 'react';

interface NavbarKotibiyatProps {
  setPage?: Dispatch<SetStateAction<string>>;
  organ: string;
}

const NAV_ITEMS = [
  { page: 'file', label: 'Hujjat', Icon: FileText },
  { page: 'kel', label: 'Ro‘yxatga olish', Icon: Inbox },
  { page: 'jurnal', label: 'Jurnal', Icon: NotebookPen },
  { page: 'nomeklatura', label: 'Nomeklatura', Icon: Library },
  { page: 'controlni', label: 'Nazorat', Icon: CalendarClock },
  { page: 'buyruq', label: 'Buyruq', Icon: BookMarked },
  { page: 'chat', label: 'Chat', Icon: MessageCircleMore },
  { page: 'print', label: 'Chop etish', Icon: Printer },
] as const;

// Bo'limlardagi hujjatlar soni — har biri o'z bo'limi ro'yxatini qaytaradigan API dan
const NAV_COUNT_LOADERS = {
  file: countField('/api/documents/get-documents-user?scope=owner&limit=1', 'totalDocuments'),
  kel: countField('/api/documents/get-doc-kotibiyat?count=1', 'count'),
  jurnal: countList('/api/documents/registration-documents'),
  nomeklatura: countField('/api/nameklatura/get-users-nomeklatura', 'total'),
  print: countList('/api/print-requests', 'requests', (r) => r.status === 'pending'),
};
const NAV_COUNT_TONE: Record<string, 'alert' | 'muted'> = { file: 'muted', jurnal: 'muted', nomeklatura: 'muted' };

const NavbarKotibiyat = ({ setPage, organ }: NavbarKotibiyatProps) => {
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
      organization={data?.organ || organ}
      role="Kotibiyat"
      activePage={activePage}
      items={items}
      onSelect={handleClick}
      profile={<UserProfile />}
    />
  );
};

export default NavbarKotibiyat;
