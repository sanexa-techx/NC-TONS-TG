import React from 'react';
import { createPortal } from 'react-dom';
import { Globe, Check, X } from 'lucide-react';
import { useLanguage, detectSystemLanguage } from '../i18n/LanguageContext.js';
import { LanguagePreference, TRANSLATIONS } from '../i18n/translations.js';

interface LanguagePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const OPTIONS: Array<{ id: LanguagePreference; label: string; sub: string; flag: string }> = [
  { id: 'system', label: 'System Default', sub: 'Auto (Telegram / Device)', flag: '🌐' },
  { id: 'en', label: 'English', sub: 'English', flag: '🇬🇧' },
  { id: 'ru', label: 'Русский', sub: 'Russian', flag: '🇷🇺' },
  { id: 'ur', label: 'اردو', sub: 'Urdu (RTL)', flag: '🇵🇰' },
  { id: 'bn', label: 'বাংলা', sub: 'Bangla', flag: '🇧🇩' },
];

export const LanguagePickerModal: React.FC<LanguagePickerModalProps> = ({ isOpen, onClose }) => {
  const { preference, setPreference, t } = useLanguage();
  if (!isOpen) return null;

  const detected = TRANSLATIONS[detectSystemLanguage()].nativeName;

  return createPortal(
    <div className="fixed inset-0 z-[9995] bg-black/85 backdrop-blur-md flex items-center justify-center p-3" onClick={onClose}>
      <div className="w-full max-w-sm max-h-[85dvh] overflow-y-auto bg-[#0B1120] border border-white/15 rounded-3xl p-4 shadow-2xl space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Globe size={17} className="text-cyan-400" />
            <h3 className="text-sm font-black text-white">{t.header.langTitle}</h3>
          </div>
          <button type="button" onClick={onClose} className="w-7 h-7 rounded-lg bg-slate-800 text-slate-300 flex items-center justify-center hover:bg-slate-700">
            <X size={15} />
          </button>
        </div>
        <div className="space-y-1.5">
          {OPTIONS.map((opt) => {
            const active = preference === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => { setPreference(opt.id); onClose(); }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl border text-left transition-all ${
                  active ? 'bg-blue-600/25 border-blue-400/70 text-white shadow-[0_0_14px_rgba(37,99,235,0.3)]' : 'bg-slate-950/70 border-white/10 text-slate-300 hover:border-white/25'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <span className="text-lg">{opt.flag}</span>
                  <div>
                    <div className="text-xs font-bold text-white">{opt.id === 'system' ? t.header.systemDefault : opt.label}</div>
                    <div className="text-[10px] text-slate-400">{opt.id === 'system' ? `${t.header.systemDetected} (${detected})` : opt.sub}</div>
                  </div>
                </div>
                {active && <Check size={16} className="text-emerald-400 shrink-0" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>,
    document.body
  );
};
