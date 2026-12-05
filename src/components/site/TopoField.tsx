import { useEffect, useRef } from 'react';

/**
 * Full-page animated mountain topography (brand "topographic pattern").
 *
 * A smooth height field (rolling peaks and valleys) slowly drifts and morphs; its contour lines are
 * traced every frame with marching squares, so the map flows continuously. A click or a tap (not a scroll)
 * sends a gentle ripple through the terrain from that point. Pauses when the tab is hidden.
 */
interface Ripple { x: number; y: number; t0: number }

// Touch screens get slower, softer, longer ripples; scrolling never starts one.
const TOUCH = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
const RIPPLE_SPEED = TOUCH ? 0.16 : 0.3;   // px per ms
const RIPPLE_LIFE = TOUCH ? 4500 : 3200;   // ms
const RIPPLE_AMP = TOUCH ? 0.18 : 0.28;    // height added at the wave crest
const TAP_SLOP = 10;                        // px a finger may move and still count as a tap
const TAP_TIME = 450;                       // ms
const LEVELS = 15;          // contour lines per map
const FLOW = { x: 9, y: -4 }; // px per second the terrain drifts

/** Terrain height at (x, y) in px, time t in seconds. Roughly in [-1, 1]. */
function height(x: number, y: number, t: number) {
  const s = 1 / 340;
  // Drift the whole terrain, then warp the domain so ridges bend organically.
  const px = (x + FLOW.x * t) * s, py = (y + FLOW.y * t) * s;
  const wx = px + 0.55 * Math.sin(py * 1.7 + t * 0.05), wy = py + 0.55 * Math.sin(px * 1.3 - t * 0.04);
  let h = 0.55 * Math.sin(wx * 1.1 + 0.3) * Math.cos(wy * 0.9 - 0.7);
  h += 0.28 * Math.sin(wx * 2.3 - wy * 1.4 + t * 0.06);
  h += 0.16 * Math.cos(wx * 3.7 + wy * 2.9 - t * 0.05);
  h += 0.08 * Math.sin(wx * 6.1 - wy * 5.3 + t * 0.09);
  return h;
}

export default function TopoField() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const ripples: Ripple[] = [];
    let w = 0, h = 0, cell = 12, cols = 0, rows = 0, field = new Float32Array(0), raf = 0, running = true;
    const start = performance.now();

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const nw = window.innerWidth, nh = window.innerHeight;
      // Phones change the height while scrolling (address bar); keep the tallest size instead of redrawing.
      const sameWidth = nw === w;
      if (sameWidth && nh <= h) return;
      h = sameWidth ? Math.max(nh, h) : nh;
      w = nw;
      canvas!.width = Math.round(w * dpr); canvas!.height = Math.round(h * dpr);
      canvas!.style.width = `${w}px`; canvas!.style.height = `${h}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      cell = w < 640 ? 12 : 15;
      cols = Math.ceil(w / cell) + 1; rows = Math.ceil(h / cell) + 1;
      field = new Float32Array(cols * rows);
    }

    function sample(now: number) {
      const t = (now - start) / 1000;
      for (let i = ripples.length - 1; i >= 0; i--) if (now - ripples[i].t0 > RIPPLE_LIFE) ripples.splice(i, 1);
      for (let j = 0; j < rows; j++) {
        const y = j * cell;
        for (let i = 0; i < cols; i++) {
          const x = i * cell;
          let v = height(x, y, t);
          for (const r of ripples) {
            const age = now - r.t0, d = Math.hypot(x - r.x, y - r.y) - age * RIPPLE_SPEED;
            if (d > -180 && d < 180) {
              const fade = 1 - age / RIPPLE_LIFE;
              v += RIPPLE_AMP * fade * fade * Math.exp(-(d * d) / 5000) * Math.cos(d / 30);
            }
          }
          field[j * cols + i] = v;
        }
      }
    }

    /** Marching squares for one level, appended to the current path. */
    function contour(level: number) {
      const c2 = ctx!;
      for (let j = 0; j < rows - 1; j++) {
        const r0 = j * cols, r1 = r0 + cols, y = j * cell;
        for (let i = 0; i < cols - 1; i++) {
          const a = field[r0 + i], b = field[r0 + i + 1], c = field[r1 + i + 1], d = field[r1 + i];
          const code = (a > level ? 8 : 0) | (b > level ? 4 : 0) | (c > level ? 2 : 0) | (d > level ? 1 : 0);
          if (code === 0 || code === 15) continue;
          const x = i * cell;
          // Edge crossing points (only the ones a case needs are used).
          const tx = x + (cell * (level - a)) / (b - a), ry = y + (cell * (level - b)) / (c - b);
          const bx = x + (cell * (level - d)) / (c - d), ly = y + (cell * (level - a)) / (d - a);
          const X = x + cell, Y = y + cell;
          switch (code) {
            case 1: case 14: c2.moveTo(x, ly); c2.lineTo(bx, Y); break;
            case 2: case 13: c2.moveTo(bx, Y); c2.lineTo(X, ry); break;
            case 3: case 12: c2.moveTo(x, ly); c2.lineTo(X, ry); break;
            case 4: case 11: c2.moveTo(tx, y); c2.lineTo(X, ry); break;
            case 6: case 9: c2.moveTo(tx, y); c2.lineTo(bx, Y); break;
            case 7: case 8: c2.moveTo(x, ly); c2.lineTo(tx, y); break;
            case 5: c2.moveTo(x, ly); c2.lineTo(tx, y); c2.moveTo(bx, Y); c2.lineTo(X, ry); break;
            case 10: c2.moveTo(tx, y); c2.lineTo(X, ry); c2.moveTo(x, ly); c2.lineTo(bx, Y); break;
          }
        }
      }
    }

    function draw(now: number) {
      sample(now);
      ctx!.clearRect(0, 0, w, h);
      const grad = ctx!.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, 'rgb(0,153,208)');    // Electric Cyan
      grad.addColorStop(0.5, 'rgb(91,185,181)'); // Frontier Teal
      grad.addColorStop(1, 'rgb(32,74,145)');    // Frontier Blue
      ctx!.strokeStyle = grad;
      for (let k = 0; k < LEVELS; k++) {
        const level = -0.95 + (1.9 * (k + 0.5)) / LEVELS;
        const major = k % 4 === 1;
        const peak = (k + 1) / LEVELS;            // higher ground reads a little brighter
        ctx!.beginPath();
        contour(level);
        ctx!.globalAlpha = (major ? 0.5 : 0.22) + peak * 0.18;
        ctx!.lineWidth = major ? 1.1 : 0.7;
        ctx!.stroke();
      }
      ctx!.globalAlpha = 1;
    }

    // ~30 fps is plenty for slow terrain and halves the work on phones.
    let last = 0;
    function loop(now: number) {
      if (now - last >= 32) { last = now; draw(now); }
      if (running) raf = requestAnimationFrame(loop);
    }
    // A ripple starts on a tap or click: pointer goes down and up without moving. Scrolls are ignored.
    let down: { id: number; x: number; y: number; t: number } | null = null;
    const typing = (t: EventTarget | null) => t instanceof Element && !!t.closest('input, textarea, select, [contenteditable="true"]');
    function onDown(e: PointerEvent) {
      down = e.isPrimary && !typing(e.target) ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() } : null;
    }
    function onMove(e: PointerEvent) {
      if (down && e.pointerId === down.id && Math.hypot(e.clientX - down.x, e.clientY - down.y) > TAP_SLOP) down = null;
    }
    function onUp(e: PointerEvent) {
      if (!down || e.pointerId !== down.id) return;
      const tap = Math.hypot(e.clientX - down.x, e.clientY - down.y) <= TAP_SLOP && performance.now() - down.t <= TAP_TIME;
      down = null;
      if (!tap) return;
      ripples.push({ x: e.clientX, y: e.clientY, t0: performance.now() });
      if (ripples.length > 4) ripples.shift();
      canvas!.dataset.ripples = String(Number(canvas!.dataset.ripples ?? 0) + 1);   // for tests
    }
    const onCancel = () => { down = null; };   // the browser took over the gesture (scroll / zoom)
    function onVisibility() {
      running = !document.hidden;
      cancelAnimationFrame(raf);
      if (running) raf = requestAnimationFrame(loop);
    }

    resize();
    window.addEventListener('resize', resize);
    window.addEventListener('pointerdown', onDown, { passive: true });
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    window.addEventListener('pointercancel', onCancel, { passive: true });
    window.addEventListener('scroll', onCancel, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    raf = requestAnimationFrame(loop);
    return () => {
      running = false; cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('scroll', onCancel);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return <canvas ref={ref} className="pointer-events-none fixed inset-0 z-0" aria-hidden />;
}
