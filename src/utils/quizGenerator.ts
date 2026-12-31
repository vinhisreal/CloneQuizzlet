import type { Card, QuizQuestion, StudyDirection } from '../types/vocab';
import { createId } from './parser';

export function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getChoiceText(card: Card, direction: 'en-to-vi' | 'vi-to-en'): string {
  return direction === 'en-to-vi' ? card.cleanMeaning || card.definition : card.term;
}

export function generateQuizQuestions(
  cards: Card[],
  options: {
    count: number;
    direction: StudyDirection;
    starredOnly?: boolean;
    distractorPool?: Card[];
  }
): QuizQuestion[] {
  const filteredPool = options.starredOnly ? cards.filter((c) => c.starred) : cards;
  const sourcePool = filteredPool.length > 0 ? filteredPool : cards;
  const allPool = options.distractorPool && options.distractorPool.length > 0 ? options.distractorPool : cards;

  if (sourcePool.length === 0) return [];

  const selectedCards = shuffleArray(sourcePool).slice(
    0,
    Math.min(options.count, sourcePool.length)
  );

  return selectedCards.map((card) => {
    const resolvedDirection: 'en-to-vi' | 'vi-to-en' =
      options.direction === 'mixed'
        ? Math.random() < 0.5
          ? 'en-to-vi'
          : 'vi-to-en'
        : options.direction;

    const correctOption = getChoiceText(card, resolvedDirection);

    // Prefer distractors with the same part of speech for realistic multiple choice
    const otherCards = allPool.filter((c) => c.id !== card.id);
    const samePosCards = card.partOfSpeech
      ? shuffleArray(otherCards.filter((c) => c.partOfSpeech === card.partOfSpeech))
      : [];
    const remainingCards = shuffleArray(
      otherCards.filter((c) => !card.partOfSpeech || c.partOfSpeech !== card.partOfSpeech)
    );

    const distractorCandidates = [...samePosCards, ...remainingCards];
    const distractors: string[] = [];
    const usedLabels = new Set<string>([correctOption.toLowerCase()]);

    for (const candidate of distractorCandidates) {
      if (distractors.length >= 3) break;
      const label = getChoiceText(candidate, resolvedDirection);
      if (!usedLabels.has(label.toLowerCase())) {
        usedLabels.add(label.toLowerCase());
        distractors.push(label);
      }
    }

    const optionsList = shuffleArray([correctOption, ...distractors]);

    return {
      id: createId('quiz'),
      card,
      direction: resolvedDirection,
      prompt: resolvedDirection === 'en-to-vi' ? card.term : card.cleanMeaning || card.definition,
      promptSubtitle:
        resolvedDirection === 'en-to-vi'
          ? [card.partOfSpeech ? `(${card.partOfSpeech})` : '', card.phonetic || '']
              .filter(Boolean)
              .join(' ')
          : card.partOfSpeech
            ? `Từ loại: ${card.partOfSpeech}`
            : undefined,
      correctOption,
      options: optionsList,
    };
  });
}
