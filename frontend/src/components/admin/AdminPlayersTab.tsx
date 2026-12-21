import React, { useEffect, useState, useCallback } from 'react';
import { api } from '../../services/api.js';
import { Loader2, RefreshCw, AlertTriangle, Ban } from 'lucide-react';

export const AdminPlayersTab: React.FC<{ onFeedback: (fb: { type: 'success' | 'error'; text: string }) => void }> = ({ onFeedback }) => {
  const [summary, setSummary] = useState<any>(null);
  const [players, setPlayers] = useState<any[]>([]);
  const [filter, setFilter] = useState<'all' | 'red' | 'yellow' | 'green' | 'verified' | 'online'>('all');
  const [loading, setLoading] = useState(true);
  const [actingId, setActingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getAdminPlayers();
      setSummary(res.summary || null);
      setPlayers(res.players || []);
    } catch (err) {
      onFeedback({ type: 'error', text: (err as Error).message || 'Failed to load players' });
    } finally {
      setLoading(false);
    }
  }, [onFeedback]);

  useEffect(() => { load(); }, [load]);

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

  const visible = players.filter((p) => {
    if (filter === 'red' || filter === 'yellow' || filter === 'green') return p.flag === filter;
    if (filter === 'verified') return p.isVerified;
    if (filter === 'online') return p.isOnline;
    return true;
  });

  return (
    <div className="w-full space-y-3 mb-4">
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-slate-900/80 p-2.5 rounded-xl border border-white/10 text-center">
          <div className="text-[10px] font-mono text-slate-400">TOTAL</div>
          <div className="text-base font-bold font-mono text-white">{summary?.total ?? players.length}</div>
        </div>
        <div className="bg-emerald-950/40 p-2.5 rounded-xl border border-emerald-500/30 text-center">
          <div className="text-[10px] font-mono text-emerald-300">VERIFIED</div>
          <div className="text-base font-bold font-mono text-emerald-400">{summary?.verified ?? 0}</div>
        </div>
        <div className="bg-blue-950/40 p-2.5 rounded-xl border border-blue-500/30 text-center">
          <div className="text-[10px] font-mono text-blue-300">ONLINE</div>
          <div className="text-base font-bold font-mono text-blue-400">{summary?.online ?? 0}</div>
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
          <div className="text-[10px] font-mono text-emerald-300">🟢 GREEN</div>
          <div className="text-base font-bold font-mono text-emerald-400">{summary?.green ?? 0}</div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[10px] font-mono">
        {([
          ['all', 'All'], ['red', '🔴 Same Device'], ['yellow', '🟡 Same Network'],
          ['green', '🟢 Clean 1:1'], ['verified', '✓ Verified'], ['online', '● Online'],
        ] as const).map(([id, label]) => (
          <button key={id} onClick={() => setFilter(id)} className={`px-2.5 py-1.5 rounded-lg font-bold whitespace-nowrap border ${filter === id ? 'bg-blue-600 text-white border-blue-400' : 'bg-slate-900/70 text-slate-400 border-white/10'}`}>
            {label}
          </button>
        ))}
        <button onClick={load} className="ml-auto p-1.5 rounded-lg bg-slate-900 border border-white/10 text-slate-300">
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {loading ? (
        <div className="py-10 flex justify-center"><Loader2 size={22} className="animate-spin text-blue-400" /></div>
      ) : (
        <div className="space-y-2">
          {visible.map((p) => (
            <div key={p.id} className="p-3 rounded-xl bg-slate-900/80 border border-white/10 space-y-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className={`w-2 h-2 rounded-full ${p.isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-slate-600'}`} />
                <span className="text-xs font-bold text-white">{p.firstName} ({p.username})</span>
                <span className={`text-[9px] px-1.5 py-0.5 rounded font-mono font-bold uppercase border ${p.flag === 'red' ? 'bg-red-500/20 text-red-300 border-red-500/40' : p.flag === 'yellow' ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'}`}>
                  {p.flag === 'red' ? `🔴 RED (${p.deviceAccounts} dev)` : p.flag === 'yellow' ? `🟡 YELLOW (${p.ipAccounts} net)` : '🟢 GREEN'}
                </span>
                {p.isVerified && <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 font-mono">✓ Wallet</span>}
                {p.isBanned && <span className="text-[9px] px-1.5 py-0.5 rounded bg-red-600 text-white font-mono">BANNED</span>}
              </div>
              <div className="text-[10px] font-mono text-slate-400 flex items-center gap-2 flex-wrap">
                <span>ID: {p.id}</span><span>•</span>
                <span>Joined: {p.joinedAt ? new Date(p.joinedAt).toLocaleDateString() : '-'}</span>
                {p.warningCount > 0 && <span className="text-amber-400">• ⚠ {p.warningCount}</span>}
              </div>
              <div className="flex gap-2">
                <button disabled={actingId === p.id} onClick={() => warn(p.id, p.firstName)} className="flex-1 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-300 text-[11px] font-mono font-bold flex items-center justify-center gap-1">
                  <AlertTriangle size={12} /> Warn
                </button>
                <button disabled={actingId === p.id} onClick={() => toggleBan(p.id, p.firstName, Boolean(p.isBanned))} className={`flex-1 py-1.5 rounded-lg text-[11px] font-mono font-bold flex items-center justify-center gap-1 border ${p.isBanned ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300' : 'bg-red-500/15 border-red-500/40 text-red-300'}`}>
                  <Ban size={12} /> {p.isBanned ? 'Unban' : 'Ban'}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
