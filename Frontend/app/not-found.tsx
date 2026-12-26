import Link from 'next/link';
import { page, PageHeader, primaryButton } from '@/components/ui';

export default function NotFound() {
  return (
    <div className={page}>
      <PageHeader title="Page not found" intro="The link may be old, or the address was typed wrong." />
      <Link href="/" className={`mt-6 inline-block ${primaryButton}`}>
        Go to the home page
      </Link>
    </div>
  );
}
