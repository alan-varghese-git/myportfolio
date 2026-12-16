import { PROFILE, SCENES, type SceneShapeType } from '../data/portfolioData';

type RGB = [number, number, number];

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  s: number;
  z: number;
  idx: number;
}

interface DustMote {
  x: number;
  y: number;
  v: number;
}

export interface TextTransitionState {
  from: number;
  to: number;
  progress: number;
}

export interface ParticleFieldController {
  setTheme: (isLight: boolean) => void;
  goTo: (index: number) => void;
  getProgress: () => number;
  getTextTransition: () => TextTransitionState;
  isCalm: () => boolean;
  destroy: () => void;
}

export interface ParticleFieldOptions {
  canvas: HTMLCanvasElement;
  trackEl: HTMLElement;
  navEl: HTMLElement | null;
  getSections: () => HTMLElement[];
  onActiveIndexChange: (index: number) => void;
  onLayoutChange?: () => void;
  initialLight: boolean;
}

const WHITE: RGB = [255, 255, 255];
const BLACK: RGB = [0, 0, 0];
const BASE_DIM = 480;
const OFF = 640; // High-resolution offscreen rasterizer (1.78x more pixel samples than 480)
const BG_START = 0.06;
const BG_END = 0.62;
const TEXT_SWAP_DURATION = 280; // Crisp, fast 280ms text split-and-join morph while scrolling
const PER = 1.45;
const FONT = 'Figtree, system-ui, -apple-system, sans-serif';
const MONO = 'ui-monospace, SFMono-Regular, Menlo, monospace';

function hex2rgb(hex: string): RGB {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

function rgbStr(c: RGB): string {
  return `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
}

function smootherstep(u: number): number {
  const x = u < 0 ? 0 : u > 1 ? 1 : u;
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function easeBg(t: number): number {
  const u = (t - BG_START) / (BG_END - BG_START);
  return smootherstep(u);
}

function makeBands(isLight: boolean): RGB[][] {
  return SCENES.map((scene) => {
    const custom = isLight ? scene.bandColorsLight : scene.bandColorsDark;
    if (custom) {
      return custom.map((hex) => hex2rgb(hex));
    }
    const base = hex2rgb(isLight ? scene.colorLight : scene.colorDark);
    if (isLight) {
      return [
        base,
        mixRgb(base, BLACK, 0.25),
        mixRgb(base, WHITE, 0.32),
        mixRgb(base, BLACK, 0.5),
      ];
    }
    return [
      base,
      mixRgb(base, WHITE, 0.42),
      mixRgb(base, BLACK, 0.45),
      mixRgb(base, WHITE, 0.78),
    ];
  });
}

function centrePool(pool: number[][], centerY: boolean): number[][] {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < pool.length; i++) {
    const vx = pool[i][0];
    const vy = pool[i][1];
    if (vx < minX) minX = vx;
    if (vx > maxX) maxX = vx;
    if (vy < minY) minY = vy;
    if (vy > maxY) maxY = vy;
  }
  const hasX = Number.isFinite(minX) && Number.isFinite(maxX) && maxX - minX >= 1e-6;
  const hasY = centerY && Number.isFinite(minY) && Number.isFinite(maxY) && maxY - minY >= 1e-6;
  const midX = hasX ? (minX + maxX) / 2 : 0;
  const midY = hasY ? (minY + maxY) / 2 : 0;
  for (let i = 0; i < pool.length; i++) {
    if (hasX) pool[i][0] -= midX;
    if (hasY) pool[i][1] -= midY;
  }
  return pool;
}

export function createParticleField(opts: ParticleFieldOptions): ParticleFieldController {
  const { canvas, trackEl, navEl, getSections, onActiveIndexChange, onLayoutChange } = opts;
  const rawCtx = canvas.getContext('2d');
  if (!rawCtx) {
    return {
      setTheme: () => {},
      goTo: () => {},
      getProgress: () => 0,
      getTextTransition: () => ({ from: 0, to: 0, progress: 1 }),
      isCalm: () => false,
      destroy: () => {},
    };
  }
  const ctx: CanvasRenderingContext2D = rawCtx;

  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  let calm = mq.matches;
  let light = opts.initialLight;
  let destroyed = false;

  const MAX = SCENES.length - 1;
  let W = 0;
  let H = 0;
  let navH = 0;
  let DPR = 1;
  let target = 0;
  let p = 0;
  let navAt = -1;
  let textFrom = 0;
  let textTo = 0;
  let textStart = 0;
  let textProgress = 1;
  let raf = 0;
  let glideRaf = 0;
  let mx = -1e5;
  let my = -1e5;
  let lx = 0;
  let ly = 0;
  let time = 0;
  let lastT = 0;
  let booted = false;
  let resizeTimer: number | undefined;
  let bootFallbackTimer: number | undefined;

  const isTouch =
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia('(pointer: coarse)').matches;

  const isMobileScreen = window.innerWidth < 700;
  const N = isMobileScreen ? (isTouch ? 7200 : 8400) : window.innerWidth < 1200 ? 14000 : 18000;

  const particles: Particle[] = [];
  const bands: Particle[][] = [[], [], [], []];
  const initW = document.documentElement.clientWidth || window.innerWidth;
  const initH = window.innerHeight;
  for (let i = 0; i < N; i++) {
    const pt: Particle = {
      x: Math.random() * initW,
      y: Math.random() * initH,
      vx: 0,
      vy: 0,
      s: Math.random() * 0.52 + 0.48,
      z: Math.random() * 7,
      idx: i * 3,
    };
    particles.push(pt);
    const r = Math.random();
    bands[r < 0.45 ? 0 : r < 0.75 ? 1 : r < 0.93 ? 2 : 3].push(pt);
  }

  let BANDS = makeBands(light);

  const dustCount = isMobileScreen && isTouch ? 120 : 260;
  const dust: DustMote[] = [];
  for (let d0 = 0; d0 < dustCount; d0++) {
    dust.push({
      x: Math.random(),
      y: Math.random(),
      v: Math.random() * 0.7 + 0.3,
    });
  }

  // High-res offscreen shape rasterizer (scaled cleanly from 480 design coords to 640px)
  const off = document.createElement('canvas');
  off.width = off.height = OFF;
  const g = off.getContext('2d', { willReadFrequently: true })!;
  const SCALE = OFF / BASE_DIM;

  function beginShape() {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, OFF, OFF);
    g.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  }

  function raster(): number[][] {
    const d = g.getImageData(0, 0, OFF, OFF).data;
    const out: number[][] = [];
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 140) {
        const q = i >> 2;
        out.push([(q % OFF) / (OFF / 2) - 1, ((q / OFF) | 0) / (OFF / 2) - 1]);
      }
    }
    return out;
  }

  function fitFont(txt: string, fam: string, maxW: number, maxH: number, weight: number) {
    let size = 420;
    for (; size > 40; size -= 6) {
      g.font = `${weight} ${size}px ${fam}`;
      if (g.measureText(txt).width <= maxW && size * 0.72 <= maxH) break;
    }
    g.font = `${weight} ${size}px ${fam}`;
  }

  function drawLetter() {
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitFont('A', FONT, 360, 350, 600);
    g.fillText('A', BASE_DIM / 2, BASE_DIM / 2);
  }

  function drawCode() {
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    fitFont('</>', MONO, 400, 230, 600);
    g.fillText('</>', BASE_DIM / 2, BASE_DIM / 2);
  }

  function drawScan() {
    const c = BASE_DIM / 2;
    const r = 118;
    const L = 58;
    g.strokeStyle = '#fff';
    g.lineWidth = 10;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    const corners: [number, number][] = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];
    corners.forEach(([sx, sy]) => {
      g.beginPath();
      g.moveTo(c + sx * r, c + sy * (r - L));
      g.lineTo(c + sx * r, c + sy * r);
      g.lineTo(c + sx * (r - L), c + sy * r);
      g.stroke();
    });
    g.beginPath();
    g.arc(c, c - 42, 46, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    g.arc(c, c + 116, 96, Math.PI + 0.28, -0.28);
    g.stroke();
  }

  function drawBolt() {
    g.strokeStyle = '#fff';
    g.lineWidth = 15;
    g.lineJoin = 'round';
    g.beginPath();
    const pts: [number, number][] = [
      [284, 34],
      [110, 252],
      [206, 252],
      [166, 436],
      [344, 190],
      [240, 190],
    ];
    pts.forEach((q, i) => {
      if (i) g.lineTo(q[0], q[1]);
      else g.moveTo(q[0], q[1]);
    });
    g.closePath();
    g.stroke();
  }

  function drawFolder() {
    g.strokeStyle = '#fff';
    g.lineWidth = 14;
    g.lineJoin = 'round';
    g.beginPath();
    const pts: [number, number][] = [
      [46, 138],
      [176, 138],
      [212, 178],
      [434, 178],
      [434, 384],
      [46, 384],
    ];
    pts.forEach((q, i) => {
      if (i) g.lineTo(q[0], q[1]);
      else g.moveTo(q[0], q[1]);
    });
    g.closePath();
    g.stroke();
  }

  function drawBook() {
    g.strokeStyle = '#fff';
    g.lineWidth = 13;
    g.lineJoin = 'round';
    g.beginPath();
    const pts: [number, number][] = [
      [240, 116],
      [48, 82],
      [48, 358],
      [240, 398],
      [432, 358],
      [432, 82],
    ];
    pts.forEach((q, i) => {
      if (i) g.lineTo(q[0], q[1]);
      else g.moveTo(q[0], q[1]);
    });
    g.closePath();
    g.stroke();
    g.beginPath();
    g.moveTo(240, 116);
    g.lineTo(240, 398);
    g.stroke();
  }

  function drawQr() {
    const M = 21;
    const span = 380;
    const cell = span / M;
    const ox = (BASE_DIM - span) / 2;
    const oy = ox;
    g.fillStyle = '#fff';
    const mod = (cx: number, cy: number) => {
      g.fillRect(ox + cx * cell + 1.3, oy + cy * cell + 1.3, cell - 2.6, cell - 2.6);
    };
    const finder = (fx: number, fy: number) => {
      for (let i = 0; i < 7; i++) {
        for (let j = 0; j < 7; j++) {
          const ring = i === 0 || i === 6 || j === 0 || j === 6;
          const core = i >= 2 && i <= 4 && j >= 2 && j <= 4;
          if (ring || core) mod(fx + i, fy + j);
        }
      }
    };
    finder(0, 0);
    finder(M - 7, 0);
    finder(0, M - 7);
    let seed = 20261215;
    const rnd = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let y = 0; y < M; y++) {
      for (let x = 0; x < M; x++) {
        if (x < 8 && y < 8) continue;
        if (x >= M - 8 && y < 8) continue;
        if (x < 8 && y >= M - 8) continue;
        if (rnd() > 0.5) mod(x, y);
      }
    }
  }

  function gridPoints(): number[][] {
    const out: number[][] = [];
    const horizon = -0.3;
    const kk = 0.95;
    for (let X = -4.5; X <= 4.5001; X += 0.5) {
      for (let Z = 1.1; Z <= 9; Z += 0.055) {
        const sx = (X / Z) * 1.5;
        const sy = horizon + kk / Z + Math.sin(X * 1.3 + Z * 0.8) * 0.013;
        if (Math.abs(sx) < 1.15 && sy < 1.15) out.push([sx, sy]);
      }
    }
    for (let Z = 1.1; Z <= 9; Z += 0.55) {
      for (let X = -4.5; X <= 4.5; X += 0.036) {
        const sx = (X / Z) * 1.5;
        const sy = horizon + kk / Z;
        if (Math.abs(sx) < 1.15) out.push([sx, sy]);
      }
    }
    return out;
  }

  function spherePoints(): number[][] {
    const out: number[][] = [];
    for (let lat = -1.25; lat <= 1.2501; lat += 0.18) {
      const y = Math.sin(lat);
      const r = Math.cos(lat);
      for (let a = 0; a < 6.2832; a += 0.036) {
        out.push([r * Math.cos(a), y, r * Math.sin(a)]);
      }
    }
    for (let lon = 0; lon < Math.PI; lon += Math.PI / 9) {
      for (let a = -1.45; a <= 1.4501; a += 0.036) {
        const y = Math.sin(a);
        const r = Math.cos(a);
        out.push([r * Math.cos(lon), y, r * Math.sin(lon)]);
      }
    }
    return out;
  }

  const logoImg = new Image();
  let logoBuckets: [number[][], number[][], number[][], number[][]] | null = null;

  function buildLogoBuckets(): [number[][], number[][], number[][], number[][]] | null {
    if (!logoImg.complete || !logoImg.naturalWidth) return null;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, OFF, OFF);
    const ratio = Math.min(OFF / logoImg.naturalWidth, OFF / logoImg.naturalHeight);
    const w = logoImg.naturalWidth * ratio;
    const h = logoImg.naturalHeight * ratio;
    g.drawImage(logoImg, (OFF - w) / 2, (OFF - h) / 2, w, h);

    const d = g.getImageData(0, 0, OFF, OFF).data;
    const b0: number[][] = []; // Vivid crimson red (right leg, slash, top apex, barbs)
    const b1: number[][] = []; // Metallic charcoal-silver (left leg camo)
    const b2: number[][] = []; // Deep crimson red (red shadows & distressed outer ring)
    const b3: number[][] = []; // Crisp silver-white highlights (metallic edge glints)

    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 90) continue;
      const r = d[i];
      const gr = d[i + 1];
      const bl = d[i + 2];
      const lum = r * 0.299 + gr * 0.587 + bl * 0.114;
      const redness = r - Math.max(gr, bl);
      if (r < 24 && lum < 20) continue;

      const q = i >> 2;
      const nx = (q % OFF) / (OFF / 2) - 1;
      const ny = ((q / OFF) | 0) / (OFF / 2) - 1;

      if (redness > 45 && r > 90) {
        b0.push([nx, ny]);
      } else if (redness <= 45 && lum > 138) {
        b3.push([nx, ny]);
      } else if (redness <= 45 && lum >= 22) {
        b1.push([nx, ny]);
      } else if (redness > 24 && r >= 44) {
        b2.push([nx, ny]);
      }
    }

    const core = [...b0, ...b1, ...b3];
    if (core.length < 100) return null;

    // Center all 4 color buckets together using the solid A body's bounding box
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < core.length; i++) {
      const vx = core[i][0];
      const vy = core[i][1];
      if (vx < minX) minX = vx;
      if (vx > maxX) maxX = vx;
      if (vy < minY) minY = vy;
      if (vy > maxY) maxY = vy;
    }
    const midX = (minX + maxX) / 2;
    const midY = (minY + maxY) / 2;
    const halfSpan = Math.max(maxX - minX, maxY - minY) / 2 || 1;
    const normScale = 0.92 / halfSpan;

    const normalize = (arr: number[][]): number[][] =>
      arr.map(([vx, vy]) => [(vx - midX) * normScale, (vy - midY) * normScale]);

    const n0 = normalize(b0);
    const n1 = normalize(b1);
    const n2 = normalize(b2);
    const n3 = normalize(b3);
    const nCore = [...n0, ...n1, ...n3];

    return [
      n0.length ? n0 : nCore,
      n1.length ? n1 : nCore,
      n2.length ? n2 : n0.length ? n0 : nCore,
      n3.length ? n3 : n1.length ? n1 : nCore,
    ];
  }

  const portraitImg = new Image();
  function portraitPoints(): number[][] | null {
    if (!portraitImg.complete || !portraitImg.naturalWidth) return null;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, OFF, OFF);
    g.save();
    g.beginPath();
    g.arc(OFF / 2, OFF / 2, OFF / 2 - 16, 0, Math.PI * 2);
    g.clip();
    const ratio = Math.max(OFF / portraitImg.naturalWidth, OFF / portraitImg.naturalHeight);
    const w = portraitImg.naturalWidth * ratio;
    const h = portraitImg.naturalHeight * ratio;
    g.drawImage(portraitImg, (OFF - w) / 2, (OFF - h) / 2, w, h);
    g.restore();
    const d = g.getImageData(0, 0, OFF, OFF).data;
    const out: number[][] = [];
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 90) continue;
      const lum = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
      if (lum > 46) {
        const q = i >> 2;
        out.push([(q % OFF) / (OFF / 2) - 1, ((q / OFF) | 0) / (OFF / 2) - 1]);
      }
    }
    return out.length > 60 ? out : null;
  }

  const SHAPES: Partial<Record<SceneShapeType, () => void>> = {
    letter: drawLetter,
    code: drawCode,
    scan: drawScan,
    bolt: drawBolt,
    folder: drawFolder,
    book: drawBook,
    qr: drawQr,
  };

  const pools: (number[][] | null)[] = new Array(SCENES.length).fill(null);
  let targetTables: Float32Array[] = [];

  function buildShapes() {
    logoBuckets = buildLogoBuckets();
    SCENES.forEach((scene, i) => {
      if (scene.shape === 'letter' && logoBuckets) {
        pools[i] = [...logoBuckets[0], ...logoBuckets[1], ...logoBuckets[2], ...logoBuckets[3]];
        return;
      }
      let pool: number[][];
      const shouldCenterY = scene.shape !== 'grid' && scene.shape !== 'sphere';
      if (scene.shape === 'grid') {
        pool = gridPoints();
      } else if (scene.shape === 'sphere') {
        pool = spherePoints();
      } else if (scene.shape === 'portrait') {
        pool = portraitPoints() || pools[0] || gridPoints();
      } else {
        beginShape();
        SHAPES[scene.shape]?.();
        pool = raster();
      }
      pools[i] = centrePool(pool, shouldCenterY);
    });
  }

  function assignAll() {
    const usableH = Math.max(1, H - navH);
    const m = Math.min(W, usableH);
    const mobile = W < 700;

    // Shuffle particle order once per scene so stratified sampling maps smoothly without banding
    const order = new Uint32Array(N);
    for (let i = 0; i < N; i++) order[i] = i;

    targetTables = SCENES.map((scene, i) => {
      const pool = pools[i] || [[0, 0]];
      const S =
        m *
        (mobile
          ? scene.kMobile != null
            ? scene.kMobile
            : scene.k * (scene.wide ? 1 : 1.32)
          : scene.k);
      const oy =
        (mobile
          ? scene.oyMobile != null
            ? scene.oyMobile
            : scene.oy || 0
          : scene.oy || 0) * m;

      const arr = new Float32Array(N * 3);

      // Assign color-matched particles per band for the two-tone crimson & silver A logo
      if (scene.shape === 'letter' && logoBuckets) {
        for (let b = 0; b < 4; b++) {
          const band = bands[b];
          const bPool = logoBuckets[b];
          const bLen = bPool.length;
          const bCount = band.length;
          const bStep = bLen / Math.max(1, bCount);

          const bOrder = new Uint32Array(bCount);
          for (let k = 0; k < bCount; k++) bOrder[k] = k;
          for (let k = bCount - 1; k > 0; k--) {
            const j = (Math.random() * (k + 1)) | 0;
            const tmp = bOrder[k];
            bOrder[k] = bOrder[j];
            bOrder[j] = tmp;
          }

          for (let n = 0; n < bCount; n++) {
            const pt = band[bOrder[n]];
            const q =
              bLen >= bCount
                ? bPool[
                    Math.floor(n * bStep) + ((Math.random() * Math.max(1, Math.floor(bStep))) | 0)
                  ] || bPool[n % bLen]
                : bPool[n % bLen];
            arr[pt.idx] = q[0] * S;
            arr[pt.idx + 1] = q[1] * S + oy;
            arr[pt.idx + 2] = (Math.random() - 0.5) * S * 0.24;
          }
        }
        return arr;
      }

      // Fisher-Yates shuffle particle slot assignment for organic cross-scene morph trajectories
      for (let k = N - 1; k > 0; k--) {
        const j = (Math.random() * (k + 1)) | 0;
        const tmp = order[k];
        order[k] = order[j];
        order[j] = tmp;
      }

      const len = pool.length;
      const step = len / N;
      for (let n = 0; n < N; n++) {
        const slot = order[n];
        const q =
          len >= N
            ? pool[Math.floor(n * step) + ((Math.random() * Math.max(1, Math.floor(step))) | 0)] ||
              pool[n % len]
            : pool[n % len];
        arr[slot * 3] = q[0] * S;
        arr[slot * 3 + 1] = q[1] * S + oy;
        arr[slot * 3 + 2] = q[2] != null ? q[2] * S : (Math.random() - 0.5) * S * 0.24;
      }
      return arr;
    });
  }

  function setNavVar() {
    const nextNavH = window.innerWidth <= 980 && navEl ? navEl.offsetHeight : 0;
    const changed = nextNavH !== navH;
    navH = nextNavH;
    document.documentElement.style.setProperty('--navh', `${navH}px`);
    if (changed) onLayoutChange?.();
  }

  function resize(forceReassign = true) {
    DPR = Math.min(window.devicePixelRatio || 1, isTouch && window.innerWidth < 700 ? 2 : 2.5);
    const rect = canvas.getBoundingClientRect();
    const nextW = rect.width || document.documentElement.clientWidth || window.innerWidth;
    const nextH = rect.height || window.innerHeight;
    const widthChanged = Math.abs(nextW - W) > 2;
    const bigHeightChange = Math.abs(nextH - H) > 160;
    W = nextW;
    H = nextH;
    canvas.width = Math.max(1, Math.round(W * DPR));
    canvas.height = Math.max(1, Math.round(H * DPR));
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = light ? '#f4f4f1' : '#000';
    ctx.fillRect(0, 0, W, H);
    if (booted && (forceReassign || widthChanged || bigHeightChange)) {
      assignAll();
    }
  }

  // Stable viewport height probe (fallback when innerHeight is unavailable)
  const vhProbe = document.createElement('div');
  vhProbe.style.cssText =
    'position:fixed;left:0;top:0;width:0;height:100vh;visibility:hidden;pointer-events:none';
  document.body.appendChild(vhProbe);
  const lvh = () => vhProbe.offsetHeight || window.innerHeight || 1;

  function readScroll() {
    const vh = window.innerHeight || lvh();
    const max = document.documentElement.scrollHeight - vh;
    if (max <= 0) {
      target = 0;
      return;
    }
    const v = ((window.scrollY || window.pageYOffset || 0) / max) * MAX;
    target = v < 0 ? 0 : v > MAX ? MAX : v;
  }

  function drawDust() {
    ctx.fillStyle = light ? '#64748b' : '#cfd8ff';
    for (let i = 0; i < dust.length; i++) {
      const d = dust[i];
      const move = calm ? 0 : time * d.v;
      let x = d.x * W + Math.sin(move * 0.0006 + i) * 18;
      let y = (((d.y * H - move * 0.012) % H) + H) % H;
      ctx.globalAlpha =
        (light ? 0.09 : 0.12) + d.v * (light ? 0.18 : 0.3) * (0.6 + 0.4 * Math.sin(move * 0.002 + i));
      if (!calm) {
        x += lx * 30 * d.v;
        y += ly * 20 * d.v;
        const ex = x - mx;
        const ey = y - my;
        const ed = Math.sqrt(ex * ex + ey * ey);
        if (ed < 110 && ed > 0) {
          x += (ex / ed) * (110 - ed) * 0.45;
          y += (ey / ed) * (110 - ed) * 0.45;
        }
      }
      ctx.fillRect(x, y, d.v * 1.6, d.v * 1.6);
    }
  }

  function draw() {
    ctx.globalAlpha = 1;
    ctx.fillStyle = calm
      ? light
        ? '#f4f4f1'
        : '#000'
      : light
        ? 'rgba(244,244,241,0.42)'
        : 'rgba(0,0,0,0.42)';
    ctx.fillRect(0, 0, W, H);
    drawDust();

    if (!targetTables.length) return;

    const i0 = Math.floor(p);
    const i1 = i0 + 1 > MAX ? MAX : i0 + 1;
    const f = easeBg(p - i0);
    const A = targetTables[i0];
    const B = targetTables[i1];
    const dimA = SCENES[i0].alpha || 1;
    const dimB = SCENES[i1].alpha || 1;
    const dim = dimA + (dimB - dimA) * f;

    const on = !calm && mx > -1e4;
    lx += ((on ? (mx / W) * 2 - 1 : 0) - lx) * 0.05;
    ly += ((on ? (my / H) * 2 - 1 : 0) - ly) * 0.05;

    const sway = Math.sin(time * 0.00045) * 0.012;
    const ca = Math.cos(sway);
    const sa = Math.sin(sway);
    const usableH = Math.max(1, H - navH);
    const cx = W / 2;
    const cy = usableH / 2 + (calm ? 0 : Math.sin(time * 0.0008) * 6);
    const persp = Math.min(W, usableH) * 1.6;
    const narrow = W < 700;
    const fadeRx = narrow ? Math.min(130, W * 0.33) : 270;
    const fadeRy = narrow ? 64 : 95;
    const fadeFloor = narrow ? 0.38 : 0.22;
    const sizeScale = narrow ? 1.35 : 1;

    for (let b = 0; b < 4; b++) {
      const cA = BANDS[i0][b];
      const cB = BANDS[i1][b];
      ctx.fillStyle = rgbStr(mixRgb(cA, cB, f));
      const band = bands[b];
      for (let n = 0; n < band.length; n++) {
        const pt = band[n];
        const idx = pt.idx;
        const ax = A[idx];
        const ay = A[idx + 1];
        const az = A[idx + 2];
        const tx = ax + (B[idx] - ax) * f;
        const ty = ay + (B[idx + 1] - ay) * f;
        const tz = az + (B[idx + 2] - az) * f;

        const X = tx * ca - ty * sa;
        const Y = tx * sa + ty * ca;
        const kk = 1 + (tz * 0.7) / persp;
        const gx = cx + X * kk + Math.sin(time * 0.0011 + pt.z) * (pt.z > 6.5 ? 18 : 3.2);
        const gy = cy + Y * kk + Math.cos(time * 0.0009 + pt.z) * (pt.z > 6.5 ? 18 : 3.2);

        if (calm) {
          pt.x = gx;
          pt.y = gy;
        } else {
          pt.vx += (gx - pt.x) * 0.022;
          pt.vy += (gy - pt.y) * 0.022;
          const dx = pt.x - mx;
          const dy = pt.y - my;
          const d2 = dx * dx + dy * dy;
          if (d2 < 8100) {
            const r2 = 1 - d2 / 8100;
            const ff = (r2 * r2 * 1.1) / (Math.sqrt(d2) + 1);
            pt.vx -= dy * ff * 0.6;
            pt.vy += dx * ff * 0.6;
            pt.vx += dx * ff;
            pt.vy += dy * ff;
          }
          pt.vx *= 0.84;
          pt.vy *= 0.84;
          pt.x += pt.vx;
          pt.y += pt.vy;
        }

        const ex2 = (pt.x - cx) / fadeRx;
        const ey2 = (pt.y - cy) / fadeRy;
        const e = ex2 * ex2 + ey2 * ey2;
        const fade = e < 1 ? fadeFloor + (1 - fadeFloor) * e : 1;
        const baseAlpha = narrow ? 0.58 + pt.s * 0.42 : 0.34 + pt.s * 0.34;
        const al = Math.min(1, baseAlpha * dim * fade);
        if (al < 0.05) continue;
        ctx.globalAlpha = al;
        const ds = pt.s * sizeScale;
        ctx.fillRect(pt.x, pt.y, ds, ds);
      }
    }
    ctx.globalAlpha = 1;
  }

  const lastOpacities = new WeakMap<HTMLElement, number>();

  function syncLayers(now: number) {
    const sections = getSections();

    // Determine desired scene with subtle hysteresis so text swaps right as the next background shape appears
    let desired = textTo;
    if (p >= textTo + 0.54) {
      desired = Math.min(MAX, Math.round(p));
    } else if (p <= textTo - 0.54) {
      desired = Math.max(0, Math.round(p));
    }

    if (desired !== textTo) {
      if (calm) {
        textFrom = desired;
        textTo = desired;
        textProgress = 1;
      } else {
        textFrom = textTo;
        textTo = desired;
        textStart = now;
        textProgress = 0;
      }
    }

    if (textProgress < 1) {
      textProgress = Math.min(1, (now - textStart) / TEXT_SWAP_DURATION);
    }

    const tr = textProgress;
    for (let k = 0; k < sections.length; k++) {
      const s = sections[k];
      let o = 0;

      if (tr >= 1 || textFrom === textTo) {
        o = k === textTo ? 1 : 0;
      } else if (k === textFrom) {
        o = tr < 0.25 ? 1 - smootherstep(tr / 0.25) : 0;
      } else if (k === textTo) {
        o = tr > 0.72 ? smootherstep((tr - 0.72) / 0.28) : 0;
      }

      if (o <= 0.001) {
        if (s.classList.contains('on')) {
          s.classList.remove('on');
          s.style.opacity = '0';
          lastOpacities.set(s, 0);
        }
      } else {
        if (!s.classList.contains('on')) s.classList.add('on');
        if (lastOpacities.get(s) !== o) {
          lastOpacities.set(s, o);
          s.style.opacity = o.toFixed(3);
        }
      }
    }

    if (textTo !== navAt) {
      navAt = textTo;
      onActiveIndexChange(textTo);
    }
  }

  function tick(t: number) {
    if (destroyed) return;
    if (document.hidden) {
      raf = 0;
      return;
    }
    time = t || performance.now();
    const dt = lastT ? Math.min(64, time - lastT) : 16.7;
    lastT = time;
    if (calm) {
      p = target;
    } else {
      p += (target - p) * (1 - Math.pow(isTouch ? 0.96 : 0.952, dt / 16.7));
    }
    if (Math.abs(target - p) < 0.0004) p = target;
    draw();
    syncLayers(time);
    raf = requestAnimationFrame(tick);
  }

  function nowIndex() {
    const max = document.documentElement.scrollHeight - (window.innerHeight || lvh());
    return Math.round((window.scrollY / Math.max(1, max)) * MAX);
  }

  function cancelGlide() {
    if (glideRaf) {
      cancelAnimationFrame(glideRaf);
      glideRaf = 0;
    }
  }

  function goTo(index: number) {
    const max = document.documentElement.scrollHeight - (window.innerHeight || lvh());
    const clamped = Math.max(0, Math.min(MAX, index));
    const from = window.scrollY;
    const to = (clamped / MAX) * max;
    cancelGlide();
    if (calm || Math.abs(to - from) < 2) {
      window.scrollTo(0, to);
      return;
    }
    let t0: number | null = null;
    const dist = Math.min(4, Math.abs(clamped - nowIndex()));
    const dur = isTouch ? 950 + 180 * dist : 2100 + 280 * dist;
    const step = (t: number) => {
      if (destroyed) return;
      if (t0 === null) t0 = t;
      const k = Math.min(1, (t - t0) / dur);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      window.scrollTo(0, from + (to - from) * e);
      if (k < 1) {
        glideRaf = requestAnimationFrame(step);
      } else {
        glideRaf = 0;
      }
    };
    glideRaf = requestAnimationFrame(step);
  }

  const onScroll = () => readScroll();
  const onResize = () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      const prevW = W;
      const prevH = H;
      setNavVar();
      resize(false);
      readScroll();
      // Ignore small vertical-only iOS Safari address bar height changes
      const realResize = Math.abs(W - prevW) > 2 || Math.abs(H - prevH) > 160;
      if (realResize) {
        onLayoutChange?.();
      }
      if (calm) {
        p = target;
        draw();
        syncLayers(performance.now());
      }
    }, 150);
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
    if (!document.hidden && booted && !destroyed && !raf) {
      lastT = 0;
      raf = requestAnimationFrame(tick);
    }
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (document.body.dataset.modalOpen === 'true') return;
    if (e.key === 'ArrowDown' || e.key === 'PageDown') {
      e.preventDefault();
      goTo(Math.round(target) + 1);
    } else if (e.key === 'ArrowUp' || e.key === 'PageUp') {
      e.preventDefault();
      goTo(Math.round(target) - 1);
    }
  };
  const onMqChange = () => {
    calm = mq.matches;
    document.body.classList.toggle('still', calm);
    if (calm) {
      p = target;
      textFrom = textTo = Math.round(p);
      textProgress = 1;
      draw();
      syncLayers(performance.now());
    }
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', onResize);
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerEnd, { passive: true });
  window.addEventListener('pointercancel', onPointerEnd, { passive: true });
  window.addEventListener('pointerleave', onPointerLeave);
  window.addEventListener('touchstart', cancelGlide, { passive: true });
  window.addEventListener('wheel', cancelGlide, { passive: true });
  window.addEventListener('keydown', onKeyDown);
  document.addEventListener('visibilitychange', onVisibilityChange);
  document.body.classList.toggle('still', calm);
  if (mq.addEventListener) mq.addEventListener('change', onMqChange);
  else mq.addListener(onMqChange);

  // Set --navh immediately before word-morph sampling begins
  setNavVar();

  const imgReady = new Promise<void>((res) => {
    portraitImg.onload = () => res();
    portraitImg.onerror = () => res();
  });
  portraitImg.src = PROFILE.portraitUrl;

  const logoReady = new Promise<void>((res) => {
    logoImg.onload = () => res();
    logoImg.onerror = () => res();
  });
  logoImg.src = PROFILE.logoUrl;

  function boot() {
    if (booted || destroyed) return;
    booted = true;
    const stepPer = isTouch && window.innerWidth < 700 ? 1.05 : PER;
    trackEl.style.height = `${(MAX * stepPer + 1) * 100}vh`;
    BANDS = makeBands(light);
    setNavVar();
    buildShapes();
    resize(true);
    assignAll();
    readScroll();
    p = target;
    const initialIdx = Math.max(0, Math.min(MAX, Math.round(p)));
    textFrom = initialIdx;
    textTo = initialIdx;
    textProgress = 1;
    syncLayers(performance.now());
    onLayoutChange?.();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
  }

  Promise.all([
    document.fonts ? document.fonts.ready : Promise.resolve(),
    imgReady,
    logoReady,
  ]).then(() => {
    if (destroyed) return;
    if (!booted) {
      boot();
      return;
    }
    buildShapes();
    assignAll();
  });

  bootFallbackTimer = window.setTimeout(() => {
    if (!booted && !destroyed) boot();
  }, 1500);

  return {
    setTheme: (isLight: boolean) => {
      if (light === isLight) return;
      light = isLight;
      BANDS = makeBands(light);
      ctx.fillStyle = light ? '#f4f4f1' : '#000';
      ctx.fillRect(0, 0, W, H);
      if (booted) {
        draw();
        syncLayers(performance.now());
      }
    },
    goTo,
    getProgress: () => p,
    getTextTransition: () => ({ from: textFrom, to: textTo, progress: textProgress }),
    isCalm: () => calm,
    destroy: () => {
      destroyed = true;
      cancelAnimationFrame(raf);
      cancelGlide();
      window.clearTimeout(resizeTimer);
      window.clearTimeout(bootFallbackTimer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerEnd);
      window.removeEventListener('pointercancel', onPointerEnd);
      window.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('touchstart', cancelGlide);
      window.removeEventListener('wheel', cancelGlide);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (mq.removeEventListener) mq.removeEventListener('change', onMqChange);
      else mq.removeListener(onMqChange);
      vhProbe.remove();
    },
  };
}
