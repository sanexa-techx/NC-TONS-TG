import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, X } from 'lucide-react';
import { ActiveGameType } from '../types/index.js';
import { GameHub } from '../components/games/GameHub.js';
import { MemoryGame } from '../components/games/MemoryGame.js';
import { Game2048 } from '../components/games/Game2048.js';
import { CarRaceGame } from '../components/games/CarRaceGame.js';
import { ColorTubeSort } from '../components/games/ColorTubeSort.js';
import { ArrowArcheryGame } from '../components/games/ArrowArcheryGame.js';
import { CandyCrushGame } from '../components/games/CandyCrushGame.js';
import { adService } from '../services/adService.js';

interface GamePageProps {
  onGameFinished: (ncAwarded: number, tonAwarded: string) => void;
  userId?: number | string;
}

const GAME_TITLES: Record<ActiveGameType, string> = {
  game_archery: 'Arrow Archery',
  game_candy: 'Candy Crush',
  game_2048: '2048 Neon',
  game_memory: 'Memory Flip',
  game_carrace: 'Turbo Car Race',
  game_tubesort: 'Color Tube Sort',
};

export const GamePage: React.FC<GamePageProps> = ({ onGameFinished, userId }) => {
  const [activeGame, setActiveGame] = useState<ActiveGameType | null>(null);

  const handleSelectGame = (type: ActiveGameType) => {
    adService.setIsPlayingGame(true);
    setActiveGame(type);
  };

  const handleLevelFinished = async (ncAwarded: number, tonAwarded: string) => {
    try {
      await adService.onGameEnd();
    } catch (e) {
      console.warn('[GamePage] Post-game ad error:', e);
    } finally {
      adService.setIsPlayingGame(false);
    }
    onGameFinished(ncAwarded, tonAwarded);
  };

  const handleBackToHub = async () => {
    if (activeGame !== null) {
      try {
        await adService.onGameEnd();
      } catch (e) {
        console.warn('[GamePage] Exit game ad error:', e);
      } finally {
        adService.setIsPlayingGame(false);
        setActiveGame(null);
      }
    } else {
      adService.setIsPlayingGame(false);
      setActiveGame(null);
    }
  };

  if (activeGame !== null) {
    const isCanvasFull = activeGame === 'game_archery' || activeGame === 'game_candy';
    return createPortal(
      <div className="fixed inset-0 z-[9990] w-full h-[var(--tma-viewport-height,100dvh)] bg-[#060911] text-white flex flex-col overflow-hidden">
        {/* Always-Visible Full-Screen Exit / Back Bar */}
        <div className="shrink-0 w-full flex items-center justify-between px-3 pb-2 bg-slate-950/95 backdrop-blur-md border-b border-white/10 z-[110] tma-header">
          <button
            type="button"
            onClick={handleBackToHub}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-white/15 text-xs font-bold text-white active:scale-95 transition-all"
          >
            <ArrowLeft size={15} />
            <span>Back</span>
          </button>
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-300 truncate px-2">
            {GAME_TITLES[activeGame]}
          </span>
          <button
            type="button"
            onClick={handleBackToHub}
            aria-label="Exit game"
            className="w-8 h-8 rounded-xl bg-red-500/20 hover:bg-red-500/35 border border-red-400/40 text-red-300 flex items-center justify-center active:scale-95 transition-all"
          >
            <X size={16} />
          </button>
        </div>

        {/* Full-Screen Game Viewport */}
        {isCanvasFull ? (
          <div className="flex-1 w-full min-h-0 flex flex-col overflow-hidden">
            {activeGame === 'game_archery' && (
              <ArrowArcheryGame onBack={handleBackToHub} onFinished={handleLevelFinished} userId={userId} />
            )}
            {activeGame === 'game_candy' && (
              <CandyCrushGame onBack={handleBackToHub} onFinished={handleLevelFinished} userId={userId} />
            )}
          </div>
        ) : (
          <div className="flex-1 w-full min-h-0 overflow-y-auto overscroll-contain flex flex-col">
            <div className="w-full max-w-lg mx-auto flex-1 flex flex-col justify-center px-3 py-2 pb-6">
              {activeGame === 'game_memory' && (
                <MemoryGame onBack={handleBackToHub} onFinished={handleLevelFinished} userId={userId} />
              )}
              {activeGame === 'game_2048' && (
                <Game2048 onBack={handleBackToHub} onFinished={handleLevelFinished} userId={userId} />
              )}
              {activeGame === 'game_carrace' && (
                <CarRaceGame onBack={handleBackToHub} onFinished={handleLevelFinished} userId={userId} />
              )}
              {activeGame === 'game_tubesort' && (
                <ColorTubeSort
                  onBack={handleBackToHub}
                  onFinished={handleLevelFinished}
                  onGameComplete={() => handleLevelFinished(55, '0.000020')}
                  userId={userId}
                />
              )}
            </div>
          </div>
        )}
      </div>
    , document.body
    );
  }

  return (
    <div className="flex flex-col items-center w-full max-w-md mx-auto px-4 pb-24 pt-2">
      <GameHub onSelectGame={handleSelectGame} userId={userId} onQuestClaimed={onGameFinished} />
    </div>
  );
};
