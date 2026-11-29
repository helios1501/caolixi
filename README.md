# Cào Lì Xì Tết 2027

Monorepo (npm workspaces) cho ứng dụng web cào lì xì Tết: chủ phòng tạo phòng + thưởng, người chơi nhận bao lì xì và cào để xem kết quả.

## Cấu trúc

```text
tet-scratch-2027/
├── apps/
│   ├── web/     # React + Vite + TypeScript + Router + SCSS
│   └── api/     # NestJS + TypeScript + Mongoose
├── .cursor/rules/project.mdc
├── package.json
└── README.md
```

## Yêu cầu

- Node.js >= 20
- MongoDB (khuyến nghị replica set / Atlas để dùng transaction)

## Cài đặt

```bash
npm install
```

## Chạy

```bash
# API (http://localhost:4000/api/v1)
npm run dev:api

# Web (http://localhost:5173)
npm run dev:web
```

Vite đã cấu hình proxy `/api` → `http://localhost:4000`, nên không cần CORS khi dev.

## Kiểm tra

```bash
npm run typecheck        # tsc cho cả api và web
npm run test -w @tet/api       # unit test
npm run test:e2e -w @tet/api   # e2e test (dùng mongodb-memory-server)
npm run build           # build production cả hai app
```

## Cấu hình môi trường

- `apps/api/.env.example` — `MONGODB_URI`, `PORT`, `WEB_ORIGIN`
- `apps/web/.env.example` — `VITE_API_BASE_URL` (mặc định `/api/v1`)

Không commit file `.env` thật.

## API

Base URL: `/api/v1`

| Method | Endpoint | Auth | Mô tả |
|---|---|---|---|
| POST | `/rooms` | — | Tạo phòng + giải, trả về host token (chỉ 1 lần) |
| GET | `/rooms/:code` | — | Thông tin phòng công khai |
| PATCH | `/rooms/:code` | Host | Sửa cấu hình phòng |
| PATCH | `/rooms/:code/status` | Host | Đổi trạng thái |
| GET | `/rooms/:code/dashboard` | Host | Dashboard + kết quả |
| DELETE | `/rooms/:code` | Host | Xoá phòng và dữ liệu liên quan |
| POST | `/rooms/:code/join` | — | Nhận một bao lì xì |
| GET | `/rooms/:code/me` | Participant | Trạng thái lượt chơi + giải của chính mình |
| POST | `/rooms/:code/reveal` | Participant | Xem giải (idempotent) |
| GET | `/health` | — | Health check |

Header xác thực: `x-host-token` và `x-participant-token`.

Response thành công: `{ "statusCode": 200, "data": ... }`.

### Chống nhận trùng

Mỗi lượt chơi được ràng buộc bởi **một biệt danh** và **một thiết bị**:

- Client gửi kèm `deviceId` (fingerprint ổn định của browser) và `deviceLabel` (nhãn hiển thị cho host).
- Server băm `deviceId` bằng SHA-256 rồi lưu — không bao giờ lưu bản gốc.
- Unique index `(roomId, nicknameKey)` và `(roomId, deviceHash)` chặn lần nhận thứ hai.

Lưu ý: đây **không phải** ranh giới bảo mật tuyệt đối. Người dùng cố tình vẫn có thể xoá storage hoặc đổi thiết bị. Cơ chế này chỉ chặn việc nhận trùng do vô tình.

## Lưu ý bảo mật

- Token chủ phòng/người chơi chỉ lưu dạng hash SHA-256 trong database.
- Phân bổ giải thưởng được shuffle bằng Fisher–Yates có CSPRNG, gán trước khi người chơi cào.
- Endpoint công khai không bao giờ trả về giải của bao lì xì chưa nhận. `/me` chỉ trả giải của chính người gọi (dùng để vẽ bên dưới lớp foil).
- Lệnh nhận bao dùng `findOneAndUpdate` nên không thể có hai người nhận trùng bao.
- Mỗi lượt chơi gắn với một biệt danh và một fingerprint thiết bị (đã băm), chặn nhận trùng cùng phòng.

## Triển khai

### API (Render / Railway / VPS)

1. Build: `npm ci && npm run build -w @tet/api`
2. Start: `npm run start:prod -w @tet/api`
3. Biến môi trường: `MONGODB_URI`, `PORT`, `WEB_ORIGIN` (origin của frontend, phân tách bằng dấu phẩy nếu nhiều).

### Web (Vercel / Netlify / Cloudflare Pages)

1. Root directory: `apps/web`
2. Build command: `npm run build`
3. Output directory: `dist`
4. Biến môi trường: `VITE_API_BASE_URL=https://<api-domain>/api/v1`
5. Cần cấu hình rewrite mọi đường dẫn về `index.html` (SPA).

### MongoDB Atlas

1. Tạo cluster, lấy connection string.
2. Bật chính sách IP cho phép IP của API.
3. Dùng `mongodb+srv://...` làm `MONGODB_URI`.

### Sau khi deploy

```bash
curl https://<api-domain>/api/v1/health
```

Sau đó tạo phòng thử từ UI, mở link trên điện thoại, nhận bao, cào và kiểm tra dashboard.

## Lưu ý

Ứng dụng **không** xử lý thanh toán, không ví tiền, không bảo đảm giải thưởng. Mọi giải thưởng tiền mặt do chủ phòng trả ngoài ứng dụng.
