export type PartOfSpeech =
  | 'n'
  | 'v'
  | 'adj'
  | 'adv'
  | 'prep'
  | 'conj'
  | 'n/v'
  | 'phrase'
  | 'other';

export interface Card {
  id: string;
  term: string;
  definition: string;
  partOfSpeech?: string;
  phonetic?: string;
  cleanMeaning: string;
  example?: string;
  starred: boolean;
  correctCount: number;
  wrongCount: number;
  masteryLevel?: number; // 0: new, 1: learning, 2+: mastered
  nextReviewAt?: number;
  lastStudiedAt?: number;
}

export interface Deck {
  id: string;
  title: string;
  description: string;
  cards: Card[];
  createdAt: number;
  updatedAt: number;
}

export type StudyMode = 'learn' | 'flashcards' | 'quiz' | 'write' | 'match' | 'overview' | 'decks';

export type StudyDirection = 'en-to-vi' | 'vi-to-en' | 'mixed';

export type GradingMode = 'fuzzy' | 'exact';

export type MatchQuality = 'exact' | 'fuzzy' | 'wrong';

export interface AnswerEvaluation {
  isCorrect: boolean;
  quality: MatchQuality;
  score: number;
  feedback: string;
  expectedDisplay: string;
  matchedCandidate?: string;
}

export interface ParsedLineItem {
  lineNumber: number;
  rawLine: string;
  term: string;
  definition: string;
  partOfSpeech?: string;
  phonetic?: string;
  cleanMeaning: string;
  example?: string;
}

export interface ParseImportResult {
  validItems: ParsedLineItem[];
  invalidLines: { lineNumber: number; rawLine: string; reason: string }[];
}

export interface QuizQuestion {
  id: string;
  card: Card;
  direction: 'en-to-vi' | 'vi-to-en';
  prompt: string;
  promptSubtitle?: string;
  correctOption: string;
  options: string[];
}
