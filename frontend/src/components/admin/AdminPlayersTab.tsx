import React, { useEffect, useState, useCallback } from 'react';
import { api } from '../../services/api.js';
import {
  Loader2, RefreshCw, AlertTriangle, Ban, MessageSquare,
  Snowflake, Flame, Send, X, Crown, Users, Calendar, ChevronDown, ChevronUp, Search, Link2, Bot
} from 'lucide-react';

const formatOnlineDuration = (totalSec?: number) => {
  const s = Math.max(0, Math.floor(Number(totalSec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m`;
  return `${s}s`;
};

const formatLastOnline = (ts?: string | number | null) => {
  if (!ts) return 'Never';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  const diffSec = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return d.toLocaleDateString();
};

const formatJoinedDate = (ts?: string | number | null) => {
  if (!ts) return 'Unknown';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
};

const DM_TEMPLATES = [
  {
    label: 'Payout Sent',
    text: 'Your GRAM payout has been processed and sent to your connected wallet. Thanks for playing!',
  },
  {
    label: 'Fair-Play Notice',
    text: 'Fair-play notice: please ensure you only use 1 account per device and network to avoid restrictions.',
  },
  {
    label: 'Review Check',
    text: 'Your account is currently under a routine security review. Please reply if you have any questions.',
  },
];

export const AdminPlayersTab: React.FC<{ onFeedback: (fb: { type: 'success' | 'error'; text: string }) => void }> = ({ onFeedback }) => {
  const [summary, setSummary] = useState<any>(null);
  const [players, setPlayers] = useState<any[]>([]);
  const [filter, setFilter] = useState<'all' | 'online' | 'referrers' | 'bot_emu' | 'all_free' | 'red' | 'yellow' | 'frozen' | 'green'>('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState<string | null>(null);
  const [dmTarget, setDmTarget] = useState<any | null>(null);
  const [dmText, setDmText] = useState('');
  const [sendingDm, setSendingDm] = useState(false);

  const [expandedRefId, setExpandedRefId] = useState<string | null>(null);
  const [refCache, setRefCache] = useState<Record<string, any[]>>({});
  const [loadingRefId, setLoadingRefId] = useState<string | null>(null);
  const [expandedLinkId, setExpandedLinkId] = useState<string | null>(null);
  const [linkCache, setLinkCache] = useState<Record<string, any[]>>({});
  const [loadingLinkId, setLoadingLinkId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAdminPlayers();
      setSummary(res.summary || null);
      setPlayers(res.players || []);
      setRefCache({});
      setLinkCache({});
    } catch (err) {
      onFeedback({ type: 'error', text: (err as Error).message || 'Failed to load players' });
    } finally {
      setLoading(false);
    }
  }, [onFeedback]);

  useEffect(() => { load(); }, [load]);

  const toggleReferrals = async (playerId: string) => {
    if (expandedRefId === playerId) {
      setExpandedRefId(null);
      return;
    }
    setExpandedRefId(playerId);
    if (refCache[playerId]) return;
    setLoadingRefId(playerId);
    try {
      const res = await api.getAdminPlayerReferrals(playerId);
      setRefCache((prev) => ({ ...prev, [playerId]: res.referrals || [] }));
    } catch (err) {
      onFeedback({ type: 'error', text: (err as Error).message || 'Failed to load referred accounts' });
    } finally {
      setLoadingRefId(null);
    }
  };

  const toggleLinked = async (playerId: string) => {
    if (expandedLinkId === playerId) {
      setExpandedLinkId(null);
      return;
    }
    setExpandedLinkId(playerId);
    if (linkCache[playerId]) return;
    setLoadingLinkId(playerId);
    try {
      const res = await api.getAdminPlayerLinkedAccounts(playerId);
      setLinkCache((prev) => ({ ...prev, [playerId]: res.linked || [] }));
    } catch (err) {
      onFeedback({ type: 'error', text: (err as Error).message || 'Failed to load linked accounts' });
    } finally {
      setLoadingLinkId(null);
    }
  };

  const sendDm = async () => {
    if (!dmTarget || !dmText.trim()) return;
    setSendingDm(true);
    try {
      await api.messageAdminPlayer(dmTarget.id, dmText.trim());
      onFeedback({ type: 'success', text: `Bot DM sent to ${dmTarget.firstName}!` });
      setDmText('');
      setDmTarget(null);
    } catch (err) {
      onFeedback({ type: 'error', text: (err as Error).message || 'Failed to send DM' });
    } finally {
      setSendingDm(false);
    }
  };

  const toggleAllFree = async (id: string, name: string, isAllFree: boolean) => {
    const msg = isAllFree
      ? `Restore standard withdrawal rules & limits for ${name} (${id})?`
      : `Make ${name} (${id}) ALL FREE? This removes all withdrawal limits, ad gate, friend gate, and tier caps for this player.`;
    if (!window.confirm(msg)) return;
    setActingId(id);
    try {
      await api.setAdminPlayerAllFree(id, !isAllFree);
      onFeedback({
        type: 'success',
        text: !isAllFree
          ? `👑 ${name} is now ALL FREE (all withdrawal rules & limits removed)!`
          : `Standard rules restored for ${name}.`,
      });
      load();
    } catch (err) {
      onFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setActingId(null);
    }
  };

  const toggleFreeze = async (id: string, name: string, isFrozen: boolean) => {
    if (!window.confirm(`${isFrozen ? 'Unfreeze' : 'Shadow-freeze'} payouts for ${name} (${id})?`)) return;
    setActingId(id);
    try {
      await api.freezeAdminPlayerPayout(id, !isFrozen);
      onFeedback({ type: 'success', text: `${name} payouts ${isFrozen ? 'unfrozen' : 'frozen'}!` });
      load();
    } catch (err) {
      onFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setActingId(null);
    }
  };

  const warn = async (id: string, name: string) => {
    const reason = window.prompt(`Warning message for ${name}:`, 'Multi-account activity detected. Use 1 account per device/network.');
    if (!reason) return;
    setActingId(id);
    try {
      await api.warnAdminPlayer(id, reason);
      onFeedback({ type: 'success', text: `Warning sent to ${name}!` });
      load();
    } catch (err) {
      onFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setActingId(null);
    }
  };

  const toggleBan = async (id: string, name: string, isBanned: boolean) => {
    if (!window.confirm(`${isBanned ? 'Unban' : 'Ban'} ${name} (${id})?`)) return;
    setActingId(id);
    try {
      await api.banAdminPlayer(id, !isBanned, isBanned ? 'Unbanned by admin' : 'Multi-account violation');
      onFeedback({ type: 'success', text: `${name} ${isBanned ? 'unbanned' : 'banned'}!` });
      load();
    } catch (err) {
      onFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setActingId(null);
    }
  };

  const banCluster = async (id: string, name: string) => {
    if (!window.confirm(`Ban entire linked multi-account cluster for ${name} (${id})?`)) return;
    setActingId(id);
    try {
      await api.banAdminPlayerCluster(id, 'Linked multi-account cluster ban');
      onFeedback({ type: 'success', text: `Linked cluster banned for ${name}!` });
      load();
    } catch (err) {
      onFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setActingId(null);
    }
  };

  const frozenCount = summary?.frozen ?? players.filter((p) => p.isPayoutFrozen).length;

  const q = search.trim().toLowerCase();
  const visible = players.filter((p) => {
    if (filter === 'red' || filter === 'yellow' || filter === 'green') {
      if (p.flag !== filter) return false;
    } else if (filter === 'bot_emu') {
      if (!p.isBotOrEmu) return false;
    } else if (filter === 'referrers') {
      if ((p.referralCount || 0) <= 0) return false;
    } else if (filter === 'all_free') {
      if (!p.isAllFree) return false;
    } else if (filter === 'online') {
      if (!p.isOnline) return false;
    } else if (filter === 'frozen') {
      if (!p.isPayoutFrozen) return false;
    }
    if (q) {
      const hay = `${p.id ?? ''} ${p.firstName ?? ''} ${p.username ?? ''} ${p.referredBy ?? ''}`.toLowerCase();
      return hay.includes(q);
    }
    return true;
  });

  return (
    <div className="w-full space-y-3 mb-4">
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-slate-900/80 p-2.5 rounded-xl border border-white/10 text-center">
          <div className="text-[10px] font-mono text-slate-400">TOTAL</div>
          <div className="text-base font-bold font-mono text-white">{summary?.total ?? players.length}</div>
        </div>
        <div className="bg-blue-950/40 p-2.5 rounded-xl border border-blue-500/30 text-center">
          <div className="text-[10px] font-mono text-blue-300">ONLINE NOW</div>
          <div className="text-base font-bold font-mono text-blue-400">{summary?.online ?? 0}</div>
        </div>
        <div className="bg-cyan-950/40 p-2.5 rounded-xl border border-cyan-500/30 text-center">
          <div className="text-[10px] font-mono text-cyan-300">FROZEN</div>
          <div className="text-base font-bold font-mono text-cyan-400">{frozenCount}</div>
        </div>
        <div className="bg-red-950/40 p-2.5 rounded-xl border border-red-500/40 text-center">
          <div className="text-[10px] font-mono text-red-300">🔴 RED FLAG</div>
          <div className="text-base font-bold font-mono text-red-400">{summary?.red ?? 0}</div>
        </div>
        <div className="bg-amber-950/40 p-2.5 rounded-xl border border-amber-500/40 text-center">
          <div className="text-[10px] font-mono text-amber-300">🟡 YELLOW</div>
          <div className="text-base font-bold font-mono text-amber-400">{summary?.yellow ?? 0}</div>
        </div>
        <div className="bg-emerald-950/40 p-2.5 rounded-xl border border-emerald-500/40 text-center">
          <div className="text-[10px] font-mono text-emerald-300">🟢 CLEAN</div>
          <div className="text-base font-bold font-mono text-emerald-400">{summary?.green ?? 0}</div>
        </div>
      </div>

      <input
        type="text"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search player by ID, name, @username, or inviter ID..."
        className="w-full px-3 py-2 rounded-xl bg-slate-900/80 border border-white/10 text-xs font-mono text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
      />

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[10px] font-mono">
        {([
          ['all', 'All'],
          ['online', '● Online'],
          ['referrers', '👥 Referrers'],
          ['bot_emu', `🤖 Bot/Emu${summary?.botEmu ? ` (${summary.botEmu})` : ''}`],
          ['all_free', '👑 All Free'],
          ['red', '🔴 Multi-Acct'],
          ['yellow', '🟡 Same Net'],
          ['frozen', '❄️ Frozen'],
          ['green', '🟢 Clean'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setFilter(id)}
            className={`px-2.5 py-1.5 rounded-lg font-bold whitespace-nowrap border ${filter === id ? 'bg-blue-600 text-white border-blue-400' : 'bg-slate-900/70 text-slate-400 border-white/10'}`}
          >
            {label}
          </button>
        ))}
        <button onClick={load} className="ml-auto p-1.5 rounded-lg bg-slate-900 border border-white/10 text-slate-300">
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {dmTarget && (
        <div className="p-3 rounded-xl bg-indigo-950/50 border border-indigo-500/40 space-y-2">
          <div className="flex items-center justify-between">
            <div className="text-xs font-mono font-bold text-indigo-200 flex items-center gap-1.5">
              <MessageSquare size={13} /> Send Bot DM — {dmTarget.firstName} ({dmTarget.id})
            </div>
            <button onClick={() => setDmTarget(null)} className="text-slate-400 hover:text-white">
              <X size={14} />
            </button>
          </div>
          <div className="flex gap-1.5 flex-wrap">
            {DM_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => setDmText(tpl.text)}
                className="px-2 py-1 rounded-lg bg-indigo-500/20 border border-indigo-400/30 text-[10px] font-mono text-indigo-200 hover:bg-indigo-500/30"
              >
                {tpl.label}
              </button>
            ))}
          </div>
          <textarea
            value={dmText}
            onChange={(e) => setDmText(e.target.value)}
            rows={3}
            placeholder="Write a personal message to deliver via Telegram bot..."
            className="w-full p-2 rounded-lg bg-slate-950/80 border border-white/10 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-400"
          />
          <button
            disabled={sendingDm || !dmText.trim()}
            onClick={sendDm}
            className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-mono font-bold flex items-center justify-center gap-1.5"
          >
            {sendingDm ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
            Send Personal Message via Bot
          </button>
        </div>
      )}

      {loading ? (
        <div className="py-10 flex justify-center"><Loader2 size={22} className="animate-spin text-blue-400" /></div>
      ) : (
        <div className="space-y-2">
          {visible.map((p) => {
            const refCount = Number(p.referralCount || 0);
            const isExpanded = expandedRefId === p.id;
            const refList = refCache[p.id] || [];
            const isLoadingRefs = loadingRefId === p.id;
            const hasLinked = (p.deviceAccounts > 1 || p.ipAccounts > 1 || p.sharedWalletAccounts > 0);
            const isLinkedExpanded = expandedLinkId === p.id;
            const linkedList = linkCache[p.id] || [];
            const isLoadingLinked = loadingLinkId === p.id;

            return (
              <div key={p.id} className="p-3 rounded-xl bg-slate-900/80 border border-white/10 space-y-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className={`w-2 h-2 rounded-full ${p.isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'}`} />
                  <span className="text-xs font-bold text-white">{p.firstName || 'Player'} {p.username ? `(@${p.username})` : ''}</span>
                  <span className={`text-[9px] px-1.5 py-0.5 rounded font-mono font-bold uppercase border ${p.flag === 'red' ? 'bg-red-500/20 text-red-300 border-red-500/40' : p.flag === 'yellow' ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'}`}>
                    {p.flag === 'red'
                      ? `🔴 RED (${p.deviceAccounts} dev${p.sharedWalletAccounts > 0 ? ` / ${p.sharedWalletAccounts} wal` : ''})`
                      : p.flag === 'yellow'
                      ? `🟡 YELLOW (${p.ipAccounts} net)`
                      : '🟢 GREEN'}
                  </span>
                  {p.isVerified && <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 font-mono">✓ Wallet</span>}
                  {p.isAllFree && <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-200 border border-amber-400/50 font-mono font-bold">👑 ALL FREE</span>}
                  {p.isPayoutFrozen && <span className="text-[9px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 font-mono font-bold">❄️ FROZEN</span>}
                  {p.isBotOrEmu && <span className="text-[9px] px-1.5 py-0.5 rounded bg-fuchsia-500/25 text-fuchsia-200 border border-fuchsia-400/50 font-mono font-bold inline-flex items-center gap-0.5"><Bot size={9} /> BOT/EMU</span>}
                  {Number(p.riskScore || 0) >= 40 && <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40 font-mono font-bold">Risk {p.riskScore}</span>}
                  {p.isBanned && <span className="text-[9px] px-1.5 py-0.5 rounded bg-red-600 text-white font-mono">BANNED</span>}
                </div>

                <div className="grid grid-cols-3 gap-1.5 text-[10px] font-mono bg-slate-950/60 border border-white/5 rounded-lg px-2.5 py-1.5">
                  <div><span className="text-slate-400">GRAM:</span> <span className="text-blue-300 font-bold">{p.tonBalance ?? 0}</span></div>
                  <div><span className="text-slate-400">MINED NC:</span> <span className="text-emerald-300 font-bold">{p.minedNcBalance ?? 0}</span></div>
                  <div><span className="text-slate-400">FUEL NC:</span> <span className="text-amber-300 font-bold">{p.ncBalance ?? 0}</span></div>
                </div>

                <div className="grid grid-cols-2 gap-1.5 text-[10px] font-mono bg-slate-950/50 border border-white/5 rounded-lg px-2.5 py-1.5">
                  <div className="flex items-center gap-1.5 text-purple-300 flex-wrap">
                    <Users size={11} className="shrink-0 text-purple-400" />
                    <span className="text-slate-400">REFERRED:</span>
                    <span className="font-bold text-purple-200">{refCount}</span> <span className={`text-[9px] px-1 py-0.5 rounded font-mono font-bold ${Number(p.validReferralCount || 0) >= 3 ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35' : 'bg-slate-800 text-slate-300 border border-white/10'}`}>Valid {Number(p.validReferralCount || 0)}/3</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-sky-300">
                    <Calendar size={11} className="shrink-0 text-sky-400" />
                    <span className="text-slate-400">JOINED:</span>
                    <span className="font-bold text-sky-200">{formatJoinedDate(p.joinedAt)}</span>
                  </div>
                  {p.referredBy && (
                    <div className="col-span-2 pt-1 border-t border-white/5 flex items-center justify-between gap-2 text-[10px]">
                      <span className="text-slate-400 truncate">
                        Invited by: <span className="text-slate-200 font-bold">{p.referredByName || p.referredBy}</span> ({p.referredBy})
                      </span>
                      <button
                        type="button"
                        onClick={() => setSearch(String(p.referredBy))}
                        className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-sky-300 border border-white/10 text-[9px] shrink-0"
                      >
                        Find Inviter
                      </button>
                    </div>
                  )}
                </div>

                <div className="text-[10px] font-mono text-slate-400 flex items-center gap-2 flex-wrap">
                  <span>ID: {p.id}</span><span>•</span>
                  <span>{p.isOnline ? '🟢 Online now' : `Last: ${formatLastOnline(p.lastOnline)}`}</span><span>•</span>
                  <span>Time: {formatOnlineDuration(p.onlineSeconds)}</span>
                  {p.warningCount > 0 && <span className="text-amber-400">• ⚠ {p.warningCount}</span>}
                </div>

                <button
                  type="button"
                  onClick={() => toggleReferrals(p.id)}
                  className={`w-full py-1.5 px-2.5 rounded-lg text-[11px] font-mono font-bold flex items-center justify-between border transition-colors ${
                    isExpanded
                      ? 'bg-purple-500/25 border-purple-400/50 text-purple-100'
                      : refCount > 0
                      ? 'bg-purple-500/15 border-purple-500/35 text-purple-200 hover:bg-purple-500/25'
                      : 'bg-slate-800/70 border-white/10 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <Users size={12} />
                    Referred Accounts ({refCount})
                  </span>
                  {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>

                {isExpanded && (
                  <div className="rounded-xl bg-slate-950/90 border border-purple-500/30 p-2.5 space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-mono text-purple-300 border-b border-white/10 pb-1.5">
                      <span>REFERRED BY {p.firstName || p.id} ({refCount})</span>
                      {!isLoadingRefs && (
                        <button
                          type="button"
                          onClick={async () => {
                            setLoadingRefId(p.id);
                            try {
                              const res = await api.getAdminPlayerReferrals(p.id);
                              setRefCache((prev) => ({ ...prev, [p.id]: res.referrals || [] }));
                            } catch (err) {
                              onFeedback({ type: 'error', text: (err as Error).message || 'Failed to refresh referrals' });
                            } finally {
                              setLoadingRefId(null);
                            }
                          }}
                          className="text-slate-400 hover:text-white flex items-center gap-1"
                        >
                          <RefreshCw size={10} /> Refresh
                        </button>
                      )}
                    </div>

                    {isLoadingRefs ? (
                      <div className="py-4 flex justify-center">
                        <Loader2 size={16} className="animate-spin text-purple-400" />
                      </div>
                    ) : refList.length === 0 ? (
                      <div className="py-3 text-center text-[11px] font-mono text-slate-500">
                        No referred accounts found.
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-72 overflow-y-auto pr-0.5">
                        {refList.map((r: any) => (
                          <div key={r.id} className="p-2 rounded-lg bg-slate-900/90 border border-white/10 space-y-1">
                            <div className="flex items-center justify-between gap-1.5 flex-wrap">
                              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${r.isOnline ? 'bg-emerald-400' : 'bg-slate-600'}`} />
                                <span className="text-[11px] font-bold text-white truncate">
                                  {r.firstName || 'Player'} {r.username ? `(@${r.username})` : ''}
                                </span>
                                {r.isVerified && <span className="text-[9px] px-1 py-0.5 rounded bg-blue-500/20 text-blue-300 font-mono">✓ Wallet</span>}
                                {r.isBanned && <span className="text-[9px] px-1 py-0.5 rounded bg-red-600 text-white font-mono">BANNED</span>}
                                {r.sameDeviceAsReferrer && (
                                  <span className="text-[9px] px-1 py-0.5 rounded bg-red-500/25 border border-red-500/40 text-red-300 font-mono font-bold">
                                    🔴 Same Device
                                  </span>
                                )}
                                {!r.sameDeviceAsReferrer && r.sameIpAsReferrer && (
                                  <span className="text-[9px] px-1 py-0.5 rounded bg-amber-500/25 border border-amber-500/40 text-amber-300 font-mono font-bold">
                                    🟡 Same IP
                                  </span>
                                )}
{r.isActiveFriend === false && (
<span className="text-[9px] px-1 py-0.5 rounded bg-slate-700/80 border border-slate-500/40 text-slate-300 font-mono font-bold">
⏳ Inactive
</span>
)}
                              </div>
                            </div>

                            <div className="text-[10px] font-mono text-slate-400 flex items-center gap-2 flex-wrap">
                              <span>ID: {r.id}</span>
                              <span>•</span>
                              <span className="text-sky-300">Joined: {formatJoinedDate(r.joinedAt)}</span>
                              <span>•</span>
                              <span>{r.isOnline ? '🟢 Online' : `Last: ${formatLastOnline(r.lastOnline)}`}</span>
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-0.5">
                              <div className="text-[10px] font-mono text-slate-300 flex items-center gap-2.5 flex-wrap">
                                <span>GRAM: <strong className="text-blue-300">{r.tonBalance}</strong></span>
                                <span>MINED: <strong className="text-emerald-300">{r.minedNcBalance}</strong></span>
                                <span>FUEL: <strong className="text-amber-300">{r.ncBalance}</strong></span>
                              </div>
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setSearch(String(r.id))}
                                  className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 text-[9px] font-mono flex items-center gap-1"
                                >
                                  <Search size={9} /> Inspect
                                </button>
                                <button
                                  type="button"
                                  disabled={actingId === r.id}
                                  onClick={() => toggleBan(r.id, r.firstName || r.id, Boolean(r.isBanned))}
                                  className={`px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold ${
                                    r.isBanned
                                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                      : 'bg-red-500/15 border-red-500/40 text-red-300'
                                  }`}
                                >
                                  {r.isBanned ? 'Unban' : 'Ban'}
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {hasLinked && (
                  <>
                    <button
                      type="button"
                      onClick={() => toggleLinked(p.id)}
                      className={`w-full py-1.5 px-2.5 rounded-lg text-[11px] font-mono font-bold flex items-center justify-between border transition-colors ${
                        isLinkedExpanded
                          ? 'bg-rose-500/25 border-rose-400/50 text-rose-100'
                          : 'bg-rose-500/15 border-rose-500/35 text-rose-200 hover:bg-rose-500/25'
                      }`}
                    >
                      <span className="flex items-center gap-1.5">
                        <Link2 size={12} />
                        Same Device / IP Accounts ({Math.max(p.deviceAccounts - 1, p.ipAccounts - 1, p.sharedWalletAccounts, 0)})
                      </span>
                      {isLinkedExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                    </button>

                    {isLinkedExpanded && (
                      <div className="rounded-xl bg-slate-950/90 border border-rose-500/30 p-2.5 space-y-2">
                        <div className="text-[10px] font-mono text-rose-300 border-b border-white/10 pb-1.5">
                          LINKED ACCOUNTS FOR {p.firstName || p.id}
                        </div>
                        {isLoadingLinked ? (
                          <div className="py-4 flex justify-center">
                            <Loader2 size={16} className="animate-spin text-rose-400" />
                          </div>
                        ) : linkedList.length === 0 ? (
                          <div className="py-3 text-center text-[11px] font-mono text-slate-500">
                            No linked accounts found.
                          </div>
                        ) : (
                          <div className="space-y-1.5 max-h-72 overflow-y-auto pr-0.5">
                            {linkedList.map((lk: any) => (
                              <div key={lk.id} className="p-2 rounded-lg bg-slate-900/90 border border-white/10 space-y-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${lk.isOnline ? 'bg-emerald-400' : 'bg-slate-600'}`} />
                                  <span className="text-[11px] font-bold text-white truncate">
                                    {lk.firstName || 'Player'} {lk.username ? `(@${lk.username})` : ''}
                                  </span>
                                  {lk.sameInstallId && <span className="text-[9px] px-1 py-0.5 rounded bg-red-600/30 border border-red-400/50 text-red-200 font-mono font-bold">📱 Same Phone</span>}
                                  {lk.sameDeviceHash && <span className="text-[9px] px-1 py-0.5 rounded bg-red-500/20 border border-red-500/40 text-red-300 font-mono font-bold">🖥️ Same Hardware</span>}
                                  {lk.sameWallet && <span className="text-[9px] px-1 py-0.5 rounded bg-orange-500/25 border border-orange-400/50 text-orange-200 font-mono font-bold">💳 Same Wallet</span>}
                                  {lk.sameIp && <span className="text-[9px] px-1 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 font-mono font-bold">🌐 Same IP</span>}
                                  {lk.isBotOrEmu && <span className="text-[9px] px-1 py-0.5 rounded bg-fuchsia-500/25 border border-fuchsia-400/40 text-fuchsia-200 font-mono font-bold">🤖 Bot/Emu</span>}
                                  {lk.isBanned && <span className="text-[9px] px-1 py-0.5 rounded bg-red-600 text-white font-mono">BANNED</span>}
                                </div>
                                <div className="text-[10px] font-mono text-slate-400 flex items-center gap-2 flex-wrap">
                                  <span>ID: {lk.id}</span>
                                  <span>•</span>
                                  <span>Joined: {formatJoinedDate(lk.joinedAt)}</span>
                                  <span>•</span>
                                  <span>Risk: {lk.riskScore}</span>
                                </div>
                                <div className="flex items-center justify-between gap-2 pt-0.5">
                                  <div className="text-[10px] font-mono text-slate-300 flex items-center gap-2.5 flex-wrap">
                                    <span>GRAM: <strong className="text-blue-300">{lk.tonBalance}</strong></span>
                                    <span>MINED: <strong className="text-emerald-300">{lk.minedNcBalance}</strong></span>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => setSearch(String(lk.id))}
                                      className="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-200 text-[9px] font-mono flex items-center gap-1"
                                    >
                                      <Search size={9} /> Inspect
                                    </button>
                                    <button
                                      type="button"
                                      disabled={actingId === lk.id}
                                      onClick={() => toggleBan(lk.id, lk.firstName || lk.id, Boolean(lk.isBanned))}
                                      className={`px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold ${
                                        lk.isBanned
                                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                                          : 'bg-red-500/15 border-red-500/40 text-red-300'
                                      }`}
                                    >
                                      {lk.isBanned ? 'Unban' : 'Ban'}
                                    </button>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                )}

                <div className="grid grid-cols-4 gap-1.5">
                  <button
                    disabled={actingId === p.id}
                    onClick={() => { setDmTarget(p); setDmText(''); }}
                    className="py-1.5 rounded-lg bg-indigo-500/15 border border-indigo-500/40 text-indigo-300 text-[11px] font-mono font-bold flex items-center justify-center gap-1"
                  >
                    <MessageSquare size={12} /> DM
                  </button>
                  <button
                    disabled={actingId === p.id}
                    onClick={() => toggleFreeze(p.id, p.firstName, Boolean(p.isPayoutFrozen))}
                    className={`py-1.5 rounded-lg text-[11px] font-mono font-bold flex items-center justify-center gap-1 border ${p.isPayoutFrozen ? 'bg-cyan-500/25 border-cyan-400/50 text-cyan-200' : 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'}`}
                  >
                    <Snowflake size={12} /> {p.isPayoutFrozen ? 'Unfrz' : 'Freeze'}
                  </button>
                  <button
                    disabled={actingId === p.id}
                    onClick={() => warn(p.id, p.firstName)}
                    className="py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[11px] font-mono font-bold flex items-center justify-center gap-1"
                  >
                    <AlertTriangle size={12} /> Warn
                  </button>
                  <button
                    disabled={actingId === p.id}
                    onClick={() => toggleBan(p.id, p.firstName, Boolean(p.isBanned))}
                    className={`py-1.5 rounded-lg text-[11px] font-mono font-bold flex items-center justify-center gap-1 border ${p.isBanned ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-red-500/15 border-red-500/40 text-red-300'}`}
                  >
                    <Ban size={12} /> {p.isBanned ? 'Unban' : 'Ban'}
                  </button>
                </div>

                <button
                  disabled={actingId === p.id}
                  onClick={() => toggleAllFree(p.id, p.firstName, Boolean(p.isAllFree))}
                  className={`w-full py-1.5 rounded-lg text-[11px] font-mono font-bold flex items-center justify-center gap-1.5 border ${
                    p.isAllFree
                      ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                      : 'bg-amber-500/15 border-amber-400/45 text-amber-200 hover:bg-amber-500/25'
                  }`}
                >
                  <Crown size={12} /> {p.isAllFree ? '👑 All Free ACTIVE (Click to Restore Rules)' : '👑 Make All Free (Remove All Limits & Rules)'}
                </button>
                {(p.deviceAccounts > 1 || p.sharedWalletAccounts > 0) && !p.isBanned && (
                  <button
                    disabled={actingId === p.id}
                    onClick={() => banCluster(p.id, p.firstName)}
                    className="w-full py-1.5 rounded-lg bg-red-600/90 hover:bg-red-600 border border-red-400/50 text-white text-[11px] font-mono font-bold flex items-center justify-center gap-1.5"
                  >
                    <Flame size={12} /> Ban Entire Linked Multi-Account Cluster
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
