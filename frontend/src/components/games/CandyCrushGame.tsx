import React, { useEffect, useRef, useState } from 'react';
import { api } from '../../services/api.js';

interface Props {
  onBack: () => void;
  onFinished: (ncAwarded: number, tonAwarded: string) => void;
  userId?: number | string;
}

const N = 7;
const CANDIES = [
  { bg: 'radial-gradient(circle at 32% 28%, #ff9eb5, #e11d48 70%, #881337)', border: '#fb7185', icon: '🍓' },
  { bg: 'radial-gradient(circle at 32% 28%, #93c5fd, #2563eb 70%, #1e3a8a)', border: '#60a5fa', icon: '💎' },
  { bg: 'radial-gradient(circle at 32% 28%, #fef08a, #eab308 70%, #854d0e)', border: '#facc15', icon: '🍋' },
  { bg: 'radial-gradient(circle at 32% 28%, #6ee7b7, #059669 70%, #064e3b)', border: '#34d399', icon: '🍏' },
  { bg: 'radial-gradient(circle at 32% 28%, #d8b4fe, #9333ea 70%, #581c87)', border: '#c084fc', icon: '🍇' },
  { bg: 'radial-gradient(circle at 32% 28%, #fed7aa, #ea580c 70%, #7c2d12)', border: '#fb923c', icon: '🍊' },
];

function findMatches(board: number[]): Set<number> {
  const hit = new Set<number>();
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N - 2; c++) {
      const i = r * N + c;
      if (board[i] >= 0 && board[i] === board[i + 1] && board[i] === board[i + 2]) { hit.add(i); hit.add(i + 1); hit.add(i + 2); }
    }
  }
  for (let c = 0; c < N; c++) {
    for (let r = 0; r < N - 2; r++) {
      const i = r * N + c;
      if (board[i] >= 0 && board[i] === board[i + N] && board[i] === board[i + 2 * N]) { hit.add(i); hit.add(i + N); hit.add(i + 2 * N); }
    }
  }
  return hit;
}

function makeInitialBoard(): number[] {
  const b = Array.from({ length: N * N }, () => Math.floor(Math.random() * CANDIES.length));
  let m = findMatches(b);
  while (m.size > 0) {
    m.forEach((idx) => { b[idx] = Math.floor(Math.random() * CANDIES.length); });
    m = findMatches(b);
  }
  return b;
}

export const CandyCrushGame: React.FC<Props> = ({ onBack, onFinished, userId }) => {
  const [board, setBoard] = useState<number[]>(() => makeInitialBoard());
  const [selected, setSelected] = useState<number | null>(null);
  const [matched, setMatched] = useState<Set<number>>(new Set());
  const [moves, setMoves] = useState(15);
  const [score, setScore] = useState(0);
  const [popup, setPopup] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sessionIdRef = useRef<string>('');

  const playTone = (freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.11) => {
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
      g.gain.setValueAtTime(vol, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + dur);
    } catch {}
  };

  useEffect(() => {
    api.startGame('game_candy').then((res) => { sessionIdRef.current = res.sessionId; }).catch(() => {});
  }, [userId]);

  const handleTile = async (idx: number) => {
    if (done || busy) return;
    if (selected === null) { setSelected(idx); playTone(520, 0.04); return; }
    if (selected === idx) { setSelected(null); return; }
    const r1 = Math.floor(selected / N), c1 = selected % N;
    const r2 = Math.floor(idx / N), c2 = idx % N;
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) { setSelected(idx); playTone(520, 0.04); return; }

    setBusy(true);
    playTone(360, 0.06);
    const working = [...board];
    const tmp = working[selected]; working[selected] = working[idx]; working[idx] = tmp;
    setSelected(null);
    setBoard([...working]);
    await new Promise((r) => setTimeout(r, 140));

    let m = findMatches(working);
    if (m.size === 0) {
      playTone(180, 0.1, 'sawtooth', 0.08);
      const rev = working[selected]; working[selected] = working[idx]; working[idx] = rev;
      setBoard([...working]);
      setBusy(false);
      return;
    }

    let runningScore = score;
    let combo = 0;
    while (m.size > 0) {
      combo += 1;
      const pts = m.size * 25 * combo;
      runningScore += pts;
      playTone(440 * Math.pow(1.12, Math.min(combo, 6)), 0.12, 'triangle', 0.13);
      setScore(runningScore);
      setMatched(new Set(m));
      setPopup(combo > 1 ? `COMBO ×${combo}! +${pts}` : `+${pts}`);
      await new Promise((r) => setTimeout(r, 200));

      for (let c = 0; c < N; c++) {
        const col: number[] = [];
        for (let r = N - 1; r >= 0; r--) {
          if (!m.has(r * N + c)) col.push(working[r * N + c]);
        }
        let r = N - 1;
        for (let k = 0; k < col.length; k++, r--) working[r * N + c] = col[k];
        for (; r >= 0; r--) working[r * N + c] = Math.floor(Math.random() * CANDIES.length);
      }
      setMatched(new Set());
      setBoard([...working]);
      await new Promise((r) => setTimeout(r, 210));
      m = findMatches(working);
    }

    setTimeout(() => setPopup(null), 500);
    const nextMoves = moves - 1;
    setMoves(nextMoves);
    if (runningScore >= 600 || nextMoves <= 0) setDone(true);
    setBusy(false);
  };

  const handleClaim = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const res = await api.finishGame(sessionIdRef.current, score, 15);
      onFinished(res.reward?.nc || 70, res.reward?.ton || '0.000025');
    } catch {
      onFinished(70, '0.000025');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col w-full h-full bg-slate-950 text-white">
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-slate-900/95">
        <button onClick={onBack} className="px-3 py-1.5 rounded-xl bg-white/10 text-xs font-bold cursor-pointer">✕ Exit</button>
        <div className="text-center">
          <div className="text-xs font-black tracking-wider text-pink-300">🍬 CANDY CRUSH HD</div>
          <div className="text-[10px] text-slate-400">Match 3+ glossy gems</div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => { mutedRef.current = !mutedRef.current; setMuted(mutedRef.current); }} className="px-2 py-1 rounded-lg bg-white/10 text-xs cursor-pointer">
            {muted ? '🔇' : '🔊'}
          </button>
          <span className="font-mono text-xs text-emerald-300 font-bold">{moves}m · {score}/600</span>
        </div>
      </div>
      <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-3 gap-2.5 max-w-md w-full mx-auto relative">
        <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden border border-white/10">
          <div className="h-full bg-gradient-to-r from-pink-500 via-purple-400 to-emerald-400 transition-all duration-300" style={{ width: `${Math.min(100, (score / 600) * 100)}%` }} />
        </div>
        <div className="relative w-full aspect-square p-2 rounded-2xl bg-slate-900/90 border border-white/15 shadow-2xl">
          {popup && (
            <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 text-lg font-black text-amber-300 drop-shadow-[0_2px_10px_rgba(0,0,0,0.95)] animate-bounce">
              {popup}
            </div>
          )}
          <div className="grid grid-cols-7 gap-1.5 w-full max-w-[350px] aspect-square max-h-[58dvh] mx-auto p-2 rounded-2xl bg-slate-900/80 border border-pink-400/25 shadow-[0_0_24px_rgba(236,72,153,0.14)] touch-none">
            {board.map((cIdx, idx) => {
              const c = CANDIES[cIdx] || CANDIES[0];
              const isSel = selected === idx;
              const isMatch = matched.has(idx);
              return (
                <button
                  key={idx}
                  onClick={() => handleTile(idx)}
                  style={{
                    background: c.bg,
                    border: `2px solid ${isSel ? '#ffffff' : c.border}`,
                    transform: isMatch ? 'scale(0.18)' : isSel ? 'scale(1.1)' : 'scale(1)',
                    opacity: isMatch ? 0.15 : 1,
                    boxShadow: isSel ? '0 0 14px rgba(255,255,255,0.85)' : 'inset 0 2px 4px rgba(255,255,255,0.4), 0 3px 8px rgba(0,0,0,0.45)',
                  }}
                  className="rounded-xl flex items-center justify-center text-lg sm:text-xl transition-all duration-150 cursor-pointer"
                >
                  <span className="drop-shadow">{c.icon}</span>
                </button>
              );
            })}
          </div>
        </div>
        {done ? (
          <button onClick={handleClaim} disabled={submitting} className="w-full py-3.5 rounded-2xl bg-emerald-500 text-slate-950 font-black text-sm uppercase cursor-pointer">
            {submitting ? 'Claiming...' : score >= 600 ? `Victory! Claim Reward` : `Round Over (${score} pts) — Claim`}
          </button>
        ) : (
          <div className="text-xs font-mono text-slate-400">Tap two adjacent candies to swap</div>
        )}
      </div>
    </div>
  );
};
