import React from 'react';
import { createPortal } from 'react-dom';
import { Bell, MessageSquare, Send, Sparkles, X, CheckCircle2 } from 'lucide-react';

export const ANNOUNCE_MESSAGES_KEY = 'nc_gram_announce_messages_v1';

interface FeatureAnnouncementModalProps {
  isOpen: boolean;
  isAdmin?: boolean;
  onClose: () => void;
}

export const FeatureAnnouncementModal: React.FC<FeatureAnnouncementModalProps> = ({
  isOpen,
  isAdmin = false,
  onClose,
}) => {
  if (!isOpen) return null;

  const markSeen = () => {
    try {
      localStorage.setItem(ANNOUNCE_MESSAGES_KEY, '1');
    } catch {}
  };

  const handleDismiss = () => {
    markSeen();
    onClose();
  };

  const handleTryNow = () => {
    markSeen();
    onClose();
    window.dispatchEvent(
      new CustomEvent('open-notification-center', {
        detail: { tab: isAdmin ? 'inbox' : 'compose' },
      })
    );
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9996] bg-black/85 backdrop-blur-md flex items-center justify-center p-3"
      onClick={handleDismiss}
    >
      <div
        className="w-full max-w-md max-h-[85dvh] overflow-y-auto bg-[#0B1120] border-2 border-emerald-400/45 rounded-3xl p-4 shadow-[0_0_40px_rgba(16,185,129,0.22)] space-y-3.5 text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-500/25 to-cyan-500/25 border border-emerald-400/50 flex items-center justify-center text-emerald-300 shrink-0 shadow-[0_0_16px_rgba(16,185,129,0.3)]">
              <Bell size={19} />
            </div>
            <div>
              <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-[9px] font-mono font-black uppercase tracking-wider text-emerald-300">
                <Sparkles size={10} /> New Feature Update
              </div>
              <h3 className="text-sm font-black text-white leading-tight mt-0.5">
                Direct Message Admin &amp; Notifications
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Close announcement"
            className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-300 flex items-center justify-center shrink-0"
          >
            <X size={15} />
          </button>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          You can now contact the Admin directly inside the Mini App and receive live notifications when Admin replies!
        </p>

        <div className="space-y-2">
          <div className="p-2.5 rounded-2xl bg-slate-950/80 border border-white/10 flex items-start gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-blue-500/20 border border-blue-400/40 text-blue-300 text-[11px] font-mono font-black flex items-center justify-center shrink-0 mt-0.5">
              1
            </span>
            <div className="text-xs">
              <div className="font-bold text-white">Tap the Bell (🔔) in the Profile Bar</div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Open the Bell icon at the top right — or tap your Profile and choose <span className="text-emerald-300 font-semibold">Message Admin / Support</span>.
              </p>
            </div>
          </div>

          <div className="p-2.5 rounded-2xl bg-slate-950/80 border border-white/10 flex items-start gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-300 text-[11px] font-mono font-black flex items-center justify-center shrink-0 mt-0.5">
              2
            </span>
            <div className="text-xs">
              <div className="font-bold text-white">Pick a Topic &amp; Send Your Message</div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Choose <span className="text-slate-200">Withdrawal</span>, <span className="text-slate-200">Mining / Ads</span>, <span className="text-slate-200">Account / Bug</span>, or <span className="text-slate-200">General</span>. Your Name, Telegram ID &amp; stats attach automatically.
              </p>
            </div>
          </div>

          <div className="p-2.5 rounded-2xl bg-slate-950/80 border border-white/10 flex items-start gap-2.5">
            <span className="w-6 h-6 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-mono font-black flex items-center justify-center shrink-0 mt-0.5">
              3
            </span>
            <div className="text-xs">
              <div className="font-bold text-white">Get Instant Dual Replies</div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                When Admin replies, you get a <span className="text-red-300 font-semibold">red unread badge</span> on the Bell icon AND a direct message from <span className="text-blue-300 font-mono">@nctongrambot</span>.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleDismiss}
            className="px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-bold text-slate-300 flex items-center gap-1"
          >
            <CheckCircle2 size={14} />
            <span>Got It</span>
          </button>
          <button
            type="button"
            onClick={handleTryNow}
            className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-500/25 active:scale-[0.98] transition"
          >
            {isAdmin ? <MessageSquare size={14} /> : <Send size={14} />}
            <span>{isAdmin ? 'Open Admin Inbox' : 'Try Message Admin'}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
