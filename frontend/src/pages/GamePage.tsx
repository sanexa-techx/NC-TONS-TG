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
    const isCanvasFull = activeGame === 'game_archery' || activeGame === 'game_candy';
    return (
      <div className="fixed inset-0 z-[100] w-screen h-[100dvh] bg-slate-950 text-white flex flex-col overflow-hidden">
          {isCanvasFull ? (
          <div className="w-full h-full flex flex-col">
        {activeGame === 'game_archery' && (
          <ArrowArcheryGame onBack={handleBackToHub} onFinished={handleLevelFinished} userId={userId} />
        )}
        {activeGame === 'game_candy' && (
          <CandyCrushGame onBack={handleBackToHub} onFinished={handleLevelFinished} userId={userId} />
        )}
         </div>
        ) : (
        <div className="w-full h-full overflow-y-auto overscroll-contain">
         <div className="w-full max-w-md mx-auto min-h-full flex flex-col px-4 py-3 pb-10"> 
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
    );
  }

  return (
    <div className="flex flex-col items-center w-full max-w-md mx-auto px-4 pb-24 pt-2">
      <GameHub onSelectGame={handleSelectGame} />
    </div>
  );
};
