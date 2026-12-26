import React from 'react';
import Link from 'next/link';

export default function Footer() {
  return (
    <footer className="mt-auto border-t border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col md:flex-row justify-between gap-6 text-sm">
        <div className="flex items-start gap-3">
          <img src="/assets/crest.png" alt="" className="h-10 w-auto dark-invert-white" />
          <div>
            <p className="font-semibold">Murdoch University</p>
            <p>Perth, Dubai and Singapore</p>
            <p className="mt-3 flex gap-5">
              <Link href="/faq" className="underline underline-offset-4 hover:text-[#E12744]">
                Help
              </Link>
              <Link href="/privacy" className="underline underline-offset-4 hover:text-[#E12744]">
                Privacy and terms
              </Link>
            </p>
          </div>
        </div>
        <p className="max-w-xs">MUSEngage is a student project, not an official university service.</p>
      </div>
    </footer>
  );
}
