import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  CheckCircle2,
  Headphones,
  HelpCircle,
  Layers,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AnswerEvaluation,
  Card,
  GradingMode,
  QuizQuestion,
  StudyDirection,
} from '../types/vocab';
import {
  type LearnSessionState,
  advanceLearnSession,
  buildLearnQuizQuestion,
  buildStudyChunks,
  createLearnSession,
} from '../utils/learnEngine';
import { evaluateAnswer } from '../utils/matcher';
import { playCorrectSound, playFuzzySound, playWrongSound } from '../utils/sound';
import {
  isSpeaking,
  speakEnglish,
  stopSpeech,
  waitForSpeechFinish,
} from '../utils/speech';
import { findWordFamily } from '../utils/wordFamily';
import { DiffDisplay } from './DiffDisplay';

interface LearnModeProps {
  cards: Card[];
  onRecordResult: (cardId: string, isCorrect: boolean) => void;
  onResetMastery: () => void;
}

const delay = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

export const LearnMode: React.FC<LearnModeProps> = ({
  cards,
  onRecordResult,
  onResetMastery,
}) => {
  const [showOptions, setShowOptions] = useState(false);
  const [chunkSize, setChunkSize] = useState<number>(7);
  const [includeFlashcard, setIncludeFlashcard] = useState<boolean>(true);
  const [includeDictation, setIncludeDictation] = useState<boolean>(true);
  const [direction, setDirection] = useState<StudyDirection>('mixed');
  const [gradingMode, setGradingMode] = useState<GradingMode>('fuzzy');
  const [acceptUnaccentedVi, setAcceptUnaccentedVi] = useState<boolean>(true);
  const [autoSpeak, setAutoSpeak] = useState<boolean>(true);
  const [soundFx, setSoundFx] = useState<boolean>(true);
  const [autoAdvance, setAutoAdvance] = useState<boolean>(true);
  const [waitSpeech, setWaitSpeech] = useState<boolean>(true);
  const [autoNextChunk, setAutoNextChunk] = useState<boolean>(true);

  const [chunkIndex, setChunkIndex] = useState(0);
  const [session, setSession] = useState<LearnSessionState | null>(null);
  const [roundDone, setRoundDone] = useState(false);
  const [roundCountdown, setRoundCountdown] = useState<number | null>(null);
  const [isWaitingSpeech, setIsWaitingSpeech] = useState(false);

  const [flashFlipped, setFlashFlipped] = useState(false);
  const [quizQuestion, setQuizQuestion] = useState<QuizQuestion | null>(null);
  const [quizSelected, setQuizSelected] = useState<string | null>(null);
  const [writeDirection, setWriteDirection] = useState<'en-to-vi' | 'vi-to-en'>('en-to-vi');
  const [writeInput, setWriteInput] = useState('');
  const [writeHint, setWriteHint] = useState(false);
  const [writeEval, setWriteEval] = useState<AnswerEvaluation | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const transitionTokenRef = useRef(0);

  const { chunks, masteredCount: deckMasteredCount } = useMemo(
    () => buildStudyChunks(cards, chunkSize, { onlyUnmastered: true }),
    [cards.length, chunkSize]
  );

  const cancelPendingTransition = () => {
    transitionTokenRef.current += 1;
    setIsWaitingSpeech(false);
  };

  useEffect(() => {
    return () => {
      cancelPendingTransition();
      stopSpeech();
    };
  }, []);

  const prepareCurrentStepUI = (nextSession: LearnSessionState) => {
    cancelPendingTransition();
    const headId = nextSession.queue[0];
    if (!headId) {
      setRoundDone(true);
      return;
    }
    const prog = nextSession.progressMap[headId];
    setFlashFlipped(false);
    setQuizSelected(null);
    setWriteInput('');
    setWriteHint(false);
    setWriteEval(null);

    if (prog.stage === 'quiz') {
      setQuizQuestion(buildLearnQuizQuestion(prog.card, cards, direction));
    } else {
      setQuizQuestion(null);
    }

    if (prog.stage === 'write' || prog.stage === 'dictation') {
      const resolvedDir: 'en-to-vi' | 'vi-to-en' =
        prog.stage === 'dictation'
          ? 'vi-to-en'
          : direction === 'mixed'
            ? Math.random() < 0.5
              ? 'en-to-vi'
              : 'vi-to-en'
            : direction;
      setWriteDirection(resolvedDir);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  };

  const startChunk = (targetIdx: number) => {
    const safeIdx = targetIdx < chunks.length ? targetIdx : 0;
    const chunkCards = chunks[safeIdx];
    if (!chunkCards || chunkCards.length === 0) return;

    const newSession = createLearnSession(chunkCards, {
      includeFlashcard,
      includeDictation,
    });
    setChunkIndex(safeIdx);
    setSession(newSession);
    setRoundDone(false);
    setRoundCountdown(null);
    prepareCurrentStepUI(newSession);
  };

  useEffect(() => {
    if (cards.length >= 2) {
      startChunk(0);
    }
  }, [cards.length, chunkSize, includeFlashcard, includeDictation]);

  const currentCardId = session?.queue[0];
  const currentProg = currentCardId && session ? session.progressMap[currentCardId] : null;

  // Auto-speak English immediately when a Flashcard or Dictation card is shown
  useEffect(() => {
    if (roundDone || !currentProg) return;
    if (currentProg.stage === 'flashcard' && autoSpeak) {
      void speakEnglish(currentProg.card.term);
    } else if (currentProg.stage === 'dictation') {
      void speakEnglish(currentProg.card.term);
    }
  }, [currentProg?.card.id, currentProg?.stage, session?.completedSteps, roundDone, autoSpeak]);

  // Auto-advance to the next chunk when finishing a chunk
  useEffect(() => {
    if (!roundDone || !autoNextChunk) {
      setRoundCountdown(null);
      return;
    }

    setRoundCountdown(2);
    const intervalId = window.setInterval(() => {
      setRoundCountdown((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          window.clearInterval(intervalId);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    const timerId = window.setTimeout(() => {
      const nextIdx = chunkIndex + 1 < chunks.length ? chunkIndex + 1 : 0;
      startChunk(nextIdx);
    }, 2000);

    return () => {
      window.clearInterval(intervalId);
      window.clearTimeout(timerId);
    };
  }, [roundDone, autoNextChunk, chunkIndex, chunks.length]);

  const commitStepOutcome = (cardId: string, isCorrect: boolean) => {
    if (!session) return;
    cancelPendingTransition();
    onRecordResult(cardId, isCorrect);
    const updated = advanceLearnSession(session, cardId, isCorrect);
    setSession(updated);
    prepareCurrentStepUI(updated);
  };

  const familyCards = useMemo(
    () => (currentProg ? findWordFamily(currentProg.card, cards, 3) : []),
    [currentProg?.card.id, cards]
  );

  const handleFlashcardPass = async (isCorrect: boolean) => {
    if (!currentProg) return;
    if (isWaitingSpeech) {
      stopSpeech();
      commitStepOutcome(currentProg.card.id, isCorrect);
      return;
    }

    if (autoSpeak && waitSpeech && isSpeaking()) {
      const token = ++transitionTokenRef.current;
      setIsWaitingSpeech(true);
      await waitForSpeechFinish();
      if (transitionTokenRef.current !== token) return;
      setIsWaitingSpeech(false);
    }

    commitStepOutcome(currentProg.card.id, isCorrect);
  };

  const handleQuizSelect = async (option: string) => {
    if (!quizQuestion || quizSelected !== null || !currentProg) return;
    setQuizSelected(option);
    const isCorrect = option === quizQuestion.correctOption;

    if (soundFx) {
      if (isCorrect) playCorrectSound();
      else playWrongSound();
    }

    const speechPromise = autoSpeak
      ? speakEnglish(currentProg.card.term)
      : Promise.resolve();

    if (isCorrect && autoAdvance) {
      const token = ++transitionTokenRef.current;
      setIsWaitingSpeech(waitSpeech && autoSpeak);
      await Promise.all([
        delay(450),
        waitSpeech ? speechPromise : Promise.resolve(),
      ]);
      if (transitionTokenRef.current !== token) return;
      setIsWaitingSpeech(false);
      commitStepOutcome(currentProg.card.id, true);
    }
  };

  const handleQuizContinue = () => {
    if (!currentProg || !quizQuestion || quizSelected === null) return;
    stopSpeech();
    const isCorrect = quizSelected === quizQuestion.correctOption;
    commitStepOutcome(currentProg.card.id, isCorrect);
  };

  const handleWriteRetry = () => {
    cancelPendingTransition();
    setWriteEval(null);
    setWriteInput('');
    setTimeout(() => inputRef.current?.focus(), 30);
  };

  const handleWriteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProg) return;
    if (writeEval !== null) {
      stopSpeech();
      commitStepOutcome(currentProg.card.id, writeEval.isCorrect);
      return;
    }

    const result = evaluateAnswer(
      writeInput,
      currentProg.card,
      writeDirection,
      gradingMode,
      { acceptUnaccentedVi }
    );
    setWriteEval(result);

    if (soundFx) {
      if (result.quality === 'exact') playCorrectSound();
      else if (result.quality === 'fuzzy') playFuzzySound();
      else playWrongSound();
    }

    const speechPromise = autoSpeak
      ? speakEnglish(currentProg.card.term)
      : Promise.resolve();

    if (result.quality === 'exact' && autoAdvance) {
      const token = ++transitionTokenRef.current;
      setIsWaitingSpeech(waitSpeech && autoSpeak);
      await Promise.all([
        delay(450),
        waitSpeech ? speechPromise : Promise.resolve(),
      ]);
      if (transitionTokenRef.current !== token) return;
      setIsWaitingSpeech(false);
      commitStepOutcome(currentProg.card.id, true);
    }
  };

  const handleWriteOverride = () => {
    if (!writeEval || writeEval.isCorrect) return;
    setWriteEval({
      ...writeEval,
      isCorrect: true,
      quality: 'fuzzy',
      feedback: `Đã ghi nhận đúng — "${writeEval.expectedDisplay}"`,
    });
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (roundDone && e.key === 'Enter') {
        e.preventDefault();
        if (chunkIndex + 1 < chunks.length) startChunk(chunkIndex + 1);
        else startChunk(0);
        return;
      }

      if (!currentProg || roundDone) return;

      if (currentProg.stage === 'flashcard') {
        if (e.code === 'Space') {
          e.preventDefault();
          setFlashFlipped((f) => !f);
        } else if (e.key.toLowerCase() === 'a') {
          void speakEnglish(currentProg.card.term);
        }
      } else if (currentProg.stage === 'quiz' && quizQuestion) {
        if (['1', '2', '3', '4'].includes(e.key) && quizSelected === null) {
          const opt = quizQuestion.options[Number(e.key) - 1];
          if (opt) void handleQuizSelect(opt);
        } else if (e.key === 'Enter' && quizSelected !== null) {
          e.preventDefault();
          handleQuizContinue();
        }
      } else if (
        (currentProg.stage === 'write' || currentProg.stage === 'dictation') &&
        writeEval !== null &&
        writeEval.quality !== 'exact'
      ) {
        if (e.key.toLowerCase() === 'r') {
          e.preventDefault();
          handleWriteRetry();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (cards.length < 2) {
    return (
      <div className="panel" style={{ textAlign: 'center', padding: 36 }}>
        Cần ít nhất 2 thẻ.
      </div>
    );
  }

  const allItems = session ? Object.values(session.progressMap) : [];
  const chunkMastered = allItems.filter((p) => p.mastered).length;
  const chunkProgressPct = allItems.length > 0 ? (chunkMastered / allItems.length) * 100 : 0;

  const stageLabelMap = {
    flashcard: 'Flashcard',
    quiz: 'Trắc nghiệm',
    write: 'Điền từ',
    dictation: 'Nghe & Gõ',
  };

  return (
    <div style={{ maxWidth: 740, margin: '0 auto' }}>
      <div className="toolbar">
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span className="stat-pill">
            Vòng {chunkIndex + 1}/{Math.max(1, chunks.length)}
          </span>
          {currentProg && !roundDone && (
            <span className="tag-badge">{stageLabelMap[currentProg.stage]}</span>
          )}
          <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-muted)' }}>
            {isWaitingSpeech ? 'Đang đọc...' : `Tổng thuộc: ${deckMasteredCount}/${cards.length}`}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <button
            type="button"
            className={`btn btn-icon ${autoSpeak ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setAutoSpeak((v) => !v)}
            title={autoSpeak ? 'Tự đọc tiếng Anh: Bật' : 'Tự đọc tiếng Anh: Tắt'}
            aria-label="Tự đọc tiếng Anh"
          >
            <Volume2 size={16} />
          </button>
          <button
            type="button"
            className={`btn btn-icon ${soundFx ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setSoundFx((v) => !v)}
            title={soundFx ? 'Âm báo đúng/sai: Bật' : 'Âm báo đúng/sai: Tắt'}
            aria-label="Âm báo đúng sai"
          >
            <Bell size={16} />
          </button>
          <button
            type="button"
            className={`btn btn-sm ${showOptions ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setShowOptions((v) => !v)}
          >
            <SlidersHorizontal size={14} />
            Tùy chọn
          </button>
        </div>
      </div>

      {showOptions && (
        <div className="options-drawer">
          <div className="config-grid" style={{ marginBottom: 14 }}>
            <div>
              <label className="field-label">Số từ mỗi vòng (Chunk)</label>
              <div className="segmented">
                {[5, 7, 10].map((size) => (
                  <button
                    key={size}
                    type="button"
                    className={`seg-btn ${chunkSize === size ? 'active' : ''}`}
                    onClick={() => setChunkSize(size)}
                  >
                    {size} từ
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="field-label">Hướng hỏi</label>
              <div className="segmented">
                <button
                  type="button"
                  className={`seg-btn ${direction === 'en-to-vi' ? 'active' : ''}`}
                  onClick={() => setDirection('en-to-vi')}
                >
                  Anh → Việt
                </button>
                <button
                  type="button"
                  className={`seg-btn ${direction === 'vi-to-en' ? 'active' : ''}`}
                  onClick={() => setDirection('vi-to-en')}
                >
                  Việt → Anh
                </button>
                <button
                  type="button"
                  className={`seg-btn ${direction === 'mixed' ? 'active' : ''}`}
                  onClick={() => setDirection('mixed')}
                >
                  Ngẫu nhiên
                </button>
              </div>
            </div>

            <div>
              <label className="field-label">Chấm điền từ</label>
              <div className="segmented">
                <button
                  type="button"
                  className={`seg-btn ${gradingMode === 'fuzzy' ? 'active' : ''}`}
                  onClick={() => setGradingMode('fuzzy')}
                >
                  Gần đúng
                </button>
                <button
                  type="button"
                  className={`seg-btn ${gradingMode === 'exact' ? 'active' : ''}`}
                  onClick={() => setGradingMode('exact')}
                >
                  Chính xác
                </button>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={includeFlashcard}
                  onChange={(e) => setIncludeFlashcard(e.target.checked)}
                />
                Xen Flashcard
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={includeDictation}
                  onChange={(e) => setIncludeDictation(e.target.checked)}
                />
                Xen Nghe &amp; Gõ
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={autoAdvance}
                  onChange={(e) => setAutoAdvance(e.target.checked)}
                />
                Tự qua câu khi đúng
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={waitSpeech}
                  onChange={(e) => setWaitSpeech(e.target.checked)}
                />
                Đợi đọc xong mới chuyển
              </label>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={autoNextChunk}
                  onChange={(e) => setAutoNextChunk(e.target.checked)}
                />
                Tự chuyển vòng mới
              </label>
              {gradingMode === 'fuzzy' && (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={acceptUnaccentedVi}
                    onChange={(e) => setAcceptUnaccentedVi(e.target.checked)}
                  />
                  Không dấu TV
                </label>
              )}
            </div>

            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => {
                onResetMastery();
                setShowOptions(false);
                setTimeout(() => startChunk(0), 20);
              }}
            >
              <RotateCcw size={13} />
              Học lại từ đầu
            </button>
          </div>
        </div>
      )}

      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${chunkProgressPct}%` }} />
      </div>

      {roundDone && session && (
        <div className="panel anim-pop">
          <div style={{ textAlign: 'center', marginBottom: 18 }}>
            <div style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--success)' }}>
              Xong vòng {chunkIndex + 1}!
            </div>
            <p style={{ margin: '6px 0 0', color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
              {autoNextChunk && roundCountdown !== null
                ? chunkIndex + 1 < chunks.length
                  ? `Tự chuyển sang vòng ${chunkIndex + 2} sau ${roundCountdown}s...`
                  : `Tự chuyển sang vòng ôn tiếp theo sau ${roundCountdown}s...`
                : `Đã thuộc ${allItems.length} từ trong vòng này`}
            </p>
          </div>

          <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 20 }}>
            {chunkIndex + 1 < chunks.length ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => startChunk(chunkIndex + 1)}
              >
                Sang vòng {chunkIndex + 2} ngay ({chunks[chunkIndex + 1].length} từ)
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => startChunk(0)}
              >
                <RotateCcw size={16} />
                Ôn vòng tiếp theo
              </button>
            )}

            {autoNextChunk && (
              <button
                type="button"
                className="btn btn-outline"
                onClick={() => setAutoNextChunk(false)}
              >
                Dừng xem lại
              </button>
            )}
          </div>

          <div className="vocab-grid">
            {allItems.map((item) => (
              <div key={item.card.id} className="vocab-row">
                <div className="vocab-term">{item.card.term}</div>
                <div className="vocab-def">{item.card.cleanMeaning}</div>
                <div style={{ fontSize: '0.84rem', fontWeight: 700, color: item.mistakes === 0 ? 'var(--success)' : 'var(--warning-text)' }}>
                  {item.mistakes === 0 ? '✓ Chuẩn' : `Nhầm ${item.mistakes}`}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!roundDone && session && currentProg && (
        <div
          key={`${currentProg.card.id}-${currentProg.stage}-${session.completedSteps}`}
          className="anim-question"
        >
          {currentProg.stage === 'flashcard' && (
            <div className="flashcard-stage">
              <div
                className={`flashcard-3d ${flashFlipped ? 'is-flipped' : ''}`}
                style={{ minHeight: 300 }}
                onClick={() => setFlashFlipped((f) => !f)}
                role="button"
                tabIndex={0}
              >
                <div className="flashcard-face">
                  <div className="flashcard-top">
                    <span className="flashcard-label">
                      <Layers size={14} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                      Flashcard
                    </span>
                    <button
                      type="button"
                      className="btn btn-icon btn-outline"
                      onClick={(e) => {
                        e.stopPropagation();
                        void speakEnglish(currentProg.card.term);
                      }}
                    >
                      <Volume2 size={16} />
                    </button>
                  </div>
                  <div className="flashcard-center">
                    <p className="flashcard-term">{currentProg.card.term}</p>
                    <div className="flashcard-meta">
                      {currentProg.card.partOfSpeech && (
                        <span className="tag-badge">{currentProg.card.partOfSpeech}</span>
                      )}
                      {currentProg.card.phonetic && (
                        <span className="tag-badge tag-phonetic">{currentProg.card.phonetic}</span>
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
                    <span className="flashcard-label">Nghĩa</span>
                    <button
                      type="button"
                      className="btn btn-icon btn-outline"
                      onClick={(e) => {
                        e.stopPropagation();
                        void speakEnglish(currentProg.card.term);
                      }}
                    >
                      <Volume2 size={16} />
                    </button>
                  </div>
                  <div className="flashcard-center">
                    <p className="flashcard-term">{currentProg.card.cleanMeaning}</p>
                    {currentProg.card.example && (
                      <p style={{ marginTop: 8, fontSize: '0.9rem', color: 'var(--text-secondary)', fontStyle: 'italic' }}>
                        &ldquo;{currentProg.card.example}&rdquo;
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
                  <div className="kbd-bar" />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'center', gap: 18, marginTop: 20 }}>
                <button
                  type="button"
                  className="btn btn-circle-lg btn-danger"
                  onClick={() => void handleFlashcardPass(false)}
                  title="Chưa nhớ"
                  aria-label="Chưa nhớ"
                >
                  <X size={24} />
                </button>
                <button
                  type="button"
                  className="btn btn-icon btn-outline"
                  style={{ alignSelf: 'center' }}
                  onClick={() => void speakEnglish(currentProg.card.term)}
                  title="Đọc lại"
                >
                  <Volume2 size={18} />
                </button>
                <button
                  type="button"
                  className="btn btn-circle-lg btn-success"
                  onClick={() => void handleFlashcardPass(true)}
                  title="Đã nhớ"
                  aria-label="Đã nhớ"
                >
                  <Check size={24} />
                </button>
              </div>
            </div>
          )}

          {currentProg.stage === 'quiz' && quizQuestion && (
            <div className="panel learn-question-panel">
              <div className="question-header">
                <div>
                  <h2 className="question-prompt">{quizQuestion.prompt}</h2>
                  <div className="question-sub">
                    <span>
                      {quizQuestion.direction === 'en-to-vi'
                        ? 'Chọn nghĩa đúng'
                        : 'Chọn từ tiếng Anh'}
                    </span>
                    {quizQuestion.promptSubtitle && (
                      <span>• {quizQuestion.promptSubtitle}</span>
                    )}
                  </div>
                </div>
                {quizQuestion.direction === 'en-to-vi' && (
                  <button
                    type="button"
                    className="btn btn-icon btn-outline"
                    onClick={() => void speakEnglish(currentProg.card.term)}
                    aria-label="Phát âm"
                  >
                    <Volume2 size={16} />
                  </button>
                )}
              </div>

              <div className="quiz-options-grid">
                {quizQuestion.options.map((opt, idx) => {
                  let stateClass = '';
                  if (quizSelected !== null) {
                    if (opt === quizQuestion.correctOption) stateClass = 'correct';
                    else if (opt === quizSelected) stateClass = 'wrong';
                  }
                  return (
                    <button
                      key={opt}
                      type="button"
                      className={`quiz-option ${stateClass}`}
                      disabled={quizSelected !== null}
                      onClick={() => void handleQuizSelect(opt)}
                    >
                      <span className="option-key">{idx + 1}</span>
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>

              {quizSelected !== null && (
                <div
                  className="anim-pop"
                  style={{
                    marginTop: 18,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 10,
                  }}
                >
                  <div>
                    <div
                      style={{
                        fontWeight: 700,
                        color:
                          quizSelected === quizQuestion.correctOption
                            ? 'var(--success)'
                            : 'var(--danger)',
                      }}
                    >
                      {quizSelected === quizQuestion.correctOption
                        ? isWaitingSpeech
                          ? 'Chính xác! Đang đọc...'
                          : 'Chính xác!'
                        : `Đúng: "${quizQuestion.correctOption}"`}
                    </div>
                    {familyCards.length > 0 && (
                      <div className="word-family-row" style={{ justifyContent: 'flex-start', marginTop: 4 }}>
                        <span>Cùng gốc:</span>
                        {familyCards.map((fc) => (
                          <span key={fc.id} className="family-chip">
                            {fc.term}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <button type="button" className="btn btn-primary" onClick={handleQuizContinue}>
                    Tiếp tục (Enter)
                  </button>
                </div>
              )}
            </div>
          )}

          {(currentProg.stage === 'write' || currentProg.stage === 'dictation') && (
            <form className="panel learn-question-panel" onSubmit={(e) => void handleWriteSubmit(e)}>
              {currentProg.stage === 'dictation' ? (
                <div className="question-header" style={{ marginBottom: 16 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => void speakEnglish(currentProg.card.term)}
                    >
                      <Headphones size={17} />
                      Nghe phát âm
                    </button>
                    <h2 className="question-prompt" style={{ fontSize: '1.35rem' }}>
                      {currentProg.card.cleanMeaning}
                    </h2>
                  </div>
                  <span className="tag-badge">
                    {gradingMode === 'fuzzy' ? 'Gần đúng' : 'Chính xác'}
                  </span>
                </div>
              ) : (
                <div className="question-header" style={{ marginBottom: 16 }}>
                  <div>
                    <h2 className="question-prompt">
                      {writeDirection === 'en-to-vi'
                        ? currentProg.card.term
                        : currentProg.card.cleanMeaning}
                    </h2>
                    <div className="question-sub">
                      <span>
                        {writeDirection === 'en-to-vi'
                          ? 'Nhập nghĩa tiếng Việt'
                          : 'Nhập từ tiếng Anh'}
                      </span>
                      {currentProg.card.partOfSpeech && (
                        <span className="tag-badge">{currentProg.card.partOfSpeech}</span>
                      )}
                      {writeDirection === 'en-to-vi' && currentProg.card.phonetic && (
                        <span className="tag-badge tag-phonetic">
                          {currentProg.card.phonetic}
                        </span>
                      )}
                      <span className="tag-badge">
                        {gradingMode === 'fuzzy' ? 'Gần đúng' : 'Chính xác'}
                      </span>
                    </div>
                  </div>
                  {writeDirection === 'en-to-vi' && (
                    <button
                      type="button"
                      className="btn btn-icon btn-outline"
                      onClick={() => void speakEnglish(currentProg.card.term)}
                      title="Nghe lại"
                      aria-label="Phát âm"
                    >
                      <Volume2 size={16} />
                    </button>
                  )}
                </div>
              )}

              {writeHint && (
                <div
                  className="anim-pop"
                  style={{
                    marginBottom: 12,
                    padding: '8px 12px',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-subtle)',
                    fontSize: '0.88rem',
                  }}
                >
                  <strong>
                    {writeDirection === 'vi-to-en'
                      ? currentProg.card.term
                          .split(/\s+/)
                          .map((w) =>
                            w.length <= 2
                              ? w[0] + '_'.repeat(Math.max(0, w.length - 1))
                              : `${w[0]}${'_'.repeat(w.length - 2)}${w[w.length - 1]}`
                          )
                          .join('   ')
                      : `${currentProg.card.cleanMeaning.split(/\s+/)[0]}... (${currentProg.card.cleanMeaning.split(/\s+/).length} từ)`}
                  </strong>
                </div>
              )}

              <input
                ref={inputRef}
                type="text"
                className="input-control"
                style={{ fontSize: '1.08rem', padding: '13px 16px' }}
                placeholder="Nhập đáp án..."
                value={writeInput}
                onChange={(e) => setWriteInput(e.target.value)}
                disabled={writeEval !== null}
                autoComplete="off"
              />

              {writeEval === null ? (
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 14, gap: 10 }}>
                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={() => setWriteHint((h) => !h)}
                  >
                    <HelpCircle size={16} />
                    Gợi ý
                  </button>
                  <button type="submit" className="btn btn-primary">
                    Kiểm tra
                  </button>
                </div>
              ) : (
                <div className={`feedback-box ${writeEval.quality}`}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                    {writeEval.isCorrect ? (
                      writeEval.quality === 'fuzzy' ? (
                        <Sparkles size={17} color="var(--warning-text)" />
                      ) : (
                        <CheckCircle2 size={17} color="var(--success)" />
                      )
                    ) : (
                      <XCircle size={17} color="var(--danger)" />
                    )}
                    <span>{writeEval.feedback}</span>
                  </div>

                  {writeEval.quality !== 'exact' && writeInput.trim() && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>So sánh:</span>
                      <DiffDisplay typed={writeInput} expected={writeEval.expectedDisplay} />
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      {writeEval.quality !== 'exact' && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          onClick={handleWriteRetry}
                        >
                          <RotateCcw size={14} />
                          Thử lại (R)
                        </button>
                      )}
                      {!writeEval.isCorrect && (
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          onClick={handleWriteOverride}
                        >
                          Tôi đúng mà
                        </button>
                      )}
                    </div>

                    <button type="submit" className="btn btn-primary">
                      {isWaitingSpeech
                        ? 'Đang đọc... (Enter bỏ qua)'
                        : writeEval.quality === 'fuzzy'
                          ? 'Chấp nhận & Tiếp tục (Enter)'
                          : 'Tiếp tục (Enter)'}
                    </button>
                  </div>
                </div>
              )}
            </form>
          )}
        </div>
      )}
    </div>
  );
};
