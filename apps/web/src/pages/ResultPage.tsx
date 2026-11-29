import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, ApiError } from '../lib/api';
import { formatVnd } from '../lib/format';
import { participantTokenStore } from '../lib/tokenStore';
import type { RevealResult } from '../lib/types';

export default function ResultPage() {
  const { roomCode = '' } = useParams();
  const [result, setResult] = useState<RevealResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const cached = sessionStorage.getItem(`tet.reveal.${roomCode}`);
    if (cached) {
      try {
        setResult(JSON.parse(cached) as RevealResult);
        setLoading(false);
        return;
      } catch {
        sessionStorage.removeItem(`tet.reveal.${roomCode}`);
      }
    }

    const token = participantTokenStore.get(roomCode);
    if (!token) {
      setError('Bạn chưa có kết quả nào trong phòng này.');
      setLoading(false);
      return;
    }
    void (async () => {
      try {
        const data = await api.post<RevealResult>(`/rooms/${roomCode}/reveal`, undefined, {
          'x-participant-token': token,
        });
        sessionStorage.setItem(`tet.reveal.${roomCode}`, JSON.stringify(data));
        setResult(data);
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Không tải được kết quả.');
      } finally {
        setLoading(false);
      }
    })();
  }, [roomCode]);

  if (loading) {
    return <div className="card">Đang tải kết quả...</div>;
  }

  if (error || !result) {
    return (
      <div className="card">
        <p className="error-text">{error ?? 'Không có kết quả.'}</p>
        <Link className="btn" to={`/r/${roomCode}`}>
          Về phòng
        </Link>
      </div>
    );
  }

  const isCash = result.prize.type === 'CASH';

  return (
    <div className="card result">
      <div className="result__confetti" aria-hidden="true">
        <span>🧧</span>
        <span>🎊</span>
        <span>✨</span>
      </div>
      <p className="muted">Chúc mừng {result.roomName}</p>
      <h1 className="result__title">Bao lì xì #{result.envelopeNumber}</h1>
      <h2 className="result__prize">{result.prize.name}</h2>
      {isCash && result.prize.value > 0 && (
        <p className="result__value">{formatVnd(result.prize.value)}</p>
      )}
      {result.prize.description && <p className="result__desc">{result.prize.description}</p>}

      <p className="muted result__note">
        Giải thưởng tiền mặt do chủ phòng trả ngoài ứng dụng.
      </p>

      <div className="result__actions">
        <Link className="btn" to={`/r/${roomCode}`}>
          Về phòng
        </Link>
      </div>
    </div>
  );
}
