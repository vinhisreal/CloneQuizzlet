import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Download,
  Edit3,
  FolderPlus,
  Play,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { Deck } from '../types/vocab';

interface DeckManagerProps {
  decks: Deck[];
  activeDeckId: string;
  onSelectDeck: (deckId: string, nextMode?: 'learn' | 'overview') => void;
  onCreateDeck: (title: string, description: string) => void;
  onUpdateDeckMeta: (deckId: string, title: string, description: string) => void;
  onDuplicateDeck: (deckId: string) => void;
  onDeleteDeck: (deckId: string) => void;
  onRestoreDefaultDeck: () => void;
  onOpenImport: () => void;
  onImportBackupJson: (decks: Deck[]) => void;
}

export const DeckManager: React.FC<DeckManagerProps> = ({
  decks,
  activeDeckId,
  onSelectDeck,
  onCreateDeck,
  onUpdateDeckMeta,
  onDuplicateDeck,
  onDeleteDeck,
  onRestoreDefaultDeck,
  onOpenImport,
  onImportBackupJson,
}) => {
  const [search, setSearch] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');

  const [editingDeckId, setEditingDeckId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [backupError, setBackupError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredDecks = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return decks;
    return decks.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.description.toLowerCase().includes(q)
    );
  }, [decks, search]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    onCreateDeck(newTitle.trim(), newDesc.trim());
    setNewTitle('');
    setNewDesc('');
    setIsCreating(false);
  };

  const startEdit = (deck: Deck) => {
    setEditingDeckId(deck.id);
    setEditTitle(deck.title);
    setEditDesc(deck.description);
  };

  const saveEdit = (deckId: string) => {
    if (!editTitle.trim()) return;
    onUpdateDeckMeta(deckId, editTitle.trim(), editDesc.trim());
    setEditingDeckId(null);
  };

  const handleExportJson = () => {
    const payload = JSON.stringify(decks, null, 2);
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lexiflip_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleBackupFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBackupError(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!Array.isArray(parsed) || parsed.some((d) => !d?.id || !Array.isArray(d?.cards))) {
        setBackupError('File JSON không hợp lệ.');
        return;
      }
      onImportBackupJson(parsed as Deck[]);
    } catch {
      setBackupError('Không đọc được file JSON.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="panel" style={{ padding: '18px 20px' }}>
        <div className="toolbar" style={{ marginBottom: isCreating ? 14 : 0 }}>
          <div style={{ position: 'relative', flex: '1 1 220px', maxWidth: 340 }}>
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
              style={{ paddingLeft: 36 }}
              placeholder="Tìm bộ thẻ..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setIsCreating((v) => !v)}
            >
              <FolderPlus size={15} />
              Tạo mới
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={onOpenImport}>
              <Upload size={15} />
              Import
            </button>
            <button type="button" className="btn btn-outline btn-sm" onClick={handleExportJson}>
              <Download size={15} />
              Backup
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={15} />
              Khôi phục
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json"
              style={{ display: 'none' }}
              onChange={handleBackupFileChange}
            />
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={onRestoreDefaultDeck}
              title="Thêm bộ 66 từ mẫu"
            >
              <RotateCcw size={15} />
              Bộ mẫu
            </button>
          </div>
        </div>

        {backupError && (
          <div style={{ marginTop: 10, color: 'var(--danger)', fontSize: '0.86rem', fontWeight: 600 }}>
            {backupError}
          </div>
        )}

        {isCreating && (
          <form
            onSubmit={handleCreateSubmit}
            className="deck-create-form anim-pop"
            style={{
              paddingTop: 12,
              borderTop: '1px solid var(--border-color)',
            }}
          >
            <input
              type="text"
              className="input-control"
              placeholder="Tên bộ thẻ..."
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              required
            />
            <input
              type="text"
              className="input-control"
              placeholder="Mô tả ngắn (tuỳ chọn)..."
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="submit" className="btn btn-primary btn-sm" disabled={!newTitle.trim()}>
                Tạo
              </button>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setIsCreating(false)}
              >
                <X size={15} />
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="deck-grid">
        {filteredDecks.length === 0 ? (
          <div className="panel" style={{ gridColumn: '1 / -1', textAlign: 'center', padding: 32, color: 'var(--text-muted)' }}>
            Không có bộ thẻ nào.
          </div>
        ) : (
          filteredDecks.map((deck) => {
            const isActive = deck.id === activeDeckId;
            const isEditing = editingDeckId === deck.id;
            const starredCount = deck.cards.filter((c) => c.starred).length;

            return (
              <div key={deck.id} className={`deck-card ${isActive ? 'active-deck' : ''}`}>
                {isEditing ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <input
                      type="text"
                      className="input-control"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                    />
                    <input
                      type="text"
                      className="input-control"
                      value={editDesc}
                      onChange={(e) => setEditDesc(e.target.value)}
                      placeholder="Mô tả..."
                    />
                    <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline"
                        onClick={() => setEditingDeckId(null)}
                      >
                        <X size={14} />
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-success"
                        onClick={() => saveEdit(deck.id)}
                      >
                        <Check size={14} />
                        Lưu
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <h2 className="deck-card-title" style={{ margin: 0, fontWeight: 800 }}>
                        {deck.title}
                      </h2>
                      {isActive && <span className="tag-badge">Đang học</span>}
                    </div>

                    {deck.description && (
                      <p style={{ margin: '6px 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                        {deck.description}
                      </p>
                    )}

                    <div style={{ display: 'flex', gap: 8, margin: '12px 0 16px' }}>
                      <span className="stat-pill">{deck.cards.length} thẻ</span>
                      {starredCount > 0 && <span className="stat-pill">★ {starredCount}</span>}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 'auto' }}>
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => onSelectDeck(deck.id, 'learn')}
                        >
                          <Play size={14} />
                          Học
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline"
                          onClick={() => onSelectDeck(deck.id, 'overview')}
                        >
                          <BookOpen size={14} />
                          Thẻ
                        </button>
                      </div>

                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          type="button"
                          className="btn btn-icon btn-outline"
                          onClick={() => startEdit(deck)}
                          title="Sửa"
                        >
                          <Edit3 size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-icon btn-outline"
                          onClick={() => onDuplicateDeck(deck.id)}
                          title="Nhân bản"
                        >
                          <Copy size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-icon btn-danger"
                          onClick={() => onDeleteDeck(deck.id)}
                          title="Xóa"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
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
