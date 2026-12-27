import React, { useState, useEffect, useCallback } from 'react';
import { TonConnectUIProvider } from '@tonconnect/ui-react';
import { UserProfile } from './types/index.js';
import { api, getDetectedUser } from './services/api.js';
import { useMining } from './hooks/useMining.js';
import { Navbar, NavTab } from './components/Navbar.js';
import { MiningDashboard } from './pages/MiningDashboard.js';
import { GamePage } from './pages/GamePage.js';
import { MissionsPage } from './pages/MissionsPage.js';
import FriendsView from './components/FriendsView.js';
import { WalletPage } from './pages/WalletPage.js';
import { AdminV2Page as AdminPage } from './pages/AdminV2Page.js';
import { OnlinePlayersBadge } from './components/OnlinePlayersBadge.js';
import { UserProfileHeader } from './components/UserProfileHeader.js';
import { NotificationBellButton } from './components/NotificationCenterModal.js';
import DailyStreakModal from './components/DailyStreakModal.js';
import { DailyStreakStatusResponse } from './types/index.js';
import { adService } from './services/adService.js';
import { AdCountdownBadge } from './components/AdCountdownBadge.js';
import { AdOverlayModal } from './components/AdOverlayModal.js';
import { Loader2 , Globe, HelpCircle} from 'lucide-react';
import ForceJoinGate, { ChannelItem } from './components/ForceJoinGate.js';
import { useLanguage } from './i18n/LanguageContext.js';
import { LanguagePickerModal } from './components/LanguagePickerModal.js';
import { InteractiveGuideModal, GUIDE_SEEN_KEY } from './components/InteractiveGuideModal.js';
import { FeatureAnnouncementModal, ANNOUNCE_MESSAGES_KEY } from './components/FeatureAnnouncementModal.js';
const KNOWN_ADMIN_IDS = ['123456789', '7859846205', '7717683661'];

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<NavTab>('mining');
  const [user, setUser] = useState<UserProfile | null>(() => {
    const d = getDetectedUser();
    if (d && d.id !== '9990001') {
      const tgPhoto = (window as any).Telegram?.WebApp?.initDataUnsafe?.user?.photo_url;
      const initialPhoto = d.photoUrl || tgPhoto || localStorage.getItem('nctons_photo_url') || null;
      return {
        id: d.id,
        firstName: d.firstName,
        username: d.username,
        photoUrl: initialPhoto,
        minerLevel: 1,
        tonBalance: '0.000000',
        ncBalance: '0',
        powerPercentage: 100,
        powerCapacityHours: 8,
        referralCount: 0,
        createdAt: new Date().toISOString(),
        isAdmin: KNOWN_ADMIN_IDS.includes(String(d.id)),
      };
    }
    return null;
  });
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [membershipVerified, setMembershipVerified] = useState<boolean | null>(null);
  const [missingChannels, setMissingChannels] = useState<ChannelItem[]>([]);
  const [dailyStatus, setDailyStatus] = useState<DailyStreakStatusResponse | null>(null);
  const [dailyModalOpen, setDailyModalOpen] = useState<boolean>(false);
  const [langModalOpen, setLangModalOpen] = useState<boolean>(false);
  const [guideOpen, setGuideOpen] = useState<boolean>(false);
  const [announceOpen, setAnnounceOpen] = useState<boolean>(false);
  const { resolvedLang } = useLanguage();

  useEffect(() => {
    if (membershipVerified && !authLoading) {
      try {
        if (!localStorage.getItem(GUIDE_SEEN_KEY)) {
          setGuideOpen(true);
        } else if (!localStorage.getItem(ANNOUNCE_MESSAGES_KEY)) {
          setAnnounceOpen(true);
        }
      } catch {}
    }
  }, [membershipVerified, authLoading]);
  const [botUsername, setBotUsername] = useState<string>('');

  const detected = getDetectedUser();
  const currentUserId = detected?.id || (window as any).Telegram?.WebApp?.initDataUnsafe?.user?.id || user?.id || '123456789';

  const checkMembership = useCallback(async (targetId?: string | number) => {
    const idToCheck = targetId || currentUserId;
    try {
      const res = await api.getMembershipStatus(idToCheck);
      if (res.allJoined) {
        setMembershipVerified(true);
      } else {
        setMissingChannels(res.channels || []);
        setMembershipVerified(false);
      }
    } catch (e) {
      setMembershipVerified(false);
    }
  }, [currentUserId]);

  const {
    mining,
    liveTonBalance,
    livePowerPercentage,
    recharge,
    sync,
    setMiningState,
  } = useMining();

  // Initialize Global Singleton adService (starts 2s app-open Monetag ad & persistent 60s alternating timer)
  useEffect(() => {
    adService.init(currentUserId);
    const cachedTheme = localStorage.getItem('nctons_ui_theme');
    if (cachedTheme) {
      document.documentElement.setAttribute('data-theme', cachedTheme);
    }
    api.getAppSettings().then((s) => {
      if (s?.uiTheme) {
        document.documentElement.setAttribute('data-theme', s.uiTheme);
        localStorage.setItem('nctons_ui_theme', s.uiTheme);
      }
      if (s?.interstitialSeconds) {
        adService.setInterstitialInterval(s.interstitialSeconds);
      }
    }).catch(() => {});
  }, [currentUserId]);

  const handleTabChange = (newTab: NavTab) => {
    if (newTab !== activeTab) {
      setActiveTab(newTab);
    }
  };

  const initAuth = useCallback(async () => {
    setAuthLoading(true);
    try {
      const res = await api.verifyAuth();
      const tgPhoto = (window as any).Telegram?.WebApp?.initDataUnsafe?.user?.photo_url;
      const finalPhoto = res.user.photoUrl || tgPhoto || localStorage.getItem('nctons_photo_url') || null;
      const resolvedAdmin = Boolean(res.user.isAdmin) || KNOWN_ADMIN_IDS.includes(String(res.user.id));
      setUser({ ...res.user, photoUrl: finalPhoto, isAdmin: resolvedAdmin });
      adService.setIsAdmin(resolvedAdmin);
      if (finalPhoto) {
        localStorage.setItem('nctons_photo_url', finalPhoto);
      }
      setMiningState(res.mining);
      if (res.botUsername) {
        setBotUsername(res.botUsername);
      }

      try {
        const streakData = await api.getDailyStatus(res.user.id);
        setDailyStatus(streakData);
        if (streakData.canClaim) {
          setDailyModalOpen(true);
        }
      } catch (streakErr) {
        console.warn('Daily status fetch fallback:', streakErr);
      }
    } catch (err) {
      console.warn('Auth verify fallback:', (err as Error).message);
    } finally {
      setAuthLoading(false);
    }
  }, [setMiningState]);

  useEffect(() => {
    initAuth();
    checkMembership();
  }, [initAuth, checkMembership]);

  const handleGameFinished = (_ncAwarded: number, _tonAwarded: string) => {
    sync();
  };

  const handleRewardClaimed = (_ncAwarded: number, _tonAwarded: string) => {
    sync();
  };

  const handleDailyClaimSuccess = (_newBalances: any, _reward: any) => {
    sync();
    if (user?.id) {
      api.getDailyStatus(user.id).then((status) => {
        setDailyStatus(status);
      }).catch(console.warn);
    }
  };

  const manifestUrl = `${window.location.origin}/tonconnect-manifest.json`;

  // Loading Splash
  if (authLoading || membershipVerified === null) {
    return (
      <div className="h-[var(--tma-viewport-height,100dvh)] w-full bg-[#060911] text-white flex flex-col items-center justify-center p-4 text-center relative overflow-hidden">
        <div className="absolute top-1/4 -left-20 w-72 h-72 rounded-full bg-emerald-500/15 blur-[90px] pointer-events-none" />
        <div className="absolute bottom-1/4 -right-20 w-72 h-72 rounded-full bg-blue-600/15 blur-[90px] pointer-events-none" />
        
        <div className="w-16 h-16 rounded-2xl bg-blue-600/20 border border-blue-400/40 flex items-center justify-center text-blue-300 mb-4 shadow-[0_0_24px_rgba(37,99,235,0.4)] backdrop-blur-xl animate-pulse">
          <Loader2 size={32} className="animate-spin text-blue-400" />
        </div>
        <h2 className="text-xl font-black text-white tracking-tight drop-shadow-[0_0_10px_rgba(255,255,255,0.2)]">
          INITIALIZING MINING RIG
        </h2>
        <p className="text-xs text-slate-400 mt-1 font-mono">Verifying security clearance...</p>
      </div>
    );
  }

  // Mandatory Subscription Gate
  if (!membershipVerified) {
    return (
      <ForceJoinGate
        userId={currentUserId}
        channels={missingChannels}
        onVerified={() => setMembershipVerified(true)}
      />
    );
  }

  return (
    <TonConnectUIProvider manifestUrl={manifestUrl}>
      <div className="h-[var(--tma-viewport-height,100dvh)] w-full bg-[#060911] text-slate-100 flex flex-col selection:bg-[#10B981] selection:text-white relative overflow-hidden">
        {/* Ambient Radial Neon-Emerald and Cobalt-Blue Background Light Blurs */}
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
          <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-emerald-500/12 blur-[100px]" />
          <div className="absolute top-1/3 -right-32 w-96 h-96 rounded-full bg-blue-600/14 blur-[110px]" />
          <div className="absolute -bottom-32 left-1/3 w-96 h-96 rounded-full bg-emerald-500/10 blur-[120px]" />
        </div>

        {/* Sticky Profile Header — Obsidian Glassmorphism */}
        <header className="shrink-0 z-20 w-full bg-slate-950/90 backdrop-blur-2xl border-b border-white/10 px-3 pb-2 shadow-xl shadow-black/70 tma-header">
          <div className="w-full max-w-md mx-auto flex items-center justify-between gap-1.5">
            <UserProfileHeader
              user={user}
              livePowerPercentage={livePowerPercentage}
              liveTonBalance={liveTonBalance}
            />
            <div className="flex items-center gap-1 shrink-0">
              <AdCountdownBadge />
              <OnlinePlayersBadge userId={user?.id} />
              <NotificationBellButton user={user} />
                  <button
                    type="button"
                    onClick={() => setLangModalOpen(true)}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900/80 border border-white/10 text-slate-200 text-[10px] font-bold hover:bg-slate-800 transition-colors"
                    aria-label="Language"
                  >
                    <Globe size={12} />
                    <span>{resolvedLang.toUpperCase()}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setGuideOpen(true)}
                    className="flex items-center justify-center p-1.5 rounded-lg bg-slate-900/80 border border-white/10 text-slate-200 hover:bg-slate-800 transition-colors"
                    aria-label="Guide"
                  >
                    <HelpCircle size={12} />
                  </button>
            </div>
          </div>
        </header>

        {/* Main Content Pages */}
        <main className="flex-1 min-h-0 w-full max-w-md mx-auto relative z-10 overflow-y-auto overflow-x-hidden overscroll-contain pb-24">
          {activeTab === 'mining' && (
            <MiningDashboard
              user={user}
              mining={mining}
              liveTonBalance={liveTonBalance}
              livePowerPercentage={livePowerPercentage}
              dailyStreak={dailyStatus?.currentStreak || 0}
              canClaimDaily={Boolean(dailyStatus?.canClaim)}
              onOpenDailyModal={() => setDailyModalOpen(true)}
              onRecharge={recharge}
              onNavigate={handleTabChange}
            />
          )}

          {activeTab === 'game' && (
            <GamePage
              onGameFinished={handleGameFinished}
              userId={user?.id || ''}
            />
          )}

          {activeTab === 'missions' && (
            <MissionsPage
              onRewardClaimed={handleRewardClaimed}
              userId={user?.id || ''}
              isAdmin={Boolean(user?.isAdmin)}
            />
          )}

          {activeTab === 'friends' && (
            <FriendsView
              userId={user?.id || ''}
              botUsername={botUsername}
              onBalanceUpdated={() => sync()}
            />
          )}

          {activeTab === 'wallet' && (
            <WalletPage
              tonBalance={liveTonBalance}
              onWithdrawalRequested={sync}
              onPromoRedeemed={sync}
              userId={user?.id || ''}
              ncBalance={mining?.ncBalance || user?.ncBalance || '0'}
              minedNcBalance={mining?.minedNcBalance || user?.minedNcBalance || '0'}
            />
          )}

          {activeTab === 'admin' && <AdminPage />}
        </main>

        {/* Bottom Navigation */}
        <Navbar
          activeTab={activeTab}
          setActiveTab={handleTabChange}
          isAdmin={Boolean(user?.isAdmin)}
        />

        {/* 7-Day Roadmap Modal */}
        {dailyModalOpen && dailyStatus && (
          <DailyStreakModal
            userId={user?.id || ''}
            statusData={dailyStatus}
            onClose={() => setDailyModalOpen(false)}
            onClaimSuccess={handleDailyClaimSuccess}
          />
        )}

        {/* Obsidian Glass Full-Screen Ad Overlay Modal (5s Countdown Fallback) */}
        <LanguagePickerModal isOpen={langModalOpen} onClose={() => setLangModalOpen(false)} />
        <InteractiveGuideModal isOpen={guideOpen} onClose={() => setGuideOpen(false)} onNavigateTab={handleTabChange} />
        <FeatureAnnouncementModal isOpen={announceOpen} isAdmin={Boolean(user?.isAdmin)} onClose={() => setAnnounceOpen(false)} />
        <AdOverlayModal />
      </div>
    </TonConnectUIProvider>
  );
};
