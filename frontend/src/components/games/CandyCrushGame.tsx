import React, { useEffect, useRef, useState } from 'react';
import { api } from '../../services/api.js';

interface Props {
  onBack: () => void;
  onFinished: (ncAwarded: number, tonAwarded: string) => void;
  userId?: number | string;
}

const N = 7;
const GEMS = ['🍬', '🍭', '💎', '🍇', '🍋', '🍒'];

function findMatches(board: string[]): Set<number> {
  const hit = new Set<number>();
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N - 2; c++) {
      const i = r * N + c;
      if (board[i] && board[i] === board[i + 1] && board[i] === board[i + 2]) {
        hit.add(i); hit.add(i + 1); hit.add(i + 2);
      }
    }
  }
  for (let c = 0; c < N; c++) {
    for (let r = 0; r < N - 2; r++) {
      const i = r * N + c;
      if (board[i] && board[i] === board[i + N] && board[i] === board[i + 2 * N]) {
        hit.add(i); hit.add(i + N); hit.add(i + 2 * N);
      }
    }
  }
  return hit;
}

function makeInitialBoard(): string[] {
  const b = Array.from({ length: N * N }, () => GEMS[Math.floor(Math.random() * GEMS.length)]);
  let m = findMatches(b);
  while (m.size > 0) {
    m.forEach((idx) => { b[idx] = GEMS[Math.floor(Math.random() * GEMS.length)]; });
    m = findMatches(b);
  }
  return b;
}

export const CandyCrushGame: React.FC<Props> = ({ onBack, onFinished, userId }) => {
  const [board, setBoard] = useState<string[]>(() => makeInitialBoard());
  const [selected, setSelected] = useState<number | null>(null);
  const [moves, setMoves] = useState(15);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const sessionIdRef = useRef<string>('');

  useEffect(() => {
    api.startGame('game_candy').then((res) => {
      sessionIdRef.current = res.sessionId;
    }).catch(() => {});
  }, [userId]);

  const handleTile = (idx: number) => {
    if (done) return;
    if (selected === null) { setSelected(idx); return; }
    if (selected === idx) { setSelected(null); return; }
    const r1 = Math.floor(selected / N), c1 = selected % N;
    const r2 = Math.floor(idx / N), c2 = idx % N;
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) { setSelected(idx); return; }

    const next = [...board];
    const tmp = next[selected]; next[selected] = next[idx]; next[idx] = tmp;
    let total = 0;
    let m = findMatches(next);
    if (m.size === 0) {
      setSelected(null);
      return;
    }
    while (m.size > 0) {
      total += m.size * 20;
      m.forEach((i) => { next[i] = GEMS[Math.floor(Math.random() * GEMS.length)]; });
      m = findMatches(next);
    }
    const nextScore = score + total;
    const nextMoves = moves - 1;
    setBoard(next);
    setScore(nextScore);
    setMoves(nextMoves);
    setSelected(null);
    if (nextScore >= 600 || nextMoves <= 0) setDone(true);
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
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 bg-slate-900/90">
        <button onClick={onBack} className="px-3 py-1.5 rounded-xl bg-white/10 text-xs font-bold">✕ Exit</button>
        <span className="text-xs font-black tracking-wider text-blue-300">🍬 CANDY CRUSH</span>
        <span className="font-mono text-xs text-emerald-300 font-bold">{moves}m · {score}/600</span>
      </div>
      <div className="flex-1 flex flex-col items-center justify-center p-3 gap-4 max-w-md w-full mx-auto">
        <div className="grid grid-cols-7 gap-1.5 w-full aspect-square">
          {board.map((gem, idx) => (
            <button
              key={idx}
              onClick={() => handleTile(idx)}
              className={`rounded-xl flex items-center justify-center text-xl sm:text-2xl border transition ${
                selected === idx ? 'bg-blue-500/40 border-blue-400 scale-105' : 'bg-slate-900 border-white/10'
              }`}
            >
              {gem}
            </button>
          ))}
        </div>
        {done && (
          <button onClick={handleClaim} disabled={submitting} className="w-full py-3.5 rounded-2xl bg-emerald-500 text-slate-950 font-black text-sm uppercase">
            {submitting ? 'Claiming...' : score >= 600 ? `Victory! Claim Reward` : `Round Over (${score} pts) — Claim`}
          </button>
        )}
      </div>
    </div>
  );
};
