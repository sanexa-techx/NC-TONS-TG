import React, { useState } from 'react';
import { Shield, Sliders, Users, PlusCircle, Bot, Ticket, Award, CheckCircle2, AlertCircle } from 'lucide-react';
import { AdminSettingsTab } from '../components/admin/AdminSettingsTab.js';
import { AdminPlayersTab } from '../components/admin/AdminPlayersTab.js';
import { AdminMissionsTab } from '../components/admin/AdminMissionsTab.js';
import { AdminBotAutoTab } from '../components/admin/AdminBotAutoTab.js';
import { AdminPromoManager } from '../components/admin/AdminPromoManager.js';
import { AdminPage } from './AdminPage.js';

export const AdminV2Page: React.FC = () => {
  const [tab, setTab] = useState<'settings' | 'players' | 'missions' | 'bot' | 'promos' | 'rates'>('settings');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  return (
    <div className="flex flex-col items-center w-full max-w-md mx-auto px-4 pb-24 pt-2">
      <div className="w-full flex items-center justify-between py-2 mb-3">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-xl bg-cyber-red/20 flex items-center justify-center text-cyber-red"><Shield size={18} /></div>
          <div>
            <h2 className="text-base font-bold text-white">Admin Command Center</h2>
            <p className="text-[11px] text-slate-400">Live economic, player &amp; bot controls</p>
          </div>
        </div>
        <div className="px-2 py-0.5 rounded-lg bg-cyber-red/20 border border-cyber-red/40 text-[10px] font-mono font-bold text-cyber-red">v2 ROOT</div>
      </div>

      {feedback && (
        <div className={`w-full p-3 mb-3 rounded-xl text-xs flex items-center gap-2 ${feedback.type === 'success' ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/40' : 'bg-red-500/15 text-red-300 border border-red-500/40'}`}>
          {feedback.type === 'success' ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="w-full grid grid-cols-3 gap-1.5 p-1 bg-slate-950/70 border border-white/10 rounded-xl mb-4">
        {([
          ['settings', 'UI & Rules', Sliders],
          ['players', 'Players', Users],
          ['missions', 'Missions', PlusCircle],
          ['bot', 'Bot Auto', Bot],
          ['promos', 'Promos', Ticket],
          ['rates', 'Rates', Award],
        ] as const).map(([id, label, Icon]) => (
          <button key={id} onClick={() => setTab(id)} className={`py-2 px-1 rounded-lg text-[11px] font-mono font-bold flex items-center justify-center gap-1 ${tab === id ? 'bg-blue-600 text-white shadow' : 'bg-slate-900/60 text-slate-400 border border-white/10'}`}>
            <Icon size={12} /><span>{label}</span>
          </button>
        ))}
      </div>

      {tab === 'settings' && <AdminSettingsTab onFeedback={setFeedback} />}
      {tab === 'players' && <AdminPlayersTab onFeedback={setFeedback} />}
      {tab === 'missions' && <AdminMissionsTab onFeedback={setFeedback} />}
      {tab === 'bot' && <AdminBotAutoTab onFeedback={setFeedback} />}
      {tab === 'promos' && <AdminPromoManager />}
      {tab === 'rates' && <AdminPage embeddedRatesOnly />}
    </div>
  );
};
