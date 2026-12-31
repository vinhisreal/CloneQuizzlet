import type { Card, QuizQuestion, StudyDirection } from '../types/vocab';
import { generateQuizQuestions, shuffleArray } from './quizGenerator';

export type LearnStepType = 'flashcard' | 'quiz' | 'write' | 'dictation';

export interface LearnEngineOptions {
  includeFlashcard: boolean;
  includeDictation: boolean;
  rng?: () => number;
}

export interface LearnCardProgress {
  card: Card;
  points: number; // 0 -> 1 -> 2 (mastered in chunk)
  stage: LearnStepType;
  lastStage?: LearnStepType;
  mastered: boolean;
  attempts: number;
  mistakes: number;
}

export interface LearnSessionState {
  queue: string[];
  progressMap: Record<string, LearnCardProgress>;
  options: LearnEngineOptions;
  completedSteps: number;
}

export function buildStudyChunks(
  cards: Card[],
  chunkSize = 7,
  options: { onlyUnmastered?: boolean } = {}
): { chunks: Card[][]; unmasteredCount: number; masteredCount: number } {
  const unmastered = cards.filter((c) => (c.masteryLevel ?? 0) < 2);
  const mastered = cards.filter((c) => (c.masteryLevel ?? 0) >= 2);

  // Put weak / due cards slightly ahead within unmastered, while preserving natural grouping
  const orderedPool = options.onlyUnmastered
    ? unmastered.length > 0
      ? unmastered
      : cards
    : [...unmastered, ...mastered];

  const safeSize = Math.max(2, chunkSize);
  const chunks: Card[][] = [];
  for (let i = 0; i < orderedPool.length; i += safeSize) {
    chunks.push(orderedPool.slice(i, i + safeSize));
  }

  return {
    chunks,
    unmasteredCount: unmastered.length,
    masteredCount: mastered.length,
  };
}

export function pickNextStepType(
  points: number,
  lastStage: LearnStepType | undefined,
  wasCorrect: boolean,
  options: LearnEngineOptions
): LearnStepType {
  const rand = options.rng ?? Math.random;

  const pickWeighted = (candidates: { type: LearnStepType; weight: number }[]): LearnStepType => {
    const filtered = candidates.filter((c) => {
      if (c.type === 'flashcard' && !options.includeFlashcard) return false;
      if (c.type === 'dictation' && !options.includeDictation) return false;
      return true;
    });

    if (filtered.length === 0) return 'quiz';

    // When answering wrong or progressing, avoid repeating the exact same stage if alternatives exist
    const nonRepeating =
      lastStage && filtered.length > 1
        ? filtered.filter((c) => c.type !== lastStage)
        : filtered;

    const pool = nonRepeating.length > 0 ? nonRepeating : filtered;
    const totalWeight = pool.reduce((s, c) => s + c.weight, 0);
    let r = rand() * totalWeight;
    for (const item of pool) {
      r -= item.weight;
      if (r <= 0) return item.type;
    }
    return pool[pool.length - 1].type;
  };

  // Answered wrong or didn't know -> switch to a reinforcing different mode
  if (!wasCorrect && lastStage) {
    if (lastStage === 'write' || lastStage === 'dictation') {
      return pickWeighted([
        { type: 'quiz', weight: 65 },
        { type: 'flashcard', weight: 35 },
      ]);
    }
    if (lastStage === 'flashcard') {
      return pickWeighted([
        { type: 'quiz', weight: 80 },
        { type: 'write', weight: 20 },
      ]);
    }
    // lastStage === 'quiz'
    return pickWeighted([
      { type: 'flashcard', weight: 55 },
      { type: 'write', weight: 45 },
    ]);
  }

  // Initial or point 0: mostly quiz / flashcard mix
  if (points <= 0) {
    return pickWeighted([
      { type: 'quiz', weight: 65 },
      { type: 'flashcard', weight: 35 },
    ]);
  }

  // Point >= 1: push active recall via write / dictation / reversed quiz
  return pickWeighted([
    { type: 'write', weight: 65 },
    { type: 'dictation', weight: 22 },
    { type: 'quiz', weight: 13 },
  ]);
}

export function createLearnSession(
  chunkCards: Card[],
  options: LearnEngineOptions
): LearnSessionState {
  const ordered = shuffleArray(chunkCards);
  const progressMap: Record<string, LearnCardProgress> = {};
  const queue: string[] = [];

  ordered.forEach((card) => {
    const startPoints = Math.min(1, card.masteryLevel ?? 0);
    const stage = pickNextStepType(startPoints, undefined, true, options);
    progressMap[card.id] = {
      card,
      points: startPoints,
      stage,
      mastered: false,
      attempts: 0,
      mistakes: 0,
    };
    queue.push(card.id);
  });

  return {
    queue,
    progressMap,
    options,
    completedSteps: 0,
  };
}

export function advanceLearnSession(
  state: LearnSessionState,
  cardId: string,
  isCorrect: boolean
): LearnSessionState {
  const currentProg = state.progressMap[cardId];
  if (!currentProg) return state;

  const nextPoints = isCorrect
    ? currentProg.points + 1
    : Math.max(0, currentProg.points - 1);
  const mastered = isCorrect && nextPoints >= 2;

  const nextStage = mastered
    ? currentProg.stage
    : pickNextStepType(nextPoints, currentProg.stage, isCorrect, state.options);

  const updatedProg: LearnCardProgress = {
    ...currentProg,
    points: nextPoints,
    stage: nextStage,
    lastStage: currentProg.stage,
    mastered,
    attempts: currentProg.attempts + 1,
    mistakes: currentProg.mistakes + (isCorrect ? 0 : 1),
  };

  const remainingQueue = state.queue.filter((id) => id !== cardId);
  if (!mastered) {
    // Space out 2-3 steps before seeing the card again in its new stage
    const insertAt = Math.min(remainingQueue.length, isCorrect ? 3 : 2);
    remainingQueue.splice(insertAt, 0, cardId);
  }

  return {
    ...state,
    queue: remainingQueue,
    progressMap: {
      ...state.progressMap,
      [cardId]: updatedProg,
    },
    completedSteps: state.completedSteps + 1,
  };
}

export function buildLearnQuizQuestion(
  card: Card,
  allCards: Card[],
  direction: StudyDirection
): QuizQuestion {
  const [q] = generateQuizQuestions([card], {
    count: 1,
    direction,
    distractorPool: allCards,
  });
  return q;
}
