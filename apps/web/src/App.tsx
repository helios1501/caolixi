import { Link, Route, Routes } from 'react-router-dom';
import CreateRoom from './pages/CreateRoom';
import HostDashboard from './pages/HostDashboard';
import Landing from './pages/Landing';
import ResultPage from './pages/ResultPage';
import RoomPage from './pages/RoomPage';
import ScratchPage from './pages/ScratchPage';

export default function App() {
  return (
    <div className="app">
      <header className="app__header">
        <Link to="/" className="app__brand">
          🧧 Cào Lì Xì Tết 2027
        </Link>
      </header>

      <main className="app__main container">
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/create" element={<CreateRoom />} />
          <Route path="/r/:roomCode" element={<RoomPage />} />
          <Route path="/r/:roomCode/scratch" element={<ScratchPage />} />
          <Route path="/r/:roomCode/result" element={<ResultPage />} />
          <Route path="/r/:roomCode/host" element={<HostDashboard />} />
          <Route
            path="*"
            element={
              <div className="card">
                <h2>Không tìm thấy trang</h2>
                <Link className="btn" to="/">
                  Về trang chủ
                </Link>
              </div>
            }
          />
        </Routes>
      </main>

      <footer className="app__footer">
        <p className="muted">
          Ứng dụng không xử lý thanh toán. Giải thưởng tiền mặt do chủ phòng trả ngoài ứng dụng.
        </p>
      </footer>
    </div>
  );
}
