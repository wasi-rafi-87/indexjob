'use client';

import React, { useState, useEffect } from 'react';
import { Clock } from 'lucide-react';

export default function LiveClock() {
  const [timeStr, setTimeStr] = useState<string>('');
  const [shortDateStr, setShortDateStr] = useState<string>('');
  const [dateStr, setDateStr] = useState<string>('');

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setDateStr(
        now.toLocaleDateString('en-US', {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
          year: 'numeric'
        })
      );
      setShortDateStr(
        now.toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric'
        })
      );
      setTimeStr(
        now.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true
        })
      );
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  if (!timeStr) {
    return (
      <div className="flex items-center gap-1.5 px-2 py-1 text-[11px] font-mono text-[#5b6475] whitespace-nowrap">
        <Clock className="w-3 h-3 text-slate-400 shrink-0" />
        <span>Syncing...</span>
      </div>
    );
  }

  return (
    <aside
      aria-label="Real-time session clock"
      className="flex items-center gap-1.5 sm:gap-2 px-2 py-1 text-[10.5px] sm:text-[11px] font-mono text-[#5b6475] tabular-nums whitespace-nowrap select-none shrink-0"
    >
      <Clock className="w-3 h-3 text-blue-600 shrink-0" />
      <span className="font-medium text-[#0b0f17] hidden sm:inline">{dateStr}</span>
      <span className="font-medium text-[#0b0f17] sm:hidden">{shortDateStr}</span>
      <span className="text-slate-300" aria-hidden="true">·</span>
      <span className="text-[#5b6475]">{timeStr}</span>
    </aside>
  );
}
