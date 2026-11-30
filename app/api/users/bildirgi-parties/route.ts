import { requireApiAuth, isAuthError } from '@/lib/apiAuth';
import connectToDatabase, { prisma } from '@/lib/prisma';
import { normalizeUnitText } from '@/lib/unitPeerMatch';
import { type NextRequest, NextResponse } from 'next/server';

/** Bildirgi kimga yozilishi mumkin: tashkilot rahbari, o'rinbosari, bo'lim boshlig'i */
const RECIPIENT_ROLES = ['commander', 'deputyCommander', 'departmentCommander'] as const;
const ROLE_ORDER: Record<string, number> = { commander: 0, deputyCommander: 1, departmentCommander: 2 };

type Party = {
  userId: string;
  fullName: string;
  personal: { name: string; fName: string; sName: string; province: string };
  job: { position: string; militaryRank: string; organ: string; department: string };
  role: string;
};

type UserRow = {
  id: string;
  personal: { name: string | null; fName: string | null; sName: string | null; province: string | null } | null;
  job: {
    position: string | null;
    militaryRank: string | null;
    organ: string | null;
    department: string | null;
    role: { role: string } | null;
  } | null;
};

const toParty = (u: UserRow): Party => {
  const p = u.personal!;
  const j = u.job!;
  return {
    userId: u.id,
    fullName: [p.fName, p.name, p.sName].filter(Boolean).join(' '),
    personal: { name: p.name ?? '', fName: p.fName ?? '', sName: p.sName ?? '', province: p.province ?? '' },
    job: {
      position: j.position ?? '',
      militaryRank: j.militaryRank ?? '',
      organ: j.organ ?? '',
      department: j.department ?? '',
    },
    role: j.role?.role ?? 'user',
  };
};

const partySelect = {
  id: true,
  personal: { select: { name: true, fName: true, sName: true, province: true } },
  job: {
    select: {
      position: true,
      militaryRank: true,
      organ: true,
      department: true,
      shahobchaId: true,
      role: { select: { role: true } },
    },
  },
} as const;

/**
 * Bildirgi oynasi uchun:
 * - `senders` — bildirgini kim yozadi: userning o'z tashkiloti (shahobchasi) xodimlari;
 * - `provinces` — kimga: butun tizimdagi tashkilotlar rahbarlari, o'rinbosarlari va bo'lim
 *   boshliqlari, viloyat → tashkilot kesimida.
 */
export async function GET(request: NextRequest) {
  try {
    const auth = await requireApiAuth(request);
    if (isAuthError(auth)) return auth;
    const { user } = auth;
    await connectToDatabase();

    const myShahobchaId = user.job?.shahobchaId ?? null;
    const myProvince = user.personal?.province ?? '';
    const myOrgan = user.job?.organ ?? '';

    const [senderRows, recipientRows, shahobchalar] = await Promise.all([
      prisma.user.findMany({
        where: {
          job: myShahobchaId ? { isUserTrue: true, shahobchaId: myShahobchaId } : { isUserTrue: true, organ: myOrgan },
          ...(myShahobchaId ? {} : { personal: { province: myProvince } }),
        },
        select: partySelect,
        take: 2000,
      }),
      prisma.user.findMany({
        where: {
          job: { isUserTrue: true, shahobchaId: { not: null }, role: { role: { in: [...RECIPIENT_ROLES] } } },
        },
        select: partySelect,
        take: 5000,
      }),
      prisma.shahobcha.findMany({ select: { id: true, name: true, province: true } }),
    ]);

    const senders = (senderRows as unknown as UserRow[])
      .filter((u) => u.personal && u.job)
      .map(toParty)
      .sort((a, b) =>
        a.userId === user.id ? -1
        : b.userId === user.id ? 1
        : (ROLE_ORDER[a.role] ?? 9) - (ROLE_ORDER[b.role] ?? 9) || a.fullName.localeCompare(b.fullName, 'uz')
      );

    // Viloyat → tashkilot → rahbarlar
    const orgById = new Map(shahobchalar.map((s) => [s.id, s]));
    const provinces = new Map<string, { province: string; organizations: Map<string, { id: string; name: string; users: Party[] }> }>();
    for (const row of recipientRows as unknown as (UserRow & { job: { shahobchaId: string | null } })[]) {
      if (!row.personal || !row.job?.shahobchaId) continue;
      const org = orgById.get(row.job.shahobchaId);
      if (!org) continue;
      const key = normalizeUnitText(org.province);
      if (!provinces.has(key)) provinces.set(key, { province: org.province, organizations: new Map() });
      const prov = provinces.get(key)!;
      if (!prov.organizations.has(org.id)) prov.organizations.set(org.id, { id: org.id, name: org.name, users: [] });
      prov.organizations.get(org.id)!.users.push(toParty(row));
    }

    const myKey = normalizeUnitText(myProvince);
    const result = [...provinces.entries()]
      .sort(([ka, a], [kb, b]) => (ka === myKey ? -1 : kb === myKey ? 1 : a.province.localeCompare(b.province, 'uz')))
      .map(([, p]) => ({
        province: p.province,
        organizations: [...p.organizations.values()]
          .sort((a, b) => (a.id === myShahobchaId ? -1 : b.id === myShahobchaId ? 1 : a.name.localeCompare(b.name, 'uz')))
          .map((o) => ({
            ...o,
            users: o.users.sort(
              (a, b) => (ROLE_ORDER[a.role] ?? 9) - (ROLE_ORDER[b.role] ?? 9) || a.fullName.localeCompare(b.fullName, 'uz')
            ),
          })),
      }));

    return NextResponse.json(
      { me: user.id, myProvince, senders, provinces: result },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (error) {
    console.error('Bildirgi ishtirokchilari xatosi:', error);
    return NextResponse.json({ message: 'Serverda xatolik' }, { status: 500 });
  }
}
