import type { TextTransitionState } from './particleField';

export interface WordMorphOptions {
  canvas: HTMLCanvasElement;
  getSections: () => HTMLElement[];
  getTextTransition: () => TextTransitionState;
}

export interface WordMorphController {
  invalidate: () => void;
  destroy: () => void;
}

export function createWordMorph(opts: WordMorphOptions): WordMorphController {
  const { canvas, getSections, getTextTransition } = opts;
  const rawCtx = canvas.getContext('2d');
  if (!rawCtx) {
    return { invalidate: () => {}, destroy: () => {} };
  }
  const ctx: CanvasRenderingContext2D = rawCtx;

  let destroyed = false;
  let DPR = Math.min(window.devicePixelRatio || 1, 2);
  const N = window.innerWidth < 700 ? 3200 : 7200;
  let cache: ([number, number][] | undefined)[] = [];
  let means: ([number, number] | undefined)[] = [];
  let W = 0;
  let H = 0;
  let mx = -1e5;
  let my = -1e5;
  let raf = 0;
  let warmAt = 0;
  let warmTimer: number | undefined;
  let resizeTimer: number | undefined;

  const OX = new Float32Array(N);
  const OY = new Float32Array(N);
  const seed: [number, number, number][] = [];
  for (let i = 0; i < N; i++) {
    seed.push([Math.random() - 0.5, Math.random() - 0.5, Math.random()]);
  }

  function size() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    W = rect.width || document.documentElement.clientWidth || window.innerWidth;
    H = rect.height || window.innerHeight;
    canvas.width = Math.max(1, Math.round(W * DPR));
    canvas.height = Math.max(1, Math.round(H * DPR));
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    cache = [];
    means = [];
  }

  function sample(sec: HTMLElement): [number, number][] {
    const o = document.createElement('canvas');
    const OW = Math.max(1, Math.round(W * DPR));
    const OH = Math.max(1, Math.round(H * DPR));
    o.width = OW;
    o.height = OH;
    const g = o.getContext('2d', { willReadFrequently: true });
    if (!g) return new Array(N).fill([W / 2, H / 2]);

    g.scale(DPR, DPR);
    g.fillStyle = '#fff';
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';

    const canvasRect = canvas.getBoundingClientRect();
    const ox = canvasRect.left;
    const oy = canvasRect.top;

    const wasStill = document.body.classList.contains('still');
    const saved: [HTMLElement, string, string][] = [];
    document.body.classList.add('still');

    const allEls = [sec, ...Array.from(sec.querySelectorAll<HTMLElement>('*'))];
    allEls.forEach((el) => {
      if (el.style && (el.style.transform || el.style.translate)) {
        saved.push([el, el.style.transform, el.style.translate]);
        el.style.transform = 'none';
        el.style.translate = 'none';
      }
    });

    // Cache per-font vertical metrics so every glyph's baseline matches DOM layout sub-pixel accurately
    const metricsCache = new Map<string, { ascent: number; boxH: number }>();

    const walk = document.createTreeWalker(sec, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    let node: Node | null;
    while ((node = walk.nextNode())) {
      const textNode = node as Text;
      const el = textNode.parentElement;
      if (!el) continue;
      const st = getComputedStyle(el);
      if (st.display === 'none') continue;

      const fontSpec = `${st.fontStyle} ${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
      g.font = fontSpec;

      let fm = metricsCache.get(fontSpec);
      if (!fm) {
        const m = g.measureText('Hg');
        const ascent = m.fontBoundingBoxAscent || 0;
        const descent = m.fontBoundingBoxDescent || 0;
        fm = { ascent, boxH: ascent + descent };
        metricsCache.set(fontSpec, fm);
      }

      const up = st.textTransform === 'uppercase';
      const low = st.textTransform === 'lowercase';

      for (let c = 0; c < textNode.data.length; c++) {
        let ch = textNode.data.charAt(c);
        if (!ch.trim()) continue;
        range.setStart(textNode, c);
        range.setEnd(textNode, c + 1);
        const r = range.getBoundingClientRect();
        if (!r.width || !r.height) continue;

        if (up) ch = ch.toUpperCase();
        else if (low) ch = ch.toLowerCase();

        // Place glyph at its exact DOM horizontal origin and alphabetic baseline
        const xPos = r.left - ox;
        const baselineY =
          fm.boxH > 0
            ? r.top - oy + (r.height - fm.boxH) / 2 + fm.ascent
            : r.top - oy + r.height * 0.78;

        g.fillText(ch, xPos, baselineY);
      }
    }

    saved.forEach(([el, tr, tl]) => {
      el.style.transform = tr;
      el.style.translate = tl;
    });
    if (!wasStill) document.body.classList.remove('still');

    const d = g.getImageData(0, 0, OW, OH).data;
    o.width = o.height = 0;

    // Tight alpha threshold keeps particles strictly inside the real letter strokes
    let cnt = 0;
    for (let q = 3; q < d.length; q += 4) {
      if (d[q] > 145) cnt++;
    }
    const idx = new Int32Array(cnt);
    cnt = 0;
    for (let q = 3; q < d.length; q += 4) {
      if (d[q] > 145) idx[cnt++] = (q - 3) >> 2;
    }

    // Stratified uniform sampling across all lit glyph pixels eliminates clumping and gaps
    const out: [number, number][] = [];
    if (cnt === 0) {
      for (let n = 0; n < N; n++) out.push([W / 2, H / 2]);
      return out;
    }

    // Stratified sampling across crisp high-DPI glyph pixels
    if (cnt >= N) {
      const step = cnt / N;
      for (let n = 0; n < N; n++) {
        const start = Math.floor(n * step);
        const span = Math.max(1, Math.floor((n + 1) * step) - start);
        const v = idx[start + ((Math.random() * span) | 0)];
        out.push([(v % OW) / DPR, ((v / OW) | 0) / DPR]);
      }
    } else {
      for (let n = 0; n < N; n++) {
        const v = idx[n % cnt];
        out.push([(v % OW) / DPR, ((v / OW) | 0) / DPR]);
      }
    }

    out.sort((u, w) => u[0] - w[0]);
    return out;
  }

  function mean(P: [number, number][], i: number): [number, number] {
    if (!means[i]) {
      let sx = 0;
      let sy = 0;
      for (let k = 0; k < P.length; k++) {
        sx += P[k][0];
        sy += P[k][1];
      }
      means[i] = [sx / P.length, sy / P.length];
    }
    return means[i]!;
  }

  function getSample(i: number): [number, number][] {
    const secs = getSections();
    if (!cache[i] && secs[i]) {
      cache[i] = sample(secs[i]);
    }
    return cache[i] || new Array(N).fill([W / 2, H / 2]);
  }

  function warm() {
    if (destroyed) return;
    const secs = getSections();
    if (warmAt >= secs.length) return;
    getSample(warmAt++);
    warmTimer = window.setTimeout(warm, 50);
  }

  function rewarm() {
    warmAt = 0;
    window.clearTimeout(warmTimer);
    warmTimer = window.setTimeout(warm, 120);
  }

  const onResize = () => {
    const rect = canvas.getBoundingClientRect();
    const nextW = rect.width || document.documentElement.clientWidth || window.innerWidth;
    const nextH = rect.height || window.innerHeight;
    // Ignore minor vertical-only iOS Safari toolbar collapse/expand resizes
    if (Math.abs(nextW - W) < 2 && Math.abs(nextH - H) < 160) return;
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      size();
      rewarm();
    }, 180);
  };

  const onPointerMove = (e: PointerEvent) => {
    mx = e.clientX;
    my = e.clientY;
  };
  const onPointerEnd = (e: PointerEvent) => {
    if (e.pointerType === 'touch') {
      mx = my = -1e5;
    }
  };
  const onPointerLeave = () => {
    mx = my = -1e5;
  };
  const onVisibilityChange = () => {
    if (!document.hidden && !destroyed && !raf) {
      raf = requestAnimationFrame(loop);
    }
  };

  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerEnd, { passive: true });
  window.addEventListener('pointercancel', onPointerEnd, { passive: true });
  window.addEventListener('pointerleave', onPointerLeave);
  document.addEventListener('visibilitychange', onVisibilityChange);

  size();
  if (document.fonts) {
    document.fonts.ready.then(() => {
      if (destroyed) return;
      size();
      rewarm();
    });
  } else {
    rewarm();
  }

  function loop() {
    if (destroyed) return;
    if (document.hidden) {
      raf = 0;
      return;
    }
    raf = requestAnimationFrame(loop);
    ctx.clearRect(0, 0, W, H);
    const secs = getSections();
    const { from, to, progress } = getTextTransition();

    // Only animate during the rapid 360ms transition triggered right as the next background shape appears
    if (
      document.body.classList.contains('still') ||
      from === to ||
      progress <= 0 ||
      progress >= 1 ||
      from < 0 ||
      to < 0 ||
      from >= secs.length ||
      to >= secs.length
    ) {
      return;
    }

    const A = getSample(from);
    const B = getSample(to);

    let alpha = Math.min(1, progress / 0.12, (1 - progress) / 0.12);
    alpha = alpha * alpha * (3 - 2 * alpha);

    let m = Math.min(1, Math.max(0, (progress - 0.05) / 0.88));
    m = m * m * m * (m * (m * 6 - 15) + 10);

    const burst = Math.sin(Math.PI * m);
    const ma = mean(A, from);
    const mb = mean(B, to);
    const cX = (ma[0] + mb[0]) / 2;
    const cY = (ma[1] + mb[1]) / 2;

    ctx.fillStyle = document.documentElement.dataset.theme === 'light' ? '#111111' : '#ffffff';
    ctx.globalAlpha = alpha * 0.96;

    for (let i = 0; i < N; i++) {
      const s = seed[i];
      const bx = A[i][0] + (B[i][0] - A[i][0]) * m;
      const by = A[i][1] + (B[i][1] - A[i][1]) * m;
      let px = bx + (cX - bx) * burst * 0.24 + s[0] * burst * 88;
      let py = by + (cY - by) * burst * 0.58 + s[1] * burst * 34;

      const dx = px - mx;
      const dy = py - my;
      const d = Math.sqrt(dx * dx + dy * dy);
      let tx = 0;
      let ty = 0;
      if (d < 95 && d > 0) {
        const k = ((95 - d) / 95) * ((95 - d) / 95);
        tx = (dx / d) * k * 42 - (dy / d) * k * 22;
        ty = (dy / d) * k * 42 + (dx / d) * k * 22;
      }
      OX[i] += (tx - OX[i]) * 0.16;
      OY[i] += (ty - OY[i]) * 0.16;
      px += OX[i];
      py += OY[i];

      const dotSize = 0.85 + s[2] * 0.55;
      const half = dotSize * 0.5;
      ctx.fillRect(px - half, py - half, dotSize, dotSize);
    }
    ctx.globalAlpha = 1;
  }

  raf = requestAnimationFrame(loop);

  return {
    invalidate: () => {
      size();
      rewarm();
    },
    destroy: () => {
      destroyed = true;
      cancelAnimationFrame(raf);
      window.clearTimeout(warmTimer);
      window.clearTimeout(resizeTimer);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
      window.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    },
  };
}
