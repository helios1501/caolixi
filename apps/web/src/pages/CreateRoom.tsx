import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../lib/api';
import { copyText } from '../lib/format';
import { hostTokenStore } from '../lib/tokenStore';
import type { CreatedRoom, CreateRoomInput, PrizeType } from '../lib/types';

interface PrizeDraft {
  name: string;
  description: string;
  type: PrizeType;
  value: string;
  quantity: string;
}

const emptyPrize = (): PrizeDraft => ({
  name: '',
  description: '',
  type: 'CASH',
  value: '100000',
  quantity: '1',
});

export default function CreateRoom() {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [totalEnvelopes, setTotalEnvelopes] = useState('10');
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
  const total = Number(totalEnvelopes) || 0;
  const totalsMatch = prizeTotal === total && total > 0;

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
      setError('Tổng số lượng giải phải bằng số bao lì xì.');
      return;
    }
    for (const prize of prizes) {
      if (!prize.name.trim()) {
        setError('Mỗi giải cần có tên.');
        return;
      }
      if (prize.type === 'CASH' && (!Number.isInteger(Number(prize.value)) || Number(prize.value) < 0)) {
        setError('Giá trị giải tiền mặt phải là số nguyên không âm.');
        return;
      }
    }

    const payload: CreateRoomInput = {
      name: name.trim(),
      description: description.trim() || undefined,
      totalEnvelopes: total,
      prizes: prizes.map((p) => ({
        name: p.name.trim(),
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
        <label htmlFor="room-total">Số bao lì xì</label>
        <input
          id="room-total"
          type="number"
          min={1}
          max={1000}
          value={totalEnvelopes}
          onChange={(e) => setTotalEnvelopes(e.target.value)}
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
            <div className="field">
              <label>Tên giải {index + 1}</label>
              <input
                value={prize.name}
                onChange={(e) => updatePrize(index, { name: e.target.value })}
                maxLength={120}
                placeholder="Ví dụ: 500k, Lì xì lớn"
              />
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

              {prize.type === 'CASH' && (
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
              )}

              <div className="field">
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

            {prizes.length > 1 && (
              <button
                type="button"
                className="btn btn--ghost create__remove"
                onClick={() => setPrizes((prev) => prev.filter((_, i) => i !== index))}
              >
                Xoá giải này
              </button>
            )}
          </div>
        ))}

        <button type="button" className="btn btn--ghost" onClick={() => setPrizes((p) => [...p, emptyPrize()])}>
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
        Tổng giải: {prizeTotal} / {total} bao lì xì
        {!totalsMatch && ' — chưa khớp'}
      </p>

      {error && <p className="error-text">{error}</p>}

      <button type="submit" className="btn" disabled={submitting || !totalsMatch}>
        {submitting ? 'Đang tạo...' : 'Tạo phòng'}
      </button>
    </form>
  );
}
