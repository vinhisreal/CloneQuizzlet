import type { Deck } from '../types/vocab';
import { createDefaultDeck } from '../data/defaultDeck';

const STORAGE_KEY = 'lexiflip_decks_v1';
const ACTIVE_DECK_KEY = 'lexiflip_active_deck_v1';

export function loadDecks(): Deck[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const initial = [createDefaultDeck()];
      saveDecks(initial);
      return initial;
    }
    const parsed = JSON.parse(raw) as Deck[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      const initial = [createDefaultDeck()];
      saveDecks(initial);
      return initial;
    }
    return parsed;
  } catch {
    return [createDefaultDeck()];
  }
}

export function saveDecks(decks: Deck[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(decks));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadActiveDeckId(decks: Deck[]): string {
  try {
    const saved = localStorage.getItem(ACTIVE_DECK_KEY);
    if (saved && decks.some((d) => d.id === saved)) {
      return saved;
    }
  } catch {
    // Ignore
  }
  return decks[0]?.id ?? '';
}

export function saveActiveDeckId(deckId: string): void {
  try {
    localStorage.setItem(ACTIVE_DECK_KEY, deckId);
  } catch {
    // Ignore
  }
}
