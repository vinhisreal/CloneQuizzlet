import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  HelpCircle,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import type {
  AnswerEvaluation,
  Card,
  GradingMode,
  StudyDirection,
} from '../types/vocab';
import { evaluateAnswer } from '../utils/matcher';
import { shuffleArray } from '../utils/quizGenerator';
import { playCorrectSound, playFuzzySound, playWrongSound } from '../utils/sound';
import { speakEnglish, stopSpeech } from '../utils/speech';
import { DiffDisplay } from './DiffDisplay';

interface WriteModeProps {
  cards: Card[];
  onRecordResult: (cardId: string, isCorrect: boolean) => void;
}

interface WritePrompt {
  card: Card;
  direction: 'en-to-vi' | 'vi-to-en';
}

interface WriteRecord {
  prompt: WritePrompt;
  userAnswer: string;
  evaluation: AnswerEvaluation;
}

const delay = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

function buildHintText(prompt: WritePrompt): string {
  if (prompt.direction === 'vi-to-en') {
    return prompt.card.term
      .split(/\s+/)
      .map((w) =>
        w.length <= 2
          ? w[0] + '_'.repeat(Math.max(0, w.length - 1))
          : `${w[0]}${'_'.repeat(w.length - 2)}${w[w.length - 1]}`
      )
      .join('   ');
  }
  const meaning = prompt.card.cleanMeaning || prompt.card.definition;
  const tokens = meaning.split(/\s+/);
  if (tokens.length <= 1) {
    return `${meaning[0] ?? ''}... (${meaning.length} ký tự)`;
  }
  return `${tokens[0]}... (${tokens.length} từ)`;
}

export const WriteMode: React.FC<WriteModeProps> = ({ cards, onRecordResult }) => {
  const [showOptions, setShowOptions] = useState(false);
  const [direction, setDirection] = useState<StudyDirection>('en-to-vi');
  const [gradingMode, setGradingMode] = useState<GradingMode>('fuzzy');
  const [acceptUnaccentedVi, setAcceptUnaccentedVi] = useState(true);
  const [sourceFilter, setSourceFilter] = useState<'all' | 'starred' | 'weak'>('all');
  const [questionCount, setQuestionCount] = useState<number>(15);
  const [soundFx, setSoundFx] = useState(true);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [waitSpeech, setWaitSpeech] = useState(true);
  const [isWaitingSpeech, setIsWaitingSpeech] = useState(false);

  const [prompts, setPrompts] = useState<WritePrompt[]>([]);
  const [index, setIndex] = useState(0);
  const [answerInput, setAnswerInput] = useState('');
  const [showHint, setShowHint] = useState(false);
  const [currentEval, setCurrentEval] = useState<AnswerEvaluation | null>(null);
  const [records, setRecords] = useState<WriteRecord[]>([]);
  const [isDone, setIsDone] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const transitionTokenRef = useRef(0);

  const cancelPending = () => {
    transitionTokenRef.current += 1;
    setIsWaitingSpeech(false);
  };

  useEffect(() => {
    return () => {
      cancelPending();
      stopSpeech();
    };
  }, []);

  const sourcePool = useMemo(() => {
    if (sourceFilter === 'starred') return cards.filter((c) => c.starred);
    if (sourceFilter === 'weak') return cards.filter((c) => c.wrongCount > c.correctCount);
    return cards;
  }, [cards, sourceFilter]);

  const startSession = (customCards?: Card[]) => {
    cancelPending();
    stopSpeech();
    const pool = customCards ?? sourcePool;
    if (pool.length === 0) return;

    const count =
      questionCount === 0 || customCards
        ? pool.length
        : Math.min(questionCount, pool.length);

    const chosen = shuffleArray(pool).slice(0, count);
    const built: WritePrompt[] = chosen.map((card) => ({
      card,
      direction:
        direction === 'mixed'
          ? Math.random() < 0.5
            ? 'en-to-vi'
            : 'vi-to-en'
          : direction,
    }));

    setPrompts(built);
    setIndex(0);
    setAnswerInput('');
    setShowHint(false);
    setCurrentEval(null);
    setRecords([]);
    setIsDone(false);
    setTimeout(() => inputRef.current?.focus(), 40);
  };

  useEffect(() => {
    if (cards.length > 0) {
      startSession();
    }
  }, [cards.length, direction, sourceFilter, questionCount]);

  const currentPrompt = prompts[index];

  const goNext = () => {
    cancelPending();
    stopSpeech();
    if (index + 1 >= prompts.length) {
      setIsDone(true);
    } else {
      setIndex((i) => i + 1);
      setAnswerInput('');
      setShowHint(false);
      setCurrentEval(null);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  };

  const handleRetry = () => {
    cancelPending();
    setCurrentEval(null);
    setAnswerInput('');
    setRecords((prev) => prev.slice(0, -1));
    setTimeout(() => inputRef.current?.focus(), 30);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPrompt) return;

    if (currentEval !== null) {
      goNext();
      return;
    }

    const evalResult = evaluateAnswer(
      answerInput,
      currentPrompt.card,
      currentPrompt.direction,
      gradingMode,
      { acceptUnaccentedVi }
    );

    onRecordResult(currentPrompt.card.id, evalResult.isCorrect);
    setCurrentEval(evalResult);
    setRecords((prev) => [
      ...prev,
      {
        prompt: currentPrompt,
        userAnswer: answerInput.trim(),
        evaluation: evalResult,
      },
    ]);

    if (soundFx) {
      if (evalResult.quality === 'exact') playCorrectSound();
      else if (evalResult.quality === 'fuzzy') playFuzzySound();
      else playWrongSound();
    }

    const speechPromise = autoSpeak
      ? speakEnglish(currentPrompt.card.term)
      : Promise.resolve();

    if (evalResult.quality === 'exact' && autoAdvance) {
      const token = ++transitionTokenRef.current;
      setIsWaitingSpeech(waitSpeech && autoSpeak);
      await Promise.all([
        delay(450),
        waitSpeech ? speechPromise : Promise.resolve(),
      ]);
      if (transitionTokenRef.current !== token) return;
      setIsWaitingSpeech(false);
      if (index + 1 >= prompts.length) {
        setIsDone(true);
      } else {
        setIndex((i) => i + 1);
        setAnswerInput('');
        setShowHint(false);
        setCurrentEval(null);
        setTimeout(() => inputRef.current?.focus(), 40);
      }
    }
  };

  const handleOverrideCorrect = () => {
    if (!currentPrompt || !currentEval || currentEval.isCorrect) return;
    onRecordResult(currentPrompt.card.id, true);
    const overriddenEval: AnswerEvaluation = {
      ...currentEval,
      isCorrect: true,
      quality: 'fuzzy',
      feedback: `Đã chấp nhận — "${currentEval.expectedDisplay}"`,
    };
    setCurrentEval(overriddenEval);
    setRecords((prev) =>
      prev.map((r, i) =>
        i === prev.length - 1 ? { ...r, evaluation: overriddenEval } : r
      )
    );
  };

  useEffect(() => {
    if (isDone || !currentEval || currentEval.quality === 'exact') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        handleRetry();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (cards.length === 0) {
    return (
      <div className="panel" style={{ textAlign: 'center', padding: 36 }}>
        Chưa có thẻ nào.
      </div>
    );
  }

  const optionsDrawer = showOptions && (
    <div className="options-drawer">
      <div className="config-grid" style={{ marginBottom: 14 }}>
        <div>
          <label className="field-label">Hướng trả lời</label>
          <div className="segmented">
            <button
              type="button"
              className={`seg-btn ${direction === 'en-to-vi' ? 'active' : ''}`}
              onClick={() => setDirection('en-to-vi')}
            >
              Điền nghĩa Việt
            </button>
            <button
              type="button"
              className={`seg-btn ${direction === 'vi-to-en' ? 'active' : ''}`}
              onClick={() => setDirection('vi-to-en')}
            >
              Điền từ Anh
            </button>
            <button
              type="button"
              className={`seg-btn ${direction === 'mixed' ? 'active' : ''}`}
              onClick={() => setDirection('mixed')}
            >
              Hỗn hợp
            </button>
          </div>
        </div>

        <div>
          <label className="field-label">Cách chấm</label>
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

        <div>
          <label className="field-label">Số câu</label>
          <div className="segmented">
            {[10, 15, 20, 0].map((num) => (
              <button
                key={num}
                type="button"
                className={`seg-btn ${questionCount === num ? 'active' : ''}`}
                onClick={() => setQuestionCount(num)}
              >
                {num === 0 ? `Tất cả` : num}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="field-label">Nguồn thẻ</label>
          <div className="segmented">
            <button
              type="button"
              className={`seg-btn ${sourceFilter === 'all' ? 'active' : ''}`}
              onClick={() => setSourceFilter('all')}
            >
              Tất cả
            </button>
            <button
              type="button"
              className={`seg-btn ${sourceFilter === 'starred' ? 'active' : ''}`}
              onClick={() => setSourceFilter('starred')}
            >
              ★ ({cards.filter((c) => c.starred).length})
            </button>
            <button
              type="button"
              className={`seg-btn ${sourceFilter === 'weak' ? 'active' : ''}`}
              onClick={() => setSourceFilter('weak')}
            >
              Hay sai ({cards.filter((c) => c.wrongCount > c.correctCount).length})
            </button>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={autoAdvance}
            onChange={(e) => setAutoAdvance(e.target.checked)}
          />
          Tự qua câu khi đúng chuẩn
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={waitSpeech}
            onChange={(e) => setWaitSpeech(e.target.checked)}
          />
          Đợi đọc xong mới chuyển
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
    </div>
  );

  if (isDone) {
    const correctCount = records.filter((r) => r.evaluation.isCorrect).length;
    const missed = records.filter((r) => !r.evaluation.isCorrect);
    const pct = records.length > 0 ? Math.round((correctCount / records.length) * 100) : 0;

    return (
      <div className="panel anim-pop" style={{ maxWidth: 740, margin: '0 auto' }}>
        <div style={{ textAlign: 'center', marginBottom: 22 }}>
          <div style={{ fontSize: '2.5rem', fontWeight: 800, color: pct >= 70 ? 'var(--success)' : 'var(--danger)' }}>
            {pct}%
          </div>
          <h2 style={{ margin: '4px 0 0' }}>
            {correctCount} / {records.length} đúng
          </h2>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 22 }}>
          {missed.length > 0 && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => startSession(missed.map((m) => m.prompt.card))}
            >
              <RotateCcw size={16} />
              Làm lại {missed.length} câu sai
            </button>
          )}
          <button type="button" className="btn btn-outline" onClick={() => startSession()}>
            Vòng mới
          </button>
        </div>

        <div className="vocab-grid">
          {records.map((rec, idx) => (
            <div
              key={`${rec.prompt.card.id}-${idx}`}
              className="vocab-row"
              style={{
                borderColor: rec.evaluation.isCorrect
                  ? 'rgba(35, 178, 109, 0.35)'
                  : 'rgba(255, 114, 91, 0.45)',
              }}
            >
              <div className="vocab-term">
                {idx + 1}.{' '}
                {rec.prompt.direction === 'en-to-vi'
                  ? rec.prompt.card.term
                  : rec.prompt.card.cleanMeaning}
              </div>

              <div>
                <div
                  style={{
                    fontWeight: 700,
                    color: rec.evaluation.isCorrect ? 'var(--success)' : 'var(--danger)',
                  }}
                >
                  {rec.userAnswer || '(trống)'}
                </div>
                {!rec.evaluation.isCorrect && (
                  <div style={{ fontSize: '0.86rem', color: 'var(--success)', marginTop: 2 }}>
                    Đúng: <strong>{rec.evaluation.expectedDisplay}</strong>
                  </div>
                )}
              </div>

              <div className="vocab-actions">
                <button
                  type="button"
                  className="btn btn-icon btn-outline"
                  onClick={() => void speakEnglish(rec.prompt.card.term)}
                >
                  <Volume2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (sourcePool.length === 0) {
    return (
      <div style={{ maxWidth: 720, margin: '0 auto' }}>
        <div className="toolbar">
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => setShowOptions((v) => !v)}
          >
            <SlidersHorizontal size={14} />
            Tùy chọn
          </button>
        </div>
        {optionsDrawer}
        <div className="panel" style={{ textAlign: 'center', padding: 36 }}>
          Không có thẻ nào thuộc bộ lọc hiện tại.
        </div>
      </div>
    );
  }

  if (!currentPrompt) return null;

  const progress = ((index + 1) / prompts.length) * 100;
  const isEnToVi = currentPrompt.direction === 'en-to-vi';

  return (
    <div style={{ maxWidth: 720, margin: '0 auto' }}>
      <div className="toolbar">
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <span className="tag-badge">
            {gradingMode === 'fuzzy' ? 'Gần đúng' : 'Chính xác'}
          </span>
          <span style={{ fontWeight: 700, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
            {isWaitingSpeech ? 'Đang đọc...' : `${index + 1} / ${prompts.length}`}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <button
            type="button"
            className={`btn btn-icon ${autoSpeak ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setAutoSpeak((v) => !v)}
            title="Tự đọc tiếng Anh"
          >
            <Volume2 size={16} />
          </button>
          <button
            type="button"
            className={`btn btn-icon ${soundFx ? 'btn-primary' : 'btn-outline'}`}
            onClick={() => setSoundFx((v) => !v)}
            title="Âm báo đúng/sai"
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

      {optionsDrawer}

      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${progress}%` }} />
      </div>

      <form key={`${currentPrompt.card.id}-${index}`} className="panel anim-question" onSubmit={(e) => void handleSubmit(e)}>
        <div className="question-header" style={{ marginBottom: 18 }}>
          <div>
            <h2 className="question-prompt">
              {isEnToVi ? currentPrompt.card.term : currentPrompt.card.cleanMeaning}
            </h2>
            <div className="question-sub">
              <span>{isEnToVi ? 'Nhập nghĩa tiếng Việt' : 'Nhập từ tiếng Anh'}</span>
              {currentPrompt.card.partOfSpeech && (
                <span className="tag-badge">{currentPrompt.card.partOfSpeech}</span>
              )}
              {isEnToVi && currentPrompt.card.phonetic && (
                <span className="tag-badge tag-phonetic">{currentPrompt.card.phonetic}</span>
              )}
              <span className="tag-badge">
                {gradingMode === 'fuzzy' ? 'Gần đúng' : 'Chính xác'}
              </span>
            </div>
          </div>

          {isEnToVi && (
            <button
              type="button"
              className="btn btn-icon btn-outline"
              onClick={() => void speakEnglish(currentPrompt.card.term)}
              aria-label="Phát âm"
            >
              <Volume2 size={16} />
            </button>
          )}
        </div>

        {showHint && (
          <div
            className="anim-pop"
            style={{
              marginBottom: 12,
              padding: '8px 12px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--bg-subtle)',
              fontSize: '0.88rem',
              fontFamily: currentPrompt.direction === 'vi-to-en' ? 'monospace' : 'inherit',
            }}
          >
            <strong>{buildHintText(currentPrompt)}</strong>
          </div>
        )}

        <input
          ref={inputRef}
          type="text"
          className="input-control"
          style={{ fontSize: '1.08rem', padding: '13px 16px' }}
          placeholder="Nhập đáp án..."
          value={answerInput}
          onChange={(e) => setAnswerInput(e.target.value)}
          disabled={currentEval !== null}
          autoComplete="off"
        />

        {currentEval === null ? (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginTop: 14,
              gap: 10,
            }}
          >
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => setShowHint((h) => !h)}
            >
              <HelpCircle size={16} />
              Gợi ý
            </button>
            <button type="submit" className="btn btn-primary">
              Kiểm tra
            </button>
          </div>
        ) : (
          <div className={`feedback-box ${currentEval.quality}`}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
              {currentEval.isCorrect ? (
                currentEval.quality === 'fuzzy' ? (
                  <Sparkles size={17} color="var(--warning-text)" />
                ) : (
                  <CheckCircle2 size={17} color="var(--success)" />
                )
              ) : (
                <XCircle size={17} color="var(--danger)" />
              )}
              <span>{currentEval.feedback}</span>
            </div>

            {currentEval.quality !== 'exact' && answerInput.trim() && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>So sánh:</span>
                <DiffDisplay typed={answerInput} expected={currentEval.expectedDisplay} />
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {currentEval.quality !== 'exact' && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={handleRetry}
                  >
                    <RotateCcw size={14} />
                    Thử lại (R)
                  </button>
                )}
                {!currentEval.isCorrect && (
                  <button
                    type="button"
                    className="btn btn-sm btn-outline"
                    onClick={handleOverrideCorrect}
                  >
                    Tôi đúng mà
                  </button>
                )}
              </div>

              <button type="submit" className="btn btn-primary">
                {isWaitingSpeech
                  ? 'Đang đọc... (Enter bỏ qua)'
                  : index + 1 >= prompts.length
                    ? 'Kết quả'
                    : currentEval.quality === 'fuzzy'
                      ? 'Chấp nhận & Tiếp tục (Enter)'
                      : 'Tiếp tục (Enter)'}
              </button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
};
