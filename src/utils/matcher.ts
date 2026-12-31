import type { AnswerEvaluation, Card, GradingMode } from '../types/vocab';

export function removeVietnameseDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function normalizeText(
  input: string,
  options: { stripDiacritics?: boolean; stripPunctuation?: boolean } = {}
): string {
  let result = input.trim().toLowerCase().replace(/\s+/g, ' ');
  if (options.stripDiacritics) {
    result = removeVietnameseDiacritics(result);
  }
  if (options.stripPunctuation) {
    result = result
      .replace(/[.,;:!?'"()[\]{}/\\\-–—_=+`~@#$%^&*<>|]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  return result;
}

export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);

  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + cost);
      prev = temp;
    }
  }

  return dp[n];
}

export function stringSimilarity(a: string, b: string): number {
  if (!a && !b) return 1;
  if (!a || !b) return 0;
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length);
  const dist = levenshteinDistance(a, b);
  return Math.max(0, 1 - dist / maxLen);
}

/**
 * Generates acceptable Vietnamese meaning variants from a card definition.
 * Example: "(n) đảng phái, bên, phía (đối tác)"
 * -> ["đảng phái, bên, phía (đối tác)", "đảng phái, bên, phía", "đảng phái", "bên", "phía"]
 */
export function buildMeaningCandidates(card: Card): string[] {
  const candidates = new Set<string>();
  const base = card.cleanMeaning || card.definition;

  const add = (val: string) => {
    const trimmed = val.trim();
    if (trimmed.length >= 2) {
      candidates.add(trimmed);
    }
  };

  add(card.definition);
  add(base);

  // Version with parenthetical notes removed: "(vấn đề)", "(= persuade)", "(đối tác)"
  const withoutParens = base
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  add(withoutParens);

  // Split multi-meaning definitions separated by /, ;, or ,
  for (const source of [base, withoutParens]) {
    const segments = source.split(/[\/;,]/);
    for (const seg of segments) {
      const cleaned = seg.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
      add(cleaned);
    }
  }

  return Array.from(candidates);
}

export interface EvaluateOptions {
  acceptUnaccentedVi?: boolean;
  ignoreCase?: boolean;
}

export function evaluateAnswer(
  userInput: string,
  card: Card,
  direction: 'en-to-vi' | 'vi-to-en',
  gradingMode: GradingMode,
  options: EvaluateOptions = {}
): AnswerEvaluation {
  const acceptUnaccentedVi = options.acceptUnaccentedVi ?? true;
  const ignoreCase = options.ignoreCase ?? true;
  const trimmedInput = userInput.trim();

  const expectedDisplay = direction === 'vi-to-en' ? card.term : card.cleanMeaning || card.definition;

  if (!trimmedInput) {
    return {
      isCorrect: false,
      quality: 'wrong',
      score: 0,
      feedback: 'Bạn chưa nhập câu trả lời.',
      expectedDisplay,
    };
  }

  if (direction === 'vi-to-en') {
    return evaluateEnglishAnswer(trimmedInput, card.term, gradingMode, ignoreCase);
  }

  return evaluateVietnameseAnswer(trimmedInput, card, gradingMode, acceptUnaccentedVi);
}

function evaluateEnglishAnswer(
  input: string,
  expectedTerm: string,
  gradingMode: GradingMode,
  ignoreCase: boolean
): AnswerEvaluation {
  const rawInput = input.trim().replace(/\s+/g, ' ');
  const rawExpected = expectedTerm.trim().replace(/\s+/g, ' ');

  const isExact = ignoreCase
    ? rawInput.toLowerCase() === rawExpected.toLowerCase()
    : rawInput === rawExpected;

  if (isExact) {
    return {
      isCorrect: true,
      quality: 'exact',
      score: 1,
      feedback: 'Chính xác tuyệt đối!',
      expectedDisplay: expectedTerm,
      matchedCandidate: expectedTerm,
    };
  }

  if (gradingMode === 'exact') {
    return {
      isCorrect: false,
      quality: 'wrong',
      score: stringSimilarity(rawInput.toLowerCase(), rawExpected.toLowerCase()),
      feedback: `Chưa khớp chính xác. Đáp án đúng là "${expectedTerm}".`,
      expectedDisplay: expectedTerm,
    };
  }

  // Fuzzy mode for English
  const normInput = normalizeText(rawInput, { stripPunctuation: true });
  const normExpected = normalizeText(rawExpected, { stripPunctuation: true });

  if (normInput === normExpected) {
    return {
      isCorrect: true,
      quality: 'fuzzy',
      score: 0.98,
      feedback: `Gần đúng (khác dấu câu/khoảng trắng) — Chuẩn: "${expectedTerm}".`,
      expectedDisplay: expectedTerm,
      matchedCandidate: expectedTerm,
    };
  }

  const dist = levenshteinDistance(normInput, normExpected);
  const sim = stringSimilarity(normInput, normExpected);
  const maxAllowedDist = normExpected.length >= 8 ? 2 : normExpected.length >= 4 ? 1 : 0;

  if (dist <= maxAllowedDist && sim >= 0.72) {
    return {
      isCorrect: true,
      quality: 'fuzzy',
      score: sim,
      feedback: `Gần đúng (lỗi chính tả nhẹ) — Đáp án chuẩn: "${expectedTerm}".`,
      expectedDisplay: expectedTerm,
      matchedCandidate: expectedTerm,
    };
  }

  return {
    isCorrect: false,
    quality: 'wrong',
    score: sim,
    feedback: `Chưa đúng. Đáp án chuẩn là "${expectedTerm}".`,
    expectedDisplay: expectedTerm,
  };
}

function evaluateVietnameseAnswer(
  input: string,
  card: Card,
  gradingMode: GradingMode,
  acceptUnaccentedVi: boolean
): AnswerEvaluation {
  const expectedDisplay = card.cleanMeaning || card.definition;
  const normInputStrict = normalizeText(input, { stripPunctuation: false });
  const normRawDef = normalizeText(card.definition, { stripPunctuation: false });
  const normCleanDef = normalizeText(expectedDisplay, { stripPunctuation: false });

  if (normInputStrict === normRawDef || normInputStrict === normCleanDef) {
    return {
      isCorrect: true,
      quality: 'exact',
      score: 1,
      feedback: 'Chính xác tuyệt đối!',
      expectedDisplay,
      matchedCandidate: expectedDisplay,
    };
  }

  if (gradingMode === 'exact') {
    return {
      isCorrect: false,
      quality: 'wrong',
      score: stringSimilarity(normInputStrict, normCleanDef),
      feedback: `Chưa khớp chính xác. Đáp án đầy đủ: "${expectedDisplay}".`,
      expectedDisplay,
    };
  }

  // Fuzzy mode for Vietnamese
  const candidates = buildMeaningCandidates(card);
  const normInputPunctFree = normalizeText(input, { stripPunctuation: true });
  const normInputUnaccented = normalizeText(input, {
    stripDiacritics: true,
    stripPunctuation: true,
  });

  // Pass 1: Accent-sensitive check against candidates
  let bestScore = 0;
  let bestCandidate = expectedDisplay;

  for (const cand of candidates) {
    const normCand = normalizeText(cand, { stripPunctuation: true });
    if (!normCand) continue;

    if (normInputPunctFree === normCand) {
      const isFull = normCand === normalizeText(expectedDisplay, { stripPunctuation: true });
      return {
        isCorrect: true,
        quality: isFull ? 'exact' : 'fuzzy',
        score: isFull ? 1 : 0.95,
        feedback: isFull
          ? 'Chính xác!'
          : `Đúng (khớp một trong các nghĩa: "${cand}") — Đầy đủ: "${expectedDisplay}".`,
        expectedDisplay,
        matchedCandidate: cand,
      };
    }

    const sim = stringSimilarity(normInputPunctFree, normCand);
    if (sim > bestScore) {
      bestScore = sim;
      bestCandidate = cand;
    }
  }

  // Allow small typos with accents intact
  if (normInputPunctFree.length >= 4 && bestScore >= 0.78) {
    return {
      isCorrect: true,
      quality: 'fuzzy',
      score: bestScore,
      feedback: `Gần đúng (${Math.round(bestScore * 100)}%) — Chuẩn: "${expectedDisplay}".`,
      expectedDisplay,
      matchedCandidate: bestCandidate,
    };
  }

  // Pass 2: Unaccented Vietnamese check (if enabled)
  if (acceptUnaccentedVi && normInputUnaccented.length >= 2) {
    let bestUnaccentedScore = 0;
    let bestUnaccentedCandidate = expectedDisplay;

    for (const cand of candidates) {
      const normCandUnaccented = normalizeText(cand, {
        stripDiacritics: true,
        stripPunctuation: true,
      });
      if (!normCandUnaccented) continue;

      if (normInputUnaccented === normCandUnaccented) {
        return {
          isCorrect: true,
          quality: 'fuzzy',
          score: 0.9,
          feedback: `Gần đúng (khớp không dấu) — Chuẩn: "${expectedDisplay}".`,
          expectedDisplay,
          matchedCandidate: cand,
        };
      }

      const sim = stringSimilarity(normInputUnaccented, normCandUnaccented);
      if (sim > bestUnaccentedScore) {
        bestUnaccentedScore = sim;
        bestUnaccentedCandidate = cand;
      }
    }

    if (normInputUnaccented.length >= 5 && bestUnaccentedScore >= 0.82) {
      return {
        isCorrect: true,
        quality: 'fuzzy',
        score: bestUnaccentedScore,
        feedback: `Gần đúng (không dấu, ${Math.round(bestUnaccentedScore * 100)}%) — Chuẩn: "${expectedDisplay}".`,
        expectedDisplay,
        matchedCandidate: bestUnaccentedCandidate,
      };
    }

    bestScore = Math.max(bestScore, bestUnaccentedScore);
  }

  return {
    isCorrect: false,
    quality: 'wrong',
    score: bestScore,
    feedback: `Chưa đúng. Đáp án chuẩn: "${expectedDisplay}".`,
    expectedDisplay,
  };
}
