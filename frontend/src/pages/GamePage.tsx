import React, { useState } from 'react';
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
    return (
      <div className="fixed inset-0 z-50 bg-slate-950 text-white flex flex-col overflow-y-auto">
        {activeGame === 'game_archery' && (
          <ArrowArcheryGame onBack={handleBackToHub} onFinished={handleLevelFinished} userId={userId} />
        )}
        {activeGame === 'game_candy' && (
          <CandyCrushGame onBack={handleBackToHub} onFinished={handleLevelFinished} userId={userId} />
        )}
        {activeGame === 'game_memory' && (
          <div className="flex-1 flex flex-col items-center justify-center p-3">
            <MemoryGame onBack={handleBackToHub} onFinished={handleLevelFinished} userId={userId} />
          </div>
        )}
        {activeGame === 'game_2048' && (
          <div className="flex-1 flex flex-col items-center justify-center p-3">
            <Game2048 onBack={handleBackToHub} onFinished={handleLevelFinished} userId={userId} />
          </div>
        )}
        {activeGame === 'game_carrace' && (
          <div className="flex-1 flex flex-col items-center justify-center p-3">
            <CarRaceGame onBack={handleBackToHub} onFinished={handleLevelFinished} userId={userId} />
          </div>
        )}
        {activeGame === 'game_tubesort' && (
          <div className="flex-1 flex flex-col items-center justify-center p-3">
            <ColorTubeSort
              onBack={handleBackToHub}
              onFinished={handleLevelFinished}
              onGameComplete={() => handleLevelFinished(55, '0.000020')}
              userId={userId}
            />
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center w-full max-w-md mx-auto px-4 pb-24 pt-2">
      <GameHub onSelectGame={handleSelectGame} />
    </div>
  );
};
