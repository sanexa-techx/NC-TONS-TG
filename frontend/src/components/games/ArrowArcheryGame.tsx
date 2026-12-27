import React, { useEffect, useRef, useState } from 'react';
import { api } from '../../services/api.js';

interface Props {
  onBack: () => void;
  onFinished: (ncAwarded: number, tonAwarded: string) => void;
  userId?: number | string;
}

export const ArrowArcheryGame: React.FC<Props> = ({ onBack, onFinished, userId }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [arrowsLeft, setArrowsLeft] = useState(8);
  const [score, setScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sessionIdRef = useRef<string>('');

  const playTone = (freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.12, endFreq?: number) => {
    if (mutedRef.current) return;
    try {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return;
      if (!audioCtxRef.current) audioCtxRef.current = new AC();
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, ctx.currentTime);
      if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, ctx.currentTime + dur);
      g.gain.setValueAtTime(vol, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + dur);
    } catch {}
  };

  const stateRef = useRef({
    w: 360,
    h: 460,
    arrows: 8,
    score: 0,
    combo: 0,
    targetY: 220,
    targetDir: 1,
    targetSpeed: 2.6,
    targetR: 35,
    wind: (Math.random() - 0.5) * 0.28,
    aiming: false,
    aimAngle: -0.2,
    aimPower: 14,
    dragStart: null as null | { x: number; y: number },
    arrow: null as null | { x: number; y: number; vx: number; vy: number; trail: Array<{ x: number; y: number }> },
    stuck: [] as Array<{ dy: number; vy: number }>,
    particles: [] as Array<{ x: number; y: number; vx: number; vy: number; life: number; color: string; size: number }>,
    popups: [] as Array<{ x: number; y: number; text: string; color: string; life: number }>,
    windLines: Array.from({ length: 16 }, () => ({ x: Math.random() * 400, y: Math.random() * 500, len: 18 + Math.random() * 24 })),
    shake: 0,
    done: false,
  });

  const fireArrow = (angle: number, power: number) => {
    const st = stateRef.current;
    if (st.arrow || st.arrows <= 0 || st.done) return;
    st.arrows -= 1;
    setArrowsLeft(st.arrows);
    playTone(240, 0.14, 'triangle', 0.14, 520);
    st.arrow = { x: 52, y: st.h * 0.54, vx: Math.cos(angle) * power, vy: Math.sin(angle) * power, trail: [] };
  };

  useEffect(() => {
    api.startGame('game_archery').then((res) => { sessionIdRef.current = res.sessionId; }).catch(() => {});
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(320, Math.floor(r.width * dpr));
      canvas.height = Math.max(380, Math.floor(r.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stateRef.current.w = r.width;
      stateRef.current.h = r.height;
      stateRef.current.targetY = r.height * 0.45;
    };
    resize();
    window.addEventListener('resize', resize);

    const onDown = (e: PointerEvent) => {
      const st = stateRef.current;
      if (st.arrow || st.arrows <= 0 || st.done) return;
      const rect = canvas.getBoundingClientRect();
      st.aiming = true;
      st.dragStart = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    };
    const onMove = (e: PointerEvent) => {
      const st = stateRef.current;
      if (!st.aiming || !st.dragStart) return;
      const rect = canvas.getBoundingClientRect();
      const dx = st.dragStart.x - (e.clientX - rect.left);
      const dy = st.dragStart.y - (e.clientY - rect.top);
      st.aimAngle = Math.max(-0.95, Math.min(0.45, Math.atan2(dy, Math.max(20, dx))));
      st.aimPower = Math.max(9.5, Math.min(18.5, Math.hypot(dx, dy) * 0.13 + 9.5));
    };
    const onUp = () => {
      const st = stateRef.current;
      if (!st.aiming) return;
      st.aiming = false;
      fireArrow(st.aimAngle, st.aimPower);
    };

    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    let raf = 0;
    const loop = () => {
      const st = stateRef.current;
      const { w, h } = st;
      ctx.save();
      if (st.shake > 0.2) {
        ctx.translate((Math.random() - 0.5) * st.shake, (Math.random() - 0.5) * st.shake);
        st.shake *= 0.84;
      }

      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#070b1a');
      sky.addColorStop(0.55, '#131d3b');
      sky.addColorStop(1, '#0b1224');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = 'rgba(30, 41, 59, 0.55)';
      ctx.beginPath();
      ctx.moveTo(0, h); ctx.lineTo(0, h * 0.78); ctx.lineTo(w * 0.3, h * 0.66);
      ctx.lineTo(w * 0.62, h * 0.75); ctx.lineTo(w * 0.88, h * 0.62); ctx.lineTo(w, h * 0.74); ctx.lineTo(w, h);
      ctx.fill();

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.lineWidth = 1.2;
      st.windLines.forEach((wl) => {
        wl.x -= 1.2; wl.y += st.wind * 5.2;
        if (wl.x < -30) wl.x = w + 20;
        if (wl.y < 0) wl.y = h;
        if (wl.y > h) wl.y = 0;
        ctx.beginPath(); ctx.moveTo(wl.x, wl.y); ctx.lineTo(wl.x + wl.len, wl.y + st.wind * 18); ctx.stroke();
      });

      ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
      ctx.fillRect(12, 12, 130, 24);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 11px monospace';
      ctx.fillText(`WIND ${st.wind >= 0 ? '↓' : '↑'} ${Math.abs(st.wind * 10).toFixed(1)} m/s`, 18, 28);

      st.targetY += st.targetDir * st.targetSpeed;
      if (st.targetY < st.targetR + 50 || st.targetY > h - st.targetR - 24) st.targetDir *= -1;
      const tx = w - 44;

      ctx.strokeStyle = 'rgba(148,163,184,0.25)';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(tx + 12, 44); ctx.lineTo(tx + 12, h - 18); ctx.stroke();

      ([
        [st.targetR, '#ef4444'],
        [st.targetR * 0.72, '#ffffff'],
        [st.targetR * 0.46, '#2563eb'],
        [st.targetR * 0.24, '#f59e0b'],
      ] as Array<[number, string]>).forEach(([r, col]) => {
        ctx.beginPath(); ctx.arc(tx, st.targetY, r, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
      });

      st.stuck.forEach((sa) => {
        const sy = st.targetY + sa.dy;
        ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(tx - 24, sy - sa.vy * 1.3); ctx.lineTo(tx, sy); ctx.stroke();
      });

      const bx = 52, by = h * 0.54;
      const pull = st.aiming ? (st.aimPower - 9.5) * 2.2 : 0;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(st.aimAngle);
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(-8, 0, 30, -Math.PI * 0.44, Math.PI * 0.44); ctx.stroke();
      ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, -29); ctx.lineTo(-6 - pull, 0); ctx.lineTo(0, 29); ctx.stroke();
      if (st.aiming) {
        ctx.strokeStyle = '#fde68a'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-6 - pull, 0); ctx.lineTo(26 - pull * 0.5, 0); ctx.stroke();
      }
      ctx.restore();

      if (st.aiming) {
        let px = bx, py = by, pvx = Math.cos(st.aimAngle) * st.aimPower, pvy = Math.sin(st.aimAngle) * st.aimPower;
        for (let i = 0; i < 15; i++) {
          px += pvx * 1.4; pvy += (0.14 + st.wind * 0.25) * 1.4; py += pvy * 1.4;
          ctx.fillStyle = `rgba(253, 224, 71, ${0.75 - i * 0.04})`;
          ctx.beginPath(); ctx.arc(px, py, Math.max(1.5, 3.4 - i * 0.14), 0, Math.PI * 2); ctx.fill();
        }
      }

      if (st.arrow) {
        const a = st.arrow;
        a.trail.push({ x: a.x, y: a.y });
        if (a.trail.length > 14) a.trail.shift();
        a.x += a.vx; a.vy += 0.14 + st.wind * 0.25; a.y += a.vy;

        for (let i = 1; i < a.trail.length; i++) {
          ctx.strokeStyle = `rgba(251, 191, 36, ${(i / a.trail.length) * 0.6})`;
          ctx.lineWidth = (i / a.trail.length) * 3.5;
          ctx.beginPath(); ctx.moveTo(a.trail[i - 1].x, a.trail[i - 1].y); ctx.lineTo(a.trail[i].x, a.trail[i].y); ctx.stroke();
        }

        const ang = Math.atan2(a.vy, a.vx);
        ctx.save(); ctx.translate(a.x, a.y); ctx.rotate(ang);
        ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(-24, 0); ctx.lineTo(4, 0); ctx.stroke();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath(); ctx.moveTo(-24, 0); ctx.lineTo(-30, -5); ctx.lineTo(-20, 0); ctx.lineTo(-30, 5); ctx.fill();
        ctx.restore();

        const dist = Math.hypot(a.x - tx, a.y - st.targetY);
        if (a.x >= tx - 10 && dist <= st.targetR + 5) {
          const bull = dist <= st.targetR * 0.28;
          const pts = bull ? 50 : dist <= st.targetR * 0.55 ? 25 : 10;
          st.combo = bull ? st.combo + 1 : 0;
          const totalPts = pts + (st.combo > 1 ? 20 : 0);
          st.score += totalPts;
          setScore(st.score);
          playTone(bull ? 880 : 420, 0.16, 'triangle', 0.15, bull ? 1174 : 280);
          st.shake = bull ? 9 : 4;
          for (let i = 0; i < (bull ? 24 : 12); i++) {
            const pa = Math.random() * Math.PI * 2;
            const sp = 1.5 + Math.random() * 4.8;
            st.particles.push({ x: tx, y: a.y, vx: Math.cos(pa) * sp, vy: Math.sin(pa) * sp, life: 1, color: bull ? '#fbbf24' : '#38bdf8', size: 2 + Math.random() * 2.5 });
          }
          st.popups.push({ x: tx - 30, y: a.y - 10, text: bull ? `+${totalPts} BULLSEYE!` : `+${totalPts}`, color: bull ? '#fde047' : '#34d399', life: 1 });
          st.stuck.push({ dy: a.y - st.targetY, vy: a.vy });
          if (st.stuck.length > 5) st.stuck.shift();
          st.targetSpeed = Math.min(5.8, st.targetSpeed + 0.35);
          st.targetR = Math.max(20, st.targetR - 1.5);
          st.wind = (Math.random() - 0.5) * 0.42;
          st.arrow = null;
        } else if (a.x > w + 24 || a.y < -30 || a.y > h + 30) {
          playTone(160, 0.14, 'sawtooth', 0.08, 95);
          st.combo = 0;
          st.popups.push({ x: w - 76, y: Math.max(40, Math.min(h - 40, a.y)), text: 'MISS', color: '#f87171', life: 1 });
          st.arrow = null;
        }
        if (!st.arrow && st.arrows <= 0 && !st.done) {
          st.done = true;
          setGameOver(true);
        }
      }

      st.particles = st.particles.filter((p) => p.life > 0.05);
      st.particles.forEach((p) => {
        p.x += p.vx; p.y += p.vy; p.vy += 0.12; p.life *= 0.92;
        ctx.globalAlpha = p.life; ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      });
      ctx.globalAlpha = 1;

      st.popups = st.popups.filter((p) => p.life > 0.04);
      st.popups.forEach((p) => {
        p.y -= 1.1; p.life -= 0.02;
        ctx.globalAlpha = p.life; ctx.fillStyle = p.color; ctx.font = 'bold 14px sans-serif';
        ctx.fillText(p.text, p.x, p.y);
      });
      ctx.globalAlpha = 1;
      ctx.restore();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [userId]);

  const handleClaim = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await api.finishGame(sessionIdRef.current, score, 15);
      onFinished(res.reward?.nc || 65, res.reward?.ton || '0.000025');
    } catch {
      onFinished(65, '0.000025');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col w-full h-full bg-slate-950 text-white">
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-slate-900/95">
        <button onClick={onBack} className="px-3 py-1.5 rounded-xl bg-white/10 text-xs font-bold cursor-pointer">✕ Exit</button>
        <div className="text-center">
          <div className="text-xs font-black tracking-wider text-amber-300">🏹 ARROW ARCHERY HD</div>
          <div className="text-[10px] text-slate-400">Drag &amp; release to aim</div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => { mutedRef.current = !mutedRef.current; setMuted(mutedRef.current); }} className="px-2 py-1 rounded-lg bg-white/10 text-xs cursor-pointer">
            {muted ? '🔇' : '🔊'}
          </button>
          <span className="font-mono text-xs text-emerald-300 font-bold">{arrowsLeft}🏹 · {score}</span>
        </div>
      </div>
      <div className="flex-1 flex flex-col p-3 gap-2.5 max-w-md w-full mx-auto">
        <canvas ref={canvasRef} className="w-full flex-1 min-h-0 rounded-2xl border border-cyan-400/25 touch-none shadow-[0_0_24px_rgba(34,211,238,0.12)]" />
        {gameOver ? (
          <button onClick={handleClaim} disabled={submitting} className="w-full py-3.5 rounded-2xl bg-emerald-500 text-slate-950 font-black text-sm uppercase cursor-pointer">
            {submitting ? 'Claiming...' : `Claim Reward (Score ${score})`}
          </button>
        ) : (
          <button onClick={() => fireArrow(-0.18, 14.5)} className="w-full py-3 rounded-2xl bg-amber-500 text-slate-950 font-black text-xs uppercase cursor-pointer">
            Hold Canvas to Aim or Tap Quick Shot ({arrowsLeft} Left)
          </button>
        )}
      </div>
    </div>
  );
};
