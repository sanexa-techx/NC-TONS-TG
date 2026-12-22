import React, { useEffect, useState, useCallback } from 'react';
import { RewardConfig, Mission, UiTheme } from '../types/index.js';
import { adService } from '../services/adService.js';
import { api } from '../services/api.js';
import {
  Shield,
  Sliders,
  PlusCircle,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Ticket,
  Calendar,
  Gamepad2,
  Tv,
  Users,
  Award,
  Zap,
  Power,
  Trash2,
} from 'lucide-react';
import { TonIcon, NcIcon } from '../components/icons/index.js';
import { AdminPromoManager } from '../components/admin/AdminPromoManager.js';

export const AdminPage: React.FC<{ embeddedRatesOnly?: boolean }> = ({ embeddedRatesOnly = false }) => {
  const [adminTab, setAdminTab] = useState<'rewards' | 'missions' | 'promos' | 'settings'>(embeddedRatesOnly ? 'rewards' : 'settings');
  const [uiTheme, setUiTheme] = useState<UiTheme>('obsidian');
  const [adSec, setAdSec] = useState('60');
  const [minWd, setMinWd] = useState('0.10');
  const [verifyFee, setVerifyFee] = useState('0.05');
  const [swapRate, setSwapRate] = useState('10000');
  const [savingSettings, setSavingSettings] = useState(false);
  const [ratesSubTab, setRatesSubTab] = useState<'all' | 'daily' | 'games' | 'ads' | 'referrals' | 'milestones'>('all');
  const [configs, setConfigs] = useState<RewardConfig[]>([]);
  const [dailyDays, setDailyDays] = useState<
    Array<{ dayNumber: number; ncReward: number; tonReward: string; batteryBonusPct: number }>
  >([]);
  const [milestones, setMilestones] = useState<
    Array<{ targetCount: number; displayName: string; ncReward: number; tonReward: string }>
  >([]);
  const [missions, setMissions] = useState<Mission[]>([]);
  const [stats, setStats] = useState<{ totalUsers: number; activeMissionsCount: number; pendingWithdrawalsCount: number } | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [savingConfig, setSavingConfig] = useState<string | null>(null);
  const [savingDaily, setSavingDaily] = useState<number | null>(null);
  const [savingMilestone, setSavingMilestone] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // New mission form state
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newTaskType, setNewTaskType] = useState<'telegram_join' | 'screenshot_social' | 'visit_url' | 'bot_launch'>('telegram_join');
  const [newProofInstructions, setNewProofInstructions] = useState('Upload a screenshot showing you followed/subscribed');
  const [newUrl, setNewUrl] = useState('');
  const [newChatId, setNewChatId] = useState('');
  const [newNc, setNewNc] = useState('500');
  const [newTon, setNewTon] = useState('0.0005');
  const [newTarget, setNewTarget] = useState('1000');
  const [newPriority, setNewPriority] = useState('10');
  const [creatingMission, setCreatingMission] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [cfgRes, msnRes, statsRes, dailyRes, milesRes] = await Promise.all([
        api.getRewardConfigs(),
        api.getAdminMissions().catch(() => api.getAvailableMissions()),
        api.getAdminStats(),
        api.getDailyStreakConfigs().catch(() => ({ days: [] })),
        api.getReferralMilestones().catch(() => ({ milestones: [] })),
      ]);
      setConfigs(cfgRes.configs);
      const rawList = (msnRes as any).missions || [];
      setMissions(
        rawList.map((m: any) => ({
          ...m,
          isActive: m.isActive !== undefined ? Boolean(m.isActive) : !m.isCompleted,
        }))
      );
      setStats(statsRes);
      setDailyDays(dailyRes.days || []);
      setMilestones(milesRes.milestones || []);
      try {
        const s = await api.getAppSettings();
        if (s.uiTheme) setUiTheme(s.uiTheme as UiTheme);
        if (s.interstitialSeconds !== undefined) setAdSec(String(s.interstitialSeconds));
        if (s.minWithdrawTon !== undefined) setMinWd(String(s.minWithdrawTon));
        if (s.verifyFeeTon !== undefined) setVerifyFee(String(s.verifyFeeTon));
        if (s.swapNcPer001Ton !== undefined) setSwapRate(String(s.swapNcPer001Ton));
      } catch {
        // Keep defaults if settings fetch fails
      }
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message || 'Failed to load admin data' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleUpdateReward = async (config: RewardConfig) => {
    const actionType = config.actionType || (config as any).action_type;
    const displayName = config.displayName || (config as any).display_name || actionType;
    if (!actionType) return;
    setSavingConfig(actionType);
    setFeedback(null);
    try {
      await api.updateRewardConfig({
        actionType,
        ncReward: Number(config.ncReward !== undefined ? config.ncReward : (config as any).nc_reward),
        tonReward: Number(config.tonReward !== undefined ? config.tonReward : (config as any).ton_reward),
        displayName,
      });
      setFeedback({ type: 'success', text: `Saved rates for ${displayName}` });
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message || 'Failed to update reward' });
    } finally {
      setSavingConfig(null);
    }
  };

  const handleUpdateDailyStreak = async (day: {
    dayNumber: number;
    ncReward: number;
    tonReward: string;
    batteryBonusPct: number;
  }) => {
    setSavingDaily(day.dayNumber);
    setFeedback(null);
    try {
      await api.updateDailyStreakConfig(day.dayNumber, {
        ncReward: Number(day.ncReward),
        tonReward: Number(day.tonReward),
        batteryBonusPct: Number(day.batteryBonusPct || 0),
      });
      setFeedback({ type: 'success', text: `Saved Day ${day.dayNumber} streak rewards!` });
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message || 'Failed to update daily streak' });
    } finally {
      setSavingDaily(null);
    }
  };

  const handleUpdateMilestone = async (m: {
    targetCount: number;
    displayName: string;
    ncReward: number;
    tonReward: string;
  }) => {
    setSavingMilestone(m.targetCount);
    setFeedback(null);
    try {
      await api.updateReferralMilestone(m.targetCount, {
        ncReward: Number(m.ncReward),
        tonReward: Number(m.tonReward),
        displayName: m.displayName,
      });
      setFeedback({ type: 'success', text: `Saved ${m.targetCount} Referrals Milestone reward!` });
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message || 'Failed to update milestone' });
    } finally {
      setSavingMilestone(null);
    }
  };

  const [deletingMissionId, setDeletingMissionId] = useState<number | null>(null);

  const handleToggleMission = async (missionId: number, currentActive: boolean) => {
    try {
      await api.updateAdminMission(missionId, { isActive: !currentActive });
      setMissions((prev) =>
        prev.map((m) => (m.id === missionId ? { ...m, isActive: !currentActive } : m))
      );
      setFeedback({ type: 'success', text: `Mission #${missionId} marked as ${!currentActive ? 'Active' : 'Disabled'}` });
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message });
    }
  };

  const handleDeleteMission = async (missionId: number, title: string) => {
    const confirmed = window.confirm(`Permanently remove mission "${title}" (ID: #${missionId})?\n\nThis will delete the mission and all related progress.`);
    if (!confirmed) return;

    setDeletingMissionId(missionId);
    setFeedback(null);
    try {
      await api.deleteAdminMission(missionId);
      setMissions((prev) => prev.filter((m) => m.id !== missionId));
      setFeedback({ type: 'success', text: `Mission "${title}" was permanently removed!` });
      fetchData();
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message || 'Failed to delete mission' });
    } finally {
      setDeletingMissionId(null);
    }
  };

  const handleCreateAdminMission = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingMission(true);
    setFeedback(null);
    try {
      const isScreenshot = newTaskType === 'screenshot_social';
      await api.createAdminMission({
        title: newTitle,
        description: newDesc,
        actionUrl: newUrl,
        telegramChatId: newTaskType === 'telegram_join' ? (newChatId || null) : null,
        category: isScreenshot ? 'social' : (newTaskType === 'telegram_join' ? 'telegram' : 'partner'),
        taskType: newTaskType,
        ncReward: Number(newNc),
        tonReward: Number(newTon),
        targetUsers: Number(newTarget),
        priority: Number(newPriority),
        requiresProof: isScreenshot,
        proofInstructions: isScreenshot ? newProofInstructions : null,
      });
      setFeedback({ type: 'success', text: 'Admin priority mission published!' });
      setNewTitle('');
      setNewDesc('');
      setNewUrl('');
      setNewChatId('');
      fetchData();
    } catch (err) {
      setFeedback({ type: 'error', text: (err as Error).message });
    } finally {
      setCreatingMission(false);
    }
  };

  if (loading) {
    return (
      <div className="py-24 flex flex-col items-center justify-center text-slate-400 space-y-2">
        <Loader2 size={28} className="animate-spin text-cyber-cyan" />
        <span className="text-xs">Loading Admin Panel...</span>
      </div>
    );
  }

  return (
    <div className={embeddedRatesOnly ? "flex flex-col items-center w-full" : "flex flex-col items-center w-full max-w-md mx-auto px-4 pb-24 pt-2"}>
      {/* Header */}
      {!embeddedRatesOnly && ( <div className="w-full flex items-center justify-between py-2 mb-3">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-xl bg-cyber-red/20 flex items-center justify-center text-cyber-red shadow-glow-red/20">
            <Shield size={18} />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Admin Command Center</h2>
            <p className="text-[11px] text-slate-400">Live economic adjustments & moderations</p>
          </div>
        </div>

        <div className="px-2 py-0.5 rounded-lg bg-cyber-red/20 border border-cyber-red/40 text-[10px] font-mono font-bold text-cyber-red uppercase">
          ROOT
        </div>
      </div> )}

      {feedback && (
        <div
          className={`w-full p-3 mb-4 rounded-xl text-xs flex items-center space-x-2 ${
            feedback.type === 'success'
              ? 'bg-cyber-green/15 text-cyber-green border border-cyber-green/40'
              : 'bg-cyber-red/15 text-cyber-red border border-cyber-red/40'
          }`}
        >
          {feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Stats Summary */}
      {!embeddedRatesOnly && stats && (
        <div className="w-full grid grid-cols-3 gap-2 mb-4">
          <div className="bg-slate-900/80 backdrop-blur-xl p-2.5 rounded-xl border border-white/10 text-center shadow-lg">
            <div className="text-[10px] text-slate-400 font-mono">USERS</div>
            <div className="text-base font-bold font-mono text-white mt-0.5">{stats.totalUsers}</div>
          </div>
          <div className="bg-slate-900/80 backdrop-blur-xl p-2.5 rounded-xl border border-white/10 text-center shadow-lg">
            <div className="text-[10px] text-slate-400 font-mono">MISSIONS</div>
            <div className="text-base font-bold font-mono text-blue-400 mt-0.5">
              {stats.activeMissionsCount}
            </div>
          </div>
          <div className="bg-slate-900/80 backdrop-blur-xl p-2.5 rounded-xl border border-white/10 text-center shadow-lg">
            <div className="text-[10px] text-slate-400 font-mono">PENDING WD</div>
            <div className="text-base font-bold font-mono text-amber-400 mt-0.5">
              {stats.pendingWithdrawalsCount}
            </div>
          </div>
        </div>
      )}

      {/* Navigation Sub-Tabs */}
      {!embeddedRatesOnly && ( <div className="w-full grid grid-cols-4 gap-1.5 p-1 bg-slate-950/70 border border-white/10 rounded-xl mb-4">
        <button
          onClick={() => setAdminTab('settings')}
          className={`py-2 px-1 text-center rounded-lg text-xs font-mono font-bold transition-all flex items-center justify-center space-x-1.5 ${
            adminTab === 'settings'
              ? 'bg-blue-600 text-white font-bold shadow-[0_0_12px_rgba(37,99,235,0.5)]'
              : 'bg-slate-900/60 text-slate-400 border border-white/10 hover:text-white'
          }`}
        >
          <Sliders size={13} />
          <span>UI &amp; Rules</span>
        </button>
        <button
          onClick={() => setAdminTab('promos')}
          className={`py-2 px-1 text-center rounded-lg text-xs font-mono font-bold transition-all flex items-center justify-center space-x-1.5 ${
            adminTab === 'promos'
              ? 'bg-blue-600 text-white font-bold shadow-[0_0_12px_rgba(37,99,235,0.5)]'
              : 'bg-slate-900/60 text-slate-400 border border-white/10 hover:text-white'
          }`}
        >
          <Ticket size={13} />
          <span>Promo Codes</span>
        </button>

        <button
          onClick={() => setAdminTab('rewards')}
          className={`py-2 px-1 text-center rounded-lg text-xs font-mono font-bold transition-all flex items-center justify-center space-x-1.5 ${
            adminTab === 'rewards'
              ? 'bg-blue-600 text-white font-bold shadow-[0_0_12px_rgba(37,99,235,0.5)]'
              : 'bg-slate-900/60 text-slate-400 border border-white/10 hover:text-white'
          }`}
        >
          <Sliders size={13} />
          <span>Rates</span>
        </button>

        <button
          onClick={() => setAdminTab('missions')}
          className={`py-2 px-1 text-center rounded-lg text-xs font-mono font-bold transition-all flex items-center justify-center space-x-1.5 ${
            adminTab === 'missions'
              ? 'bg-blue-600 text-white font-bold shadow-[0_0_12px_rgba(37,99,235,0.5)]'
              : 'bg-slate-900/60 text-slate-400 border border-white/10 hover:text-white'
          }`}
        >
          <PlusCircle size={13} />
          <span>Missions</span>
        </button>
      </div> )}

      {/* Tab: UI & Rules */}
      {adminTab === 'settings' && (
        <div className="w-full space-y-4 mb-4">
          <div className="obsidian-card rounded-2xl p-4 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">Interstitial Ad (sec)</label>
                <input type="number" min="15" max="600" value={adSec} onChange={(e) => setAdSec(e.target.value)} className="w-full bg-slate-950/70 border border-white/10 rounded-lg px-3 py-2 text-sm text-white font-mono" />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">Min Withdraw (TON)</label>
                <input type="number" step="0.01" value={minWd} onChange={(e) => setMinWd(e.target.value)} className="w-full bg-slate-950/70 border border-white/10 rounded-lg px-3 py-2 text-sm text-white font-mono" />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">Verify Fee (TON)</label>
                <input type="number" step="0.01" value={verifyFee} onChange={(e) => setVerifyFee(e.target.value)} className="w-full bg-slate-950/70 border border-white/10 rounded-lg px-3 py-2 text-sm text-white font-mono" />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">NC per 0.01 TON</label>
                <input type="number" step="100" value={swapRate} onChange={(e) => setSwapRate(e.target.value)} className="w-full bg-slate-950/70 border border-white/10 rounded-lg px-3 py-2 text-sm text-white font-mono" />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-mono text-slate-400 mb-2">Global UI Theme</label>
              <div className="grid grid-cols-5 gap-1.5">
                {(['obsidian', 'frost', 'minimal-dark', 'clay-3d', 'carbon-gold'] as UiTheme[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setUiTheme(t);
                      document.documentElement.setAttribute('data-theme', t);
                    }}
                    className={`py-2 px-1 rounded-lg text-[10px] font-mono font-bold capitalize border transition-all ${
                      uiTheme === t
                        ? 'bg-blue-600 border-blue-400 text-white'
                        : 'bg-slate-900/60 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={savingSettings}
              onClick={async () => {
                setSavingSettings(true);
                try {
                  const secNum = Number(adSec) || 60;
                  await api.updateAppSettings({
                    uiTheme,
                    interstitialSeconds: secNum,
                    minWithdrawTon: Number(minWd) || 0.1,
                    verifyFeeTon: Number(verifyFee) || 0.05,
                    swapNcPer001Ton: Number(swapRate) || 10000,
                  });
                  adService.setInterstitialInterval(secNum);
                  localStorage.setItem('nctons_ui_theme', uiTheme);
                  setFeedback({ type: 'success', text: 'Global settings saved live!' });
                } catch (err) {
                  setFeedback({ type: 'error', text: (err as Error).message || 'Failed to save settings' });
                } finally {
                  setSavingSettings(false);
                }
              }}
              className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-mono font-bold disabled:opacity-50"
            >
              {savingSettings ? 'Saving...' : 'Save Global Settings Live'}
            </button>
          </div>
        </div>
      )}

      {/* Tab: Promo Codes */}
      {adminTab === 'promos' && <AdminPromoManager />}

      {/* Tab: Dynamic Reward Multipliers */}
      {adminTab === 'rewards' && (
        <div className="w-full space-y-4 mb-4">
          {/* Sub-Category Filter Chips */}
          <div className="w-full flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-[11px] font-mono">
            {[
              { id: 'all', label: 'All Rates', icon: Sliders },
              { id: 'daily', label: 'Daily Streak (7D)', icon: Calendar },
              { id: 'games', label: 'Game Bonus', icon: Gamepad2 },
              { id: 'ads', label: 'Ad Amounts', icon: Tv },
              { id: 'referrals', label: 'Refer Rates', icon: Users },
              { id: 'milestones', label: 'Milestones (1,3,7,10)', icon: Award },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = ratesSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setRatesSubTab(tab.id as any)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold whitespace-nowrap transition-all ${
                    isActive
                      ? 'bg-blue-600 text-white font-bold shadow-[0_0_12px_rgba(37,99,235,0.5)]'
                      : 'bg-slate-900/60 text-slate-400 border border-white/10 hover:text-white'
                  }`}
                >
                  <Icon size={12} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* 1. DAILY STREAK LADDER CONTROLS */}
          {(ratesSubTab === 'all' || ratesSubTab === 'daily') && (
            <div className="w-full bg-slate-900/80 backdrop-blur-xl p-4 rounded-2xl border border-white/10 shadow-lg">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold font-mono uppercase text-slate-300 flex items-center space-x-1.5">
                  <Calendar size={15} className="text-amber-400" />
                  <span>Daily Bonus Ladder (Days 1–7)</span>
                </h3>
                <span className="text-[10px] font-mono text-slate-400">7 Days Config</span>
              </div>

              <div className="space-y-3">
                {dailyDays.map((d) => (
                  <div key={d.dayNumber} className="p-3 rounded-xl bg-slate-900/80 border border-white/10 text-slate-100 shadow-lg">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-amber-500/20 text-amber-300 font-mono font-bold text-xs flex items-center justify-center border border-amber-400/40">
                          {d.dayNumber}
                        </span>
                        <span className="text-xs font-bold text-white">
                          Day {d.dayNumber} {d.dayNumber === 7 ? '🎉 (Jackpot Streak)' : 'Reward'}
                        </span>
                      </div>
                      {d.batteryBonusPct > 0 && (
                        <span className="text-[10px] font-mono text-emerald-400 bg-emerald-950/40 px-2 py-0.5 rounded border border-emerald-500/30 flex items-center gap-1">
                          <Zap size={10} /> +{d.batteryBonusPct}% Battery
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-2 mb-2">
                      <div>
                        <label className="flex items-center space-x-1 text-[10px] font-mono text-slate-400 uppercase mb-0.5">
                          <NcIcon className="w-3.5 h-3.5" />
                          <span>NC Fuel</span>
                        </label>
                        <input
                          type="number"
                          value={d.ncReward ?? ''}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setDailyDays((prev) =>
                              prev.map((item) => (item.dayNumber === d.dayNumber ? { ...item, ncReward: val } : item))
                            );
                          }}
                          className="w-full bg-slate-950 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-emerald-400 font-mono font-bold focus:outline-none focus:border-emerald-400"
                        />
                      </div>

                      <div>
                        <label className="flex items-center space-x-1 text-[10px] font-mono text-slate-400 uppercase mb-0.5">
                          <TonIcon className="w-3.5 h-3.5" />
                          <span>TON</span>
                        </label>
                        <input
                          type="text"
                          value={d.tonReward ?? ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setDailyDays((prev) =>
                              prev.map((item) => (item.dayNumber === d.dayNumber ? { ...item, tonReward: val } : item))
                            );
                          }}
                          className="w-full bg-slate-950 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-emerald-400 font-mono font-bold focus:outline-none focus:border-emerald-400"
                        />
                      </div>

                      <div>
                        <label className="flex items-center space-x-1 text-[10px] font-mono text-slate-400 uppercase mb-0.5">
                          <Zap className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Power Boost %</span>
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={d.batteryBonusPct ?? 0}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setDailyDays((prev) =>
                              prev.map((item) => (item.dayNumber === d.dayNumber ? { ...item, batteryBonusPct: val } : item))
                            );
                          }}
                          className="w-full bg-slate-950 border border-white/10 rounded-lg px-2 py-1.5 text-xs text-emerald-400 font-mono font-bold focus:outline-none focus:border-emerald-400"
                        />
                      </div>
                    </div>

                    <button
                      onClick={() => handleUpdateDailyStreak(d)}
                      disabled={savingDaily === d.dayNumber}
                      className="w-full py-2 rounded-lg bg-amber-500/20 border border-amber-400/60 text-amber-300 hover:bg-amber-500/30 text-xs font-bold transition-all active:scale-98 flex items-center justify-center space-x-1 cursor-pointer"
                    >
                      {savingDaily === d.dayNumber ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <span>Save Day {d.dayNumber} Bonus</span>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 2. REFERRAL MILESTONES (1, 3, 7, 10 REFERRALS) */}
          {(ratesSubTab === 'all' || ratesSubTab === 'milestones') && (
            <div className="w-full bg-slate-900/80 backdrop-blur-xl p-4 rounded-2xl border border-white/10 shadow-lg">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold font-mono uppercase text-slate-300 flex items-center space-x-1.5">
                  <Award size={15} className="text-blue-400" />
                  <span>Referral Milestones (1, 3, 7, 10 Invites)</span>
                </h3>
                <span className="text-[10px] font-mono text-slate-400">Tier Bounties</span>
              </div>

              <div className="space-y-3">
                {milestones.map((m) => (
                  <div key={m.targetCount} className="p-3 rounded-xl bg-slate-950/70 border border-white/10">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-blue-500/20 text-blue-300 font-mono font-bold text-xs flex items-center justify-center border border-blue-400/30">
                          {m.targetCount}
                        </span>
                        <input
                          type="text"
                          value={m.displayName}
                          onChange={(e) => {
                            const val = e.target.value;
                            setMilestones((prev) =>
                              prev.map((item) => (item.targetCount === m.targetCount ? { ...item, displayName: val } : item))
                            );
                          }}
                          className="bg-transparent border-b border-dashed border-white/20 font-bold text-xs text-white focus:outline-none focus:border-blue-400 px-1 py-0.5"
                        />
                      </div>
                      <span className="text-[10px] font-mono text-blue-300 bg-blue-500/15 px-2 py-0.5 rounded border border-blue-400/30">
                        {m.targetCount} Referrals
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2 mb-2">
                      <div>
                        <label className="flex items-center space-x-1 text-[10px] font-mono text-slate-400 uppercase mb-0.5">
                          <NcIcon className="w-3.5 h-3.5" />
                          <span>NC Reward</span>
                        </label>
                        <input
                          type="number"
                          value={m.ncReward ?? ''}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setMilestones((prev) =>
                              prev.map((item) => (item.targetCount === m.targetCount ? { ...item, ncReward: val } : item))
                            );
                          }}
                          className="w-full bg-slate-950 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-emerald-400 font-mono font-bold focus:outline-none focus:border-emerald-400"
                        />
                      </div>

                      <div>
                        <label className="flex items-center space-x-1 text-[10px] font-mono text-slate-400 uppercase mb-0.5">
                          <TonIcon className="w-3.5 h-3.5" />
                          <span>TON Reward</span>
                        </label>
                        <input
                          type="text"
                          value={m.tonReward ?? ''}
                          onChange={(e) => {
                            const val = e.target.value;
                            setMilestones((prev) =>
                              prev.map((item) => (item.targetCount === m.targetCount ? { ...item, tonReward: val } : item))
                            );
                          }}
                          className="w-full bg-slate-950 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-emerald-400 font-mono font-bold focus:outline-none focus:border-emerald-400"
                        />
                      </div>
                    </div>

                    <button
                      onClick={() => handleUpdateMilestone(m)}
                      disabled={savingMilestone === m.targetCount}
                      className="w-full py-2 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-400/50 text-blue-300 text-xs font-bold transition-all active:scale-98 flex items-center justify-center space-x-1 cursor-pointer"
                    >
                      {savingMilestone === m.targetCount ? (
                        <Loader2 size={12} className="animate-spin" />
                      ) : (
                        <span>Save {m.targetCount} Referrals Reward</span>
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. GAME, AD, AND GENERAL REWARDS */}
          {(ratesSubTab === 'all' || ratesSubTab === 'games' || ratesSubTab === 'ads' || ratesSubTab === 'referrals') && (
            <div className="w-full bg-slate-900/80 backdrop-blur-xl p-4 rounded-2xl border border-white/10 shadow-lg">
              <h3 className="text-xs font-bold font-mono uppercase text-slate-300 mb-3 flex items-center space-x-1.5">
                <Sliders size={16} className="text-blue-400" />
                <span>
                  {ratesSubTab === 'games'
                    ? '🎮 Arcade Game Bonuses'
                    : ratesSubTab === 'ads'
                    ? '📺 Ad Network View Rewards'
                    : ratesSubTab === 'referrals'
                    ? '👥 Direct Referral Bonuses'
                    : '🎮 Games, 📺 Ads & 👥 Referral Rewards'}
                </span>
              </h3>

              <div className="space-y-3">
                {configs
                  .filter((cfg) => {
                    const actionType = cfg.actionType || (cfg as any).action_type || '';
                    if (ratesSubTab === 'games') return actionType.startsWith('game_');
                    if (ratesSubTab === 'ads') return actionType.startsWith('ad_') || actionType === 'watch_ad';
                    if (ratesSubTab === 'referrals') return actionType.startsWith('referral_');
                    return true;
                  })
                  .map((cfg) => {
                    const actionType = cfg.actionType || (cfg as any).action_type || '';
                    const displayName = cfg.displayName || (cfg as any).display_name || actionType;
                    const ncVal = cfg.ncReward !== undefined ? cfg.ncReward : (cfg as any).nc_reward;
                    const tonVal = cfg.tonReward !== undefined ? cfg.tonReward : (cfg as any).ton_reward;

                    const isGame = actionType.startsWith('game_');
                    const isAd = actionType.startsWith('ad_') || actionType === 'watch_ad';
                    const isRef = actionType.startsWith('referral_');

                    return (
                      <div key={actionType} className="p-3 rounded-xl bg-slate-950/70 border border-white/10">
                        <div className="flex items-center justify-between mb-2">
                          <div className="text-xs font-bold text-white flex items-center gap-1.5">
                            {isGame && <Gamepad2 size={13} className="text-blue-400" />}
                            {isAd && <Tv size={13} className="text-amber-400" />}
                            {isRef && <Users size={13} className="text-emerald-400" />}
                            <span>{displayName}</span>
                          </div>
                          <span className="text-[9px] font-mono text-slate-400 uppercase px-1.5 py-0.5 bg-white/5 rounded border border-white/10">
                            {actionType}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 mb-2">
                          <div>
                            <label className="flex items-center space-x-1 text-[10px] font-mono text-slate-400 uppercase mb-0.5">
                              <NcIcon className="w-4 h-4" />
                              <span>NC Reward</span>
                            </label>
                            <input
                              type="number"
                              value={ncVal ?? ''}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setConfigs((prev) =>
                                  prev.map((c) =>
                                    (c.actionType || (c as any).action_type) === actionType
                                      ? { ...c, ncReward: val, nc_reward: val }
                                      : c
                                  )
                                );
                              }}
                              className="w-full bg-slate-950 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-emerald-400 font-mono font-bold focus:outline-none focus:border-emerald-400"
                            />
                          </div>

                          <div>
                            <label className="flex items-center space-x-1 text-[10px] font-mono text-slate-400 uppercase mb-0.5">
                              <TonIcon className="w-4 h-4" />
                              <span>TON Reward</span>
                            </label>
                            <input
                              type="text"
                              value={tonVal ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setConfigs((prev) =>
                                  prev.map((c) =>
                                    (c.actionType || (c as any).action_type) === actionType
                                      ? { ...c, tonReward: val, ton_reward: val }
                                      : c
                                  )
                                );
                              }}
                              className="w-full bg-slate-950 border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-emerald-400 font-mono font-bold focus:outline-none focus:border-emerald-400"
                            />
                          </div>
                        </div>

                        <button
                          onClick={() => handleUpdateReward(cfg)}
                          disabled={savingConfig === actionType}
                          className="w-full py-2 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-400/50 text-blue-300 text-xs font-bold transition-all active:scale-98 flex items-center justify-center space-x-1 cursor-pointer"
                        >
                          {savingConfig === actionType ? (
                            <Loader2 size={12} className="animate-spin" />
                          ) : (
                            <span>Update Rates</span>
                          )}
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab: Missions */}
      {adminTab === 'missions' && (
        <>
          {/* Add Priority Mission Form */}
          <div className="w-full bg-slate-900/80 backdrop-blur-xl p-4 rounded-2xl border border-white/10 shadow-lg mb-4">
            <h3 className="text-xs font-bold font-mono uppercase text-slate-300 mb-3 flex items-center space-x-1.5">
              <PlusCircle size={16} className="text-amber-400" />
              <span>Add Priority Mission</span>
            </h3>

            <form onSubmit={handleCreateAdminMission} className="space-y-2.5">
              <div>
                <label className="block text-[10px] font-mono text-slate-400 uppercase mb-1">
                  Task Verification Type
                </label>
                <select
                  value={newTaskType}
                  onChange={(e) => setNewTaskType(e.target.value as any)}
                  className="w-full bg-slate-950 border border-white/10 rounded-xl p-2.5 text-white text-xs focus:outline-none focus:border-blue-500"
                >
                  <option value="telegram_join">Telegram Channel (Auto-Verify via Bot)</option>
                  <option value="screenshot_social">Social Follow / YouTube Subscribe (Screenshot Proof)</option>
                  <option value="visit_url">Simple Link Visit</option>
                  <option value="bot_launch">Partner Bot Launch</option>
                </select>
              </div>

              <input
                type="text"
                placeholder="Mission Title"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                required
                className="w-full bg-slate-950/70 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
              />
              <textarea
                placeholder="Mission Description"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                rows={2}
                required
                className="w-full bg-slate-950/70 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
              />
              <input
                type="url"
                placeholder="Action URL (e.g. https://youtube.com/@channel or https://t.me/channel)"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                required
                className="w-full bg-slate-950/70 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
              />

              {newTaskType === 'screenshot_social' && (
                <div>
                  <label className="block text-[10px] font-mono text-slate-400 uppercase mb-1">
                    Proof Instructions
                  </label>
                  <input
                    type="text"
                    placeholder="Proof instructions (e.g. Upload screenshot showing subscribed)"
                    value={newProofInstructions}
                    onChange={(e) => setNewProofInstructions(e.target.value)}
                    className="w-full bg-slate-950/70 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                  />
                </div>
              )}

              {newTaskType === 'telegram_join' && (
                <input
                  type="text"
                  placeholder="Telegram Chat ID (e.g. @channel)"
                  value={newChatId}
                  onChange={(e) => setNewChatId(e.target.value)}
                  className="w-full bg-slate-950/70 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-blue-500"
                />
              )}

              <div className="grid grid-cols-4 gap-2">
                <div>
                  <label className="flex items-center space-x-1 text-[10px] font-mono text-slate-400">
                    <NcIcon className="w-3.5 h-3.5" />
                    <span>NC Bounty</span>
                  </label>
                  <input
                    type="number"
                    value={newNc}
                    onChange={(e) => setNewNc(e.target.value)}
                    className="w-full bg-slate-950/70 border border-white/10 rounded-xl px-2 py-1.5 text-xs text-emerald-400 font-mono"
                  />
                </div>
                <div>
                  <label className="flex items-center space-x-1 text-[10px] font-mono text-slate-400">
                    <TonIcon className="w-3.5 h-3.5" />
                    <span>TON Bounty</span>
                  </label>
                  <input
                    type="text"
                    value={newTon}
                    onChange={(e) => setNewTon(e.target.value)}
                    className="w-full bg-slate-950/70 border border-white/10 rounded-xl px-2 py-1.5 text-xs text-blue-400 font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-mono text-slate-400">Target Users</label>
                  <input
                    type="number"
                    value={newTarget}
                    onChange={(e) => setNewTarget(e.target.value)}
                    className="w-full bg-slate-950/70 border border-white/10 rounded-xl px-2 py-1.5 text-xs text-white font-mono"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-mono text-slate-400">Priority</label>
                  <input
                    type="number"
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value)}
                    className="w-full bg-slate-950/70 border border-white/10 rounded-xl px-2 py-1.5 text-xs text-white font-mono"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={creatingMission}
                className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs uppercase tracking-wide active:scale-98 transition-all flex items-center justify-center space-x-1 mt-2 shadow-lg shadow-blue-600/30 cursor-pointer"
              >
                {creatingMission ? <Loader2 size={14} className="animate-spin" /> : <span>Publish Priority Mission</span>}
              </button>
            </form>
          </div>

          {/* Manage Missions List */}
          <div className="w-full bg-slate-900/80 backdrop-blur-xl p-4 rounded-2xl border border-white/10 shadow-lg mb-4">
            <h3 className="text-xs font-bold font-mono uppercase text-slate-300 mb-3 flex items-center justify-between">
              <span className="flex items-center space-x-1.5">
                <Power size={16} className="text-emerald-400" />
                <span>Mission Controls ({missions.length})</span>
              </span>
              <span className="text-[10px] text-slate-400 font-mono">Delete or Toggle Missions</span>
            </h3>

            {missions.length === 0 ? (
              <div className="text-center py-6 text-xs text-slate-400 font-mono">
                No missions found. Create a priority mission above.
              </div>
            ) : (
              <div className="space-y-2">
                {missions.map((m) => {
                  const isActive = (m as any).isActive !== undefined ? (m as any).isActive : !m.isCompleted;
                  const isDeleting = deletingMissionId === m.id;
                  return (
                    <div
                      key={m.id}
                      className="p-3 rounded-xl bg-slate-950/70 border border-white/10 flex items-center justify-between text-xs transition-all hover:border-white/20"
                    >
                      <div className="flex-1 pr-3">
                        <div className="flex items-center space-x-2">
                          <span className="font-bold text-white text-xs">{m.title}</span>
                          <span
                            className={`text-[9px] px-1.5 py-0.5 rounded font-mono font-bold uppercase ${
                              isActive
                                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                                : 'bg-red-500/20 text-red-400 border border-red-500/30'
                            }`}
                          >
                            {isActive ? 'Active' : 'Disabled'}
                          </span>
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 mt-1 flex items-center space-x-2 flex-wrap">
                          <span>ID: #{m.id}</span>
                          <span>•</span>
                          <span>{m.completedCount ?? 0} claims</span>
                          <span>•</span>
                          <span className="text-emerald-400 font-bold">{m.ncReward} NC</span>
                          {m.tonReward && Number(m.tonReward) > 0 && (
                            <>
                              <span>•</span>
                              <span className="text-blue-400 font-bold">{m.tonReward} TON</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center space-x-2 shrink-0">
                        <button
                          onClick={() => handleToggleMission(m.id, isActive)}
                          className={`p-2 rounded-xl border transition-all cursor-pointer ${
                            isActive
                              ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/25'
                              : 'bg-slate-900 text-slate-400 border-white/10 hover:text-white'
                          }`}
                          title={isActive ? 'Disable Mission' : 'Activate Mission'}
                        >
                          <Power size={14} />
                        </button>

                        <button
                          onClick={() => handleDeleteMission(m.id, m.title)}
                          disabled={isDeleting}
                          className="p-2 rounded-xl bg-red-950/40 text-red-400 border border-red-500/30 hover:bg-red-900/50 hover:text-red-300 hover:border-red-500/60 active:scale-95 transition-all cursor-pointer"
                          title="Permanently Delete Mission"
                        >
                          {isDeleting ? <Loader2 size={14} className="animate-spin text-red-400" /> : <Trash2 size={14} />}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
