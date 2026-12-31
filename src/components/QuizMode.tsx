import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  RotateCcw,
  SlidersHorizontal,
  Star,
  Volume2,
  XCircle,
} from 'lucide-react';
import type { Card, QuizQuestion, StudyDirection } from '../types/vocab';
import { generateQuizQuestions } from '../utils/quizGenerator';
import { playCorrectSound, playWrongSound } from '../utils/sound';
import { speakEnglish, stopSpeech } from '../utils/speech';

interface QuizModeProps {
  cards: Card[];
  onRecordResult: (cardId: string, isCorrect: boolean) => void;
  onToggleStar: (cardId: string) => void;
}

interface QuizAnswerRecord {
  question: QuizQuestion;
  selectedOption: string;
  isCorrect: boolean;
}

const delay = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

export const QuizMode: React.FC<QuizModeProps> = ({
  cards,
  onRecordResult,
  onToggleStar,
}) => {
  const [showOptions, setShowOptions] = useState(false);
  const [questionCount, setQuestionCount] = useState<number>(15);
  const [direction, setDirection] = useState<StudyDirection>('en-to-vi');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'starred' | 'weak'>('all');
  const [instantFeedback, setInstantFeedback] = useState(true);
  const [soundFx, setSoundFx] = useState(true);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [waitSpeech, setWaitSpeech] = useState(true);
  const [isWaitingSpeech, setIsWaitingSpeech] = useState(false);

  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [records, setRecords] = useState<QuizAnswerRecord[]>([]);
  const [isDone, setIsDone] = useState(false);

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

  const startQuiz = (customCards?: Card[]) => {
    cancelPending();
    stopSpeech();
    const pool = customCards ?? sourcePool;
    if (pool.length === 0) return;

    const count =
      questionCount === 0 || customCards
        ? pool.length
        : Math.min(questionCount, pool.length);

    const finalQuestions = generateQuizQuestions(pool, {
      count,
      direction,
      distractorPool: cards,
    });

    setQuestions(finalQuestions);
    setCurrentIndex(0);
    setSelectedOption(null);
    setRecords([]);
    setIsDone(false);
  };

  useEffect(() => {
    if (cards.length >= 2) {
      startQuiz();
    }
  }, [cards.length, questionCount, direction, sourceFilter, instantFeedback]);

  const currentQuestion = questions[currentIndex];

  const goNextQuestion = () => {
    cancelPending();
    stopSpeech();
    if (currentIndex + 1 >= questions.length) {
      setIsDone(true);
    } else {
      setCurrentIndex((i) => i + 1);
      setSelectedOption(null);
    }
  };

  const handleSelectOption = async (option: string) => {
    if (!currentQuestion) return;
    if (instantFeedback && selectedOption !== null) return;

    const isCorrect = option === currentQuestion.correctOption;
    onRecordResult(currentQuestion.card.id, isCorrect);

    if (soundFx) {
      if (isCorrect) playCorrectSound();
      else playWrongSound();
    }

    const speechPromise = autoSpeak
      ? speakEnglish(currentQuestion.card.term)
      : Promise.resolve();

    const nextRecord: QuizAnswerRecord = {
      question: currentQuestion,
      selectedOption: option,
      isCorrect,
    };

    if (!instantFeedback) {
      const updated = [...records, nextRecord];
      setRecords(updated);
      if (waitSpeech && autoSpeak) {
        const token = ++transitionTokenRef.current;
        setIsWaitingSpeech(true);
        await speechPromise;
        if (transitionTokenRef.current !== token) return;
        setIsWaitingSpeech(false);
      }
      if (currentIndex + 1 >= questions.length) {
        setIsDone(true);
      } else {
        setCurrentIndex((i) => i + 1);
      }
      return;
    }

    setSelectedOption(option);
    setRecords((prev) => [...prev, nextRecord]);

    if (isCorrect && autoAdvance) {
      const token = ++transitionTokenRef.current;
      setIsWaitingSpeech(waitSpeech && autoSpeak);
      await Promise.all([
        delay(450),
        waitSpeech ? speechPromise : Promise.resolve(),
      ]);
      if (transitionTokenRef.current !== token) return;
      setIsWaitingSpeech(false);
      if (currentIndex + 1 >= questions.length) {
        setIsDone(true);
      } else {
        setCurrentIndex((i) => i + 1);
        setSelectedOption(null);
      }
    }
  };

  useEffect(() => {
    if (isDone || !currentQuestion) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (['1', '2', '3', '4'].includes(e.key)) {
        const idx = Number(e.key) - 1;
        const opt = currentQuestion.options[idx];
        if (opt) void handleSelectOption(opt);
      } else if (e.key === 'Enter' && instantFeedback && selectedOption !== null) {
        e.preventDefault();
        goNextQuestion();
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

  const optionsDrawer = showOptions && (
    <div className="options-drawer">
      <div className="config-grid" style={{ marginBottom: 12 }}>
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
              Hỗn hợp
            </button>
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

        <div>
          <label className="field-label">Chấm điểm</label>
          <div className="segmented">
            <button
              type="button"
              className={`seg-btn ${instantFeedback ? 'active' : ''}`}
              onClick={() => setInstantFeedback(true)}
            >
              Hiện ngay
            </button>
            <button
              type="button"
              className={`seg-btn ${!instantFeedback ? 'active' : ''}`}
              onClick={() => setInstantFeedback(false)}
            >
              Cuối bài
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
          Tự chuyển câu khi chọn đúng
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={waitSpeech}
            onChange={(e) => setWaitSpeech(e.target.checked)}
          />
          Đợi đọc xong mới chuyển
        </label>
      </div>
    </div>
  );

  if (isDone) {
    const correctCount = records.filter((r) => r.isCorrect).length;
    const missed = records.filter((r) => !r.isCorrect);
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
              onClick={() => startQuiz(missed.map((m) => m.question.card))}
            >
              <RotateCcw size={16} />
              Làm lại {missed.length} câu sai
            </button>
          )}
          <button type="button" className="btn btn-outline" onClick={() => startQuiz()}>
            Đề mới
          </button>
        </div>

        <div className="vocab-grid">
          {records.map((rec, idx) => (
            <div
              key={rec.question.id}
              className="vocab-row"
              style={{
                borderColor: rec.isCorrect ? 'rgba(35, 178, 109, 0.35)' : 'rgba(255, 114, 91, 0.45)',
              }}
            >
              <div className="vocab-term">
                {idx + 1}. {rec.question.prompt}
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: rec.isCorrect ? 'var(--success)' : 'var(--danger)' }}>
                  {rec.isCorrect ? <CheckCircle2 size={15} /> : <XCircle size={15} />}
                  {rec.selectedOption}
                </div>
                {!rec.isCorrect && (
                  <div style={{ marginTop: 3, fontSize: '0.88rem', color: 'var(--success)' }}>
                    Đúng: <strong>{rec.question.correctOption}</strong>
                  </div>
                )}
              </div>

              <div className="vocab-actions">
                <button
                  type="button"
                  className="btn btn-icon btn-outline"
                  onClick={() => void speakEnglish(rec.question.card.term)}
                >
                  <Volume2 size={15} />
                </button>
                <button
                  type="button"
                  className={`star-btn ${rec.question.card.starred ? 'starred' : ''}`}
                  onClick={() => onToggleStar(rec.question.card.id)}
                >
                  <Star size={17} fill={rec.question.card.starred ? 'currentColor' : 'none'} />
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
      <div style={{ maxWidth: 740, margin: '0 auto' }}>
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

  if (!currentQuestion) return null;

  const progress = ((currentIndex + 1) / questions.length) * 100;

  return (
    <div style={{ maxWidth: 740, margin: '0 auto' }}>
      <div className="toolbar">
        <div style={{ fontWeight: 700, color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          {isWaitingSpeech ? 'Đang đọc...' : `${currentIndex + 1} / ${questions.length}`}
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

      <div key={currentQuestion.id} className="panel anim-question">
        <div className="question-header">
          <div>
            <h2 className="question-prompt">{currentQuestion.prompt}</h2>
            <div className="question-sub">
              <span>
                {currentQuestion.direction === 'en-to-vi'
                  ? 'Chọn nghĩa đúng'
                  : 'Chọn từ tiếng Anh'}
              </span>
              {currentQuestion.promptSubtitle && (
                <span>• {currentQuestion.promptSubtitle}</span>
              )}
            </div>
          </div>

          {currentQuestion.direction === 'en-to-vi' && (
            <button
              type="button"
              className="btn btn-icon btn-outline"
              onClick={() => void speakEnglish(currentQuestion.card.term)}
              aria-label="Phát âm"
            >
              <Volume2 size={16} />
            </button>
          )}
        </div>

        <div className="quiz-options-grid">
          {currentQuestion.options.map((opt, idx) => {
            const isSelected = selectedOption === opt;
            const isCorrectOpt = opt === currentQuestion.correctOption;

            let stateClass = '';
            if (instantFeedback && selectedOption !== null) {
              if (isCorrectOpt) stateClass = 'correct';
              else if (isSelected) stateClass = 'wrong';
            }

            return (
              <button
                key={opt}
                type="button"
                className={`quiz-option ${stateClass}`}
                disabled={instantFeedback && selectedOption !== null}
                onClick={() => void handleSelectOption(opt)}
              >
                <span className="option-key">{idx + 1}</span>
                <span>{opt}</span>
              </button>
            );
          })}
        </div>

        {instantFeedback && selectedOption !== null && (
          <div
            className="anim-pop"
            style={{
              marginTop: 18,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <div
              style={{
                fontWeight: 700,
                color:
                  selectedOption === currentQuestion.correctOption
                    ? 'var(--success)'
                    : 'var(--danger)',
              }}
            >
              {selectedOption === currentQuestion.correctOption
                ? isWaitingSpeech
                  ? 'Chính xác! Đang đọc...'
                  : 'Chính xác!'
                : `Đáp án đúng: "${currentQuestion.correctOption}"`}
            </div>
            <button type="button" className="btn btn-primary" onClick={goNextQuestion}>
              {currentIndex + 1 >= questions.length ? 'Xem kết quả' : 'Tiếp tục (Enter)'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
