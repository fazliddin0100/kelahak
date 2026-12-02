import validator from 'validator';
import type { DbRole } from '@prisma/client';
import { commanderExistsInUnit } from '@/lib/commanderSlot';
import { createDbId } from '@/lib/db/document';
import { authLoginExists } from '@/lib/db/user';
import { hashPassword, validateNewPassword } from '@/lib/passwordPolicy';
import { prisma } from '@/lib/prisma';
import { normalizeRoleForDb } from '@/lib/roles';
import { isDistrictOf } from '@/lib/uzDistricts';
import { detectRole } from '../helpers/detectRole';
import { getPermissionsForRole } from '../helpers/PermissionsForRole';

const MAX_FIELD_LENGTH = 150;

export type NewUserInput = {
  fName: string;
  name: string;
  sName: string;
  district: string;
  department: string;
  position: string;
  militaryRank: string;
  login: string;
  password: string;
};

const clean = (v: unknown) => (typeof v === 'string' ? validator.trim(v).replace(/\s+/g, ' ') : '');

/** So'rov tanasini tozalaydi va tekshiradi. Xato bo'lsa — xabar, aks holda qiymatlar. */
export function parseNewUser(body: unknown, province: string): { error: string } | { value: NewUserInput } {
  const b = (body ?? {}) as Record<string, unknown>;
  const v: NewUserInput = {
    fName: clean(b.fName),
    name: clean(b.name),
    sName: clean(b.sName),
    district: clean(b.district),
    department: clean(b.department),
    position: clean(b.position),
    militaryRank: clean(b.militaryRank),
    login: clean(b.login).toLowerCase(),
    password: typeof b.password === 'string' ? b.password : '',
  };
  const required: [keyof NewUserInput, string][] = [
    ['fName', 'Familiya'],
    ['name', 'Ism'],
    ['sName', 'Otasining ismi'],
    ['district', 'Hudud'],
    ['department', 'Bo‘lim'],
    ['position', 'Lavozim'],
    ['militaryRank', 'Unvon'],
    ['login', 'Login'],
    ['password', 'Parol'],
  ];
  for (const [k, label] of required) if (!v[k]) return { error: `${label} kiritilishi shart` };
  for (const k of ['fName', 'name', 'sName', 'district', 'department', 'position', 'militaryRank'] as const) {
    if (v[k].length > MAX_FIELD_LENGTH) return { error: `Maydon uzunligi ${MAX_FIELD_LENGTH} belgidan oshmasin` };
  }
  if (!isDistrictOf(province, v.district)) return { error: 'Hudud ro‘yxatdan tanlanishi kerak' };
  if (!validator.isLength(v.login, { min: 3, max: 40 }) || !/^[a-z0-9_-]+$/.test(v.login)) {
    return { error: 'Login 3–40 belgi: kichik lotin harflari, raqam, _ va -' };
  }
  const pw = validateNewPassword(v.password);
  if (pw) return { error: pw };
  return { value: v };
}

/**
 * Shahobcha admini o'z shahobchasi uchun xodim yaratadi: viloyat va shahobcha adminnikidan olinadi
 * (boshqa shahobchaga qo'shib bo'lmaydi), ruxsat darhol beriladi. Admin rolini bu yo'l bilan berib bo'lmaydi.
 */
export async function createShahobchaUser(params: {
  input: NewUserInput;
  province: string;
  shahobcha: { id: string; name: string };
}): Promise<{ error: string; status: number } | { userId: string; role: string }> {
  const { input: v, province, shahobcha } = params;
  if (await authLoginExists(v.login)) return { error: 'Bu login band — boshqasini tanlang', status: 409 };

  const detected = normalizeRoleForDb(detectRole(v.position, v.department, v.militaryRank));
  const role = detected === 'admin' || detected === 'superAdmin' ? 'user' : detected;
  if (role === 'commander' && (await commanderExistsInUnit(province, v.department))) {
    return { error: `«${v.department}» bo‘limida komandir allaqachon mavjud. Lavozimni tekshiring.`, status: 409 };
  }

  const userId = createDbId();
  const roleId = createDbId();
  const password = await hashPassword(v.password);
  await prisma.$transaction(async (tx) => {
    await tx.user.create({ data: { id: userId } });
    await tx.role.create({
      data: { id: roleId, role: role as DbRole, province, permissions: getPermissionsForRole(role) },
    });
    await tx.personal.create({
      data: { id: createDbId(), userId, name: v.name, fName: v.fName, sName: v.sName, province, district: v.district },
    });
    await tx.auth.create({ data: { id: createDbId(), userId, login: v.login, password } });
    await tx.job.create({
      data: {
        id: createDbId(),
        userId,
        roleId,
        position: v.position,
        organ: shahobcha.name,
        department: v.department,
        militaryRank: v.militaryRank,
        isUserTrue: true,
        shahobchaId: shahobcha.id,
      },
    });
  });
  return { userId, role };
}
