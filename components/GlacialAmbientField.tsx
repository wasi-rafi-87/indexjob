'use client';

import React, { useEffect, useRef } from 'react';

interface Vertex3D {
  x: number;
  y: number;
  z: number;
}

const PHI = (1 + Math.sqrt(5)) / 2;

const ICOSAHEDRON_VERTICES: Vertex3D[] = [
  [-1, PHI, 0],
  [1, PHI, 0],
  [-1, -PHI, 0],
  [1, -PHI, 0],
  [0, -1, PHI],
  [0, 1, PHI],
  [0, -1, -PHI],
  [0, 1, -PHI],
  [PHI, 0, -1],
  [PHI, 0, 1],
  [-PHI, 0, -1],
  [-PHI, 0, 1]
].map(([x, y, z]) => {
  const len = Math.hypot(x, y, z);
  return { x: x / len, y: y / len, z: z / len };
});

const ICOSAHEDRON_EDGES: [number, number][] = [
  [0, 11], [0, 5], [0, 1], [0, 7], [0, 10],
  [1, 5], [5, 11], [11, 10], [10, 7], [7, 1],
  [3, 9], [3, 4], [3, 2], [3, 6], [3, 8],
  [4, 9], [2, 4], [6, 2], [8, 6], [9, 8],
  [5, 9], [11, 4], [10, 2], [7, 6], [1, 8],
  [9, 1], [4, 5], [2, 11], [6, 10], [8, 7]
];

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
}

export default function GlacialAmbientField() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;

    const motes: Mote[] = Array.from({ length: 28 }, (_, idx) => ({
      x: ((idx * 73) % 100) / 100,
      y: ((idx * 41) % 100) / 100,
      vx: (((idx % 5) - 2) * 0.000045) || 0.00003,
      vy: -0.00005 - (idx % 4) * 0.00002,
      r: 0.9 + (idx % 3) * 0.45,
      alpha: 0.08 + (idx % 4) * 0.04
    }));

    const pointer = { targetX: 0, targetY: 0, x: 0, y: 0 };

    const handleResize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (width <= 0 || height <= 0) return;
      pointer.targetX = (e.clientX / width - 0.5) * 2;
      pointer.targetY = (e.clientY / height - 0.5) * 2;
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    let angleY = 0.4;
    let angleX = 0.25;

    const renderFrame = () => {
      ctx.clearRect(0, 0, width, height);
      const darkMode = document.documentElement.dataset.theme === 'dark';
      // Dark mode is a true black canvas: keep the ambient layer fully transparent.
      if (darkMode) {
        rafId = 0;
        return;
      }

      // One restrained ambient field adapts to the current theme and responds to pointer movement.
      const gradA = ctx.createRadialGradient(
        width * 0.82 + pointer.x * 18,
        height * 0.14 + pointer.y * 14,
        10,
        width * 0.82,
        height * 0.14,
        Math.max(width, height) * 0.52
      );
      gradA.addColorStop(0, darkMode ? 'rgba(54, 106, 164, 0.22)' : 'rgba(186, 214, 245, 0.26)');
      gradA.addColorStop(1, darkMode ? 'rgba(10, 16, 24, 0)' : 'rgba(244, 246, 249, 0)');
      ctx.fillStyle = gradA;
      ctx.fillRect(0, 0, width, height);

      const gradB = ctx.createRadialGradient(
        width * 0.14 - pointer.x * 16,
        height * 0.84 - pointer.y * 12,
        10,
        width * 0.14,
        height * 0.84,
        Math.max(width, height) * 0.45
      );
      gradB.addColorStop(0, darkMode ? 'rgba(48, 76, 112, 0.20)' : 'rgba(203, 213, 225, 0.24)');
      gradB.addColorStop(1, darkMode ? 'rgba(10, 16, 24, 0)' : 'rgba(244, 246, 249, 0)');
      ctx.fillStyle = gradB;
      ctx.fillRect(0, 0, width, height);

      // Delicate architectural horizontal contour lines
      ctx.strokeStyle = darkMode ? 'rgba(190, 210, 235, 0.045)' : 'rgba(15, 23, 42, 0.032)';
      ctx.lineWidth = 1;
      const step = 96;
      for (let y = 72; y < height; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y + pointer.y * 4);
        ctx.lineTo(width, y + pointer.y * 4);
        ctx.stroke();
      }

      // Rotating glacial wireframe polyhedron tucked delicately on the right horizon
      if (!prefersReduced) {
        pointer.x += (pointer.targetX - pointer.x) * 0.04;
        pointer.y += (pointer.targetY - pointer.y) * 0.04;
        angleY += 0.0014;
        angleX += 0.0006;
      }

      const cosY = Math.cos(angleY + pointer.x * 0.22);
      const sinY = Math.sin(angleY + pointer.x * 0.22);
      const cosX = Math.cos(angleX + pointer.y * 0.16);
      const sinX = Math.sin(angleX + pointer.y * 0.16);

      const radius = Math.min(width, height) * 0.26;
      const centerX = width * 0.83 - pointer.x * 16;
      const centerY = height * 0.32 - pointer.y * 12;

      const projected = ICOSAHEDRON_VERTICES.map((v) => {
        const x1 = v.x * cosY - v.z * sinY;
        const z1 = v.z * cosY + v.x * sinY;
        const y2 = v.y * cosX - z1 * sinX;
        const z2 = z1 * cosX + v.y * sinX;
        const perspective = 2.6 / (2.6 - z2 * 0.65);
        return {
          x: centerX + x1 * radius * perspective,
          y: centerY + y2 * radius * perspective,
          z: z2
        };
      });

      ctx.lineWidth = 1;
      for (const [a, b] of ICOSAHEDRON_EDGES) {
        const va = projected[a];
        const vb = projected[b];
        const depthAlpha = Math.max(0.035, Math.min(0.13, ((va.z + vb.z) * 0.5 + 1) * 0.065));
        ctx.strokeStyle = darkMode ? `rgba(110, 165, 230, ${(depthAlpha * 1.1).toFixed(3)})` : `rgba(30, 58, 138, ${depthAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(va.x, va.y);
        ctx.lineTo(vb.x, vb.y);
        ctx.stroke();
      }

      // Precision node dots at icosahedron vertices
      for (const v of projected) {
        const nodeAlpha = Math.max(0.06, Math.min(0.18, (v.z + 1) * 0.085));
        ctx.fillStyle = darkMode ? `rgba(115, 180, 255, ${nodeAlpha.toFixed(3)})` : `rgba(37, 99, 235, ${nodeAlpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(v.x, v.y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Subtle drifting frost motes
      for (const m of motes) {
        if (!prefersReduced) {
          m.x = (m.x + m.vx + 1) % 1;
          m.y = (m.y + m.vy + 1) % 1;
        }
        ctx.fillStyle = darkMode ? `rgba(170, 195, 225, ${m.alpha * 0.85})` : `rgba(51, 65, 85, ${m.alpha})`;
        ctx.beginPath();
        ctx.arc(m.x * width, m.y * height, m.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!prefersReduced && !document.hidden) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();
    const themeObserver = new MutationObserver(() => {
      if (document.documentElement.dataset.theme === 'dark') {
        if (rafId) window.cancelAnimationFrame(rafId);
        rafId = 0;
        ctx.clearRect(0, 0, width, height);
      } else if (!document.hidden && rafId === 0) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    const handleVisibility = () => {
      if (!document.hidden && !prefersReduced) {
        cancelAnimationFrame(rafId);
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelAnimationFrame(rafId);
      themeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointermove', handlePointerMove);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 opacity-90"
    />
  );
}
