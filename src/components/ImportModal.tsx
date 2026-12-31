import React, { useMemo, useState } from 'react';
import { CheckCircle2, FileSpreadsheet, Upload, X } from 'lucide-react';
import { USER_VOCAB_RAW } from '../data/defaultDeck';
import type { Card } from '../types/vocab';
import {
  type DelimiterOption,
  parseImportText,
  parsedItemToCard,
} from '../utils/parser';

interface ImportModalProps {
  isOpen: boolean;
  activeDeckTitle: string;
  onClose: () => void;
  onImportIntoCurrent: (cards: Card[], skipDuplicates: boolean) => void;
  onCreateNewDeck: (title: string, description: string, cards: Card[]) => void;
}

export const ImportModal: React.FC<ImportModalProps> = ({
  isOpen,
  activeDeckTitle,
  onClose,
  onImportIntoCurrent,
  onCreateNewDeck,
}) => {
  const [rawText, setRawText] = useState('');
  const [delimiter, setDelimiter] = useState<DelimiterOption>('auto');
  const [customDelimiter, setCustomDelimiter] = useState('|');
  const [targetMode, setTargetMode] = useState<'current' | 'new'>('current');
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [newDeckTitle, setNewDeckTitle] = useState('');

  const parsed = useMemo(
    () => parseImportText(rawText, delimiter, customDelimiter),
    [rawText, delimiter, customDelimiter]
  );

  if (!isOpen) return null;

  const handleConfirm = () => {
    if (parsed.validItems.length === 0) return;
    const newCards = parsed.validItems.map(parsedItemToCard);

    if (targetMode === 'current') {
      onImportIntoCurrent(newCards, skipDuplicates);
    } else {
      const title =
        newDeckTitle.trim() || `Bộ mới (${newCards.length} từ)`;
      onCreateNewDeck(title, '', newCards);
    }
    setRawText('');
    setNewDeckTitle('');
    onClose();
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="import-modal-title" style={{ margin: 0, fontSize: '1.2rem', fontWeight: 800 }}>
            Import dữ liệu
          </h2>
          <button className="btn btn-icon btn-outline" onClick={onClose} aria-label="Đóng">
            <X size={18} />
          </button>
        </div>

        <div className="config-grid">
          <div>
            <label className="field-label">Lưu vào</label>
            <div className="segmented">
              <button
                type="button"
                className={`seg-btn ${targetMode === 'current' ? 'active' : ''}`}
                onClick={() => setTargetMode('current')}
              >
                {activeDeckTitle}
              </button>
              <button
                type="button"
                className={`seg-btn ${targetMode === 'new' ? 'active' : ''}`}
                onClick={() => setTargetMode('new')}
              >
                + Bộ mới
              </button>
            </div>
          </div>

          <div>
            <label className="field-label">Ký tự tách từ &amp; nghĩa</label>
            <select
              className="select-control"
              value={delimiter}
              onChange={(e) => setDelimiter(e.target.value as DelimiterOption)}
            >
              <option value="auto">Tự động (Tab, -, :)</option>
              <option value="tab">Tab (\t)</option>
              <option value="dash">Gạch ngang ( - )</option>
              <option value="colon">Hai chấm (:)</option>
              <option value="semicolon">Chấm phẩy (;)</option>
              <option value="custom">Tùy chỉnh</option>
            </select>
            {delimiter === 'custom' && (
              <input
                type="text"
                className="input-control"
                style={{ marginTop: 8 }}
                value={customDelimiter}
                onChange={(e) => setCustomDelimiter(e.target.value)}
                placeholder="Ký tự phân cách"
              />
            )}
          </div>
        </div>

        {targetMode === 'new' && (
          <div style={{ marginBottom: 12 }}>
            <input
              type="text"
              className="input-control"
              value={newDeckTitle}
              onChange={(e) => setNewDeckTitle(e.target.value)}
              placeholder="Tên bộ thẻ mới..."
            />
          </div>
        )}

        <div style={{ marginBottom: 12 }}>
          <div className="toolbar" style={{ marginBottom: 8 }}>
            <span className="field-label" style={{ margin: 0 }}>
              Dán từ vựng (mỗi dòng 1 thẻ)
            </span>
            <button
              type="button"
              className="btn btn-sm btn-outline"
              onClick={() => setRawText(USER_VOCAB_RAW)}
            >
              <FileSpreadsheet size={14} />
              Dán 66 từ mẫu
            </button>
          </div>
          <textarea
            className="textarea-control"
            rows={7}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder={`resolve\t(v) giải quyết (vấn đề)\nabide by\ttuân theo`}
          />
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 10,
            marginBottom: 12,
          }}
        >
          <span style={{ color: 'var(--success)', fontWeight: 700, fontSize: '0.86rem', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <CheckCircle2 size={15} />
            {parsed.validItems.length} thẻ hợp lệ
            {parsed.invalidLines.length > 0 && (
              <span style={{ color: 'var(--danger)', marginLeft: 8 }}>
                • {parsed.invalidLines.length} dòng lỗi
              </span>
            )}
          </span>

          {targetMode === 'current' && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.84rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={skipDuplicates}
                onChange={(e) => setSkipDuplicates(e.target.checked)}
              />
              Bỏ qua từ trùng
            </label>
          )}
        </div>

        {parsed.validItems.length > 0 && (
          <div className="preview-table-wrap" style={{ marginBottom: 16 }}>
            <table className="preview-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Thuật ngữ</th>
                  <th>Loại</th>
                  <th>Nghĩa</th>
                </tr>
              </thead>
              <tbody>
                {parsed.validItems.slice(0, 50).map((item, idx) => (
                  <tr key={`${item.lineNumber}-${item.term}`}>
                    <td>{idx + 1}</td>
                    <td><strong>{item.term}</strong></td>
                    <td>{item.partOfSpeech || '-'}</td>
                    <td>{item.cleanMeaning}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <button type="button" className="btn btn-outline" onClick={onClose}>
            Hủy
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={parsed.validItems.length === 0}
            onClick={handleConfirm}
          >
            <Upload size={16} />
            Import {parsed.validItems.length} thẻ
          </button>
        </div>
      </div>
    </div>
  );
};
