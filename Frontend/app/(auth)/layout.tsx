import { redirect } from 'next/navigation';
import { emailEnabled } from '@/lib/features';

export default function EmailPagesLayout({ children }: { children: React.ReactNode }) {
  if (!emailEnabled) redirect('/');
  return children;
}
