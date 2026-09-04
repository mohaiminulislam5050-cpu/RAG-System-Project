'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const navItems = [
  { label: 'Ask AI', href: '/' },
  { label: 'Knowledge Base', href: '/knowledge-base' },
  { label: 'Analytics', href: '/analytics' },
  { label: 'Settings', href: '/settings' },
];

export default function Header() {
  const pathname = usePathname();

  return (
    <header className="h-16 bg-slate-dark border-b border-slate-card px-6 flex items-center justify-between shrink-0">
      {/* Logo & Title */}
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 bg-accent-blue rounded-lg flex items-center justify-center">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="white"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="16" y1="13" x2="8" y2="13" />
            <line x1="16" y1="17" x2="8" y2="17" />
            <polyline points="10 9 9 9 8 9" />
          </svg>
        </div>
        <Link href="/" className="text-white font-semibold text-lg hover:text-gray-200 transition-colors">
          Ask My Doc
        </Link>
      </div>

      {/* Nav Tabs */}
      <nav className="flex items-center gap-1">
        {navItems.map((item) => {
          const isActive = pathname === item.href;

          return (
            <Link
              key={item.label}
              href={item.href}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? 'text-white bg-slate-card'
                  : 'text-gray-400 hover:text-gray-300 hover:bg-slate-card/50'
              }`
              }
            >
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* User Avatar */}
      <div className="w-8 h-8 rounded-full bg-slate-card flex items-center justify-center text-gray-400 text-sm font-medium">
        U
      </div>
    </header>
  );
  }
