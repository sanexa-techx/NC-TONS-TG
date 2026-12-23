import { Router } from 'express';
import {
  getArcadeStatus,
  refillArcadeTickets,
  claimArcadeDailyQuest,
  startGame,
  finishGame,
} from '../controllers/gameController.js';
import { authMiddleware } from '../middleware/authMiddleware.js';

const router = Router();

// Arcade v4 Status, Ad Ticket Refill & Daily 3-Game Quest
router.get('/status', authMiddleware, getArcadeStatus);
router.post('/refill-ad', authMiddleware, refillArcadeTickets);
router.post('/claim-daily-quest', authMiddleware, claimArcadeDailyQuest);

// 1. Start Color Tube / Arcade Game Session
router.post('/start', authMiddleware, startGame);

// 2. Finish Game & Credit Rewards with Anti-Cheat Verification
router.post('/finish', authMiddleware, finishGame);

export default router;
