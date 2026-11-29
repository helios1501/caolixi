import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '../lib/api';
import { getDeviceId, getDeviceLabel } from '../lib/device';
import { formatVnd, roomStatusLabel } from '../lib/format';
import { participantTokenStore } from '../lib/tokenStore';
import type { MyClaim, PublicRoom } from '../lib/types';

export default function RoomPage() {
  const { roomCode = '' } = useParams();
  const navigate = useNavigate();
  const [room, setRoom] = useState<PublicRoom | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nickname, setNickname] = useState('');
  const [joining, setJoining] = useState(false);
  const [claim, setClaim] = useState<MyClaim | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.get<PublicRoom>(`/rooms/${roomCode}`);
      setRoom(data);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Không tải được thông tin phòng.');
    } finally {
      setLoading(false);
    }
  }, [roomCode]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const token = participantTokenStore.get(roomCode);
    if (!token) return;
    void (async () => {
      try {
        const mine = await api.get<MyClaim>(`/rooms/${roomCode}/me`, {
          'x-participant-token': token,
        });
        setClaim(mine);
      } catch {
        participantTokenStore.clear(roomCode);
      }
    })();
  }, [roomCode]);

  const handleJoin = async (event: React.FormEvent) => {
    event.preventDefault();
    const name = nickname.trim();
    if (!name) {
      setError('Vui lòng nhập biệt danh.');
      return;
    }
    setJoining(true);
    setError(null);
    try {
      const result = await api.post<{
        participantToken: string;
        envelopeNumber: number;
        nickname: string;
      }>(`/rooms/${roomCode}/join`, {
        nickname: name,
        deviceId: getDeviceId() ?? undefined,
        deviceLabel: getDeviceLabel(),
      });
      participantTokenStore.set(roomCode, result.participantToken);
      navigate(`/r/${roomCode}/scratch`);
    } catch (e) {
      if (e instanceof ApiError && e.code === 'ALREADY_JOINED') {
        setError('Bạn đã nhận bao lì xì trong phòng này rồi.');
      } else {
        setError(e instanceof ApiError ? e.message : 'Không tham gia được phòng.');
      }
    } finally {
      setJoining(false);
    }
  };

  if (loading) {
    return <div className="card">Đang tải phòng...</div>;
  }

  if (error && !room) {
    return (
      <div className="card">
        <p className="error-text">{error}</p>
        <Link className="btn" to="/">
          Về trang chủ
        </Link>
      </div>
    );
  }

  if (!room) return null;

  const isActive = room.status === 'ACTIVE';

  return (
    <div className="room">
      <div className="card room__header">
        <div className="room__title-row">
          <h1>{room.name}</h1>
          <span className={`room__status room__status--${room.status.toLowerCase()}`}>
            {roomStatusLabel(room.status)}
          </span>
        </div>
        {room.description && <p className="room__desc">{room.description}</p>}
        <div className="room__stats">
          <div>
            <strong>{room.totalEnvelopes}</strong>
            <span>Tổng bao</span>
          </div>
          <div>
            <strong>{room.claimedEnvelopes}</strong>
            <span>Đã nhận</span>
          </div>
          <div>
            <strong>{room.availableEnvelopes}</strong>
            <span>Còn lại</span>
          </div>
        </div>
        <p className="muted room__code">Mã phòng: {room.roomCode}</p>
      </div>

      {claim ? (
        <div className="card room__claimed">
          <h2>Bạn đã nhận bao lì xì #{claim.envelopeNumber}</h2>
          <p className="muted">Biệt danh: {claim.nickname}</p>
          <button className="btn" onClick={() => navigate(`/r/${roomCode}/scratch`)}>
            {claim.status === 'REVEALED' ? 'Xem lại kết quả' : 'Cào bao lì xì'}
          </button>
        </div>
      ) : (
        <form className="card room__join" onSubmit={handleJoin}>
          <h2>Nhận một bao lì xì</h2>
          <div className="field">
            <label htmlFor="nickname">Biệt danh của bạn</label>
            <input
              id="nickname"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              maxLength={40}
              placeholder="Ví dụ: Bé Mập"
              disabled={!isActive}
            />
          </div>
          {error && <p className="error-text">{error}</p>}
          {!isActive && (
            <p className="muted">Phòng hiện không nhận người chơi mới (trạng thái: {roomStatusLabel(room.status)}).</p>
          )}
          <button type="submit" className="btn" disabled={!isActive || joining}>
            {joining ? 'Đang nhận...' : 'Nhận bao lì xì'}
          </button>
        </form>
      )}

      {room.prizes.length > 0 && (
        <div className="card room__prizes">
          <h2>Giải trong phòng</h2>
          <ul>
            {room.prizes.map((prize, i) => (
              <li key={i}>
                <strong>{prize.name}</strong>
                {prize.type === 'CASH' && (
                  <span className="room__prize-value"> — {formatVnd(Number(prize.value ?? 0))}</span>
                )}
                <span className="muted"> (x{prize.quantity})</span>
                {prize.description && <div className="muted">{prize.description}</div>}
              </li>
            ))}
          </ul>
          <p className="muted">
            Mỗi bao lì xì được gán một giải ngẫu nhiên từ trước khi bạn cào.
          </p>
        </div>
      )}
    </div>
  );
}
