import React, { useEffect, useState, useCallback } from 'react';
import { api } from '../../services/api.js';
import { Bot, Clock, Send, Trash2, Loader2 } from 'lucide-react';

export const AdminBotAutoTab: React.FC<{ onFeedback: (fb: { type: 'success' | 'error'; text: string }) => void }> = ({ onFeedback }) => {
  const [channel, setChannel] = useState('@deimminingofficial');
  const [postId, setPostId] = useState('');
  const [rewardNc, setRewardNc] = useState('300');
  const [savingRx, setSavingRx] = useState(false);

  const [msgs, setMsgs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [targetChat, setTargetChat] = useState('@deimminingofficial');
  const [msgText, setMsgText] = useState('');
  const [intervalMins, setIntervalMins] = useState('180');
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, m] = await Promise.all([api.getAppSettings().catch(() => ({} as any)), api.getScheduledMessages()]);
      if ((s as any).reactionChannel) setChannel(String((s as any).reactionChannel));
      if ((s as any).reactionPostId !== undefined) setPostId(String((s as any).reactionPostId));
      if ((s as any).reactionRewardNc !== undefined) setRewardNc(String((s as any).reactionRewardNc));
      setMsgs(m.messages || []);
    } catch (err) {
      onFeedback({ type: 'error', text: (err as Error).message || 'Failed to load bot automation' });
    } finally {
      setLoading(false);
    }
  }, [onFeedback]);

  useEffect(() => { load(); }, [load]);

  const saveReaction = async () => {
    setSavingRx(true);
    try {
      await api.updateAppSettings({ reactionChannel: channel.trim(), reactionPostId: postId.trim(), reactionRewardNc: Number(rewardNc) || 300 });
      onFeedback({ type: 'success', text: 'Reaction verifier config saved!' });
    } catch (err) {
      onFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setSavingRx(false);
    }
  };

  const addMsg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetChat.trim() || !msgText.trim()) return;
    setCreating(true);
    try {
      await api.createScheduledMessage({ targetChat: targetChat.trim(), messageText: msgText.trim(), intervalMinutes: Math.max(5, Number(intervalMins) || 180) });
      setMsgText('');
      onFeedback({ type: 'success', text: 'Scheduled repeating message added!' });
      load();
    } catch (err) {
      onFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="w-full space-y-4 mb-4">
      <div className="obsidian-card rounded-2xl p-4 space-y-3">
        <h3 className="text-xs font-bold font-mono uppercase text-slate-200 flex items-center gap-1.5">
          <Bot size={15} className="text-blue-400" /> Channel Reaction Verifier
        </h3>
        <div className="grid grid-cols-2 gap-2">
          <input type="text" value={channel} onChange={(e) => setChannel(e.target.value)} placeholder="@channel" className="bg-slate-950/70 border border-white/10 rounded-lg px-2.5 py-2 text-xs text-white font-mono" />
          <input type="text" value={postId} onChange={(e) => setPostId(e.target.value)} placeholder="Post ID (e.g. 42)" className="bg-slate-950/70 border border-white/10 rounded-lg px-2.5 py-2 text-xs text-white font-mono" />
        </div>
        <input type="number" value={rewardNc} onChange={(e) => setRewardNc(e.target.value)} placeholder="Reward Fuel NC" className="w-full bg-slate-950/70 border border-white/10 rounded-lg px-2.5 py-2 text-xs text-emerald-400 font-mono" />
        <button type="button" disabled={savingRx} onClick={saveReaction} className="w-full py-2 rounded-xl bg-blue-600 text-white text-xs font-mono font-bold">
          {savingRx ? 'Saving...' : 'Save Reaction Verifier'}
        </button>
      </div>

      <div className="obsidian-card rounded-2xl p-4 space-y-3">
        <h3 className="text-xs font-bold font-mono uppercase text-slate-200 flex items-center gap-1.5">
          <Clock size={15} className="text-amber-400" /> Scheduled Repeating Messages
        </h3>
        <form onSubmit={addMsg} className="space-y-2">
          <div className="grid grid-cols-3 gap-2">
            <input type="text" value={targetChat} onChange={(e) => setTargetChat(e.target.value)} required placeholder="@channel" className="col-span-2 bg-slate-950/70 border border-white/10 rounded-lg px-2.5 py-2 text-xs text-white font-mono" />
            <input type="number" min="5" value={intervalMins} onChange={(e) => setIntervalMins(e.target.value)} required placeholder="Mins" className="bg-slate-950/70 border border-white/10 rounded-lg px-2.5 py-2 text-xs text-amber-300 font-mono" />
          </div>
          <textarea rows={2} value={msgText} onChange={(e) => setMsgText(e.target.value)} required placeholder="Repeating broadcast text..." className="w-full bg-slate-950/70 border border-white/10 rounded-lg px-2.5 py-2 text-xs text-white" />
          <button type="submit" disabled={creating} className="w-full py-2 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-300 text-xs font-mono font-bold">
            {creating ? 'Adding...' : '+ Add Repeating Message'}
          </button>
        </form>

        {loading ? (
          <div className="py-6 flex justify-center"><Loader2 size={18} className="animate-spin text-amber-400" /></div>
        ) : (
          <div className="space-y-2">
            {msgs.map((item) => (
              <div key={item.id} className="p-3 rounded-xl bg-slate-950/70 border border-white/10 space-y-2">
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-blue-300 font-bold">{item.target_chat}</span>
                  <span className="text-amber-300">Every {item.interval_minutes}m</span>
                </div>
                <p className="text-xs text-slate-200 whitespace-pre-wrap">{item.message_text}</p>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={async () => { const m = window.prompt('Repeat interval (minutes):', String(item.interval_minutes)); if (!m) return; await api.updateScheduledMessage(item.id, { intervalMinutes: Math.max(5, Number(m) || 180) }); load(); }} className="px-2 py-1 rounded-lg bg-slate-900 border border-white/10 text-[10px] font-mono text-slate-300">Edit Time</button>
                  <button type="button" onClick={async () => { await api.updateScheduledMessage(item.id, { isEnabled: !item.is_enabled }); load(); }} className={`px-2 py-1 rounded-lg border text-[10px] font-mono ${item.is_enabled ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300' : 'bg-slate-900 border-white/10 text-slate-400'}`}>{item.is_enabled ? 'Active' : 'Paused'}</button>
                  <button type="button" onClick={async () => { await api.sendScheduledMessageNow(item.id); onFeedback({ type: 'success', text: `Sent #${item.id} now!` }); }} className="px-2 py-1 rounded-lg bg-blue-600/20 border border-blue-400/40 text-blue-300 text-[10px] font-mono flex items-center gap-1"><Send size={10} /> Send</button>
                  <button type="button" onClick={async () => { if (!window.confirm('Delete?')) return; await api.deleteScheduledMessage(item.id); load(); }} className="ml-auto p-1.5 rounded-lg bg-red-950/40 border border-red-500/30 text-red-400"><Trash2 size={12} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
