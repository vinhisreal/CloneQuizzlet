import type { Card } from '../types/vocab';

const SUFFIXES = [
  'ation',
  'ition',
  'ment',
  'able',
  'ible',
  'atory',
  'ory',
  'tive',
  'sive',
  'ness',
  'ing',
  'ed',
  'ly',
  'er',
  'or',
  'al',
  'ion',
  'e',
  'y',
  's',
];

function extractStem(term: string): string {
  let clean = term.trim().toLowerCase();
  if (!clean || clean.includes(' ')) return clean;

  // Strip common suffixes iteratively (at most twice) while preserving >= 4 chars
  for (let pass = 0; pass < 2; pass++) {
    for (const suf of SUFFIXES) {
      if (clean.endsWith(suf) && clean.length - suf.length >= 4) {
        clean = clean.slice(0, clean.length - suf.length);
        break;
      }
    }
  }
  return clean;
}

/**
 * Finds related word-family cards in the deck (e.g., agree / agreeable / agreement,
 * satisfy / satisfaction / satisfactory, consume / consumer / consumable).
 */
export function findWordFamily(target: Card, allCards: Card[], limit = 4): Card[] {
  const targetTerm = target.term.trim().toLowerCase();
  const targetStem = extractStem(targetTerm);
  if (targetTerm.includes(' ') || targetStem.length < 4) return [];

  const matches: { card: Card; score: number }[] = [];

  for (const candidate of allCards) {
    if (candidate.id === target.id) continue;
    const candTerm = candidate.term.trim().toLowerCase();
    if (candTerm.includes(' ') || candTerm === targetTerm) continue;

    const candStem = extractStem(candTerm);

    // Exact stem match or strong shared prefix (>= 5 chars, or >= 4 if one is exact prefix)
    if (candStem === targetStem) {
      matches.push({ card: candidate, score: 3 });
      continue;
    }

    const minPrefix = Math.min(candStem.length, targetStem.length);
    if (minPrefix >= 5 && (candStem.startsWith(targetStem) || targetStem.startsWith(candStem))) {
      matches.push({ card: candidate, score: 2 });
      continue;
    }

    // Handle t/s or d/s consonant alternation like persuade <-> persuasion, provide <-> provision
    if (
      targetStem.length >= 5 &&
      candStem.length >= 5 &&
      targetStem.slice(0, 5) === candStem.slice(0, 5)
    ) {
      matches.push({ card: candidate, score: 1 });
    }
  }

  return matches
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((m) => m.card);
}
