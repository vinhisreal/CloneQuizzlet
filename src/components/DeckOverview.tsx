import React, { useMemo, useState } from 'react';
import {
  Check,
  Download,
  Edit3,
  Plus,
  Search,
  Star,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type { Card } from '../types/vocab';
import { createId, exportCardsToTabText, extractDefinitionMetadata } from '../utils/parser';
import { speakEnglish } from '../utils/speech';

interface DeckOverviewProps {
  cards: Card[];
  deckTitle: string;
  onAddCard: (card: Card) => void;
  onUpdateCard: (card: Card) => void;
  onDeleteCard: (cardId: string) => void;
  onToggleStar: (cardId: string) => void;
}

export const DeckOverview: React.FC<DeckOverviewProps> = ({
  cards,
  deckTitle,
  onAddCard,
  onUpdateCard,
  onDeleteCard,
  onToggleStar,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'starred' | 'weak'>('all');
  const [newTerm, setNewTerm] = useState('');
  const [newDef, setNewDef] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTerm, setEditTerm] = useState('');
  const [editDef, setEditDef] = useState('');
  const [copiedNotice, setCopiedNotice] = useState(false);

  const filteredCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cards.filter((c) => {
      if (filter === 'starred' && !c.starred) return false;
      if (filter === 'weak' && c.wrongCount <= c.correctCount) return false;
      if (!q) return true;
      return (
        c.term.toLowerCase().includes(q) ||
        c.definition.toLowerCase().includes(q) ||
        c.cleanMeaning.toLowerCase().includes(q)
      );
    });
  }, [cards, search, filter]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const term = newTerm.trim();
    const def = newDef.trim();
    if (!term || !def) return;
    const meta = extractDefinitionMetadata(def);
    onAddCard({
      id: createId('card'),
      term,
      definition: def,
      partOfSpeech: meta.partOfSpeech,
      phonetic: meta.phonetic,
      cleanMeaning: meta.cleanMeaning,
      starred: false,
      correctCount: 0,
      wrongCount: 0,
    });
    setNewTerm('');
    setNewDef('');
  };

  const startEdit = (card: Card) => {
    setEditingId(card.id);
    setEditTerm(card.term);
    setEditDef(card.definition);
  };

  const saveEdit = (card: Card) => {
    const term = editTerm.trim();
    const def = editDef.trim();
    if (!term || !def) return;
    const meta = extractDefinitionMetadata(def);
    onUpdateCard({
      ...card,
      term,
      definition: def,
      partOfSpeech: meta.partOfSpeech,
      phonetic: meta.phonetic,
      cleanMeaning: meta.cleanMeaning,
    });
    setEditingId(null);
  };

  const handleExportTxt = () => {
    const content = exportCardsToTabText(cards);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${deckTitle.replace(/[^a-zA-Z0-9_-]+/g, '_')}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyTabText = async () => {
    try {
      await navigator.clipboard.writeText(exportCardsToTabText(cards));
      setCopiedNotice(true);
      setTimeout(() => setCopiedNotice(false), 1600);
    } catch {
      handleExportTxt();
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <form
        className="panel vocab-add-form"
        style={{ padding: '16px 18px' }}
        onSubmit={handleAdd}
      >
        <div className="vocab-add-fields">
          <input
            type="text"
            className="input-control"
            placeholder="Thuật ngữ..."
            value={newTerm}
            onChange={(e) => setNewTerm(e.target.value)}
          />
          <input
            type="text"
            className="input-control"
            placeholder="Định nghĩa..."
            value={newDef}
            onChange={(e) => setNewDef(e.target.value)}
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!newTerm.trim() || !newDef.trim()}
          >
            <Plus size={16} />
            Thêm
          </button>
        </div>
      </form>

      <div className="toolbar" style={{ marginBottom: 4 }}>
        <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 360 }}>
          <Search
            size={16}
            style={{
              position: 'absolute',
              left: 12,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)',
            }}
          />
          <input
            type="text"
            className="input-control"
            style={{ paddingLeft: 36, background: 'var(--bg-surface)' }}
            placeholder="Tìm từ..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <div className="segmented">
            <button
              type="button"
              className={`seg-btn ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              Tất cả ({cards.length})
            </button>
            <button
              type="button"
              className={`seg-btn ${filter === 'starred' ? 'active' : ''}`}
              onClick={() => setFilter('starred')}
            >
              ★ ({cards.filter((c) => c.starred).length})
            </button>
            <button
              type="button"
              className={`seg-btn ${filter === 'weak' ? 'active' : ''}`}
              onClick={() => setFilter('weak')}
            >
              Hay sai ({cards.filter((c) => c.wrongCount > c.correctCount).length})
            </button>
          </div>

          <button type="button" className="btn btn-sm btn-outline" onClick={handleCopyTabText}>
            {copiedNotice ? <Check size={14} /> : <Download size={14} />}
            {copiedNotice ? 'Đã copy' : 'Copy'}
          </button>
          <button type="button" className="btn btn-sm btn-outline" onClick={handleExportTxt}>
            <Download size={14} />
            .txt
          </button>
        </div>
      </div>

      <div className="vocab-grid">
        {filteredCards.length === 0 ? (
          <div className="panel" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 28 }}>
            Không có thẻ nào phù hợp.
          </div>
        ) : (
          filteredCards.map((card) => {
            const isEditing = editingId === card.id;
            return (
              <div className="vocab-row" key={card.id}>
                {isEditing ? (
                  <>
                    <input
                      className="input-control"
                      value={editTerm}
                      onChange={(e) => setEditTerm(e.target.value)}
                    />
                    <input
                      className="input-control"
                      value={editDef}
                      onChange={(e) => setEditDef(e.target.value)}
                    />
                    <div className="vocab-actions">
                      <button
                        type="button"
                        className="btn btn-sm btn-success"
                        onClick={() => saveEdit(card)}
                        title="Lưu thay đổi"
                        aria-label="Lưu thay đổi"
                      >
                        <Check size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={() => setEditingId(null)}
                        title="Hủy sửa"
                        aria-label="Hủy sửa"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className="vocab-term">{card.term}</span>
                      {card.partOfSpeech && (
                        <span className="tag-badge">{card.partOfSpeech}</span>
                      )}
                    </div>

                    <div className="vocab-def">{card.cleanMeaning}</div>

                    <div className="vocab-actions">
                      <button
                        type="button"
                        className="btn btn-icon btn-outline"
                        onClick={() => speakEnglish(card.term)}
                        title="Phát âm"
                        aria-label={`Phát âm ${card.term}`}
                      >
                        <Volume2 size={15} />
                      </button>
                      <button
                        type="button"
                        className={`star-btn ${card.starred ? 'starred' : ''}`}
                        onClick={() => onToggleStar(card.id)}
                        title={card.starred ? 'Bỏ gắn sao' : 'Gắn sao'}
                        aria-label={card.starred ? 'Bỏ gắn sao' : 'Gắn sao'}
                      >
                        <Star size={17} fill={card.starred ? 'currentColor' : 'none'} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-icon btn-outline"
                        onClick={() => startEdit(card)}
                        title="Sửa thẻ"
                        aria-label={`Sửa ${card.term}`}
                      >
                        <Edit3 size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-icon btn-danger"
                        onClick={() => onDeleteCard(card.id)}
                        title="Xóa thẻ"
                        aria-label={`Xóa ${card.term}`}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
