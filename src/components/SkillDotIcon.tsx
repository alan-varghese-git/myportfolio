import { useEffect, useRef } from 'react';
import type { SkillItem } from '../data/portfolioData';

interface SkillDotIconProps {
  skill: SkillItem;
  isLight: boolean;
  isActive: boolean;
}

type Dot = [number, number, number, number, number];

function drawLine(g: CanvasRenderingContext2D, pts: [number, number][]) {
  g.beginPath();
  pts.forEach((q, i) => {
    if (i) g.lineTo(q[0], q[1]);
    else g.moveTo(q[0], q[1]);
  });
  g.stroke();
}

function drawDot(g: CanvasRenderingContext2D, x: number, y: number) {
  g.beginPath();
  g.arc(x, y, 11, 0, Math.PI * 2);
  g.fill();
}

function sampleSkillDots(skill: SkillItem): Dot[] {
  const o = document.createElement('canvas');
  o.width = 120;
  o.height = 100;
  const g = o.getContext('2d', { willReadFrequently: true });
  if (!g) return [];

  g.strokeStyle = '#fff';
  g.fillStyle = '#fff';
  g.lineWidth = 11;
  g.lineCap = 'round';
  g.lineJoin = 'round';

  if (skill.kind === 'text' && skill.text) {
    g.font = `700 ${skill.text.length > 2 ? 56 : 72}px Figtree, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(skill.text, 60, 52);
  } else if (skill.kind === 'git') {
    drawLine(g, [
      [35, 20],
      [35, 80],
    ]);
    drawLine(g, [
      [35, 62],
      [85, 45],
      [85, 30],
    ]);
    drawDot(g, 35, 18);
    drawDot(g, 35, 82);
    drawDot(g, 85, 25);
  } else if (skill.kind === 'terminal') {
    drawLine(g, [
      [18, 25],
      [48, 50],
      [18, 75],
    ]);
    drawLine(g, [
      [62, 78],
      [104, 78],
    ]);
  } else if (skill.kind === 'antigravity') {
    drawLine(g, [
      [60, 88],
      [60, 14],
    ]);
    drawLine(g, [
      [30, 44],
      [60, 14],
      [90, 44],
    ]);
  }

  const d = g.getImageData(0, 0, 120, 100).data;
  const pts: [number, number][] = [];
  for (let n = 3; n < d.length; n += 4) {
    if (d[n] > 128) {
      pts.push([(n >> 2) % 120, ((n >> 2) / 120) | 0]);
    }
  }
  if (!pts.length) return [];

  const dots: Dot[] = [];
  const total = 600;
  const step = pts.length / total;
  for (let k = 0; k < total; k++) {
    const q =
      pts.length >= total
        ? pts[Math.floor(k * step) + ((Math.random() * Math.max(1, Math.floor(step))) | 0)] ||
          pts[k % pts.length]
        : pts[k % pts.length];
    dots.push([q[0] * 2, q[1] * 2, Math.random() * 7, 0, 0]);
  }

  let mnx = 1e9;
  let mxx = -1e9;
  let mny = 1e9;
  let mxy = -1e9;
  dots.forEach((p) => {
    if (p[0] < mnx) mnx = p[0];
    if (p[0] > mxx) mxx = p[0];
    if (p[1] < mny) mny = p[1];
    if (p[1] > mxy) mxy = p[1];
  });
  const ox = 120 - (mnx + mxx) / 2;
  const oy = 100 - (mny + mxy) / 2;
  dots.forEach((p) => {
    p[0] += ox;
    p[1] += oy;
  });

  return dots;
}

export function SkillDotIcon({ skill, isLight, isActive }: SkillDotIconProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const colorRef = useRef(isLight ? skill.colorLight : skill.colorDark);
  const activeRef = useRef(isActive);

  colorRef.current = isLight ? skill.colorLight : skill.colorDark;
  activeRef.current = isActive;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let destroyed = false;
    let dots = sampleSkillDots(skill);
    let px = -1e5;
    let py = -1e5;
    let raf = 0;

    if (document.fonts) {
      document.fonts.ready.then(() => {
        if (!destroyed) {
          dots = sampleSkillDots(skill);
        }
      });
    }

    const onPointerMove = (e: PointerEvent) => {
      px = e.clientX;
      py = e.clientY;
    };
    const onPointerEnd = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        px = py = -1e5;
      }
    };
    const onPointerLeave = () => {
      px = py = -1e5;
    };
    const onVisibilityChange = () => {
      if (!document.hidden && !destroyed && !raf) {
        raf = requestAnimationFrame(draw);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerEnd, { passive: true });
    window.addEventListener('pointercancel', onPointerEnd, { passive: true });
    document.documentElement.addEventListener('pointerleave', onPointerLeave);
    document.addEventListener('visibilitychange', onVisibilityChange);

    const draw = (t: number) => {
      if (destroyed) return;
      if (document.hidden) {
        raf = 0;
        return;
      }
      raf = requestAnimationFrame(draw);

      const sec = canvas.closest('section');
      const visible = activeRef.current || (sec ? sec.classList.contains('on') : false);
      if (!visible) return;

      const move = document.body.classList.contains('still') ? 0 : t || 0;
      ctx.clearRect(0, 0, 240, 200);
      ctx.fillStyle = colorRef.current;

      const r = canvas.getBoundingClientRect();
      const hx = r.width ? ((px - r.left) / r.width) * 240 : -1e5;
      const hy = r.height ? ((py - r.top) / r.height) * 200 : -1e5;

      for (let i = 0; i < dots.length; i++) {
        const p = dots[i];
        const x = p[0] + Math.sin(move * 0.002 + p[2] * 3) * 3;
        const y = p[1] + Math.cos(move * 0.0016 + p[2] * 5) * 3;
        const dx = x - hx;
        const dy = y - hy;
        const dist = Math.sqrt(dx * dx + dy * dy);
        let goX = 0;
        let goY = 0;
        if (move && dist < 80 && dist > 0) {
          goX = (dx / dist) * (80 - dist) * 0.55;
          goY = (dy / dist) * (80 - dist) * 0.55;
        }
        p[3] += (goX - p[3]) * 0.14;
        p[4] += (goY - p[4]) * 0.14;
        ctx.fillRect(x + p[3], y + p[4], 2.5, 2.5);
      }
    };

    raf = requestAnimationFrame(draw);

    return () => {
      destroyed = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
      document.documentElement.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [skill]);

  return <canvas ref={canvasRef} width={240} height={200} aria-hidden="true" />;
}
