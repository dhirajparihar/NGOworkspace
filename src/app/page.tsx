import { redirect } from 'next/navigation';
import { lookupSession } from '@/lib/auth/session';

export default async function HomePage() {
  const res = await lookupSession();
  if (res.status !== 'authenticated') {
    redirect('/login');
  }
  if (res.context.user.mustChangePassword) {
    redirect('/change-password');
  }
  if (res.context.user.role === 'ADMIN') {
    redirect('/admin');
  }
  redirect('/workspace');
}
