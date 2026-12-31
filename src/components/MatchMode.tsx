import React, { useEffect, useState } from 'react';
import { RotateCcw, Timer, Trophy } from 'lucide-react';
import type { Card } from '../types/vocab';
import { shuffleArray } from '../utils/quizGenerator';

interface MatchModeProps {
  deckId: string;
  cards: Card[];
}

interface Tile {
  uid: string;
  cardId: string;
  side: 'en' | 'vi';
  label: string;
}

export const MatchMode: React.FC<MatchModeProps> = ({ deckId, cards }) => {
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [matchedCardIds, setMatchedCardIds] = useState<Set<string>>(new Set());
  const [wrongPair, setWrongPair] = useState<[string, string] | null>(null);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [penaltyMs, setPenaltyMs] = useState(0);
  const [finishedTimeMs, setFinishedTimeMs] = useState<number | null>(null);
  const [bestTimeMs, setBestTimeMs] = useState<number | null>(() => {
    try {
      const saved = localStorage.getItem(`lexiflip_match_best_${deckId}`);
      return saved ? Number(saved) : null;
    } catch {
      return null;
    }
  });

  const setupRound = () => {
    const pairCount = Math.min(6, cards.length);
    const chosen = shuffleArray(cards).slice(0, pairCount);
    const created: Tile[] = [];
    chosen.forEach((card) => {
      created.push({
        uid: `${card.id}_en`,
        cardId: card.id,
        side: 'en',
        label: card.term,
      });
      created.push({
        uid: `${card.id}_vi`,
        cardId: card.id,
        side: 'vi',
        label: card.cleanMeaning || card.definition,
      });
    });
    setTiles(shuffleArray(created));
    setSelectedUid(null);
    setMatchedCardIds(new Set());
    setWrongPair(null);
    setStartTime(null);
    setElapsedMs(0);
    setPenaltyMs(0);
    setFinishedTimeMs(null);
  };

  useEffect(() => {
    setupRound();
  }, [deckId, cards.length]);

  useEffect(() => {
    if (startTime === null || finishedTimeMs !== null) return;
    const id = window.setInterval(() => {
      setElapsedMs(Date.now() - startTime);
    }, 100);
    return () => window.clearInterval(id);
  }, [startTime, finishedTimeMs]);

  const handleTileClick = (tile: Tile) => {
    if (matchedCardIds.has(tile.cardId) || wrongPair) return;
    if (startTime === null) {
      setStartTime(Date.now());
    }

    if (selectedUid === null) {
      setSelectedUid(tile.uid);
      return;
    }

    if (selectedUid === tile.uid) {
      setSelectedUid(null);
      return;
    }

    const firstTile = tiles.find((t) => t.uid === selectedUid);
    if (!firstTile) return;

    if (firstTile.cardId === tile.cardId && firstTile.side !== tile.side) {
      const nextMatched = new Set(matchedCardIds).add(tile.cardId);
      setMatchedCardIds(nextMatched);
      setSelectedUid(null);

      const pairTarget = tiles.length / 2;
      if (nextMatched.size === pairTarget && startTime !== null) {
        const finalMs = Date.now() - startTime + penaltyMs;
        setFinishedTimeMs(finalMs);
        if (bestTimeMs === null || finalMs < bestTimeMs) {
          setBestTimeMs(finalMs);
          try {
            localStorage.setItem(`lexiflip_match_best_${deckId}`, String(finalMs));
          } catch {
            // Ignore
          }
        }
      }
    } else {
      setWrongPair([firstTile.uid, tile.uid]);
      setPenaltyMs((p) => p + 1000);
      setSelectedUid(null);
      setTimeout(() => setWrongPair(null), 360);
    }
  };

  if (cards.length < 2) {
    return (
      <div className="panel" style={{ textAlign: 'center', padding: 36 }}>
        Cần ít nhất 2 thẻ.
      </div>
    );
  }

  const totalSec = ((finishedTimeMs ?? elapsedMs + penaltyMs) / 1000).toFixed(1);

  return (
    <div style={{ maxWidth: 820, margin: '0 auto' }}>
      <div className="toolbar">
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <span className="stat-pill">
            <Timer size={14} />
            <strong>{totalSec}s</strong>
          </span>
          {bestTimeMs !== null && (
            <span className="stat-pill">
              <Trophy size={14} color="var(--warning)" />
              <strong>{(bestTimeMs / 1000).toFixed(1)}s</strong>
            </span>
          )}
        </div>
        <button type="button" className="btn btn-sm btn-outline" onClick={setupRound}>
          <RotateCcw size={14} />
          Ván mới
        </button>
      </div>

      {finishedTimeMs !== null ? (
        <div className="panel anim-pop" style={{ textAlign: 'center', padding: 40 }}>
          <Trophy size={44} color="var(--warning)" />
          <h2 style={{ margin: '10px 0 18px' }}>{(finishedTimeMs / 1000).toFixed(1)}s</h2>
          <button type="button" className="btn btn-primary" onClick={setupRound}>
            Chơi lại
          </button>
        </div>
      ) : (
        <div className="match-grid">
          {tiles.map((tile) => {
            const isMatched = matchedCardIds.has(tile.cardId);
            const isSelected = selectedUid === tile.uid;
            const isWrong = wrongPair?.includes(tile.uid);

            return (
              <button
                key={tile.uid}
                type="button"
                className={`match-tile ${isMatched ? 'matched' : ''} ${isSelected ? 'selected' : ''} ${isWrong ? 'wrong' : ''}`}
                onClick={() => handleTileClick(tile)}
              >
                {tile.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
