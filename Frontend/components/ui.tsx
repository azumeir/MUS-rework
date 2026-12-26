import React from 'react';
import { X } from '@/components/icons';

export const page = 'flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-10';
export const muted = 'text-neutral-600 dark:text-neutral-300';
export const primaryButton =
  'px-4 py-2 rounded-md bg-[#E12744] hover:bg-[#8B2140] text-white text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';
export const secondaryButton =
  'px-4 py-2 rounded-md border border-neutral-400 dark:border-neutral-500 text-sm font-semibold hover:border-neutral-900 dark:hover:border-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer';
export const textButton =
  'text-sm font-semibold underline underline-offset-4 hover:text-[#E12744] disabled:opacity-50 cursor-pointer';
export const field =
  'px-3 py-2 rounded-md border border-neutral-400 dark:border-neutral-500 bg-white dark:bg-neutral-900 text-base';

export function PageTitle({ children }: { children: string }) {
  return <title>{`${children} - MUSEngage`}</title>;
}

interface PageHeaderProps {
  title: string;
  intro?: React.ReactNode;
  children?: React.ReactNode;
}

export function PageHeader({ title, intro, children }: PageHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
      <PageTitle>{title}</PageTitle>
      <div>
        <h1 className="text-3xl font-bold">{title}</h1>
        {intro && <p className={`mt-2 max-w-2xl text-base ${muted}`}>{intro}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-3 shrink-0">{children}</div>}
    </div>
  );
}

interface TabsProps<T extends string> {
  tabs: readonly { id: T; label: string }[];
  active: T;
  onChange: (id: T) => void;
}

export function Tabs<T extends string>({ tabs, active, onChange }: TabsProps<T>) {
  return (
    <div className="flex gap-6 overflow-x-auto border-b border-neutral-300 dark:border-neutral-700">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          aria-pressed={active === tab.id}
          onClick={() => onChange(tab.id)}
          className={`pb-3 border-b-2 text-base whitespace-nowrap cursor-pointer ${
            active === tab.id
              ? 'border-[#E12744] font-semibold'
              : 'border-transparent text-neutral-600 dark:text-neutral-300 hover:border-neutral-400'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export type NoticeMessage = { type: 'success' | 'error'; text: string };

export function Notice({ notice, onDismiss }: { notice: NoticeMessage | null; onDismiss?: () => void }) {
  if (!notice) return null;
  return (
    <div
      role={notice.type === 'error' ? 'alert' : 'status'}
      className={`p-4 rounded-md border text-base flex items-center justify-between gap-3 ${
        notice.type === 'error'
          ? 'border-rose-300 bg-rose-50 text-rose-900 dark:bg-rose-950/60 dark:border-rose-800 dark:text-rose-200'
          : 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:border-emerald-800 dark:text-emerald-200'
      }`}
    >
      <span>{notice.text}</span>
      {onDismiss && (
        <button type="button" onClick={onDismiss} aria-label="Dismiss message" className="p-1 cursor-pointer">
          <X size={16} />
        </button>
      )}
    </div>
  );
}

export function LoadError({ children, onRetry }: { children: React.ReactNode; onRetry: () => void }) {
  return (
    <div role="alert" className="space-y-3">
      <p className="text-base">{children}</p>
      <button type="button" onClick={onRetry} className={secondaryButton}>
        Try again
      </button>
    </div>
  );
}

interface FormFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  hint?: string;
}

export function FormField({ id, label, hint, className = '', ...input }: FormFieldProps) {
  return (
    <div className={className}>
      <label htmlFor={id} className="block mb-1.5 text-base font-semibold">
        {label}
      </label>
      <input id={id} aria-describedby={hint ? `${id}-hint` : undefined} className={`w-full ${field}`} {...input} />
      {hint && (
        <p id={`${id}-hint`} className={`mt-1.5 text-sm ${muted}`}>
          {hint}
        </p>
      )}
    </div>
  );
}

interface SelectFieldProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  id: string;
  label: string;
}

export function SelectField({ id, label, className = '', children, ...select }: SelectFieldProps) {
  return (
    <div className={className}>
      <label htmlFor={id} className="block mb-1.5 text-base font-semibold">
        {label}
      </label>
      <select id={id} className={`w-full ${field}`} {...select}>
        {children}
      </select>
    </div>
  );
}

interface TextAreaFieldProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  id: string;
  label: string;
}

export function TextAreaField({ id, label, ...textarea }: TextAreaFieldProps) {
  return (
    <div>
      <label htmlFor={id} className="block mb-1.5 text-base font-semibold">
        {label}
      </label>
      <textarea id={id} rows={3} className={`w-full ${field}`} {...textarea} />
    </div>
  );
}

export const divided = 'divide-y divide-neutral-200 dark:divide-neutral-800';
export const tableHead = 'border-b border-neutral-300 dark:border-neutral-700 text-sm font-semibold';
