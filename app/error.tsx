'use client';

import { useEffect } from 'react';
import Link from 'next/link';

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log error internally if needed
  }, [error]);

  return (
    <div className="min-h-screen bg-[#f4f6f9] text-[#0b0f17] flex flex-col items-center justify-center p-6 text-center font-sans">
      <div className="max-w-md space-y-4">
        <span className="font-mono text-xs uppercase tracking-widest text-rose-600 font-bold">
          System Notice · Graceful Recovery
        </span>
        <h1 className="text-xl font-bold tracking-tight text-[#0b0f17]">
          Session State Recalibration
        </h1>
        <p className="text-xs text-[#5b6475] leading-relaxed">
          An unexpected interface anomaly occurred. Your board data and career DNA calibrations are safe.
        </p>
        <div className="pt-2 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => reset()}
            className="inline-flex items-center justify-center px-4 py-2 bg-[#0b0f17] text-[#f4f6f9] rounded-xl text-xs font-mono uppercase tracking-wider hover:bg-slate-800 transition-colors shadow-2xs"
          >
            Reset Interface
          </button>
          <Link
            href="/"
            className="inline-flex items-center justify-center px-4 py-2 bg-white text-[#0b0f17] border border-[#dce2ec] rounded-xl text-xs font-mono uppercase tracking-wider hover:bg-slate-50 transition-colors"
          >
            Reload Board
          </Link>
        </div>
      </div>
    </div>
  );
}
