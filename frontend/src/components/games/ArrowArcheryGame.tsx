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
  const sessionIdRef = useRef<string>('');
  const stateRef = useRef({
    arrows: 8,
    score: 0,
    targetY: 200,
    targetDir: 1,
    targetSpeed: 3.0,
    targetR: 32,
    wind: (Math.random() - 0.5) * 0.35,
    arrow: null as null | { x: number; y: number; vx: number; vy: number },
    done: false,
  });

  useEffect(() => {
    api.startGame('game_archery').then((res) => {
      sessionIdRef.current = res.sessionId;
    }).catch(() => {});

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      canvas.width = Math.max(320, Math.floor(r.width));
      canvas.height = Math.max(400, Math.floor(r.height));
      stateRef.current.targetY = canvas.height * 0.45;
    };
    resize();
    window.addEventListener('resize', resize);

    let raf = 0;
    const loop = () => {
      const st = stateRef.current;
      ctx.fillStyle = '#070B14';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.fillStyle = '#94A3B8';
      ctx.font = 'bold 12px monospace';
      ctx.fillText(`WIND: ${st.wind >= 0 ? '↓' : '↑'} ${Math.abs(st.wind * 10).toFixed(1)}`, 14, 24);

      st.targetY += st.targetDir * st.targetSpeed;
      if (st.targetY < st.targetR + 36 || st.targetY > canvas.height - st.targetR - 20) st.targetDir *= -1;
      const tx = canvas.width - 44;
      ([
        [st.targetR, '#EF4444'],
        [st.targetR * 0.65, '#FFFFFF'],
        [st.targetR * 0.32, '#F59E0B'],
      ] as Array<[number, string]>).forEach(([r, col]) => {
        ctx.beginPath();
        ctx.arc(tx, st.targetY, r, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
      });

      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(28, canvas.height * 0.52, 24, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();

      if (st.arrow) {
        st.arrow.x += st.arrow.vx;
        st.arrow.vy += 0.08 + st.wind * 0.25;
        st.arrow.y += st.arrow.vy;

        ctx.strokeStyle = '#FDE68A';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(st.arrow.x - 18, st.arrow.y - st.arrow.vy);
        ctx.lineTo(st.arrow.x, st.arrow.y);
        ctx.stroke();

        const dist = Math.hypot(st.arrow.x - tx, st.arrow.y - st.targetY);
        if (st.arrow.x >= tx - 8 && dist <= st.targetR + 4) {
          const pts = dist <= st.targetR * 0.35 ? 50 : dist <= st.targetR * 0.7 ? 25 : 10;
          st.score += pts;
          setScore(st.score);
          st.targetSpeed = Math.min(6.8, st.targetSpeed + 0.5);
          st.targetR = Math.max(18, st.targetR - 2);
          st.wind = (Math.random() - 0.5) * 0.5;
          st.arrow = null;
        } else if (st.arrow.x > canvas.width + 20 || st.arrow.y < -20 || st.arrow.y > canvas.height + 20) {
          st.arrow = null;
        }

        if (!st.arrow && st.arrows <= 0 && !st.done) {
          st.done = true;
          setGameOver(true);
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [userId]);

  const shoot = () => {
    const st = stateRef.current;
    const canvas = canvasRef.current;
    if (!canvas || st.arrow || st.arrows <= 0 || st.done) return;
    st.arrows -= 1;
    setArrowsLeft(st.arrows);
    st.arrow = { x: 42, y: canvas.height * 0.52, vx: 11.5, vy: -2.2 + (Math.random() - 0.5) * 0.6 };
  };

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
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-slate-900/90">
        <button onClick={onBack} className="px-3 py-1.5 rounded-xl bg-white/10 text-xs font-bold">✕ Exit</button>
        <span className="text-xs font-black tracking-wider text-amber-300">🏹 ARROW ARCHERY</span>
        <span className="font-mono text-xs text-emerald-300 font-bold">{arrowsLeft} left · {score} pts</span>
      </div>
      <div className="flex-1 flex flex-col p-3 gap-3 max-w-md w-full mx-auto">
        <canvas ref={canvasRef} onPointerDown={shoot} className="w-full flex-1 rounded-2xl border border-white/10 touch-none" />
        {gameOver ? (
          <button onClick={handleClaim} disabled={submitting} className="w-full py-3.5 rounded-2xl bg-emerald-500 text-slate-950 font-black text-sm uppercase">
            {submitting ? 'Claiming...' : `Claim Reward (Score ${score})`}
          </button>
        ) : (
          <button onClick={shoot} className="w-full py-3.5 rounded-2xl bg-amber-500 text-slate-950 font-black text-sm uppercase">
            Shoot Arrow ({arrowsLeft} Left)
          </button>
        )}
      </div>
    </div>
  );
};
