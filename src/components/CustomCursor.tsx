import { useEffect, useRef, useState } from 'react';

const CURSOR_SRC = `${import.meta.env.BASE_URL}assets/aistudio/image_304fa76d.png`;
const DISPLAY_HEIGHT = 21;
const RENDER_SCALE = 4;

interface ProcessedCursor {
  dataUrl: string;
  width: number;
  height: number;
  hotX: number;
  hotY: number;
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest('a, button, [role="button"], [role="switch"], label, select')
  );
}

function isTextInputTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest('input, textarea, [contenteditable="true"]'));
}

function processCursorImage(img: HTMLImageElement): ProcessedCursor | null {
  const maxWork = 360;
  const scale = Math.min(1, maxWork / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  // Border-seeded BFS flood-fill removes the white background and soft neutral outer shadow
  // without touching any bright metallic specular highlights inside the blade.
  const total = w * h;
  const visited = new Uint8Array(total);
  const removed = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isBgPixel = (idx: number): boolean => {
    const o = idx * 4;
    const r = d[o];
    const g = d[o + 1];
    const b = d[o + 2];
    const maxC = r > g ? (r > b ? r : b) : g > b ? g : b;
    const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
    const sat = maxC - minC;
    // Pure white background + soft neutral drop shadow
    return minC > 184 && sat < 26;
  };

  const enqueue = (idx: number) => {
    if (visited[idx]) return;
    visited[idx] = 1;
    if (isBgPixel(idx)) {
      removed[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    enqueue(x);
    enqueue((h - 1) * w + x);
  }
  for (let y = 1; y < h - 1; y++) {
    enqueue(y * w);
    enqueue(y * w + (w - 1));
  }

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % w;
    const cy = (cur / w) | 0;
    if (cx > 0) enqueue(cur - 1);
    if (cx < w - 1) enqueue(cur + 1);
    if (cy > 0) enqueue(cur - w);
    if (cy < h - 1) enqueue(cur + w);
  }

  for (let i = 0; i < total; i++) {
    if (removed[i]) {
      d[i * 4 + 3] = 0;
    }
  }

  // Two-pass edge de-fringe: remove neutral pale halo pixels bordering the cutout
  for (let pass = 0; pass < 2; pass++) {
    const toFade: [number, number][] = [];
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        const o = idx * 4;
        if (d[o + 3] === 0) continue;
        const touchesTransparent =
          d[(idx - 1) * 4 + 3] < 30 ||
          d[(idx + 1) * 4 + 3] < 30 ||
          d[(idx - w) * 4 + 3] < 30 ||
          d[(idx + w) * 4 + 3] < 30;
        if (!touchesTransparent) continue;

        const r = d[o];
        const g = d[o + 1];
        const b = d[o + 2];
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const sat = maxC - minC;
        const lum = r * 0.299 + g * 0.587 + b * 0.114;

        if (sat < 30 && lum > 155) {
          toFade.push([idx, 0]);
        } else if (sat < 36 && lum > 115) {
          const factor = Math.max(0, Math.min(1, (185 - lum) / 70));
          toFade.push([idx, Math.round(d[o + 3] * factor)]);
        }
      }
    }
    for (let i = 0; i < toFade.length; i++) {
      const [idx, nextAlpha] = toFade[i];
      const o = idx * 4;
      d[o + 3] = nextAlpha;
      if (nextAlpha > 0 && nextAlpha < 220) {
        // Darken light fringe slightly so it blends seamlessly on black
        d[o] = Math.round(d[o] * 0.72);
        d[o + 1] = Math.round(d[o + 1] * 0.72);
        d[o + 2] = Math.round(d[o + 2] * 0.72);
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  // Tightly bound the cleaned arrow and locate its exact upper-left tip pixel
  let minX = w;
  let maxX = 0;
  let minY = h;
  let maxY = 0;
  let tipX = w;
  let tipY = h;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const alpha = d[(y * w + x) * 4 + 3];
      if (alpha > 80) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (y < tipY || (y === tipY && x < tipX)) {
          tipX = x;
          tipY = y;
        }
      }
    }
  }

  if (maxX <= minX || maxY <= minY) return null;

  const cropW = maxX - minX + 1;
  const cropH = maxY - minY + 1;
  const displayH = DISPLAY_HEIGHT;
  const displayW = Math.max(1, (cropW / cropH) * displayH);

  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(displayW * RENDER_SCALE));
  out.height = Math.max(1, Math.round(displayH * RENDER_SCALE));
  const octx = out.getContext('2d');
  if (!octx) return null;

  octx.imageSmoothingEnabled = true;
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(work, minX, minY, cropW, cropH, 0, 0, out.width, out.height);

  const hotX = ((tipX - minX) / cropW) * displayW;
  const hotY = ((tipY - minY) / cropH) * displayH;

  return {
    dataUrl: out.toDataURL('image/png'),
    width: displayW,
    height: displayH,
    hotX,
    hotY,
  };
}

export function CustomCursor() {
  const [cursor, setCursor] = useState<ProcessedCursor | null>(null);
  const elRef = useRef<HTMLDivElement | null>(null);
  const visibleRef = useRef(false);
  const hoverRef = useRef(false);
  const downRef = useRef(false);
  const textInputRef = useRef(false);

  useEffect(() => {
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
    if (!finePointer.matches) return;

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      const processed = processCursorImage(img);
      if (processed) setCursor(processed);
    };
    img.src = CURSOR_SRC;

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!cursor) return;

    const root = document.documentElement;
    const setVisible = (show: boolean) => {
      if (visibleRef.current === show) return;
      visibleRef.current = show;
      if (elRef.current) {
        elRef.current.style.opacity = show ? '1' : '0';
      }
      root.classList.toggle('has-custom-cursor', show);
    };

    const syncStateClasses = () => {
      const el = elRef.current;
      if (!el) return;
      el.classList.toggle('is-hover', hoverRef.current);
      el.classList.toggle('is-down', downRef.current);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        setVisible(false);
        return;
      }

      const overText = isTextInputTarget(e.target);
      textInputRef.current = overText;
      if (overText) {
        setVisible(false);
        return;
      }

      const el = elRef.current;
      if (el) {
        el.style.transform = `translate3d(${(e.clientX - cursor.hotX).toFixed(1)}px, ${(e.clientY - cursor.hotY).toFixed(1)}px, 0)`;
      }
      hoverRef.current = isInteractiveTarget(e.target);
      syncStateClasses();
      setVisible(true);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || textInputRef.current) return;
      downRef.current = true;
      syncStateClasses();
    };

    const onPointerUp = () => {
      downRef.current = false;
      syncStateClasses();
    };

    const onHide = () => {
      downRef.current = false;
      hoverRef.current = false;
      syncStateClasses();
      setVisible(false);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('pointerup', onPointerUp, { passive: true });
    document.addEventListener('pointerleave', onHide);
    window.addEventListener('blur', onHide);

    return () => {
      root.classList.remove('has-custom-cursor');
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('pointerleave', onHide);
      window.removeEventListener('blur', onHide);
    };
  }, [cursor]);

  if (!cursor) return null;

  return (
    <div
      ref={elRef}
      id="custom-cursor"
      aria-hidden="true"
      style={{
        width: `${cursor.width}px`,
        height: `${cursor.height}px`,
        opacity: 0,
      }}
    >
      <img
        src={cursor.dataUrl}
        alt=""
        draggable={false}
        style={{
          width: `${cursor.width}px`,
          height: `${cursor.height}px`,
          transformOrigin: `${cursor.hotX}px ${cursor.hotY}px`,
        }}
      />
    </div>
  );
}
