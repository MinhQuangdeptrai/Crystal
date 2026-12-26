<p align="center">
  <img src="branding/crystal-horizontal.svg" alt="Crystal IDE" width="320" />
</p>

# Crystal 0.3 Alpha (`c-46`)

**Crystal** là AI coding IDE cục bộ (local-first) dành cho Windows x64, xây dựng trên nền **Microsoft Code - OSS (`1.151.1`)** và tích hợp sâu **Jcode** làm lõi thực thi agent. Crystal hỗ trợ kết nối bất kỳ nhà cung cấp AI tương thích chuẩn OpenAI nào qua API key, đồng bộ danh sách model động qua `GET /models`, chỉnh sửa đa tệp có kiểm soát với Diff/Rollback cục bộ, chỉ mục ngữ cảnh dự án **Crystal Brain**, và chế độ phát triển phần cứng **Arduino Embedded Mode**.

> [!NOTE]
> Phiên bản hiện tại là **Crystal 0.3 Alpha (`c-46`)** — bản phát triển thử nghiệm (unsigned portable Windows x64). Xem các giới hạn hiện tại tại [KNOWN_ISSUES.md](KNOWN_ISSUES.md).

---

## Mục lục

1. [Các chức năng chính](#1-các-chức-năng-chính)
2. [Hướng dẫn tải xuống & cài đặt (Windows x64)](#2-hướng-dẫn-tải-xuống--cài-đặt-windows-x64)
3. [Hướng dẫn thêm Provider, API Key & Fetch Model](#3-hướng-dẫn-thêm-provider-api-key--fetch-model)
4. [Hướng dẫn sử dụng Chat, Side Chat & Native Agents](#4-hướng-dẫn-sử-dụng-chat-side-chat--native-agents)
5. [Các chế độ làm việc & phím tắt](#5-các-chế-độ-làm-việc--phím-tắt)
6. [Giải thích chi tiết từng tính năng nâng cao](#6-giải-thích-chi-tiết-từng-tính-năng-nâng-cao)
7. [Bảo mật, giới hạn & lưu ý quan trọng](#7-bảo-mật-giới-hạn--lưu-ý-quan-trọng)
8. [Phát triển, build bộ cài & kiểm thử từ mã nguồn](#8-phát-triển-build-bộ-cài--kiểm-thử-từ-mã-nguồn)

---

## 1. Các chức năng chính

| Nhóm tính năng | Mô tả ngắn gọn |
| --- | --- |
| **Unified Provider Registry** | Cấu hình nhà cung cấp OpenAI-compatible & API key **một lần**, tự động đồng bộ danh sách model (`discovered` / `verified` / `manual`) giữa **Main Chat**, **Side Chat** và **Native Agents**. |
| **Main Chat & Side Chat** | Hai giao diện chat Jcode chạy song song độc lập với model riêng biệt: Markdown (bảng, blockquote, syntax highlight), nút **Copy** trên từng khối code, bấm trực tiếp vào đường dẫn tệp (ví dụ `` `src/app.py:42` ``) để mở đúng dòng trong editor, tách bạch **Thinking / Tool Card / Final Response**, hiển thị thời gian chạy, nút **Compact** nén ngữ cảnh và **Queue** xếp hàng lệnh khi đang stream. |
| **Native Agents (`Vibe Mode`)** | Chế độ agent đa phiên chạy trên lõi Jcode thật: hỗ trợ tối đa **4 agent chạy đồng thời** trên các workspace độc lập, giới hạn chống đệ quy, xem diff trực tiếp bằng Monaco Diff, phê duyệt từng thao tác (`Allow Once` / `Skip`), khôi phục phiên sau khi khởi động lại. |
| **Vision (Đính kèm ảnh)** | Hỗ trợ đính kèm ảnh PNG / JPEG / WebP (tối đa 4 MB/lượt, tối đa 4 ảnh trong Native Agents), tự lọc và mã hóa lại ảnh qua Windows Imaging Component (WIC) để xóa metadata. Nút đính kèm ảnh chỉ mở cho model đã được xác nhận hỗ trợ Vision (ví dụ `claude-haiku-5-5`). |
| **Crystal Brain & MCP** | Chỉ mục SQLite (WAL + FTS5) cục bộ theo từng nhánh Git / worktree: tìm symbol, tham chiếu, tổng quan dự án, bộ nhớ có kiểm duyệt và chia sẻ ngữ cảnh chỉ đọc qua MCP. Tự giải phóng worker sau 60 giây nhàn rỗi để tiết kiệm RAM. |
| **Local Snapshots (M9)** | Tự động ghi nhận mốc trước/sau mọi thay đổi trong workspace đã tin cậy, hỗ trợ mở **Diff**, **Open**, hoặc **Rollback** hoàn tác nguyên vẹn về trạng thái cũ chỉ với một cú bấm. |
| **Embedded Mode (Arduino · M8)** | Thanh công cụ Arduino riêng trên Activity Bar: quản lý Board & Library bằng `arduino-cli`, biên dịch kiểm tra lỗi (Verify), hiển thị chẩn đoán trong Problems, Serial Monitor/Plotter có giới hạn bộ đệm, và cho phép AI đọc lỗi biên dịch để sửa sketch `.ino`. |
| **Usage & Built-in Browser** | Bảng theo dõi hoạt động MCP cục bộ (`Crystal: Open Usage`) và tích hợp trình duyệt mở song song (`Open Browser Beside` / `Open Local Preview Beside`) có xác nhận quyền rõ ràng. |

---

## 2. Hướng dẫn tải xuống & cài đặt (Windows x64)

Tải bản phát hành mới nhất tại trang **[GitHub Releases — Crystal 0.3 Alpha (`v0.3.0-alpha.46`)](https://github.com/MinhQuangdeptrai/Crystal/releases/tag/v0.3.0-alpha.46)**.

### Cách 1: Cài bằng bộ cài đặt tự động `.exe` (Khuyên dùng)

1. Tải tệp **`Crystal-0.3-Alpha-c-46-Setup-win32-x64.exe`** (`424.8 MiB`) từ mục [Releases](https://github.com/MinhQuangdeptrai/Crystal/releases/tag/v0.3.0-alpha.46).
2. *(Khuyên làm)* Kiểm tra mã SHA-256 trong PowerShell để chắc chắn tệp tải về nguyên vẹn:
   ```powershell
   Get-FileHash .\Crystal-0.3-Alpha-c-46-Setup-win32-x64.exe -Algorithm SHA256
   ```
   Mã khớp chuẩn: `6948bb3d28bf0449ee3eef6768cc0186d430e19b526a0523b830c0ebe09b4253`
3. Nháy đúp file `.exe` để chạy trình cài đặt:
   - Nếu Windows SmartScreen hiện cảnh báo *"Windows protected your PC"* (do bản Alpha chưa ký số), bấm **More info** → **Run anyway**.
   - Bộ cài chạy ở quyền người dùng (`%LOCALAPPDATA%\Programs\Crystal 0.3 Alpha`), **không cần quyền Admin**, **không sửa biến PATH**, và **không ảnh hưởng đến VS Code đang cài trên máy**.
   - Tích chọn **Create a desktop shortcut** nếu muốn tạo biểu tượng ngoài màn hình chính, sau đó bấm **Install** → **Finish** để mở Crystal.
4. **Gỡ cài đặt:** Mở Windows **Settings → Apps → Installed apps → Crystal 0.3 Alpha → Uninstall** (hoặc chạy `unins000.exe` trong thư mục cài đặt).

### Cách 2: Chạy bản Portable `.zip` (không cần cài đặt)

1. Tải tệp **`Crystal-0.3-Alpha-c-46-Portable-win32-x64.zip`** (`538.0 MiB`) từ mục [Releases](https://github.com/MinhQuangdeptrai/Crystal/releases/tag/v0.3.0-alpha.46).
   - Mã SHA-256 chuẩn: `87dc3098db19f704724d264aea687abc5d184fa2b734bafd1d8d6dd9a0215df5`
2. Giải nén **toàn bộ** tệp ZIP ra một thư mục ngắn gọn (ví dụ `D:\Apps\Crystal\`).
3. Chạy trực tiếp **`Crystal.exe`**.

### Bước đầu sau khi mở Crystal
1. Mở một thư mục dự án cục bộ qua **`File → Open Folder`** (hoặc bấm **Create Project**).
2. Chọn **Trust** khi hộp thoại Workspace Trust hiện lên.
   - *Lưu ý:* Các công cụ ghi tệp, chạy PowerShell, Crystal Brain, Snapshots và Jcode đều yêu cầu workspace đã được Trust để bảo vệ máy của bạn.

---

## 3. Hướng dẫn thêm Provider, API Key & Fetch Model

Crystal hỗ trợ mọi nhà cung cấp tương thích chuẩn **OpenAI HTTPS API** (`/v1/chat/completions` và `/v1/models`), ví dụ Vilao, OpenRouter, hoặc gateway tự dựng qua HTTPS.

### Cách 1: Thêm Provider & API Key trực tiếp trong giao diện (Khuyên dùng)

1. Mở khung chat bằng phím `F1` (hoặc `Ctrl+Shift+P`) → chọn **`Crystal: Custom Provider Chat`** (hoặc **`Crystal: Side Chat`**).
2. Bấm nút **`Providers`** ở góc trên bên phải khung chat *(hoặc `F1` → **`Crystal: Manage Custom Providers`**)*.
3. Chọn **Add provider** và nhập lần lượt:
   - **Provider name:** Tên hiển thị tùy chọn (ví dụ: `Vilao`, `My Gateway`).
   - **HTTPS base URL:** Địa chỉ gốc chuẩn HTTPS (ví dụ: `https://api.vilao.ai/v1`). Không dùng HTTP thường và không dán key vào URL.
   - **API Key:** Dán API key của bạn. Key được lưu an toàn trong **VS Code SecretStorage** (kho lưu trữ bảo mật của hệ điều hành), **không bao giờ ghi vào file cấu hình hay lịch sử chat**.
   - **Models (tùy chọn):** Có thể nhập sẵn một model ID hoặc để trống rồi bấm Fetch Models ở bước dưới.
4. Quay lại khung chat, chọn đúng **Provider** vừa thêm ở dropdown phía dưới bên trái.
5. Bấm nút **`Fetch Models`** (ngay cạnh ô `Search models…`):
   - Crystal sẽ gọi `GET <base_url>/models` qua backend với header `Authorization: Bearer <key>`.
   - Trạng thái hiện `Fetching…` → `Fetched N models.` và nạp toàn bộ model vào ô chọn **Model**.
   - Danh sách model vừa tìm được sẽ **tự động đồng bộ sang Main Chat, Side Chat và Native Agents**.

### Cách 2: Thêm model thủ công (khi provider không hỗ trợ `/models`)

Nếu nhà cung cấp trả về `404` / `405` / không hỗ trợ endpoint `/models`, hoặc bạn muốn dùng một model ID đặc biệt:
1. Bấm nút **`+ Model`** ngay cạnh **`Fetch Models`**.
2. Gõ chính xác **Model ID** vào ô nhập (ví dụ `my-custom-model`) rồi nhấn `Enter` hoặc bấm **`Add`**.
3. Model sẽ được lưu vĩnh viễn theo từng profile với nhãn `· manual` (nếu refresh `/models` bị lỗi, danh sách cũ vẫn được giữ nguyên không bị mất).

### Cách 3: Dùng biến môi trường `VILAO_API_KEY`

Nếu bạn đặt biến môi trường `VILAO_API_KEY` trong Windows trước khi mở `Crystal.exe`:
```powershell
$env:VILAO_API_KEY = "sk-your-key-here"
.\Crystal.exe
```
Crystal sẽ tự tạo sẵn mục **`Vilao · environment`** (`https://api.vilao.ai/v1`) trong danh sách Provider. Bạn chỉ cần chọn nó và bấm **`Fetch Models`** để lấy danh sách model.

### Ý nghĩa các nhãn trạng thái model
- **`· discovered`**: Model được tìm thấy tự động qua `GET /models`, chưa chạy suy luận thật.
- **`· manual`**: Model do bạn tự thêm tay qua nút `+ Model`.
- **`· verified`**: Model đã chạy thành công ít nhất một lượt suy luận thật qua Jcode runtime.

> [!TIP]
> Nút **`Fetch Models`**, **`+ Model`** và ô chọn **Provider / Model** sẽ tự khóa khi phiên chat hiện tại đã bắt đầu hội thoại (để tránh đổi model giữa chừng làm lệch ngữ cảnh). Để đổi model hoặc fetch lại, hãy bấm **`New chat`** (hoặc chọn `New session` ở thanh trên).

---

## 4. Hướng dẫn sử dụng Chat, Side Chat & Native Agents

### Main Chat & Side Chat (`Classic Chat` / split-pane)
- **Mở Main Chat:** `F1` → `Crystal: Custom Provider Chat`
- **Mở Side Chat (chia đôi màn hình):** `F1` → `Crystal: Side Chat`
- **Chạy song song 2 model:** Bạn có thể mở Main Chat dùng model A (ví dụ `deepseek-v4.1-flash`) và Side Chat dùng model B (ví dụ `zai-org/glm-5.3-flash`) cùng lúc — mỗi bên giữ riêng lịch sử, draft và luồng stream.
- **Tương tác trong khung chat (`c-46`):**
  - **Bấm đường dẫn tệp:** Các tham chiếu dạng `` `src/app.py:42` `` trong câu trả lời là nút bấm được — bấm vào sẽ mở ngay tệp đó tại đúng dòng `42` bên cạnh.
  - **Sao chép code:** Mỗi khối code đều có thanh tiêu đề ngôn ngữ và nút **`Copy`**.
  - **Phân biệt rõ trạng thái:** Suy luận (`Thinking`), thẻ gọi công cụ (`read_file · done · 0.2s`), và câu trả lời cuối kèm mốc giờ & thời gian thực thi (`Assistant · 11:16 AM · 4.3s`).
  - **`Queue` (Xếp hàng lệnh khi đang chạy):** Trong lúc AI đang stream, bạn vẫn có thể gõ yêu cầu bổ sung và bấm **`Queue`** (hoặc nhấn `Enter`) để gửi nối tiếp qua `softInterrupt` của Jcode mà không cần hủy lượt đang chạy.
  - **`Stop` / phím `Esc`:** Dừng ngay lượt đang chạy và ngắt tiến trình con PowerShell (nếu có).
  - **`Retry`:** Điền lại câu hỏi trước vào ô soạn thảo để bạn xem lại rồi gửi thủ công (không tự động gửi lại gây tốn phí ngoài ý muốn).
  - **`Compact`:** Gọi trực tiếp `client.compact()` của Jcode để nén ngữ cảnh khi cuộc hội thoại đã dài.
  - **`Image`:** Đính kèm ảnh PNG/JPEG/WebP (≤ 4 MB) cho các model đã xác nhận Vision.
  - **Cuộn thông minh:** Nếu bạn cuộn lên để đọc code cũ khi AI đang trả lời dài, khung chat sẽ giữ nguyên vị trí đọc và hiện nút **`↓ Jump to latest`**.
  - **Khu vực `Changed files`:** Mỗi tệp AI vừa tạo/sửa hiện đủ 3 nút **`Open`**, **`Diff`** và **`Rollback`**.

### Native Agents (`Vibe Mode`)
- Bấm **`Vibe Mode`** ở thanh trạng thái góc dưới trái hoặc nhấn **`Ctrl+Alt+1`**.
- Cho phép tạo nhiều phiên agent độc lập (tối đa **4 phiên chạy đồng thời** với nhiều model khác nhau trên các workspace tách biệt).
- Mọi hành động chỉnh sửa tệp, xóa tệp hay chạy PowerShell đều hiện thẻ xác nhận **`Allow Once`** / **`Skip`** và hiển thị Diff trực tiếp trong Monaco Editor.

---

## 5. Các chế độ làm việc & phím tắt

| Chế độ | Phím tắt | Mục đích sử dụng |
| --- | --- | --- |
| **Vibe Mode (Native Agents)** | `Ctrl+Alt+1` | Làm việc tập trung cùng các phiên Native Agents và bảng xem thay đổi (Changed Files / Snapshots). |
| **Developer Mode** | `Ctrl+Alt+2` | Giao diện lập trình quen thuộc với Explorer, Editor, Terminal, Git và Side Chat. |
| **Embedded Mode (Arduino)** | `Ctrl+Alt+3` | Mở thanh điều khiển Arduino để chọn sketch `.ino`, chọn board, cài thư viện, Verify và mở Serial Monitor. |
| **Chuyển nhanh chế độ** | `F1` → `Crystal: Switch Workspace Mode` | Chuyển qua lại giữa Vibe Mode, Developer Mode, Embedded Mode hoặc mở Classic Chat. |

---

## 6. Giải thích chi tiết từng tính năng nâng cao

### Crystal Brain (`Explorer → Crystal Brain`)
- Tự động lập chỉ mục cấu trúc tệp, symbol và liên kết import bằng SQLite (WAL + FTS5) nằm **ngoài thư mục dự án** để không làm bẩn Git repo của bạn.
- Tôn trọng `.gitignore` và cấu hình loại trừ `crystal.brain.exclude`, tự động lọc bỏ tệp nhị phân/bí mật.
- Hỗ trợ các lệnh: `Crystal Brain: Search Project Knowledge`, `Inspect Project Knowledge`, `Manage Project Memory`, `Preview Task Context for Manual Sharing`, `Toggle Read-Only MCP Sharing`, và `Configure Agent Context` (hỗ trợ cấp quyền MCP cục bộ cho Claude Code & Google Antigravity theo từng thư mục).
- Xem thêm tại [extensions/crystal-foundation/BRAIN.md](extensions/crystal-foundation/BRAIN.md).

### Local Snapshots (`Review → Snapshots`)
- Luôn tạo mốc an toàn trước và sau khi agent sửa tệp.
- Bấm vào từng tệp để mở **Before ↔ After Diff**, hoặc bấm nút hoàn tác để khôi phục chính xác về trạng thái trước đó (từ chối ghi đè nếu bạn đang có chỉnh sửa chưa lưu để tránh mất code).
- Có thể bật/tắt bằng cài đặt `crystal.snapshots.enabled`.

### Embedded Mode (Arduino)
- Quản lý riêng `arduino-cli` tại `%LOCALAPPDATA%\Crystal\Arduino`.
- Hỗ trợ chọn/tạo sketch `.ino`, chọn board (`Board Manager`), cài thư viện (`Library Manager`), biên dịch kiểm tra lỗi (**Verify** — không cần cắm mạch), xem **Serial Monitor / Plotter**, và cho phép AI đọc chẩn đoán trình biên dịch để đề xuất hoặc sửa lỗi code.
- *Lưu ý:* Chức năng **Upload firmware** lên mạch USB vật lý luôn yêu cầu xác nhận hộp thoại hai bước và hiện chưa kiểm thử trên phần cứng USB thật.

### Usage & Built-in Browser
- **`Crystal: Open Usage`**: Thống kê số lượt gọi MCP cục bộ và dung lượng ngữ cảnh theo ngày/dự án/cửa sổ (có thể đặt ngưỡng cảnh báo qua `crystal.usage.mcpAlertCalls`).
- **`Crystal: Open Browser Beside` / `Open Local Preview Beside`**: Mở trang web hoặc `localhost` ngay cạnh editor để kiểm tra giao diện nhanh.

---

## 7. Bảo mật, giới hạn & lưu ý quan trọng

- **Lưu trữ API Key:** Key được lưu qua OS SecretStorage (hoặc biến môi trường), tự động che (redact) khỏi log, thông báo lỗi và bản lưu phiên. Khung chat cũng tự chặn gửi đi nếu tin nhắn chứa mẫu mật khẩu/token nhạy cảm.
- **Lịch sử hội thoại cục bộ là plaintext:** Runtime `jcode.exe` hiện lưu lịch sử phiên dưới dạng JSON/JSONL không mã hóa trong `%LOCALAPPDATA%\Crystal\Jcode` và thư mục profile cục bộ. Không chia sẻ thư mục profile của bạn lên mạng.
- **Cơ chế tiết kiệm tài nguyên:** Worker của Brain và Snapshots tự giải phóng sau 60 giây nhàn rỗi; tiến trình `jcode.exe` của tab chat tự đóng sau 120 giây nhàn rỗi và tự động kết nối lại mượt mà khi bạn gửi tin nhắn tiếp theo.
- **Hạng mục chưa xác minh (Alpha):** Chưa ký số Windows (unsigned), chưa nạp thử firmware lên bo mạch Arduino USB thật, và chưa rà soát đầy đủ giấy phép phân phối công khai cho toàn bộ thành phần bên thứ ba. Xem [KNOWN_ISSUES.md](KNOWN_ISSUES.md).

---

## 8. Phát triển, build bộ cài & kiểm thử từ mã nguồn

Yêu cầu: Windows x64, Node.js (đã kiểm thử trên `v26.13.1`), Git.

```powershell
# 1. Khởi tạo submodule Code - OSS
git submodule update --init --recursive

# 2. Chạy toàn bộ bộ kiểm thử nguồn (107/107 PASS trên c-46)
node --test (Get-ChildItem scripts\*.test.cjs | ForEach-Object { $_.FullName })

# 3. Kiểm tra bản vá upstream Code - OSS
git -C upstream/code-oss apply --check ../../patches/code-oss-1.151.1/crystal-upstream.patch

# 4. Đóng gói bộ cài đặt Windows (.exe) từ bản đã stage (cần Inno Setup 6 trong upstream/code-oss)
node scripts/build-installer.mjs c-46
```

Xem thêm danh sách giới hạn hiện tại tại [KNOWN_ISSUES.md](KNOWN_ISSUES.md) và hướng dẫn Crystal Brain tại [extensions/crystal-foundation/BRAIN.md](extensions/crystal-foundation/BRAIN.md).
