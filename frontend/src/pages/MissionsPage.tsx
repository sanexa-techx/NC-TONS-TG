import React, { useEffect, useState, useCallback } from 'react';
import { Mission } from '../types/index.js';
import { api } from '../services/api.js';
import { MissionCard } from '../components/MissionCard.js';
import { CreateMissionModal } from '../components/CreateMissionModal.js';
import { AdMissionsSection } from '../components/AdMissionsSection.js';
import { Target, PlusCircle, RefreshCw, Loader2 } from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext.js';

interface MissionsPageProps {
  onRewardClaimed: (ncAwarded: number, tonAwarded: string) => void;
  userId?: number | string;
  isAdmin?: boolean;
}

export const MissionsPage: React.FC<MissionsPageProps> = ({ onRewardClaimed, userId, isAdmin }) => {
  const { t } = useLanguage();
  const [missions, setMissions] = useState<Mission[]>([]);
  const [category, setCategory] = useState<string>('all');
  const [loading, setLoading] = useState<boolean>(true);
  const [createModalOpen, setCreateModalOpen] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchMissions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAvailableMissions();
      setMissions(res.missions);
    } catch (err) {
      setError((err as Error).message || 'Failed to load missions');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMissions();
  }, [fetchMissions]);

  const handleClaim = async (missionId: number) => {
    let res: any;
    try {
      res = await api.claimVisitMission(missionId, userId);
      const nc = res.reward?.nc || 0;
      const ton = res.reward?.ton ? String(res.reward.ton) : '0';
      setMissions((prev) =>
        prev.map((m) =>
          m.id === missionId ? { ...m, isCompleted: true, completedCount: m.completedCount + 1 } : m
        )
      );
      onRewardClaimed(nc, ton);
      return res;
    } catch {
      res = await api.claimMission(missionId);
      setMissions((prev) =>
        prev.map((m) =>
          m.id === missionId ? { ...m, isCompleted: true, completedCount: m.completedCount + 1 } : m
        )
      );
      onRewardClaimed(res.ncAwarded, res.tonAwarded);
      return res;
    }
  };

  const handleAdminDelete = async (missionId: number) => {
    const target = missions.find((m) => m.id === missionId);
    const confirmed = window.confirm(`Admin: Permanently delete mission "${target?.title || missionId}"?`);
    if (!confirmed) return;
    try {
      await api.deleteAdminMission(missionId);
      setMissions((prev) => prev.filter((m) => m.id !== missionId));
    } catch (err) {
      alert((err as Error).message || 'Failed to delete mission');
    }
  };

  const categories = [
    { id: 'all', label: t.missions.all },
    { id: 'telegram', label: t.missions.telegram },
    { id: 'social', label: t.missions.social },
    { id: 'partner', label: t.missions.partners },
  ];

  const filteredMissions =
    category === 'all' ? missions : missions.filter((m) => m.category === category);

  return (
    <div className="flex flex-col items-center w-full max-w-md mx-auto px-4 pb-24 pt-2">
      {/* Header */}
      <div className="w-full flex items-center justify-between py-2 mb-3">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-400">
            <Target size={18} />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">{t.missions.title}</h2>
            <p className="text-[11px] text-slate-400">{t.missions.subtitle}</p>
          </div>
        </div>

        <button
          onClick={() => setCreateModalOpen(true)}
          className="py-1.5 px-3 rounded-xl bg-blue-500/20 hover:bg-blue-500/30 border border-blue-400/50 text-blue-300 text-xs font-bold flex items-center space-x-1.5 active:scale-95 transition-all shadow-xs"
        >
          <PlusCircle size={14} />
          <span>{t.missions.promote}</span>
        </button>
      </div>

      {/* Rewarded Ad Networks & Withdrawal Gatekeeper HUD */}
      <div className="w-full mb-3">
        <AdMissionsSection
          userId={userId || ''}
          onRewardClaimed={() => {
            fetchMissions();
            onRewardClaimed(200, '0.000300');
          }}
        />
      </div>

      {/* Category Tabs */}
      <div className="w-full flex space-x-1.5 p-1 rounded-xl bg-slate-950/70 border border-white/10 mb-4">
        {categories.map((c) => (
          <button
            key={c.id}
            onClick={() => setCategory(c.id)}
            className={`flex-1 py-1.5 rounded-lg text-xs transition-all ${
              category === c.id
                ? 'bg-blue-600 text-white font-bold shadow-[0_0_12px_rgba(37,99,235,0.5)]'
                : 'bg-slate-900/60 text-slate-400 border border-white/10 hover:text-white'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {/* Mission List */}
      <div className="w-full">
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center text-slate-400 space-y-2">
            <Loader2 size={24} className="animate-spin text-cyber-cyan" />
            <span className="text-xs">Loading available missions...</span>
          </div>
        ) : error ? (
          <div className="p-4 rounded-2xl bg-cyber-red/10 border border-cyber-red/30 text-center text-xs text-cyber-red">
            <p>{error}</p>
            <button
              onClick={fetchMissions}
              className="mt-2 py-1 px-3 rounded-lg bg-cyber-surface border border-cyber-border text-white text-[11px] flex items-center space-x-1 mx-auto"
            >
              <RefreshCw size={12} />
              <span>Retry</span>
            </button>
          </div>
        ) : filteredMissions.length === 0 ? (
          <div className="py-16 text-center text-slate-500 text-xs">
            No active missions in this category. Check back soon!
          </div>
        ) : (
          filteredMissions.map((mission) => (
            <MissionCard
              key={mission.id}
              mission={mission}
              onClaim={handleClaim}
              userId={userId}
              isAdmin={isAdmin}
              onDelete={handleAdminDelete}
              onProofSubmitted={fetchMissions}
            />
          ))
        )}
      </div>

      {/* Create Mission Modal */}
      <CreateMissionModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onMissionCreated={fetchMissions}
      />
    </div>
  );
};
