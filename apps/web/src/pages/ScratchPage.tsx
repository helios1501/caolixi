import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ScratchCanvas from '../components/ScratchCanvas/ScratchCanvas';
import { api, ApiError } from '../lib/api';
import { formatVnd } from '../lib/format';
import { participantTokenStore } from '../lib/tokenStore';
import type { MyClaim, RevealResult } from '../lib/types';

export default function ScratchPage() {
  const { roomCode = '' } = useParams();
  const navigate = useNavigate();
  const [claim, setClaim] = useState<MyClaim | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [revealedResult, setRevealedResult] = useState<RevealResult | null>(null);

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
      // Keep the player on the scratch screen so they can read the prize in
      // place, and give them an explicit link to the full result page.
      setRevealedResult(result);
      setRevealing(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Không lấy được kết quả.');
      setRevealing(false);
    }
  }, [roomCode, revealing]);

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

      <ScratchCanvas onReveal={handleReveal} disabled={revealing} revealed={!!revealedResult}>
        <div className="scratch-page__hidden">
          {revealedResult ? (
            <>
              <span className="scratch-page__emoji">🧧</span>
              <p className="scratch-page__prize-name">{revealedResult.prize.name}</p>
              {revealedResult.prize.type === 'CASH' && revealedResult.prize.value > 0 && (
                <p className="scratch-page__prize-value">
                  {formatVnd(revealedResult.prize.value)}
                </p>
              )}
              {revealedResult.prize.description && (
                <p className="scratch-page__prize-desc">{revealedResult.prize.description}</p>
              )}
            </>
          ) : claim?.prize ? (
            <>
              <span className="scratch-page__emoji">🧧</span>
              <p className="scratch-page__prize-name">{claim.prize.name}</p>
              {claim.prize.type === 'CASH' && claim.prize.value > 0 && (
                <p className="scratch-page__prize-value">{formatVnd(claim.prize.value)}</p>
              )}
              {claim.prize.description && (
                <p className="scratch-page__prize-desc">{claim.prize.description}</p>
              )}
            </>
          ) : (
            <>
              <span className="scratch-page__emoji">🧧</span>
              <p>{revealing ? 'Đang mở...' : 'Chúc mừng năm mới!'}</p>
            </>
          )}
        </div>
      </ScratchCanvas>

      {error && <p className="error-text">{error}</p>}

      {revealedResult && (
        <div className="scratch-page__done">
          <p className="muted">
            Giải thưởng tiền mặt do chủ phòng trả ngoài ứng dụng.
          </p>
          <button type="button" className="btn" onClick={() => navigate(`/r/${roomCode}/result`)}>
            Xem trang kết quả
          </button>
        </div>
      )}

      <p className="muted">
        Kết quả được hệ thống chốt sẵn khi bạn nhận bao. Cào chỉ là thao tác hình ảnh.
      </p>
      <Link className="btn btn--ghost" to={`/r/${roomCode}`}>
        Về phòng
      </Link>
    </div>
  );
}
