import React, { useEffect, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import WebApp from '@twa-dev/sdk';
import {
  Bell,
  X,
  Send,
  RefreshCw,
  CheckCheck,
  MessageSquare,
  Copy,
  Check,
  Shield,
  Loader2,
  Reply,
} from 'lucide-react';
import { api } from '../services/api.js';
import { UserProfile } from '../types/index.js';

export interface SupportNotificationItem {
  id: number;
  userId: string;
  firstName: string;
  username: string;
  minerLevel: number;
  tonBalance: string;
  ncBalance: string;
  isVerified: boolean;
  subject: string;
  message: string;
  adminReply: string | null;
  repliedAt: string | null;
  isReadByAdmin: boolean;
  isReadByUser: boolean;
  createdAt: string;
}

const TOPICS = ['General', 'Withdrawal', 'Mining / Ads', 'Account / Bug'];

function formatTimeAgo(ts?: string | null): string {
  if (!ts) return '';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - d.getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return d.toLocaleDateString();
}

export const NotificationBellButton: React.FC<{ user: UserProfile | null }> = ({ user }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [initialTab, setInitialTab] = useState<'inbox' | 'compose'>('inbox');
  const [unreadCount, setUnreadCount] = useState(0);
  const [messages, setMessages] = useState<SupportNotificationItem[]>([]);
  const [isAdminView, setIsAdminView] = useState(Boolean(user?.isAdmin));
  const [loading, setLoading] = useState(false);

  const fetchNotifications = useCallback(async (silent = false) => {
    if (!user?.id) return;
    if (!silent) setLoading(true);
    try {
      const res = await api.getNotifications();
      setUnreadCount(Number(res.unreadCount || 0));
      setMessages(Array.isArray(res.messages) ? res.messages : []);
      if (typeof res.isAdmin === 'boolean') {
        setIsAdminView(res.isAdmin);
      }
    } catch {
      // Silent fallback on background polling
    } finally {
      if (!silent) setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) return;
    fetchNotifications(true);
    const interval = setInterval(() => fetchNotifications(true), 30000);
    return () => clearInterval(interval);
  }, [user?.id, fetchNotifications]);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      setInitialTab(detail?.tab === 'compose' ? 'compose' : 'inbox');
      setIsOpen(true);
      fetchNotifications(false);
    };
    window.addEventListener('open-notification-center', handler);
    return () => window.removeEventListener('open-notification-center', handler);
  }, [fetchNotifications]);

  if (!user) return null;

  const handleOpen = () => {
    setInitialTab(!isAdminView && unreadCount === 0 && messages.length === 0 ? 'compose' : 'inbox');
    setIsOpen(true);
    fetchNotifications(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className="relative flex items-center justify-center p-1.5 rounded-lg bg-slate-900/80 border border-white/10 text-slate-200 hover:bg-slate-800 hover:border-blue-400/40 transition-colors active:scale-95"
        aria-label="Notifications and Support"
      >
        <Bell size={13} className={unreadCount > 0 ? 'text-amber-300' : 'text-slate-200'} />
        {unreadCount > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[9px] font-mono font-black flex items-center justify-center shadow-[0_0_8px_rgba(239,68,68,0.8)] animate-pulse">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <NotificationCenterModal
          isAdmin={isAdminView}
          messages={messages}
          unreadCount={unreadCount}
          loading={loading}
          initialTab={initialTab}
          onRefresh={() => fetchNotifications(false)}
          onClose={() => setIsOpen(false)}
        />
      )}
    </>
  );
};

interface ModalProps {
  isAdmin: boolean;
  messages: SupportNotificationItem[];
  unreadCount: number;
  loading: boolean;
  initialTab: 'inbox' | 'compose';
  onRefresh: () => void;
  onClose: () => void;
}

const NotificationCenterModal: React.FC<ModalProps> = ({
  isAdmin,
  messages,
  unreadCount,
  loading,
  initialTab,
  onRefresh,
  onClose,
}) => {
  const [tab, setTab] = useState<'inbox' | 'compose'>(isAdmin ? 'inbox' : initialTab);
  const [subject, setSubject] = useState<string>('General');
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [replyingId, setReplyingId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleMarkAllRead = async () => {
    try {
      await api.markNotificationsRead();
      onRefresh();
    } catch {}
  };

  const handleSendToAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    setFeedback(null);
    try {
      await api.sendAdminNotificationMessage(text.trim(), subject);
      setText('');
      setFeedback({ type: 'success', text: 'Message sent! Delivered to Admin in-app & via Bot.' });
      try {
        WebApp?.HapticFeedback?.notificationOccurred('success');
      } catch {}
      onRefresh();
      setTimeout(() => setTab('inbox'), 900);
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message || 'Failed to send message' });
    } finally {
      setSending(false);
    }
  };

  const handleSendReply = async (id: number) => {
    if (!replyText.trim() || sendingReply) return;
    setSendingReply(true);
    setFeedback(null);
    try {
      await api.replyToNotification(id, replyText.trim());
      setReplyText('');
      setReplyingId(null);
      setFeedback({ type: 'success', text: 'Reply sent to player via Bot DM & in-app notification!' });
      onRefresh();
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message || 'Failed to send reply' });
    } finally {
      setSendingReply(false);
    }
  };

  const handleCopyUserId = (uid: string) => {
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(uid);
    }
    setCopiedId(uid);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return createPortal(
    <div
      className="fixed inset-0 bg-black/85 backdrop-blur-md z-[9999] flex items-center justify-center p-3"
      onClick={onClose}
    >
      <div
        className="bg-[#0B1120] border border-white/15 rounded-3xl w-full max-w-md max-h-[84dvh] flex flex-col text-slate-100 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-white/10 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-blue-500/20 border border-blue-400/40 flex items-center justify-center text-blue-300">
              <Bell size={16} />
            </div>
            <div>
              <h3 className="text-sm font-black text-white leading-tight flex items-center gap-1.5">
                {isAdmin ? 'Admin Notifications' : 'Notifications & Support'}
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-red-500/20 border border-red-500/40 text-red-300 text-[10px] font-mono">
                    {unreadCount} new
                  </span>
                )}
              </h3>
              <p className="text-[10px] font-mono text-slate-400">
                {isAdmin ? 'Incoming player messages (In-App + Bot)' : 'Direct line to Admin & replies'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="px-2 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-mono font-bold flex items-center gap-1 hover:bg-emerald-500/25"
                title="Mark all read"
              >
                <CheckCheck size={12} /> Read
              </button>
            )}
            <button
              type="button"
              onClick={onRefresh}
              className="p-1.5 rounded-lg bg-slate-800/80 border border-white/10 text-slate-300 hover:text-white"
              aria-label="Refresh notifications"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800/80 border border-white/10 text-slate-400 hover:text-white"
              aria-label="Close notifications"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        <div className="px-4 pt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => { setTab('inbox'); setFeedback(null); }}
            className={`flex-1 py-2 rounded-xl text-xs font-bold font-mono flex items-center justify-center gap-1.5 border transition ${
              tab === 'inbox'
                ? 'bg-blue-600/25 border-blue-400/60 text-blue-200'
                : 'bg-slate-950/60 border-white/10 text-slate-400'
            }`}
          >
            <Bell size={13} />
            <span>{isAdmin ? `Player Inbox (${messages.length})` : `Notifications (${messages.length})`}</span>
          </button>
          {!isAdmin && (
            <button
              type="button"
              onClick={() => { setTab('compose'); setFeedback(null); }}
              className={`flex-1 py-2 rounded-xl text-xs font-bold font-mono flex items-center justify-center gap-1.5 border transition ${
                tab === 'compose'
                  ? 'bg-emerald-500/25 border-emerald-400/60 text-emerald-200'
                  : 'bg-slate-950/60 border-white/10 text-slate-400'
              }`}
            >
              <MessageSquare size={13} />
              <span>Message Admin</span>
            </button>
          )}
        </div>

        {feedback && (
          <div
            className={`mx-4 mt-2.5 p-2.5 rounded-xl text-xs font-mono border ${
              feedback.type === 'success'
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                : 'bg-red-500/15 border-red-500/40 text-red-300'
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {tab === 'compose' && !isAdmin ? (
            <form onSubmit={handleSendToAdmin} className="space-y-3">
              <div>
                <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1.5">
                  Select Topic
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {TOPICS.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setSubject(t)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold border transition ${
                        subject === t
                          ? 'bg-blue-600/30 border-blue-400 text-blue-200'
                          : 'bg-slate-950/70 border-white/10 text-slate-400'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1.5">
                  Message to Admin
                </label>
                <textarea
                  rows={4}
                  maxLength={1000}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Write your question, withdrawal issue, or feedback for the admin..."
                  className="w-full p-3 rounded-2xl bg-slate-950/80 border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-400 resize-none"
                />
                <div className="text-[10px] font-mono text-slate-500 text-right mt-1">
                  {text.length}/1000 • Your name, Telegram ID & stats are attached automatically
                </div>
              </div>

              <button
                type="submit"
                disabled={sending || !text.trim()}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-600 to-emerald-500 hover:from-blue-500 hover:to-emerald-400 disabled:opacity-50 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg shadow-blue-600/25 active:scale-[0.98] transition"
              >
                {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                <span>{sending ? 'Sending...' : 'Send Message to Admin'}</span>
              </button>
            </form>
          ) : loading && messages.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2 text-xs font-mono">
              <Loader2 size={20} className="animate-spin text-blue-400" />
              <span>Loading notifications...</span>
            </div>
          ) : messages.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-slate-800/80 border border-white/10 flex items-center justify-center mx-auto text-slate-400">
                <Bell size={20} />
              </div>
              <p className="text-xs font-mono text-slate-400">
                {isAdmin ? 'No player messages yet.' : 'No notifications yet.'}
              </p>
              {!isAdmin && (
                <button
                  type="button"
                  onClick={() => setTab('compose')}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <MessageSquare size={13} /> Send Message to Admin
                </button>
              )}
            </div>
          ) : (
            messages.map((m) => {
              const isUnread = isAdmin ? !m.isReadByAdmin : !m.isReadByUser;
              return (
                <div
                  key={m.id}
                  className={`p-3 rounded-2xl border space-y-2 transition ${
                    isUnread
                      ? 'bg-blue-950/35 border-blue-400/50 shadow-[0_0_12px_rgba(59,130,246,0.15)]'
                      : 'bg-slate-950/70 border-white/10'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      {isAdmin ? (
                        <div className="flex items-center flex-wrap gap-1.5">
                          {isUnread && <span className="w-2 h-2 rounded-full bg-red-400 shrink-0" />}
                          <span className="text-xs font-black text-white truncate">{m.firstName}</span>
                          {m.username && (
                            <span className="text-[10px] font-mono text-blue-300">@{m.username}</span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleCopyUserId(m.userId)}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-900 border border-white/10 text-[9px] font-mono text-slate-300 hover:border-blue-400/50"
                          >
                            ID: {m.userId}
                            {copiedId === m.userId ? (
                              <Check size={9} className="text-emerald-400" />
                            ) : (
                              <Copy size={9} className="text-slate-400" />
                            )}
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          {isUnread && <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />}
                          <span className="px-2 py-0.5 rounded-md bg-blue-500/20 border border-blue-400/30 text-[10px] font-mono font-bold text-blue-300">
                            {m.subject}
                          </span>
                          <span className="text-[10px] font-mono text-slate-500">#{m.id}</span>
                        </div>
                      )}
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                      {formatTimeAgo(m.createdAt)}
                    </span>
                  </div>

                  {isAdmin && (
                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                      <span className="px-1.5 py-0.5 rounded bg-blue-500/15 border border-blue-400/30 text-blue-300">
                        {m.subject}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-white/10 text-slate-300">
                        LVL {m.minerLevel}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-white/10 text-emerald-300">
                        {m.tonBalance} GRAM
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-white/10 text-amber-300">
                        {Number(m.ncBalance || 0).toLocaleString()} NC
                      </span>
                      {m.isVerified && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300">
                          ✓ Verified
                        </span>
                      )}
                    </div>
                  )}

                  <div className="text-xs text-slate-100 whitespace-pre-wrap break-words bg-slate-900/70 p-2.5 rounded-xl border border-white/5">
                    {m.message}
                  </div>

                  {m.adminReply && (
                    <div className="p-2.5 rounded-xl bg-emerald-950/40 border border-emerald-500/35 space-y-1">
                      <div className="flex items-center justify-between text-[10px] font-mono text-emerald-300 font-bold">
                        <span className="flex items-center gap-1">
                          <Shield size={11} /> Admin Reply
                        </span>
                        <span className="text-emerald-400/70">{formatTimeAgo(m.repliedAt)}</span>
                      </div>
                      <p className="text-xs text-emerald-100 whitespace-pre-wrap break-words">{m.adminReply}</p>
                    </div>
                  )}

                  {isAdmin && (
                    <div className="pt-1">
                      {replyingId === m.id ? (
                        <div className="space-y-2">
                          <textarea
                            rows={2}
                            value={replyText}
                            onChange={(e) => setReplyText(e.target.value)}
                            placeholder={`Reply to ${m.firstName}...`}
                            className="w-full p-2 rounded-xl bg-slate-900 border border-blue-400/40 text-xs text-white placeholder-slate-500 focus:outline-none"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={sendingReply || !replyText.trim()}
                              onClick={() => handleSendReply(m.id)}
                              className="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-[11px] font-mono font-bold flex items-center justify-center gap-1"
                            >
                              {sendingReply ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
                              <span>Send Reply (Bot + App)</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => { setReplyingId(null); setReplyText(''); }}
                              className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-[11px] font-mono"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => { setReplyingId(m.id); setReplyText(m.adminReply || ''); }}
                          className="w-full py-1.5 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 border border-blue-400/35 text-blue-300 text-[11px] font-mono font-bold flex items-center justify-center gap-1.5 transition"
                        >
                          <Reply size={12} />
                          <span>{m.adminReply ? 'Update Reply' : 'Reply to Player'}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
