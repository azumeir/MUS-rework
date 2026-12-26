import React from 'react';
import { muted, PageTitle } from '@/components/ui';

interface AuthLayoutProps {
  title: string;
  intro: string;
  children: React.ReactNode;
}

export default function AuthLayout({ title, intro, children }: AuthLayoutProps) {
  return (
    <div className="flex-1 grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="bg-[#E12744] dark:bg-[#8B2140] text-white px-6 py-6 lg:p-14 flex flex-col justify-between gap-10">
        <img src="/assets/logo.png" alt="Murdoch University" className="h-10 lg:h-14 w-auto self-start brightness-0 invert" />
        <p className="hidden lg:block max-w-md text-4xl font-bold leading-tight text-balance">
          Your classes, campus pass, events and student shop in one place.
        </p>
      </div>
      <div className="px-6 py-10 lg:p-14 flex flex-col justify-center">
        <div className="w-full max-w-md">
          <PageTitle>{title}</PageTitle>
          <h1 className="text-3xl font-bold">{title}</h1>
          <p className={`mt-2 mb-7 text-base ${muted}`}>{intro}</p>
          {children}
        </div>
      </div>
    </div>
  );
}
