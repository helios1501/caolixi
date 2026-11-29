import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '../lib/api';
import { copyText, formatTime, formatVnd, roomStatusLabel } from '../lib/format';
import { hostTokenStore } from '../lib/tokenStore';
import type { Dashboard } from '../lib/types';

export default function HostDashboard() {
  const { roomCode = '' } = useParams();
  const navigate = useNavigate();
  const [token, setToken] = useState<string | null>(null);
  const [data, setData] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setToken(hostTokenStore.get(roomCode));
  }, [roomCode]);

  const load = useCallback(async () => {
    const hostToken = hostTokenStore.get(roomCode);
    if (!hostToken) return;
    setLoading(true);
    setError(null);
    try {
      const result = await api.get<Dashboard>(`/rooms/${roomCode}/dashboard`, {
        'x-host-token': hostToken,
      });
      setData(result);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Không tải được dữ liệu phòng.');
    } finally {
      setLoading(false);
    }
  }, [roomCode]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleStatus = async (status: 'ACTIVE' | 'CLOSED' | 'COMPLETED') => {
    const hostToken = hostTokenStore.get(roomCode);
    if (!hostToken) return;
    setError(null);
    try {
      await api.patch(`/rooms/${roomCode}/status`, { status }, { 'x-host-token': hostToken });
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Không đổi được trạng thái.');
    }
  };

  const handleDelete = async () => {
    const hostToken = hostTokenStore.get(roomCode);
    if (!hostToken) return;
    if (!window.confirm('Xoá vĩnh viễn phòng này và toàn bộ dữ liệu? Không thể hoàn tác.')) {
      return;
    }
    setError(null);
    try {
      await api.del(`/rooms/${roomCode}`, { 'x-host-token': hostToken });
      hostTokenStore.clear(roomCode);
      navigate('/');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Không xoá được phòng.');
    }
  };

  const handleCopyLink = async () => {
    const ok = await copyText(`${window.location.origin}/r/${roomCode}`);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  if (!token) {
    return (
      <div className="card">
        <h2>Cần token chủ phòng</h2>
        <p className="muted">
          Token chủ phòng được lưu trên máy khi bạn tạo phòng. Nếu bị mất, bạn không thể quản lý phòng này.
        </p>
        <Link className="btn" to={`/r/${roomCode}`}>
          Về phòng
        </Link>
      </div>
    );
  }

  return (
    <div className="host">
      <div className="card host__header">
        <div className="room__title-row">
          <h1>{data?.room.name ?? 'Bảng điều khiển'}</h1>
          {data && (
            <span className={`room__status room__status--${data.room.status.toLowerCase()}`}>
              {roomStatusLabel(data.room.status)}
            </span>
          )}
        </div>
        <p className="muted">Mã phòng: {roomCode}</p>

        <div className="host__actions">
          <button type="button" className="btn" onClick={handleCopyLink}>
            {copied ? 'Đã chép link' : 'Sao chép link mời'}
          </button>
          <button type="button" className="btn btn--ghost" onClick={() => void load()} disabled={loading}>
            {loading ? 'Đang tải...' : 'Làm mới'}
          </button>
          {data?.room.status !== 'CLOSED' && (
            <button type="button" className="btn btn--ghost" onClick={() => void handleStatus('CLOSED')}>
              Đóng phòng
            </button>
          )}
          {data?.room.status === 'CLOSED' && (
            <button type="button" className="btn btn--ghost" onClick={() => void handleStatus('ACTIVE')}>
              Mở lại phòng
            </button>
          )}
          <button type="button" className="btn btn--ghost" onClick={() => void handleStatus('COMPLETED')}>
            Đánh dấu hoàn tất
          </button>
          <button type="button" className="btn btn--danger" onClick={() => void handleDelete()}>
            Xoá phòng
          </button>
        </div>

        {error && <p className="error-text">{error}</p>}
      </div>

      {data && (
        <>
          <div className="card host__stats">
            <div>
              <strong>{data.room.totalEnvelopes}</strong>
              <span>Tổng bao</span>
            </div>
            <div>
              <strong>{data.totals.claimed}</strong>
              <span>Đã nhận</span>
            </div>
            <div>
              <strong>{data.room.availableEnvelopes}</strong>
              <span>Còn lại</span>
            </div>
            <div>
              <strong>{data.totals.revealed}</strong>
              <span>Đã mở</span>
            </div>
            <div>
              <strong>{formatVnd(data.totals.cashValue)}</strong>
              <span>Tổng tiền mặt</span>
            </div>
          </div>

          <div className="card host__participants">
            <h2>Người chơi ({data.participants.length})</h2>
            {data.participants.length === 0 ? (
              <p className="muted">Chưa có ai nhận bao lì xì.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Biệt danh</th>
                    <th>Thiết bị</th>
                    <th>Vào lúc</th>
                    <th>Bao</th>
                    <th>Trạng thái</th>
                    <th>Giải</th>
                  </tr>
                </thead>
                <tbody>
                  {data.participants.map((p, i) => (
                    <tr key={i}>
                      <td>{p.nickname}</td>
                      <td className="host__device">{p.deviceLabel ?? '—'}</td>
                      <td className="host__time">{formatTime(p.joinedAt)}</td>
                      <td>#{p.envelopeNumber ?? '-'}</td>
                      <td>{p.status === 'REVEALED' ? 'Đã mở' : 'Chưa mở'}</td>
                      <td>
                        {p.prize
                          ? `${p.prize.name}${
                              p.prize.type === 'CASH' && p.prize.value > 0
                                ? ` (${formatVnd(p.prize.value)})`
                                : ''
                            }`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}
