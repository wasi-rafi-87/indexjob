'use client';
import React, { useEffect, useState } from 'react';
import { loadBrowserImage } from '@/lib/browser-image-store';

export default function StoredImage({ src, alt, className = '', fallback }: { src?: string | null; alt: string; className?: string; fallback?: React.ReactNode }) {
  const [resolved, setResolved] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    let objectUrl: string | null = null;
    setFailed(false);
    if (!src) { setResolved(null); return; }
    loadBrowserImage(src).then(value => {
      if (!active) {
        if (value?.startsWith('blob:')) URL.revokeObjectURL(value);
        return;
      }
      if (value?.startsWith('blob:')) objectUrl = value;
      setResolved(value);
    }).catch(() => { if (active) { setFailed(true); setResolved(null); } });
    return () => { active = false; if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [src]);
  if (!src || failed || !resolved) return <>{fallback ?? null}</>;
  return <img src={resolved} alt={alt} className={className} loading="lazy" onError={() => setFailed(true)} />;
}
