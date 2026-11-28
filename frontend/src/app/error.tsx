'use client';

import { useEffect } from 'react';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Ask My Doc page error:', error);
  }, [error]);

  return (
    <main className="min-h-screen flex items-center justify-center bg-navy px-6 text-center">
      <div className="max-w-md">
        <h1 className="text-xl font-semibold text-white">This page hit a problem</h1>
        <p className="mt-2 text-sm text-gray-400">
          Your saved chat is still available. Try loading the page again.
        </p>
        {error.digest && (
          <p className="mt-3 text-xs text-gray-500">Error reference: {error.digest}</p>
        )}
        <button
          type="button"
          onClick={() => reset()}
          className="mt-5 rounded-lg bg-accent-blue px-4 py-2 text-sm font-medium text-white hover:bg-blue-600"
        >
          Try again
        </button>
      </div>
    </main>
  );
}
