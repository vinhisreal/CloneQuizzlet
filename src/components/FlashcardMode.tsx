import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  RotateCcw,
  Shuffle,
  Star,
  Volume2,
  X,
} from 'lucide-react';
import type { Card } from '../types/vocab';
import { shuffleArray } from '../utils/quizGenerator';
import {
  isSpeaking,
  speakEnglish,
  stopSpeech,
  waitForSpeechFinish,
} from '../utils/speech';
import { findWordFamily } from '../utils/wordFamily';

interface FlashcardModeProps {
  cards: Card[];
  onToggleStar: (cardId: string) => void;
  onRecordResult: (cardId: string, isCorrect: boolean) => void;
}

export const FlashcardMode: React.FC<FlashcardModeProps> = ({
  cards,
  onToggleStar,
  onRecordResult,
}) => {
  const [starredOnly, setStarredOnly] = useState(false);
  const [frontLang, setFrontLang] = useState<'en' | 'vi'>('en');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [waitSpeech, setWaitSpeech] = useState(true);
  const [isWaitingSpeech, setIsWaitingSpeech] = useState(false);
  const [deckOrder, setDeckOrder] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [knownIds, setKnownIds] = useState<Set<string>>(new Set());
  const [learningIds, setLearningIds] = useState<Set<string>>(new Set());
  const [sessionDone, setSessionDone] = useState(false);

  const transitionTokenRef = useRef(0);

  const eligibleCards = useMemo(
    () => (starredOnly ? cards.filter((c) => c.starred) : cards),
    [cards, starredOnly]
  );

  useEffect(() => {
    transitionTokenRef.current += 1;
    setIsWaitingSpeech(false);
    setDeckOrder(eligibleCards.map((c) => c.id));
    setIndex(0);
    setIsFlipped(false);
    setKnownIds(new Set());
    setLearningIds(new Set());
    setSessionDone(false);
  }, [eligibleCards.length, starredOnly]);

  useEffect(() => () => stopSpeech(), []);

  const orderedCards = useMemo(() => {
    const map = new Map(eligibleCards.map((c) => [c.id, c]));
    const resolved = deckOrder.map((id) => map.get(id)).filter((c): c is Card => Boolean(c));
    return resolved.length > 0 ? resolved : eligibleCards;
  }, [eligibleCards, deckOrder]);

  const currentCard = orderedCards[index];

  const familyCards = useMemo(
    () => (currentCard ? findWordFamily(currentCard, cards) : []),
    [currentCard, cards]
  );

  useEffect(() => {
    if (autoSpeak && currentCard && !sessionDone) {
      if ((frontLang === 'en' && !isFlipped) || (frontLang === 'vi' && isFlipped)) {
        void speakEnglish(currentCard.term);
      }
    }
  }, [autoSpeak, currentCard?.id, index, frontLang, isFlipped, sessionDone]);

  const advanceImmediately = useCallback(
    (dir: 'next' | 'prev') => {
      transitionTokenRef.current += 1;
      setIsWaitingSpeech(false);
      if (dir === 'next') {
        if (index + 1 >= orderedCards.length) {
          setSessionDone(true);
        } else {
          setIndex((i) => i + 1);
          setIsFlipped(false);
        }
      } else if (index > 0) {
        setIndex((i) => i - 1);
        setIsFlipped(false);
      }
    },
    [index, orderedCards.length]
  );

  const runAfterSpeech = useCallback(
    async (action: () => void) => {
      // Pressing a second time while waiting forces immediate transition
      if (isWaitingSpeech) {
        stopSpeech();
        action();
        return;
      }

      if (autoSpeak && waitSpeech && isSpeaking()) {
        const token = ++transitionTokenRef.current;
        setIsWaitingSpeech(true);
        await waitForSpeechFinish();
        if (transitionTokenRef.current !== token) return;
        setIsWaitingSpeech(false);
      }
      action();
    },
    [autoSpeak, waitSpeech, isWaitingSpeech]
  );

  const goNext = useCallback(() => {
    void runAfterSpeech(() => advanceImmediately('next'));
  }, [runAfterSpeech, advanceImmediately]);

  const goPrev = useCallback(() => {
    stopSpeech();
    advanceImmediately('prev');
  }, [advanceImmediately]);

  const handleMark = useCallback(
    (knew: boolean) => {
      if (!currentCard) return;

      // If user hits again while waiting speech, advance immediately without double-recording
      if (isWaitingSpeech) {
        stopSpeech();
        advanceImmediately('next');
        return;
      }

      onRecordResult(currentCard.id, knew);
      if (knew) {
        setKnownIds((prev) => new Set(prev).add(currentCard.id));
        setLearningIds((prev) => {
          const next = new Set(prev);
          next.delete(currentCard.id);
          return next;
        });
      } else {
        setLearningIds((prev) => new Set(prev).add(currentCard.id));
        setKnownIds((prev) => {
          const next = new Set(prev);
          next.delete(currentCard.id);
          return next;
        });
      }

      void runAfterSpeech(() => advanceImmediately('next'));
    },
    [currentCard, isWaitingSpeech, onRecordResult, runAfterSpeech, advanceImmediately]
  );

  const handleShuffle = () => {
    stopSpeech();
    transitionTokenRef.current += 1;
    setIsWaitingSpeech(false);
    setDeckOrder(shuffleArray(orderedCards.map((c) => c.id)));
    setIndex(0);
    setIsFlipped(false);
    setSessionDone(false);
  };

  const handleRestartAll = () => {
    stopSpeech();
    transitionTokenRef.current += 1;
    setIsWaitingSpeech(false);
    setDeckOrder(eligibleCards.map((c) => c.id));
    setIndex(0);
    setIsFlipped(false);
    setKnownIds(new Set());
    setLearningIds(new Set());
    setSessionDone(false);
  };

  const handleStudyMissedOnly = () => {
    const missedIds = Array.from(learningIds);
    if (missedIds.length === 0) return;
    stopSpeech();
    transitionTokenRef.current += 1;
    setIsWaitingSpeech(false);
    setDeckOrder(shuffleArray(missedIds));
    setIndex(0);
    setIsFlipped(false);
    setKnownIds(new Set());
    setLearningIds(new Set());
    setSessionDone(false);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (sessionDone) {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (learningIds.size > 0) handleStudyMissedOnly();
          else handleRestartAll();
        }
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setIsFlipped((f) => !f);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        goNext();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        goPrev();
      } else if (e.key.toLowerCase() === 'a' && currentCard) {
        speakEnglish(currentCard.term);
      } else if (e.key.toLowerCase() === 's' && currentCard) {
        onToggleStar(currentCard.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sessionDone, learningIds.size, goNext, goPrev, handleMark, currentCard, onToggleStar]);

  if (eligibleCards.length === 0) {
    return (
      <div className="panel" style={{ textAlign: 'center', padding: 40 }}>
        <p style={{ color: 'var(--text-secondary)', marginBottom: 14 }}>
          {starredOnly ? 'Chưa có thẻ gắn sao.' : 'Bộ thẻ trống.'}
        </p>
        {starredOnly && (
          <button className="btn btn-primary" onClick={() => setStarredOnly(false)}>
            Xem tất cả
          </button>
        )}
      </div>
    );
  }

  if (sessionDone) {
    return (
      <div className="panel anim-pop" style={{ maxWidth: 560, margin: '0 auto', textAlign: 'center', padding: 36 }}>
        <h2 style={{ margin: '0 0 18px', fontWeight: 800 }}>Hoàn thành!</h2>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 12,
            marginBottom: 24,
          }}
        >
          <div
            style={{
              padding: 16,
              borderRadius: 'var(--radius-md)',
              background: 'var(--success-soft)',
              color: 'var(--success)',
              fontWeight: 800,
              fontSize: '1.1rem',
            }}
          >
            Đã biết: {knownIds.size}
          </div>
          <div
            style={{
              padding: 16,
              borderRadius: 'var(--radius-md)',
              background: 'var(--warning-soft)',
              color: 'var(--warning-text)',
              fontWeight: 800,
              fontSize: '1.1rem',
            }}
          >
            Cần ôn: {learningIds.size}
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap' }}>
          {learningIds.size > 0 && (
            <button className="btn btn-primary" onClick={handleStudyMissedOnly}>
              Ôn {learningIds.size} thẻ cần ôn
            </button>
          )}
          <button className="btn btn-outline" onClick={handleRestartAll}>
            <RotateCcw size={16} />
            Học lại
          </button>
        </div>
      </div>
    );
  }

  const progress = ((index + 1) / orderedCards.length) * 100;

  return (
    <div style={{ maxWidth: 740, margin: '0 auto' }}>
      <div className="toolbar">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className="btn btn-sm btn-outline"
            onClick={() => setFrontLang((f) => (f === 'en' ? 'vi' : 'en'))}
          >
            {frontLang === 'en' ? 'Anh → Việt' : 'Việt → Anh'}
          </button>
          <button type="button" className="btn btn-sm btn-outline" onClick={handleShuffle}>
            <Shuffle size={14} />
            Trộn
          </button>
          <button
            type="button"
            className={`btn btn-sm ${starredOnly ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setStarredOnly((v) => !v)}
            title={starredOnly ? 'Hiển thị tất cả thẻ' : 'Chỉ xem thẻ đã gắn sao'}
            aria-label={starredOnly ? 'Hiển thị tất cả thẻ' : 'Chỉ xem thẻ đã gắn sao'}
          >
            <Star size={14} fill={starredOnly ? 'currentColor' : 'none'} />
            ★
          </button>
          <button
            type="button"
            className={`btn btn-sm ${autoSpeak ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setAutoSpeak((v) => !v)}
            title="Tự động đọc tiếng Anh"
          >
            <Volume2 size={14} />
            {autoSpeak ? 'Tự đọc: Bật' : 'Tự đọc: Tắt'}
          </button>
          {autoSpeak && (
            <button
              type="button"
              className={`btn btn-sm ${waitSpeech ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setWaitSpeech((v) => !v)}
              title="Đợi đọc xong mới qua thẻ mới"
            >
              {waitSpeech ? 'Đợi đọc xong' : 'Chuyển ngay'}
            </button>
          )}
        </div>

        <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
          {isWaitingSpeech ? 'Đang đọc...' : `${index + 1} / ${orderedCards.length}`}
        </div>
      </div>

      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${progress}%` }} />
      </div>

      {currentCard && (
        <div key={currentCard.id} className="flashcard-stage anim-question">
          <div
            className={`flashcard-3d ${isFlipped ? 'is-flipped' : ''}`}
            onClick={() => setIsFlipped((f) => !f)}
            role="button"
            tabIndex={0}
            aria-label="Lật thẻ"
          >
            <div className="flashcard-face">
              <div className="flashcard-top">
                <span className="flashcard-label">
                  {frontLang === 'en' ? 'English' : 'Tiếng Việt'}
                </span>
                <div style={{ display: 'flex', gap: 6 }} onClick={(e) => e.stopPropagation()}>
                  {frontLang === 'en' && (
                    <button
                      type="button"
                      className="btn btn-icon btn-outline"
                      onClick={() => speakEnglish(currentCard.term)}
                      title="Đọc lại (A)"
                      aria-label={`Đọc lại ${currentCard.term}`}
                    >
                      <Volume2 size={16} />
                    </button>
                  )}
                  <button
                    type="button"
                    className={`star-btn ${currentCard.starred ? 'starred' : ''}`}
                    onClick={() => onToggleStar(currentCard.id)}
                    title={currentCard.starred ? 'Bỏ gắn sao' : 'Gắn sao'}
                    aria-label={currentCard.starred ? 'Bỏ gắn sao' : 'Gắn sao'}
                  >
                    <Star size={18} fill={currentCard.starred ? 'currentColor' : 'none'} />
                  </button>
                </div>
              </div>

              <div className="flashcard-center">
                <p className="flashcard-term">
                  {frontLang === 'en' ? currentCard.term : currentCard.cleanMeaning}
                </p>
                <div className="flashcard-meta">
                  {currentCard.partOfSpeech && (
                    <span className="tag-badge">{currentCard.partOfSpeech}</span>
                  )}
                  {frontLang === 'en' && currentCard.phonetic && (
                    <span className="tag-badge tag-phonetic">{currentCard.phonetic}</span>
                  )}
                </div>
              </div>

              <div className="kbd-bar">
                <span><span className="kbd-chip">Space</span> lật</span>
                <span><span className="kbd-chip">A</span> đọc</span>
              </div>
            </div>

            <div className="flashcard-face flashcard-back">
              <div className="flashcard-top">
                <span className="flashcard-label">
                  {frontLang === 'en' ? 'Tiếng Việt' : 'English'}
                </span>
                <div style={{ display: 'flex', gap: 6 }} onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="btn btn-icon btn-outline"
                    onClick={() => speakEnglish(currentCard.term)}
                    title="Đọc tiếng Anh"
                    aria-label={`Đọc tiếng Anh: ${currentCard.term}`}
                  >
                    <Volume2 size={16} />
                  </button>
                  <button
                    type="button"
                    className={`star-btn ${currentCard.starred ? 'starred' : ''}`}
                    onClick={() => onToggleStar(currentCard.id)}
                    title={currentCard.starred ? 'Bỏ gắn sao' : 'Gắn sao'}
                    aria-label={currentCard.starred ? 'Bỏ gắn sao' : 'Gắn sao'}
                  >
                    <Star size={18} fill={currentCard.starred ? 'currentColor' : 'none'} />
                  </button>
                </div>
              </div>

              <div className="flashcard-center">
                <p className="flashcard-term">
                  {frontLang === 'en' ? currentCard.cleanMeaning : currentCard.term}
                </p>
                {currentCard.example && (
                  <p style={{ marginTop: 10, fontSize: '0.92rem', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
                    &ldquo;{currentCard.example}&rdquo;
                  </p>
                )}
                {familyCards.length > 0 && (
                  <div className="word-family-row">
                    <span>Cùng gốc:</span>
                    {familyCards.map((fc) => (
                      <span key={fc.id} className="family-chip">
                        {fc.term}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="kbd-bar">
                <span><span className="kbd-chip">←</span> <span className="kbd-chip">→</span> qua lại</span>
              </div>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              gap: 12,
              marginTop: 22,
              flexWrap: 'wrap',
            }}
          >
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={goPrev}
              disabled={index === 0}
              aria-label="Thẻ trước"
            >
              <ArrowLeft size={16} />
              Trước
            </button>

            <button
              type="button"
              className="btn btn-circle-lg btn-danger"
              onClick={() => handleMark(false)}
              title="Cần ôn lại"
              aria-label="Cần ôn lại"
            >
              <X size={24} />
            </button>

            <button
              type="button"
              className="btn btn-icon btn-outline"
              onClick={() => speakEnglish(currentCard.term)}
              title="Đọc tiếng Anh (A)"
              aria-label="Đọc tiếng Anh"
            >
              <Volume2 size={18} />
            </button>

            <button
              type="button"
              className="btn btn-circle-lg btn-success"
              onClick={() => handleMark(true)}
              title="Đã nhớ"
              aria-label="Đã nhớ"
            >
              <Check size={24} />
            </button>

            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={goNext}
              aria-label="Thẻ sau"
            >
              Sau
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
