import { describe, expect, it } from 'vitest';
import { USER_VOCAB_RAW, createDefaultDeck } from '../../data/defaultDeck';
import { computeCharDiff } from '../diff';
import {
  advanceLearnSession,
  buildStudyChunks,
  createLearnSession,
  pickNextStepType,
} from '../learnEngine';
import { evaluateAnswer } from '../matcher';
import { parseImportText, parsedItemToCard } from '../parser';
import { generateQuizQuestions } from '../quizGenerator';
import { findWordFamily } from '../wordFamily';

describe('Import Parser', () => {
  it('parses all 66 cards from user vocab list without errors', () => {
    const result = parseImportText(USER_VOCAB_RAW, 'tab');
    expect(result.invalidLines).toHaveLength(0);
    expect(result.validItems).toHaveLength(66);
  });

  it('extracts part of speech, phonetic, and optional 3rd example column', () => {
    const result = parseImportText(USER_VOCAB_RAW, 'tab');

    const resolveItem = result.validItems.find((i) => i.term === 'resolve');
    expect(resolveItem?.partOfSpeech).toBe('v');
    expect(resolveItem?.cleanMeaning).toBe('giải quyết (vấn đề)');

    const contractItem = result.validItems.find((i) => i.term === 'contract');
    expect(contractItem?.partOfSpeech).toBe('n., v');
    expect(contractItem?.phonetic).toBe("/'kɔntrækt/");
    expect(contractItem?.cleanMeaning).toBe('hợp đồng, sự ký hợp đồng; ký kết');

    const withExample = parseImportText(
      'abide by\ttuân theo\tEmployees must abide by the safety rules.',
      'tab'
    );
    expect(withExample.validItems[0].example).toBe(
      'Employees must abide by the safety rules.'
    );
  });

  it('reports invalid lines cleanly when delimiter is missing', () => {
    const result = parseImportText('resolve\t(v) giải quyết\ninvalid_line_only', 'auto');
    expect(result.validItems).toHaveLength(1);
    expect(result.invalidLines).toHaveLength(1);
    expect(result.invalidLines[0].lineNumber).toBe(2);
  });
});

describe('Answer Evaluation (Exact & Fuzzy)', () => {
  const deck = createDefaultDeck();
  const findCard = (term: string) => {
    const card = deck.cards.find((c) => c.term.toLowerCase() === term.toLowerCase());
    if (!card) throw new Error(`Missing card ${term}`);
    return card;
  };

  it('grades exact mode strictly for Vietnamese meanings', () => {
    const card = findCard('resolve');
    expect(evaluateAnswer('giải quyết (vấn đề)', card, 'en-to-vi', 'exact').isCorrect).toBe(true);
    expect(evaluateAnswer('giải quyết', card, 'en-to-vi', 'exact').isCorrect).toBe(false);
    expect(evaluateAnswer('giai quyet (van de)', card, 'en-to-vi', 'exact').isCorrect).toBe(false);
  });

  it('grades fuzzy mode smartly for Vietnamese partial meanings & unaccented input', () => {
    const resolveCard = findCard('resolve');
    expect(evaluateAnswer('giải quyết', resolveCard, 'en-to-vi', 'fuzzy').isCorrect).toBe(true);
    expect(evaluateAnswer('giai quyet', resolveCard, 'en-to-vi', 'fuzzy').isCorrect).toBe(true);

    const provisionCard = findCard('provision');
    expect(evaluateAnswer('điều khoản', provisionCard, 'en-to-vi', 'fuzzy').isCorrect).toBe(true);
    expect(evaluateAnswer('su cung cap', provisionCard, 'en-to-vi', 'fuzzy').isCorrect).toBe(true);

    expect(evaluateAnswer('người ngoài hành tinh', provisionCard, 'en-to-vi', 'fuzzy').isCorrect).toBe(
      false
    );
  });

  it('grades English typing in exact vs fuzzy mode', () => {
    const cancellationCard = findCard('cancellation');
    expect(evaluateAnswer('cancellation', cancellationCard, 'vi-to-en', 'exact').isCorrect).toBe(true);
    expect(evaluateAnswer('cancelation', cancellationCard, 'vi-to-en', 'exact').isCorrect).toBe(false);
    expect(evaluateAnswer('cancelation', cancellationCard, 'vi-to-en', 'fuzzy').isCorrect).toBe(true);
    expect(evaluateAnswer('completelywrong', cancellationCard, 'vi-to-en', 'fuzzy').isCorrect).toBe(false);
  });
});

describe('Quiz Generator', () => {
  it('generates requested number of questions with 4 unique options', () => {
    const deck = createDefaultDeck();
    const questions = generateQuizQuestions(deck.cards, {
      count: 15,
      direction: 'mixed',
    });

    expect(questions).toHaveLength(15);
    for (const q of questions) {
      expect(q.options).toHaveLength(4);
      expect(new Set(q.options).size).toBe(4);
      expect(q.options).toContain(q.correctOption);
    }
  });

  it('creates card objects with clean default stats', () => {
    const parsed = parseImportText('test\tkiểm tra', 'tab');
    const card = parsedItemToCard(parsed.validItems[0]);
    expect(card.starred).toBe(false);
    expect(card.masteryLevel).toBe(0);
  });
});

describe('Adaptive Learn Engine (Chunks & Stage Switching)', () => {
  it('splits 66 cards into chunks of 7', () => {
    const deck = createDefaultDeck();
    const { chunks } = buildStudyChunks(deck.cards, 7);
    expect(chunks.length).toBe(10); // 9 * 7 + 3
    expect(chunks[0]).toHaveLength(7);
    expect(chunks[9]).toHaveLength(3);
  });

  it('switches to a different study type when answered wrong', () => {
    const nextAfterWriteWrong = pickNextStepType(0, 'write', false, {
      includeFlashcard: true,
      includeDictation: true,
      rng: () => 0.1,
    });
    expect(nextAfterWriteWrong).not.toBe('write');
    expect(['quiz', 'flashcard']).toContain(nextAfterWriteWrong);

    const nextAfterFlashcardWrong = pickNextStepType(0, 'flashcard', false, {
      includeFlashcard: true,
      includeDictation: false,
      rng: () => 0.1,
    });
    expect(nextAfterFlashcardWrong).not.toBe('flashcard');
  });

  it('masters a card after 2 correct answers and re-queues with a different type on mistake', () => {
    const deck = createDefaultDeck();
    let session = createLearnSession(deck.cards.slice(0, 5), {
      includeFlashcard: true,
      includeDictation: false,
      rng: () => 0.2,
    });

    const firstId = session.queue[0];
    const firstStage = session.progressMap[firstId].stage;

    // Miss first -> points stay 0, stage switches to a different type, stays in queue
    session = advanceLearnSession(session, firstId, false);
    expect(session.progressMap[firstId].mistakes).toBe(1);
    expect(session.progressMap[firstId].stage).not.toBe(firstStage);
    expect(session.queue).toContain(firstId);

    // Answer twice correctly -> mastered and removed from queue
    session = advanceLearnSession(session, firstId, true);
    expect(session.progressMap[firstId].points).toBe(1);
    expect(session.progressMap[firstId].mastered).toBe(false);

    session = advanceLearnSession(session, firstId, true);
    expect(session.progressMap[firstId].points).toBe(2);
    expect(session.progressMap[firstId].mastered).toBe(true);
    expect(session.queue).not.toContain(firstId);
  });
});

describe('Diff Highlight & Word Family', () => {
  it('highlights missing character cleanly for cancelation vs cancellation', () => {
    const tokens = computeCharDiff('cancelation', 'cancellation');
    const missingTokens = tokens.filter((t) => t.status === 'missing');
    expect(missingTokens.map((t) => t.char)).toEqual(['l']);
  });

  it('detects word family relations in the 66-word deck', () => {
    const deck = createDefaultDeck();
    const satisfy = deck.cards.find((c) => c.term.toLowerCase() === 'satisfy')!;
    const family = findWordFamily(satisfy, deck.cards);
    const familyTerms = family.map((c) => c.term.toLowerCase());
    expect(familyTerms).toContain('satisfaction');
    expect(familyTerms).toContain('satisfactory');
  });
});
