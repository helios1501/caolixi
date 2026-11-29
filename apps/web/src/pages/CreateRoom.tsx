import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../lib/api';
import { copyText, formatVnd } from '../lib/format';
import { hostTokenStore } from '../lib/tokenStore';
import type { CreatedRoom, CreateRoomInput, PrizeType } from '../lib/types';

interface PrizeDraft {
  /** Message shown to the winner for MESSAGE prizes. */
  description: string;
  type: PrizeType;
  value: string;
  quantity: string;
}

const emptyPrize = (): PrizeDraft => ({
  description: '',
  type: 'CASH',
  value: '100000',
  quantity: '1',
});

/**
 * Derives the display name of each prize from its type and value.
 * Duplicate labels get an ordinal suffix so entries stay distinguishable.
 */
function buildPrizeNames(drafts: PrizeDraft[]): string[] {
  const seen = new Map<string, number>();
  return drafts.map((prize) => {
    const value = Number(prize.value) || 0;
    const base =
      prize.type === 'CASH'
        ? value > 0
          ? formatVnd(value)
          : 'Giải tiền mặt'
        : 'Lời nhắn / quà';
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return count > 1 ? `${base} ${count}` : base;
  });
}

export default function CreateRoom() {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [prizes, setPrizes] = useState<PrizeDraft[]>([emptyPrize()]);
  const [expiresAt, setExpiresAt] = useState('');
  const [allowPublicResults, setAllowPublicResults] = useState(true);
  const [allowParticipantList, setAllowParticipantList] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedRoom | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const prizeTotal = useMemo(
    () => prizes.reduce((sum, p) => sum + (Number(p.quantity) || 0), 0),
    [prizes],
  );
  // Number of envelopes is derived from the sum of all prize quantities.
  const total = prizeTotal;
  const totalsMatch = prizeTotal > 0;

  const updatePrize = (index: number, patch: Partial<PrizeDraft>) => {
    setPrizes((prev) => prev.map((p, i) => (i === index ? { ...p, ...patch } : p)));
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Vui lòng nhập tên phòng.');
      return;
    }
    if (!totalsMatch) {
      setError('Tổng số lượng giải phải lớn hơn 0.');
      return;
    }
    for (const prize of prizes) {
      if (!Number.isInteger(Number(prize.quantity)) || Number(prize.quantity) < 1) {
        setError('Số lượng mỗi giải phải là số nguyên từ 1 trở lên.');
        return;
      }
      if (prize.type === 'CASH' && (!Number.isInteger(Number(prize.value)) || Number(prize.value) < 0)) {
        setError('Giá trị giải tiền mặt phải là số nguyên không âm.');
        return;
      }
      if (prize.type === 'MESSAGE' && !prize.description.trim()) {
        setError('Mỗi giải lời nhắn / quà cần có nội dung.');
        return;
      }
    }
    if (total > 1000) {
      setError('Tổng số bao lì xì không được vượt quá 1000.');
      return;
    }

    const prizeNames = buildPrizeNames(prizes);

    const payload: CreateRoomInput = {
      name: name.trim(),
      description: description.trim() || undefined,
      totalEnvelopes: total,
      prizes: prizes.map((p, i) => ({
        name: prizeNames[i],
        description: p.description.trim() || undefined,
        type: p.type,
        value: p.type === 'CASH' ? Number(p.value) : 0,
        quantity: Number(p.quantity),
      })),
      allowPublicResults,
      allowParticipantList,
      expiresAt: expiresAt ? new Date(expiresAt).toISOString() : undefined,
    };

    setSubmitting(true);
    try {
      const result = await api.post<CreatedRoom>('/rooms', payload);
      hostTokenStore.set(result.roomCode, result.hostToken);
      setCreated(result);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Không tạo được phòng. Thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopy = async (label: string, text: string) => {
    const ok = await copyText(text);
    if (ok) {
      setCopied(label);
      setTimeout(() => setCopied(null), 2000);
    }
  };

  if (created) {
    const shareUrl = `${window.location.origin}/r/${created.roomCode}`;
    return (
      <div className="card created">
        <h1>Đã tạo phòng</h1>
        <p className="muted">Lưu lại thông tin dưới đây. Token chủ phòng chỉ hiển thị lần này.</p>

        <div className="field">
          <label>Mã phòng</label>
          <div className="created__row">
            <strong>{created.roomCode}</strong>
            <button type="button" className="btn btn--gold" onClick={() => handleCopy('code', created.roomCode)}>
              {copied === 'code' ? 'Đã chép' : 'Sao chép'}
            </button>
          </div>
        </div>

        <div className="field">
          <label>Link mời</label>
          <div className="created__row">
            <span className="created__url">{shareUrl}</span>
            <button type="button" className="btn btn--gold" onClick={() => handleCopy('url', shareUrl)}>
              {copied === 'url' ? 'Đã chép' : 'Sao chép'}
            </button>
          </div>
        </div>

        <div className="field">
          <label>Token chủ phòng</label>
          <div className="created__row">
            <code className="created__token">{created.hostToken}</code>
            <button type="button" className="btn btn--gold" onClick={() => handleCopy('token', created.hostToken)}>
              {copied === 'token' ? 'Đã chép' : 'Sao chép'}
            </button>
          </div>
        </div>

        <div className="created__actions">
          <Link className="btn" to={`/r/${created.roomCode}`}>
            Xem phòng
          </Link>
          <Link className="btn btn--ghost" to={`/r/${created.roomCode}/host`}>
            Bảng điều khiển
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form className="card create" onSubmit={handleSubmit}>
      <h1>Tạo phòng</h1>

      <div className="field">
        <label htmlFor="room-name">Tên phòng</label>
        <input
          id="room-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={100}
          placeholder="Ví dụ: Lì xì đầu năm của nhà mình"
        />
      </div>

      <div className="field">
        <label htmlFor="room-desc">Mô tả (không bắt buộc)</label>
        <textarea
          id="room-desc"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={500}
          rows={2}
        />
      </div>

      <div className="field">
        <label htmlFor="room-expires">Hết hạn (không bắt buộc)</label>
        <input
          id="room-expires"
          type="datetime-local"
          value={expiresAt}
          onChange={(e) => setExpiresAt(e.target.value)}
        />
      </div>

      <fieldset className="create__prizes">
        <legend>Giải thưởng</legend>
        {prizes.map((prize, index) => (
          <div className="create__prize" key={index}>
            <div className="create__prize-head">
              <span className="create__prize-label">
                Giải {index + 1}
                <em>
                  {prize.type === 'CASH'
                    ? (Number(prize.value) || 0) > 0
                      ? formatVnd(Number(prize.value))
                      : 'Tiền mặt'
                    : 'Lời nhắn / quà'}
                </em>
                <span className="create__prize-qty-badge">×{Number(prize.quantity) || 0}</span>
              </span>
              {prizes.length > 1 && (
                <button
                  type="button"
                  className="create__remove"
                  onClick={() => setPrizes((prev) => prev.filter((_, i) => i !== index))}
                  aria-label={`Xoá giải ${index + 1}`}
                >
                  Xoá
                </button>
              )}
            </div>

            <div className="create__prize-row">
              <div className="field">
                <label>Loại</label>
                <select
                  value={prize.type}
                  onChange={(e) =>
                    updatePrize(index, {
                      type: e.target.value as PrizeType,
                      value: e.target.value === 'MESSAGE' ? '0' : prize.value || '100000',
                    })
                  }
                >
                  <option value="CASH">Tiền mặt</option>
                  <option value="MESSAGE">Lời nhắn / quà</option>
                </select>
              </div>

              {prize.type === 'CASH' ? (
                <div className="field">
                  <label>Giá trị (VNĐ)</label>
                  <input
                    type="number"
                    min={0}
                    step={1000}
                    value={prize.value}
                    onChange={(e) => updatePrize(index, { value: e.target.value })}
                  />
                </div>
              ) : (
                <div className="field create__prize-msg">
                  <label>Lời chúc / quà</label>
                  <input
                    value={prize.description}
                    onChange={(e) => updatePrize(index, { description: e.target.value })}
                    maxLength={500}
                    placeholder="Ví dụ: Một lời chúc năm mới!"
                  />
                </div>
              )}

              <div className="field create__prize-qty">
                <label>Số lượng</label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={prize.quantity}
                  onChange={(e) => updatePrize(index, { quantity: e.target.value })}
                />
              </div>
            </div>
          </div>
        ))}

        <button
          type="button"
          className="create__add"
          onClick={() => setPrizes((p) => [...p, emptyPrize()])}
        >
          <span className="create__add-icon" aria-hidden="true">
            +
          </span>
          Thêm giải
        </button>
      </fieldset>

      <label className="create__check">
        <input type="checkbox" checked={allowPublicResults} onChange={(e) => setAllowPublicResults(e.target.checked)} />
        <span>Công khai kết quả trong phòng</span>
      </label>
      <label className="create__check">
        <input
          type="checkbox"
          checked={allowParticipantList}
          onChange={(e) => setAllowParticipantList(e.target.checked)}
        />
        <span>Công khai danh sách người chơi</span>
      </label>

      <p className={totalsMatch ? 'create__totals' : 'create__totals create__totals--error'}>
        Tổng cộng {total} bao lì xì
        {!totalsMatch && ' — cần ít nhất 1 bao'}
      </p>

      {error && <p className="error-text">{error}</p>}

      <button type="submit" className="btn" disabled={submitting || !totalsMatch}>
        {submitting ? 'Đang tạo...' : 'Tạo phòng'}
      </button>
    </form>
  );
}
