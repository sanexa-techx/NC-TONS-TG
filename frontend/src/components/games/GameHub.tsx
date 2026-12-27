import React, { useEffect, useState, useCallback } from 'react';
import { ActiveGameType } from '../../types/index.js';
import { api } from '../../services/api.js';
import { adService } from '../../services/adService.js';
import { Sparkles, Trophy, Ticket, Gift, Play } from 'lucide-react';

interface GameHubProps {
  onSelectGame: (gameType: ActiveGameType) => void;
  userId?: number | string;
  onQuestClaimed?: (nc: number, ton: string) => void;
}

interface ArcadeStatus {
  tickets: number;
  maxTickets: number;
  nextRegenSec: number;
  playedToday: string[];
  dailyQuestTarget: number;
  dailyQuestClaimed: boolean;
  dailyQuestReward: { nc: number; ton: string };
  bestScores: Record<string, { score: number; stars: number }>;
}

const DEFAULT_STATUS: ArcadeStatus = {
  tickets: 6,
  maxTickets: 6,
  nextRegenSec: 0,
  playedToday: [],
  dailyQuestTarget: 3,
  dailyQuestClaimed: false,
  dailyQuestReward: { nc: 300, ton: '0.000150' },
  bestScores: {},
};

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

const GAMES: Array<{ id: ActiveGameType; name: string; tag: string; desc: string; baseNc: number }> = [
  { id: 'game_archery', name: 'Arrow Archery', tag: 'SKILL · HD', desc: 'Bow aim, wind physics & bullseyes', baseNc: 65 },
  { id: 'game_2048', name: '2048 Crypto Tile', tag: '15 MOVES', desc: 'Merge tiles to high combos', baseNc: 60 },
  { id: 'game_candy', name: 'Candy Crush', tag: '3D CANDY', desc: 'Glossy 7×7 match-3 & cascades', baseNc: 70 },
  { id: 'game_tubesort', name: 'Color Tube Sort', tag: '60s SYNCED', desc: 'Sort flasks before timer ends', baseNc: 55 },
  { id: 'game_memory', name: 'Memory Matrix', tag: '35s FAST', desc: 'Match 6 crypto pairs fast', baseNc: 45 },
  { id: 'game_carrace', name: 'Cyber Car Race', tag: '30s TURBO', desc: '3-lane high-speed dodge', baseNc: 50 },
];

const formatTimer = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
};

export const GameHub: React.FC<GameHubProps> = ({ onSelectGame, userId, onQuestClaimed }) => {
  const [status, setStatus] = useState<ArcadeStatus>(DEFAULT_STATUS);
  const [refilling, setRefilling] = useState(false);
  const [claimingQuest, setClaimingQuest] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const data = await api.getArcadeStatus(userId);
      if (data && typeof data === 'object') {
        setStatus({
          tickets: typeof data.tickets === 'number' ? data.tickets : DEFAULT_STATUS.tickets,
          maxTickets: typeof data.maxTickets === 'number' ? data.maxTickets : DEFAULT_STATUS.maxTickets,
          nextRegenSec: typeof data.nextRegenSec === 'number' ? data.nextRegenSec : 0,
          playedToday: Array.isArray(data.playedToday) ? data.playedToday : [],
          dailyQuestTarget: typeof data.dailyQuestTarget === 'number' ? data.dailyQuestTarget : 3,
          dailyQuestClaimed: Boolean(data.dailyQuestClaimed),
          dailyQuestReward: data.dailyQuestReward || DEFAULT_STATUS.dailyQuestReward,
          bestScores: data.bestScores && typeof data.bestScores === 'object' ? data.bestScores : {},
        });
      }
    } catch {
      // Keep default/previous status
    }
  }, [userId]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (status.nextRegenSec <= 0) return;
    const t = setInterval(() => {
      setStatus((prev) => {
        if (prev.nextRegenSec <= 1) {
          loadStatus();
          return { ...prev, nextRegenSec: 0 };
        }
        return { ...prev, nextRegenSec: prev.nextRegenSec - 1 };
      });
    }, 1000);
    return () => clearInterval(t);
  }, [status.nextRegenSec > 0, loadStatus]);

  const handleRefillTickets = async () => {
    if (refilling) return;
    setRefilling(true);
    setNotice(null);
    try {
      await adService.showMonetagAd('rewarded', '+2 Arcade Tickets');
      const res = await api.refillArcadeTickets(userId);
      if (res && typeof res.tickets === 'number') {
        setStatus((prev) => ({
          ...prev,
          tickets: res.tickets,
          nextRegenSec: typeof res.nextRegenSec === 'number' ? res.nextRegenSec : prev.nextRegenSec,
        }));
      } else {
        await loadStatus();
      }
      setNotice('+2 Arcade Tickets added!');
    } catch (e: any) {
      setNotice(e?.message || 'Unable to refill tickets right now.');
    } finally {
      setRefilling(false);
    }
  };

  const handleClaimQuest = async () => {
    if (claimingQuest || status.dailyQuestClaimed) return;
    setClaimingQuest(true);
    setNotice(null);
    try {
      const res = await api.claimArcadeDailyQuest(userId);
      const nc = res?.nc ?? status.dailyQuestReward.nc ?? 300;
      const ton = String(res?.ton ?? status.dailyQuestReward.ton ?? '0.000150');
      setStatus((prev) => ({ ...prev, dailyQuestClaimed: true }));
      if (onQuestClaimed) onQuestClaimed(nc, ton);
      setNotice(`Quest claimed! +${nc} NC & +${ton} GRAM`);
    } catch (e: any) {
      setNotice(e?.message || 'Could not claim daily quest yet.');
    } finally {
      setClaimingQuest(false);
    }
  };

  const handlePlay = (gameId: ActiveGameType) => {
    if (status.tickets <= 0) {
      setNotice('No tickets left! Wait for regen or tap Ad +2.');
      return;
    }
    setNotice(null);
    onSelectGame(gameId);
  };

  const playedCount = Math.min(status.playedToday.length, status.dailyQuestTarget);
  const questReady = playedCount >= status.dailyQuestTarget && !status.dailyQuestClaimed;
  const questPct = Math.min(100, Math.round((playedCount / Math.max(1, status.dailyQuestTarget)) * 100));

  return (
    <div className="w-full flex flex-col items-center space-y-3 pb-4">
      <div className="w-full flex items-center justify-between py-1">
        <div className="flex items-center space-x-2.5">
          <div className="w-9 h-9 rounded-2xl bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center text-cyan-400">
            <Trophy size={18} />
          </div>
          <div>
            <h2 className="text-base font-black text-white tracking-wide">GRAM ARCADE v4</h2>
            <p className="text-[11px] font-mono text-slate-400">Skill multipliers · Tickets & daily quest</p>
          </div>
        </div>
        <div className="flex items-center space-x-1 px-2.5 py-1 rounded-xl bg-slate-900/80 border border-white/10 text-[10px]">
          <Sparkles size={12} className="text-emerald-400" />
          <span className="font-mono text-slate-200 font-bold">6 GAMES</span>
        </div>
      </div>

      {/* Arcade Tickets Bar */}
      <div className="w-full obsidian-card rounded-2xl p-3 border border-cyan-400/30 flex items-center justify-between gap-2">
        <div className="flex flex-col gap-1.5 min-w-0">
          <div className="flex items-center gap-1.5">
            <Ticket size={14} className="text-cyan-400 shrink-0" />
            <span className="text-xs font-black text-white font-mono">
              {status.tickets} / {status.maxTickets}
            </span>
            {status.tickets < status.maxTickets && status.nextRegenSec > 0 && (
              <span className="text-[10px] font-mono text-cyan-300/90">
                +1 in {formatTimer(status.nextRegenSec)}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {Array.from({ length: status.maxTickets }).map((_, i) => (
              <span
                key={i}
                className={`w-4 h-2 rounded-full transition-all ${
                  i < status.tickets
                    ? 'bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.85)]'
                    : 'bg-slate-800 border border-white/10'
                }`}
              />
            ))}
          </div>
        </div>
        <button
          onClick={handleRefillTickets}
          disabled={refilling || status.tickets >= status.maxTickets}
          className="px-3 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-black text-[11px] flex items-center gap-1 shrink-0 cursor-pointer"
        >
          <Play size={11} />
          {refilling ? 'Loading...' : 'Ad +2'}
        </button>
      </div>

      {/* Daily Arcade Quest Bar */}
      <div className="w-full obsidian-card rounded-2xl p-3 border border-emerald-400/30 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Gift size={15} className="text-emerald-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-[11px] font-black text-white truncate">
                Play {status.dailyQuestTarget} different games today → +{status.dailyQuestReward.nc} NC &amp; +{status.dailyQuestReward.ton} GRAM
              </div>
              <div className="text-[10px] font-mono text-slate-400">
                Progress: {playedCount} / {status.dailyQuestTarget}
              </div>
            </div>
          </div>
          {status.dailyQuestClaimed ? (
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 font-black text-[10px] shrink-0">
              Claimed
            </span>
          ) : (
            <button
              onClick={handleClaimQuest}
              disabled={!questReady || claimingQuest}
              className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-black text-[10px] shrink-0 cursor-pointer"
            >
              {claimingQuest ? '...' : 'Claim!'}
            </button>
          )}
        </div>
        <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
          <div className="h-full bg-emerald-400 transition-all" style={{ width: `${questPct}%` }} />
        </div>
      </div>

      {/* Skill Rewards Legend */}
      <div className="w-full px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-400/25 text-center text-[10px] font-mono font-bold text-amber-300 tracking-wide">
        SKILL REWARDS: ★ 1.0× | ★★ 1.5× | ★★★ 2.2×
      </div>

      {notice && (
        <div className="w-full px-3 py-1.5 rounded-xl bg-slate-900/90 border border-cyan-400/30 text-[11px] font-mono text-cyan-200 text-center">
          {notice}
        </div>
      )}

      {/* 6 Game Cards in 2-Column Grid */}
      <div className="w-full grid grid-cols-2 gap-2.5">
        {GAMES.map((g) => {
          const best = status.bestScores[g.id];
          const stars = Math.min(3, Math.max(0, best?.stars || 0));
          const maxNc = Math.round(g.baseNc * 2.2);
          return (
            <div key={g.id} className="obsidian-card rounded-2xl p-3 border border-white/10 hover:border-cyan-400/45 transition-all duration-200 flex flex-col justify-between gap-2 shadow-lg shadow-black/40">
              <div className="flex items-start justify-between gap-1.5">
                <GameLogo id={g.id} />
                <span className="text-[8.5px] font-mono px-1.5 py-0.5 rounded bg-blue-500/15 text-blue-300 font-bold text-right leading-tight">
                  {g.tag}
                </span>
              </div>
              <div>
                <div className="text-xs font-black text-white">{g.name}</div>
                <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">{g.desc}</p>
                <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono">
                  <span className="text-amber-400 tracking-tighter">
                    {'★'.repeat(stars)}{'☆'.repeat(3 - stars)}
                  </span>
                  <span className="text-slate-300">
                    Best: {best?.score ?? 0}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between pt-1.5 border-t border-white/10">
                <span className="text-[10px] font-mono text-emerald-400 font-bold">Up to +{maxNc} NC</span>
                <button
                  onClick={() => handlePlay(g.id)}
                  className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white text-[10px] font-black tracking-wide shadow-md shadow-blue-600/30 active:scale-95 transition cursor-pointer"
                >
                  Play
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
