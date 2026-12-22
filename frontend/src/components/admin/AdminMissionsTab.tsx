import React, { useEffect, useState, useCallback } from 'react';
import { api } from '../../services/api.js';
import { Mission } from '../../types/index.js';
import { PlusCircle, Power, Trash2, Pencil, Loader2, Repeat } from 'lucide-react';

type MissionTaskType = 'telegram_join' | 'telegram_reaction' | 'screenshot_social' | 'visit_url' | 'bot_launch';

export const AdminMissionsTab: React.FC<{ onFeedback: (fb: { type: 'success' | 'error'; text: string }) => void }> = ({ onFeedback }) => {
  const [missions, setMissions] = useState<Mission[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [taskType, setTaskType] = useState<MissionTaskType>('telegram_join');
  const [url, setUrl] = useState('');
  const [chatId, setChatId] = useState('');
  const [nc, setNc] = useState('500');
  const [ton, setTon] = useState('0');
  const [repeatMins, setRepeatMins] = useState('0');
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<any | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res: any = await api.getAdminMissions().catch(() => api.getAvailableMissions());
      setMissions((res.missions || []).map((m: any) => ({ ...m, isActive: m.isActive !== undefined ? Boolean(m.isActive) : !m.isCompleted })));
    } catch (err) {
      onFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setLoading(false);
    }
  }, [onFeedback]);

  useEffect(() => { load(); }, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const isTg = taskType === 'telegram_join' || taskType === 'telegram_reaction';
      await api.createAdminMission({
        title, description: desc, actionUrl: url,
        telegramChatId: isTg ? (chatId || null) : null,
        category: taskType === 'screenshot_social' ? 'social' : (isTg ? 'telegram' : 'partner'),
        taskType, ncReward: Number(nc), tonReward: Number(ton), targetUsers: 1000, priority: 10,
        requiresProof: taskType === 'screenshot_social',
        repeatIntervalMinutes: Math.max(0, Number(repeatMins || 0)),
      });
      setTitle(''); setDesc(''); setUrl(''); setChatId(''); setRepeatMins('0');
      onFeedback({ type: 'success', text: 'Mission published!' });
      load();
    } catch (err) {
      onFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setCreating(false);
    }
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSavingEdit(true);
    try {
      await api.updateAdminMission(editing.id, {
        title: editing.title, description: editing.description, actionUrl: editing.actionUrl,
        telegramChatId: editing.telegramChatId || null,
        taskType: editing.taskType,
        ncReward: Number(editing.ncReward), tonReward: Number(editing.tonReward || 0),
        targetUsers: Number(editing.targetUsers || 1000),
        repeatIntervalMinutes: Math.max(0, Number(editing.repeatIntervalMinutes || 0)),
      });
      setEditing(null);
      onFeedback({ type: 'success', text: `Mission #${editing.id} updated!` });
      load();
    } catch (err) {
      onFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setSavingEdit(false);
    }
  };

  return (
    <div className="w-full space-y-4 mb-4">
      <form onSubmit={create} className="obsidian-card rounded-2xl p-4 space-y-2.5">
        <h3 className="text-xs font-bold font-mono uppercase text-slate-300 flex items-center gap-1.5"><PlusCircle size={15} className="text-amber-400" /> Add Mission</h3>
        <select value={taskType} onChange={(e) => setTaskType(e.target.value as MissionTaskType)} className="w-full bg-slate-950 border border-white/10 rounded-xl p-2 text-white text-xs">
          <option value="telegram_join">Telegram Channel Join (Bot Auto-Verify)</option>
          <option value="telegram_reaction">Channel Post Reaction (Bot Auto-Verify)</option>
          <option value="screenshot_social">Social Follow (Screenshot Proof)</option>
          <option value="visit_url">Simple Link Visit</option>
          <option value="bot_launch">Partner Bot Launch</option>
        </select>
        <input type="text" required placeholder="Mission Title" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full bg-slate-950/70 border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
        <input type="text" required placeholder="Description (e.g. React with any emoji on our latest announcement)" value={desc} onChange={(e) => setDesc(e.target.value)} className="w-full bg-slate-950/70 border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
        <input type="url" required placeholder={taskType === 'telegram_reaction' ? 'Channel Post URL (e.g. https://t.me/yourchannel/123)' : 'Action URL'} value={url} onChange={(e) => setUrl(e.target.value)} className="w-full bg-slate-950/70 border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
        {(taskType === 'telegram_join' || taskType === 'telegram_reaction') && (
          <input type="text" placeholder="@channel (bot must be admin in channel)" value={chatId} onChange={(e) => setChatId(e.target.value)} className="w-full bg-slate-950/70 border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
        )}
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block text-[9px] font-mono text-slate-400 mb-0.5">FUEL NC</label>
            <input type="number" value={nc} onChange={(e) => setNc(e.target.value)} placeholder="500" className="w-full bg-slate-950/70 border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-emerald-400 font-mono" />
          </div>
          <div>
            <label className="block text-[9px] font-mono text-slate-400 mb-0.5">GRAM</label>
            <input type="text" value={ton} onChange={(e) => setTon(e.target.value)} placeholder="0" className="w-full bg-slate-950/70 border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-blue-400 font-mono" />
          </div>
          <div>
            <label className="block text-[9px] font-mono text-amber-300 mb-0.5">REPEAT (MIN)</label>
            <input type="number" min="0" value={repeatMins} onChange={(e) => setRepeatMins(e.target.value)} placeholder="0 = once" className="w-full bg-slate-950/70 border border-amber-500/30 rounded-xl px-2.5 py-1.5 text-xs text-amber-300 font-mono" />
          </div>
        </div>
        <button type="submit" disabled={creating} className="w-full py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold uppercase">{creating ? 'Publishing...' : 'Publish Mission'}</button>
      </form>

      <div className="obsidian-card rounded-2xl p-4 space-y-2">
        <h3 className="text-xs font-bold font-mono uppercase text-slate-300">Missions ({missions.length})</h3>
        {loading ? <div className="py-6 flex justify-center"><Loader2 size={18} className="animate-spin text-blue-400" /></div> : missions.map((m: any) => (
          <div key={m.id} className="p-3 rounded-xl bg-slate-950/70 border border-white/10 flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <div className="font-bold text-white truncate">{m.title}</div>
              <div className="text-[10px] font-mono text-slate-400 flex flex-wrap items-center gap-1.5">
                <span>#{m.id} • {m.ncReward} NC • {m.isActive ? 'Active' : 'Disabled'}</span>
                {m.taskType === 'telegram_reaction' && <span className="px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-400/30">Reaction</span>}
                {Number(m.repeatIntervalMinutes || 0) > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/30 inline-flex items-center gap-0.5">
                    <Repeat size={9} /> {m.repeatIntervalMinutes}m
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button onClick={() => setEditing({ id: m.id, title: m.title, description: m.description || '', actionUrl: m.actionUrl || '', telegramChatId: m.telegramChatId || '', taskType: m.taskType || 'telegram_join', ncReward: m.ncReward ?? 0, tonReward: m.tonReward ?? '0', targetUsers: m.targetUsers ?? 1000, repeatIntervalMinutes: m.repeatIntervalMinutes ?? 0 })} className="p-2 rounded-lg bg-blue-500/15 text-blue-300 border border-blue-500/30"><Pencil size={13} /></button>
              <button onClick={async () => { await api.updateAdminMission(m.id, { isActive: !m.isActive }); load(); }} className="p-2 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"><Power size={13} /></button>
              <button onClick={async () => { if (!window.confirm(`Delete "${m.title}"?`)) return; await api.deleteAdminMission(m.id); load(); }} className="p-2 rounded-lg bg-red-950/40 text-red-400 border border-red-500/30"><Trash2 size={13} /></button>
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <form onSubmit={saveEdit} className="w-full max-w-md bg-slate-900 border border-white/15 rounded-2xl p-4 space-y-2.5">
            <div className="flex justify-between items-center"><span className="text-xs font-mono font-bold text-blue-300">EDIT MISSION #{editing.id}</span><button type="button" onClick={() => setEditing(null)} className="text-slate-400">✕</button></div>
            <select value={editing.taskType} onChange={(e) => setEditing({ ...editing, taskType: e.target.value })} className="w-full bg-slate-950 border border-white/10 rounded-xl p-2 text-white text-xs">
              <option value="telegram_join">Telegram Channel Join (Bot Auto-Verify)</option>
              <option value="telegram_reaction">Channel Post Reaction (Bot Auto-Verify)</option>
              <option value="screenshot_social">Social Follow (Screenshot Proof)</option>
              <option value="visit_url">Simple Link Visit</option>
              <option value="bot_launch">Partner Bot Launch</option>
            </select>
            <input type="text" required value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
            <textarea rows={2} value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
            <input type="url" value={editing.actionUrl} onChange={(e) => setEditing({ ...editing, actionUrl: e.target.value })} className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
            <input type="text" value={editing.telegramChatId} onChange={(e) => setEditing({ ...editing, telegramChatId: e.target.value })} placeholder="@channel" className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[9px] font-mono text-slate-400 mb-0.5">FUEL NC</label>
                <input type="number" value={editing.ncReward} onChange={(e) => setEditing({ ...editing, ncReward: e.target.value })} className="w-full bg-slate-950 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-emerald-400 font-mono" />
              </div>
              <div>
                <label className="block text-[9px] font-mono text-slate-400 mb-0.5">GRAM</label>
                <input type="text" value={editing.tonReward} onChange={(e) => setEditing({ ...editing, tonReward: e.target.value })} className="w-full bg-slate-950 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-blue-400 font-mono" />
              </div>
              <div>
                <label className="block text-[9px] font-mono text-slate-400 mb-0.5">TARGET USERS</label>
                <input type="number" value={editing.targetUsers} onChange={(e) => setEditing({ ...editing, targetUsers: e.target.value })} className="w-full bg-slate-950 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white font-mono" />
              </div>
              <div>
                <label className="block text-[9px] font-mono text-amber-300 mb-0.5">REPEAT (MIN, 0=ONCE)</label>
                <input type="number" min="0" value={editing.repeatIntervalMinutes} onChange={(e) => setEditing({ ...editing, repeatIntervalMinutes: e.target.value })} className="w-full bg-slate-950 border border-amber-500/30 rounded-lg px-2 py-1.5 text-xs text-amber-300 font-mono" />
              </div>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setEditing(null)} className="flex-1 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-mono">Cancel</button>
              <button type="submit" disabled={savingEdit} className="flex-1 py-2 rounded-xl bg-blue-600 text-white text-xs font-mono font-bold">{savingEdit ? 'Saving...' : 'Save Changes'}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
