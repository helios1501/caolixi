import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ScratchCanvas from '../components/ScratchCanvas/ScratchCanvas';
import { api, ApiError } from '../lib/api';
import { participantTokenStore } from '../lib/tokenStore';
import type { MyClaim, RevealResult } from '../lib/types';

export default function ScratchPage() {
  const { roomCode = '' } = useParams();
  const navigate = useNavigate();
  const [claim, setClaim] = useState<MyClaim | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revealing, setRevealing] = useState(false);

  useEffect(() => {
    const token = participantTokenStore.get(roomCode);
    if (!token) {
      setError('Bạn chưa nhận bao lì xì nào trong phòng này.');
      setLoading(false);
      return;
    }
    void (async () => {
      try {
        const mine = await api.get<MyClaim>(`/rooms/${roomCode}/me`, {
          'x-participant-token': token,
        });
        setClaim(mine);
        if (mine.status === 'REVEALED') {
          navigate(`/r/${roomCode}/result`, { replace: true });
        }
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Không tải được thông tin bao lì xì.');
      } finally {
        setLoading(false);
      }
    })();
  }, [roomCode, navigate]);

  const handleReveal = useCallback(async () => {
    if (revealing) return;
    const token = participantTokenStore.get(roomCode);
    if (!token) return;
    setRevealing(true);
    setError(null);
    try {
      const result = await api.post<RevealResult>(`/rooms/${roomCode}/reveal`, undefined, {
        'x-participant-token': token,
      });
      sessionStorage.setItem(`tet.reveal.${roomCode}`, JSON.stringify(result));
      navigate(`/r/${roomCode}/result`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Không lấy được kết quả.');
      setRevealing(false);
    }
  }, [roomCode, navigate, revealing]);

  if (loading) {
    return <div className="card">Đang tải...</div>;
  }

  if (error && !claim) {
    return (
      <div className="card">
        <p className="error-text">{error}</p>
        <Link className="btn" to={`/r/${roomCode}`}>
          Về phòng
        </Link>
      </div>
    );
  }

  return (
    <div className="card scratch-page">
      <h1>Chào mừng {claim?.nickname}!</h1>
      <p className="muted">Bao lì xì số #{claim?.envelopeNumber}</p>

      <ScratchCanvas onReveal={handleReveal} disabled={revealing}>
        <div className="scratch-page__hidden">
          <span className="scratch-page__emoji">🧧</span>
          <p>{revealing ? 'Đang mở...' : 'Chúc mừng năm mới!'}</p>
        </div>
      </ScratchCanvas>

      {error && <p className="error-text">{error}</p>}

      <p className="muted">
        Kết quả được hệ thống chốt sẵn khi bạn nhận bao. Cào chỉ là thao tác hình ảnh.
      </p>
      <Link className="btn btn--ghost" to={`/r/${roomCode}`}>
        Về phòng
      </Link>
    </div>
  );
}
