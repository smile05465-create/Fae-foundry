// FAE mist orb renderer (Canvas 2D). No eyes, no avatar: soft layered mist.
import { STATES, blendState } from './states.js';

const TRANSITION_MS = 900;

export class MistOrb {
  constructor(canvas, { reducedMotion = false } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.reducedMotion = reducedMotion;
    this.from = STATES.idle;
    this.to = STATES.idle;
    this.transitionStart = 0;
    this.t0 = performance.now();
    this.wisps = Array.from({ length: 14 }, (_, i) => ({
      angle: (i / 14) * Math.PI * 2,
      radius: 0.35 + Math.random() * 0.35,
      size: 0.35 + Math.random() * 0.3,
      drift: 0.4 + Math.random() * 0.8,
      phase: Math.random() * Math.PI * 2,
    }));
    this.resize = this.resize.bind(this);
    window.addEventListener('resize', this.resize);
    this.resize();
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = rect.width; this.h = rect.height;
  }

  setState(name) {
    const now = performance.now();
    this.from = this.current(now);
    this.to = STATES[name];
    this.transitionStart = now;
  }

  setReducedMotion(v) { this.reducedMotion = v; }
  // 0..1 burst while she speaks (driven by word boundaries); decays on its own.
  kick(amount = 1) { this.level = Math.min(1, (this.level || 0) + amount * 0.6); }

  current(now) {
    const t = this.reducedMotion ? 1 : (now - this.transitionStart) / TRANSITION_MS;
    const eased = t >= 1 ? 1 : 1 - Math.pow(1 - t, 3);
    return blendState(this.from, this.to, eased);
  }

  loop(now) {
    const s = this.current(now);
    const time = this.reducedMotion ? 0 : (now - this.t0) / 1000;
    const { ctx, w, h } = this;
    const cx = w / 2, cy = h / 2;
    const base = Math.min(w, h) * 0.22 * s.spread;
    this.level = (this.level || 0) * 0.92;
    const breathe = 1 + Math.sin(time * 2 * s.speed) * s.pulse + (this.reducedMotion ? 0 : this.level * 0.08);
    const bob = this.reducedMotion ? 0 : Math.sin(time * 0.8) * base * 0.06;

    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';

    // outer glow
    const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
    let g = ctx.createRadialGradient(cx, cy + bob, 0, cx, cy + bob, base * 2.6 * breathe);
    g.addColorStop(0, rgba(s.glow, 0.35));
    g.addColorStop(1, rgba(s.glow, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // drifting mist wisps
    for (const p of this.wisps) {
      const a = p.angle + time * 0.25 * s.speed * p.drift;
      const r = base * p.radius * (1 + Math.sin(time * p.drift + p.phase) * 0.15);
      const x = cx + Math.cos(a) * r;
      const y = cy + bob + Math.sin(a) * r * 0.85;
      const size = base * p.size * breathe;
      g = ctx.createRadialGradient(x, y, 0, x, y, size);
      g.addColorStop(0, rgba(s.core, 0.22));
      g.addColorStop(1, rgba(s.core, 0));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fill();
    }

    // soft core
    g = ctx.createRadialGradient(cx, cy + bob, 0, cx, cy + bob, base * breathe);
    g.addColorStop(0, rgba([255, 255, 255], 0.55));
    g.addColorStop(0.35, rgba(s.core, 0.45));
    g.addColorStop(1, rgba(s.core, 0));
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy + bob, base * breathe, 0, Math.PI * 2); ctx.fill();

    // glowing rim (like the reference image): cyan to violet
    const rimR = base * 1.25 * breathe;
    const rim = ctx.createLinearGradient(cx - rimR, cy - rimR, cx + rimR, cy + rimR);
    rim.addColorStop(0, rgba([90, 230, 255], 0.55));
    rim.addColorStop(0.5, rgba(s.core, 0.35));
    rim.addColorStop(1, rgba([200, 120, 255], 0.5));
    ctx.strokeStyle = rim; ctx.lineWidth = Math.max(1.5, base * 0.035);
    ctx.shadowColor = rgba(s.glow, 0.9); ctx.shadowBlur = base * (0.25 + this.level * 0.3);
    ctx.beginPath(); ctx.arc(cx, cy + bob, rimR, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.globalCompositeOperation = 'source-over';
    requestAnimationFrame(this.loop);
  }
}
