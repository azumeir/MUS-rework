'use client';

import React from 'react';
import { useTheme } from '@/context/ThemeContext';
import { Moon, Sun } from '@/components/icons';

interface ThemeToggleProps {
  className?: string;
  showLabel?: boolean;
}

export default function ThemeToggle({ className = '', showLabel = false }: ThemeToggleProps) {
  const { theme, toggleTheme, isMounted } = useTheme();

  if (!isMounted) {
    return (
      <button
        type="button"
        className={`p-2 rounded-md text-neutral-600 dark:text-neutral-300 border border-neutral-300 dark:border-neutral-700 transition-colors cursor-pointer bg-white dark:bg-neutral-900 ${className}`}
        aria-label="Theme toggle loading"
        title="Toggle dark / light theme"
      >
        <Moon size={18} className="opacity-0" />
      </button>
    );
  }

  const isDark = theme === 'dark';

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className={`flex items-center space-x-2 p-2 rounded-md text-neutral-600 dark:text-neutral-300 hover:text-[#E12744] hover:bg-neutral-100 dark:hover:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 transition-colors cursor-pointer bg-white dark:bg-neutral-900 ${className}`}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
    >
      {isDark ? (
        <Sun size={18} />
      ) : (
        <Moon size={18} />
      )}
      {showLabel && (
        <span className="text-sm font-semibold">
          {isDark ? 'Light Mode' : 'Dark Mode'}
        </span>
      )}
    </button>
  );
}
