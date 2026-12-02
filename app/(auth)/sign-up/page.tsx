import { redirect } from 'next/navigation';

/**
 * Ochiq ro'yxatdan o'tish yopilgan: xodimlarni shahobcha admini o'z panelida qo'shadi
 * («Foydalanuvchilar» → «Yangi xodim qo'shish»).
 */
export default function SignUpPage() {
  redirect('/sign-in');
}
