import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, ChevronLeft, ChevronRight, Sparkles, Pickaxe, Gamepad2, Target, Users, Wallet, Globe, Bell, MessageSquare } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext.js';
import { LanguagePreference } from '../i18n/translations.js';
import { NavTab } from './Navbar.js';
import { ANNOUNCE_MESSAGES_KEY } from './FeatureAnnouncementModal.js';

export const GUIDE_SEEN_KEY = 'nc_gram_guide_seen_v1';

interface InteractiveGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateTab: (tab: NavTab) => void;
}

const STEP_ICONS = [Sparkles, Pickaxe, Gamepad2, Target, Users, Wallet, Bell];

export const InteractiveGuideModal: React.FC<InteractiveGuideModalProps> = ({ isOpen, onClose, onNavigateTab }) => {
  const { t, preference, setPreference } = useLanguage();
  const [stepIdx, setStepIdx] = useState(0);
  const steps = t.guide.steps;
  const current = steps[stepIdx] || steps[0];
  const Icon = STEP_ICONS[stepIdx] || Sparkles;

  useEffect(() => { if (isOpen) setStepIdx(0); }, [isOpen]);
  useEffect(() => { if (isOpen && current?.tab) onNavigateTab(current.tab); }, [isOpen, stepIdx, current?.tab, onNavigateTab]);

  if (!isOpen) return null;

  const handleFinish = () => {
    try {
      localStorage.setItem(GUIDE_SEEN_KEY, '1');
      localStorage.setItem(ANNOUNCE_MESSAGES_KEY, '1');
    } catch {}
    onNavigateTab('mining');
    onClose();
  };

  const progressPct = Math.round(((stepIdx + 1) / steps.length) * 100);

  return createPortal(
    <div className="fixed inset-0 z-[9995] bg-black/85 backdrop-blur-md flex items-center justify-center p-3">
      <div dir={t.dir} className="w-full max-w-md max-h-[85dvh] overflow-y-auto bg-[#0B1120] border-2 border-cyan-400/50 rounded-3xl p-4 shadow-[0_0_40px_rgba(34,211,238,0.28)] space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/20 border border-cyan-400/50 flex items-center justify-center text-cyan-300"><Icon size={17} /></div>
            <div>
              <div className="text-[10px] font-mono font-black uppercase tracking-wider text-cyan-300">{t.guide.headerBadge}</div>
              <div className="text-[11px] text-slate-400 font-mono">{t.guide.stepOf.replace('{current}', String(stepIdx + 1)).replace('{total}', String(steps.length))}</div>
            </div>
          </div>
          <button type="button" onClick={handleFinish} aria-label={t.guide.skip} className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-300 flex items-center justify-center"><X size={16} /></button>
        </div>
        <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden"><div className="h-full bg-gradient-to-r from-cyan-400 via-blue-500 to-emerald-400 transition-all duration-300" style={{ width: `${progressPct}%` }} /></div>
        {stepIdx === 0 && (
          <div className="flex items-center gap-1 flex-wrap bg-slate-950/70 p-1.5 rounded-xl border border-white/10">
            <Globe size={13} className="text-cyan-400 mx-1 shrink-0" />
            {([['system', 'Auto'], ['en', 'EN'], ['ru', 'RU'], ['ur', 'اردو'], ['bn', 'বাংলা']] as Array<[LanguagePreference, string]>).map(([code, label]) => (
              <button key={code} type="button" onClick={() => setPreference(code)} className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all ${preference === code ? 'bg-blue-600 text-white shadow' : 'bg-slate-900 text-slate-400 hover:text-white'}`}>{label}</button>
            ))}
          </div>
        )}
        <div className="rounded-2xl bg-slate-950/80 border border-white/10 p-3.5 space-y-2">
          <span className="inline-block px-2 py-0.5 rounded-md bg-blue-500/20 border border-blue-400/40 text-[10px] font-mono font-bold text-blue-300">{current.badge}</span>
          <h3 className="text-base font-black text-white leading-snug">{current.title}</h3>
          <p className="text-xs text-slate-300 leading-relaxed">{current.body}</p>
          <div className="p-2 rounded-xl bg-emerald-950/50 border border-emerald-400/30 text-[11px] text-emerald-300">💡 {current.tip}</div>
          {stepIdx === steps.length - 1 && (
            <button
              type="button"
              onClick={() => {
                handleFinish();
                window.dispatchEvent(new CustomEvent('open-notification-center', { detail: { tab: 'compose' } }));
              }}
              className="w-full py-2 px-3 rounded-xl bg-blue-500/20 hover:bg-blue-500/30 border border-blue-400/45 text-blue-200 text-xs font-bold flex items-center justify-center gap-1.5 transition"
            >
              <MessageSquare size={14} />
              <span>Open Notifications &amp; Message Admin</span>
            </button>
          )}
        </div>
        <div className="flex items-center justify-center gap-1.5">
          {steps.map((_, i) => (<button key={i} type="button" onClick={() => setStepIdx(i)} className={`h-1.5 rounded-full transition-all ${i === stepIdx ? 'w-6 bg-cyan-400' : 'w-1.5 bg-slate-700 hover:bg-slate-500'}`} />))}
        </div>
        <div className="flex items-center gap-2">
          {stepIdx > 0 ? (
            <button type="button" onClick={() => setStepIdx((s) => Math.max(0, s - 1))} className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-bold text-slate-200 flex items-center gap-1"><ChevronLeft size={15} /><span>{t.guide.back}</span></button>
          ) : (
            <button type="button" onClick={handleFinish} className="px-3.5 py-2.5 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-xs font-bold text-slate-400">{t.guide.skip}</button>
          )}
          {stepIdx < steps.length - 1 ? (
            <button type="button" onClick={() => setStepIdx((s) => Math.min(steps.length - 1, s + 1))} className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1 shadow-lg shadow-blue-600/30 active:scale-[0.98]"><span>{t.guide.next}</span><ChevronRight size={15} /></button>
          ) : (
            <button type="button" onClick={handleFinish} className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1 shadow-lg shadow-emerald-500/30 active:scale-[0.98]"><span>{t.guide.finish}</span></button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
