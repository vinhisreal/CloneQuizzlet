import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckSquare,
  FolderKanban,
  Grid,
  Keyboard,
  Layers,
  Moon,
  Play,
  Sun,
  Upload,
} from 'lucide-react';
import { DeckManager } from './components/DeckManager';
import { DeckOverview } from './components/DeckOverview';
import { FlashcardMode } from './components/FlashcardMode';
import { ImportModal } from './components/ImportModal';
import { LearnMode } from './components/LearnMode';
import { MatchMode } from './components/MatchMode';
import { QuizMode } from './components/QuizMode';
import { WriteMode } from './components/WriteMode';
import { createDefaultDeck } from './data/defaultDeck';
import type { Card, Deck, StudyMode } from './types/vocab';
import { createId } from './utils/parser';
import {
  loadActiveDeckId,
  loadDecks,
  saveActiveDeckId,
  saveDecks,
} from './utils/storage';

export function App() {
  const [decks, setDecks] = useState<Deck[]>(() => loadDecks());
  const [activeDeckId, setActiveDeckId] = useState<string>(() =>
    loadActiveDeckId(loadDecks())
  );
  const [studyMode, setStudyMode] = useState<StudyMode>('learn');
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return localStorage.getItem('lexiflip_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('lexiflip_theme', theme);
    } catch {
      // Ignore
    }
  }, [theme]);

  useEffect(() => {
    saveDecks(decks);
  }, [decks]);

  useEffect(() => {
    if (activeDeckId) saveActiveDeckId(activeDeckId);
  }, [activeDeckId]);

  const showToast = (message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 2800);
  };

  const activeDeck = useMemo(
    () => decks.find((d) => d.id === activeDeckId) ?? decks[0],
    [decks, activeDeckId]
  );

  const updateActiveDeck = (updater: (deck: Deck) => Deck) => {
    if (!activeDeck) return;
    setDecks((prev) =>
      prev.map((d) =>
        d.id === activeDeck.id ? { ...updater(d), updatedAt: Date.now() } : d
      )
    );
  };

  const handleAddCard = (card: Card) => {
    updateActiveDeck((deck) => ({
      ...deck,
      cards: [card, ...deck.cards],
    }));
    showToast(`+ ${card.term}`);
  };

  const handleUpdateCard = (updated: Card) => {
    updateActiveDeck((deck) => ({
      ...deck,
      cards: deck.cards.map((c) => (c.id === updated.id ? updated : c)),
    }));
  };

  const handleDeleteCard = (cardId: string) => {
    updateActiveDeck((deck) => ({
      ...deck,
      cards: deck.cards.filter((c) => c.id !== cardId),
    }));
  };

  const handleToggleStar = (cardId: string) => {
    updateActiveDeck((deck) => ({
      ...deck,
      cards: deck.cards.map((c) =>
        c.id === cardId ? { ...c, starred: !c.starred } : c
      ),
    }));
  };

  const handleRecordResult = (cardId: string, isCorrect: boolean) => {
    const now = Date.now();
    updateActiveDeck((deck) => ({
      ...deck,
      cards: deck.cards.map((c) => {
        if (c.id !== cardId) return c;
        const nextLevel = isCorrect
          ? Math.min(3, (c.masteryLevel ?? 0) + 1)
          : Math.max(0, (c.masteryLevel ?? 0) - 1);
        const intervalDays = nextLevel === 0 ? 0 : nextLevel === 1 ? 1 : nextLevel === 2 ? 3 : 7;
        return {
          ...c,
          correctCount: c.correctCount + (isCorrect ? 1 : 0),
          wrongCount: c.wrongCount + (isCorrect ? 0 : 1),
          masteryLevel: nextLevel,
          nextReviewAt: now + intervalDays * 86400000,
          lastStudiedAt: now,
        };
      }),
    }));
  };

  const handleResetMastery = () => {
    updateActiveDeck((deck) => ({
      ...deck,
      cards: deck.cards.map((c) => ({
        ...c,
        masteryLevel: 0,
        nextReviewAt: undefined,
      })),
    }));
    showToast('Đã đặt lại tiến độ học');
  };

  const handleImportIntoCurrent = (cards: Card[], skipDuplicates: boolean) => {
    if (!activeDeck) return;
    const existingTerms = new Set(
      activeDeck.cards.map((c) => c.term.trim().toLowerCase())
    );
    const toAdd = skipDuplicates
      ? cards.filter((c) => !existingTerms.has(c.term.trim().toLowerCase()))
      : cards;

    updateActiveDeck((deck) => ({
      ...deck,
      cards: [...deck.cards, ...toAdd],
    }));

    showToast(`Đã thêm ${toAdd.length} thẻ`);
  };

  const handleCreateNewDeck = (
    title: string,
    description: string,
    cards: Card[]
  ) => {
    const now = Date.now();
    const newDeck: Deck = {
      id: createId('deck'),
      title,
      description,
      cards,
      createdAt: now,
      updatedAt: now,
    };
    setDecks((prev) => [newDeck, ...prev]);
    setActiveDeckId(newDeck.id);
    setStudyMode('overview');
    showToast(`Đã tạo "${title}"`);
  };

  const handleUpdateDeckMeta = (
    deckId: string,
    title: string,
    description: string
  ) => {
    setDecks((prev) =>
      prev.map((d) =>
        d.id === deckId ? { ...d, title, description, updatedAt: Date.now() } : d
      )
    );
  };

  const handleDuplicateDeck = (deckId: string) => {
    const source = decks.find((d) => d.id === deckId);
    if (!source) return;
    const now = Date.now();
    const cloned: Deck = {
      ...source,
      id: createId('deck'),
      title: `${source.title} (Bản sao)`,
      cards: source.cards.map((c) => ({
        ...c,
        id: createId('card'),
      })),
      createdAt: now,
      updatedAt: now,
    };
    setDecks((prev) => [cloned, ...prev]);
    showToast(`Đã nhân bản bộ thẻ`);
  };

  const handleDeleteDeckById = (deckId: string) => {
    const target = decks.find((d) => d.id === deckId);
    if (!target) return;
    if (decks.length <= 1) {
      const reset = createDefaultDeck();
      setDecks([reset]);
      setActiveDeckId(reset.id);
      showToast('Đã khôi phục bộ mẫu 66 từ');
      return;
    }
    if (!window.confirm(`Xóa bộ thẻ "${target.title}"?`)) return;
    const remaining = decks.filter((d) => d.id !== deckId);
    setDecks(remaining);
    if (activeDeckId === deckId) {
      setActiveDeckId(remaining[0].id);
    }
    showToast(`Đã xóa "${target.title}"`);
  };

  const handleRestoreDefaultDeck = () => {
    const fresh = createDefaultDeck();
    fresh.id = createId('deck');
    setDecks((prev) => [fresh, ...prev]);
    setActiveDeckId(fresh.id);
    showToast('Đã thêm bộ mẫu 66 từ');
  };

  const handleImportBackupJson = (importedDecks: Deck[]) => {
    if (importedDecks.length === 0) return;
    setDecks(importedDecks);
    setActiveDeckId(importedDecks[0].id);
    showToast(`Đã khôi phục ${importedDecks.length} bộ thẻ`);
  };

  const deckStats = useMemo(() => {
    if (!activeDeck) return { total: 0, starred: 0 };
    return {
      total: activeDeck.cards.length,
      starred: activeDeck.cards.filter((c) => c.starred).length,
    };
  }, [activeDeck]);

  if (!activeDeck) return null;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <button
            type="button"
            className="brand"
            onClick={() => setStudyMode('learn')}
          >
            <div className="brand-badge">Q</div>
            <span>LexiFlip</span>
          </button>

          <div className="topbar-actions">
            <select
              className="deck-select"
              aria-label="Chọn bộ thẻ"
              value={activeDeck.id}
              onChange={(e) => {
                setActiveDeckId(e.target.value);
                if (studyMode === 'decks') setStudyMode('learn');
              }}
            >
              {decks.map((deck) => (
                <option key={deck.id} value={deck.id}>
                  {deck.title} ({deck.cards.length})
                </option>
              ))}
            </select>

            <button
              type="button"
              className={`btn btn-sm ${studyMode === 'decks' ? 'btn-primary' : 'btn-outline'}`}
              onClick={() =>
                setStudyMode((m) => (m === 'decks' ? 'learn' : 'decks'))
              }
            >
              <FolderKanban size={15} />
              Thư viện ({decks.length})
            </button>

            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setIsImportOpen(true)}
            >
              <Upload size={15} />
              Import
            </button>

            <button
              type="button"
              className="btn btn-icon btn-outline"
              onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
              aria-label="Đổi giao diện"
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        {toast && (
          <div
            className="anim-pop"
            style={{
              marginBottom: 14,
              padding: '9px 14px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--success-soft)',
              color: 'var(--success)',
              fontWeight: 700,
              fontSize: '0.88rem',
            }}
          >
            {toast}
          </div>
        )}

        {studyMode === 'decks' ? (
          <div key="view-decks" className="anim-page">
            <section className="deck-header">
              <div className="deck-title-row">
                <h1 className="deck-title">Thư viện bộ thẻ</h1>
                <span className="stat-pill">{decks.length} bộ</span>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setStudyMode('learn')}
              >
                Quay lại học
              </button>
            </section>

            <DeckManager
              decks={decks}
              activeDeckId={activeDeck.id}
              onSelectDeck={(id, nextMode = 'learn') => {
                setActiveDeckId(id);
                setStudyMode(nextMode);
              }}
              onCreateDeck={(title, desc) => handleCreateNewDeck(title, desc, [])}
              onUpdateDeckMeta={handleUpdateDeckMeta}
              onDuplicateDeck={handleDuplicateDeck}
              onDeleteDeck={handleDeleteDeckById}
              onRestoreDefaultDeck={handleRestoreDefaultDeck}
              onOpenImport={() => setIsImportOpen(true)}
              onImportBackupJson={handleImportBackupJson}
            />
          </div>
        ) : (
          <>
            <section className="deck-header">
              <div className="deck-title-row">
                <h1 className="deck-title">{activeDeck.title}</h1>
                <span className="stat-pill">{deckStats.total} thẻ</span>
                {deckStats.starred > 0 && (
                  <span className="stat-pill">★ {deckStats.starred}</span>
                )}
              </div>
            </section>

            <nav className="mode-tabs" aria-label="Chế độ học">
              <button
                type="button"
                className={`mode-tab ${studyMode === 'learn' ? 'active' : ''}`}
                aria-pressed={studyMode === 'learn'}
                onClick={() => setStudyMode('learn')}
              >
                <Play size={18} />
                Học
              </button>

              <button
                type="button"
                className={`mode-tab ${studyMode === 'flashcards' ? 'active' : ''}`}
                aria-pressed={studyMode === 'flashcards'}
                onClick={() => setStudyMode('flashcards')}
              >
                <Layers size={18} />
                Thẻ ghi nhớ
              </button>

              <button
                type="button"
                className={`mode-tab ${studyMode === 'quiz' ? 'active' : ''}`}
                aria-pressed={studyMode === 'quiz'}
                onClick={() => setStudyMode('quiz')}
              >
                <CheckSquare size={18} />
                Trắc nghiệm
              </button>

              <button
                type="button"
                className={`mode-tab ${studyMode === 'write' ? 'active' : ''}`}
                aria-pressed={studyMode === 'write'}
                onClick={() => setStudyMode('write')}
              >
                <Keyboard size={18} />
                Điền từ
              </button>

              <button
                type="button"
                className={`mode-tab ${studyMode === 'match' ? 'active' : ''}`}
                aria-pressed={studyMode === 'match'}
                onClick={() => setStudyMode('match')}
              >
                <Grid size={18} />
                Ghép thẻ
              </button>

              <button
                type="button"
                className={`mode-tab ${studyMode === 'overview' ? 'active' : ''}`}
                aria-pressed={studyMode === 'overview'}
                onClick={() => setStudyMode('overview')}
              >
                <BookOpen size={18} />
                Thuật ngữ
              </button>
            </nav>

            <div key={`${activeDeck.id}-${studyMode}`} className="anim-page">
              {studyMode === 'learn' && (
                <LearnMode
                  cards={activeDeck.cards}
                  onRecordResult={handleRecordResult}
                  onResetMastery={handleResetMastery}
                />
              )}

              {studyMode === 'flashcards' && (
                <FlashcardMode
                  cards={activeDeck.cards}
                  onToggleStar={handleToggleStar}
                  onRecordResult={handleRecordResult}
                />
              )}

              {studyMode === 'quiz' && (
                <QuizMode
                  cards={activeDeck.cards}
                  onRecordResult={handleRecordResult}
                  onToggleStar={handleToggleStar}
                />
              )}

              {studyMode === 'write' && (
                <WriteMode
                  cards={activeDeck.cards}
                  onRecordResult={handleRecordResult}
                />
              )}

              {studyMode === 'match' && (
                <MatchMode deckId={activeDeck.id} cards={activeDeck.cards} />
              )}

              {studyMode === 'overview' && (
                <DeckOverview
                  cards={activeDeck.cards}
                  deckTitle={activeDeck.title}
                  onAddCard={handleAddCard}
                  onUpdateCard={handleUpdateCard}
                  onDeleteCard={handleDeleteCard}
                  onToggleStar={handleToggleStar}
                />
              )}
            </div>
          </>
        )}
      </main>

      <ImportModal
        isOpen={isImportOpen}
        activeDeckTitle={activeDeck.title}
        onClose={() => setIsImportOpen(false)}
        onImportIntoCurrent={handleImportIntoCurrent}
        onCreateNewDeck={handleCreateNewDeck}
      />
    </div>
  );
}

export default App;
