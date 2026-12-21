import React from 'react';
import { ActiveGameType } from '../../types/index.js';
import { Sparkles, Trophy } from 'lucide-react';

interface GameHubProps {
  onSelectGame: (gameType: ActiveGameType) => void;
}

const GameLogo: React.FC<{ id: ActiveGameType }> = ({ id }) => {
  if (id === 'game_archery') {
    return (
      <svg viewBox="0 0 64 64" className="w-11 h-11 shrink-0">
        <rect width="64" height="64" rx="16" fill="#f59e0b" fillOpacity="0.16" stroke="#f59e0b" strokeOpacity="0.45" strokeWidth="1.5" />
        <circle cx="34" cy="32" r="18" fill="#ef4444" /><circle cx="34" cy="32" r="12" fill="#fff" /><circle cx="34" cy="32" r="6" fill="#f59e0b" />
        <line x1="10" y1="54" x2="34" y2="32" stroke="#fde68a" strokeWidth="3.5" strokeLinecap="round" />
        <polygon points="35,31 28,32 32,37" fill="#fef08a" />
      </svg>
    );
  }
  if (id === 'game_candy') {
    return (
      <svg viewBox="0 0 64 64" className="w-11 h-11 shrink-0">
        <rect width="64" height="64" rx="16" fill="#ec4899" fillOpacity="0.18" stroke="#ec4899" strokeOpacity="0.45" strokeWidth="1.5" />
        <circle cx="32" cy="32" r="15" fill="#ec4899" />
        <path d="M22 26 Q32 18 42 26" stroke="#fff" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.8" />
        <path d="M12 24 L20 30 L12 38 Z" fill="#f472b6" /><path d="M52 24 L44 30 L52 38 Z" fill="#c084fc" />
      </svg>
    );
  }
  if (id === 'game_tubesort') {
    return (
      <svg viewBox="0 0 64 64" className="w-11 h-11 shrink-0">
        <rect width="64" height="64" rx="16" fill="#10b981" fillOpacity="0.15" stroke="#10b981" strokeOpacity="0.45" strokeWidth="1.5" />
        <rect x="15" y="14" width="10" height="36" rx="5" fill="#0f172a" stroke="#94a3b8" strokeWidth="2" />
        <rect x="17" y="28" width="6" height="10" fill="#38bdf8" /><rect x="17" y="39" width="6" height="9" rx="2" fill="#10b981" />
        <rect x="29" y="14" width="10" height="36" rx="5" fill="#0f172a" stroke="#94a3b8" strokeWidth="2" />
        <rect x="31" y="22" width="6" height="14" fill="#f59e0b" /><rect x="31" y="37" width="6" height="11" rx="2" fill="#ec4899" />
        <rect x="43" y="14" width="10" height="36" rx="5" fill="#0f172a" stroke="#94a3b8" strokeWidth="2" />
        <rect x="45" y="34" width="6" height="14" rx="2" fill="#8b5cf6" />
      </svg>
    );
  }
  if (id === 'game_memory') {
    return (
      <svg viewBox="0 0 64 64" className="w-11 h-11 shrink-0">
        <rect width="64" height="64" rx="16" fill="#3b82f6" fillOpacity="0.16" stroke="#60a5fa" strokeOpacity="0.45" strokeWidth="1.5" />
        <rect x="13" y="13" width="17" height="17" rx="4" fill="#2563eb" /><rect x="34" y="13" width="17" height="17" rx="4" fill="#1e293b" stroke="#60a5fa" strokeWidth="1.5" />
        <rect x="13" y="34" width="17" height="17" rx="4" fill="#1e293b" stroke="#60a5fa" strokeWidth="1.5" /><rect x="34" y="34" width="17" height="17" rx="4" fill="#38bdf8" />
      </svg>
    );
  }
  if (id === 'game_carrace') {
    return (
      <svg viewBox="0 0 64 64" className="w-11 h-11 shrink-0">
        <rect width="64" height="64" rx="16" fill="#06b6d4" fillOpacity="0.16" stroke="#22d3ee" strokeOpacity="0.45" strokeWidth="1.5" />
        <rect x="23" y="13" width="18" height="38" rx="7" fill="#0ea5e9" /><rect x="26" y="20" width="12" height="9" rx="3" fill="#0f172a" />
        <rect x="19" y="18" width="4" height="9" rx="2" fill="#f8fafc" /><rect x="41" y="18" width="4" height="9" rx="2" fill="#f8fafc" />
        <rect x="19" y="37" width="4" height="9" rx="2" fill="#f8fafc" /><rect x="41" y="37" width="4" height="9" rx="2" fill="#f8fafc" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 64 64" className="w-11 h-11 shrink-0">
      <rect width="64" height="64" rx="16" fill="#a855f7" fillOpacity="0.18" stroke="#c084fc" strokeOpacity="0.45" strokeWidth="1.5" />
      <rect x="12" y="12" width="40" height="40" rx="10" fill="#7c3aed" />
      <text x="32" y="37" textAnchor="middle" fill="#fff" fontFamily="monospace" fontWeight="800" fontSize="13">2048</text>
    </svg>
  );
};

export const GameHub: React.FC<GameHubProps> = ({ onSelectGame }) => {
  const featured: Array<{ id: ActiveGameType; name: string; tag: string; desc: string; reward: string }> = [
    { id: 'game_archery', name: 'Arrow Archery', tag: 'HD · NEW', desc: 'Bow aim, wind physics & bullseye sparks', reward: '+65 Fuel NC' },
    { id: 'game_candy', name: 'Candy Crush', tag: 'HD · NEW', desc: 'Glossy 7×7 match-3 & cascade combos', reward: '+70 Fuel NC' },
  ];
  const classics: Array<{ id: ActiveGameType; name: string; tag: string; desc: string; reward: string }> = [
    { id: 'game_tubesort', name: 'Color Tube Sort', tag: '45s HARD', desc: 'Sort flasks before timer ends', reward: '+55 Fuel NC' },
    { id: 'game_memory', name: 'Memory Matrix', tag: '35s HARD', desc: 'Match 6 crypto pairs fast', reward: '+45 Fuel NC' },
    { id: 'game_carrace', name: 'Cyber Car Race', tag: '40s HARD', desc: '3-lane high-speed dodge', reward: '+50 Fuel NC' },
    { id: 'game_2048', name: '2048 Crypto Tile', tag: 'PUZZLE', desc: 'Merge tiles to 1,000 pts', reward: '+60 Fuel NC' },
  ];

  return (
    <div className="w-full flex flex-col items-center space-y-3 pb-4">
      <div className="w-full flex items-center justify-between py-1">
        <div className="flex items-center space-x-2.5">
          <div className="w-9 h-9 rounded-2xl bg-blue-500/20 border border-blue-400/40 flex items-center justify-center text-blue-400">
            <Trophy size={18} />
          </div>
          <div>
            <h2 className="text-base font-black text-white tracking-wide">NC ARCADE HUB</h2>
            <p className="text-[11px] font-mono text-slate-400">Full-screen play · Zero mid-game ads</p>
          </div>
        </div>
        <div className="flex items-center space-x-1 px-2.5 py-1 rounded-xl bg-slate-900/80 border border-white/10 text-[10px]">
          <Sparkles size={12} className="text-emerald-400" />
          <span className="font-mono text-slate-200 font-bold">6 GAMES</span>
        </div>
      </div>

      <div className="w-full space-y-2.5">
        {featured.map((g) => (
          <div key={g.id} className="w-full obsidian-card rounded-2xl p-3.5 border border-amber-400/30 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <GameLogo id={g.id} />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-black text-white truncate">{g.name}</span>
                  <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">{g.tag}</span>
                </div>
                <p className="text-[11px] text-slate-400 truncate mt-0.5">{g.desc}</p>
                <div className="text-[10px] font-mono text-emerald-400 font-bold mt-1">{g.reward}</div>
              </div>
            </div>
            <button onClick={() => onSelectGame(g.id)} className="px-3.5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase shrink-0 cursor-pointer">
              Play
            </button>
          </div>
        ))}
      </div>

      <div className="w-full grid grid-cols-2 gap-2.5">
        {classics.map((g) => (
          <div key={g.id} className="obsidian-card rounded-2xl p-3 border border-white/10 flex flex-col justify-between gap-2.5">
            <div className="flex items-start justify-between gap-1.5">
              <GameLogo id={g.id} />
              <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-300 font-bold">{g.tag}</span>
            </div>
            <div>
              <div className="text-xs font-black text-white">{g.name}</div>
              <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">{g.desc}</p>
            </div>
            <div className="flex items-center justify-between pt-1.5 border-t border-white/10">
              <span className="text-[10px] font-mono text-emerald-400 font-bold">{g.reward}</span>
              <button onClick={() => onSelectGame(g.id)} className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-black cursor-pointer">
                Play
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
