import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { copyText } from '../lib/format';

export default function Landing() {
  const navigate = useNavigate();
  const [roomCode, setRoomCode] = useState('');
  const [copied, setCopied] = useState(false);

  const handleJoin = (event: React.FormEvent) => {
    event.preventDefault();
    const code = roomCode.trim().toUpperCase();
    if (code) {
      navigate(`/r/${code}`);
    }
  };

  const handleCopyLink = async () => {
    const url = window.location.origin;
    const ok = await copyText(url);
    setCopied(ok);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="landing">
      <header className="landing__hero">
        <p className="landing__eyebrow">Tết 2027</p>
        <h1>Cào Lì Xì Tết</h1>
        <p className="landing__tagline">
          Tạo phòng, chia bao lì xì cho người thân, và cào để nhận lộc.
        </p>
        <div className="landing__actions">
          <Link className="btn" to="/create">
            Tạo phòng
          </Link>
          <button type="button" className="btn btn--ghost" onClick={handleCopyLink}>
            {copied ? 'Đã sao chép link' : 'Sao chép link mời'}
          </button>
        </div>
      </header>

      <section className="card landing__join">
        <h2>Tham gia bằng mã phòng</h2>
        <form onSubmit={handleJoin} className="landing__join-form">
          <input
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value)}
            placeholder="Nhập mã phòng"
            aria-label="Mã phòng"
            maxLength={16}
          />
          <button type="submit" className="btn">
            Vào phòng
          </button>
        </form>
      </section>

      <section className="landing__how">
        <h2>Cách dùng</h2>
        <ol>
          <li>Chủ phòng tạo phòng, khai báo giải và số lượng bao lì xì.</li>
          <li>Chia link phòng cho người thân.</li>
          <li>Mỗi người nhận một bao lì xì, cào để xem giải.</li>
          <li>Chủ phòng theo dõi kết quả trên bảng điều khiển.</li>
        </ol>
        <p className="muted">
          Ứng dụng không xử lý thanh toán. Giải thưởng tiền mặt do chủ phòng trả ngoài ứng dụng.
        </p>
      </section>
    </div>
  );
}
