# ProEnglish Dictionary — Chrome/Edge Extension

**EN:** Translate or look up any selected text, on any webpage, without leaving the page.
Single words while signed in get a full dictionary definition and can be saved to your ProEnglish vocabulary; everything else is a stateless translation.

**VI:** Dịch hoặc tra cứu bất kỳ văn bản nào được chọn, trên bất kỳ trang web nào, không cần rời khỏi trang.
Từ đơn khi đã đăng nhập sẽ có định nghĩa đầy đủ và có thể lưu vào từ vựng ProEnglish; các trường hợp khác chỉ dịch, không lưu.

---

## Install / Cài đặt

**EN**
1. `cd extension && npm install && npm run build`
2. Open `chrome://extensions` (or `edge://extensions`).
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** → select the `extension/dist` folder.
5. The "Dịch với ProEnglish" context menu and the selection popup are ready.

**VI**
1. `cd extension && npm install && npm run build`
2. Mở `chrome://extensions` (hoặc `edge://extensions`).
3. Bật **Developer mode** (công tắc góc trên bên phải).
4. Chọn **Load unpacked** → chọn thư mục `extension/dist`.
5. Menu "Dịch với ProEnglish" và nút popup khi chọn text đã sẵn sàng.

---

## Sign-in / Đăng nhập

**EN**
- Open the ProEnglish web app (https://learning-english-tools.vercel.app) and sign in once. The in-page bridge supplies a short-lived ID token to the extension; no password or refresh token is stored in the extension.
- **Signed in + single word** → full definition (POST `/api/dictionary`) with a **Save** button (POST `/api/dictionary/entry`).
- **Signed out, or multi-word / sentence / paragraph** → translation only (POST `/api/dictionary/translate`). This mode is stateless: it never writes to your dictionary.
- Tokens expire after ~50 minutes; when expired the extension silently falls back to read-only translation. Just reopen the web app signed in to refresh.

**VI**
- Mở web app ProEnglish (https://learning-english-tools.vercel.app) và đăng nhập một lần. Cầu nối trong trang sẽ cung cấp ID token ngắn hạn cho extension; extension không lưu mật khẩu hay refresh token.
- **Đã đăng nhập + từ đơn** → định nghĩa đầy đủ (POST `/api/dictionary`) kèm nút **Lưu** (POST `/api/dictionary/entry`).
- **Chưa đăng nhập, hoặc cụm từ / câu / đoạn văn** → chỉ dịch (POST `/api/dictionary/translate`). Chế độ này không lưu gì vào từ điển.
- Token hết hạn sau ~50 phút; khi hết hạn extension tự chuyển sang chế độ chỉ dịch. Chỉ cần mở lại web app khi đã đăng nhập để làm mới.

---

## Permissions / Quyền

**EN**
- `contextMenus` — adds "Dịch với ProEnglish" to the right-click selection menu.
- `storage` — keeps the short-lived token and the pending selection between the popup and the background worker.
- `activeTab` / `scripting` — injects the selection button and, only on the ProEnglish web app origins, the token bridge.
- `http://localhost:4200/*` and `https://learning-english-tools.vercel.app/*` host permissions — the bridge only runs on these two origins so your token is never exposed to other sites.
- `<all_urls>` — the selection popup works on arbitrary pages you browse; page text is sent only to the ProEnglish API after you act.

**VI**
- `contextMenus` — thêm mục "Dịch với ProEnglish" vào menu chuột phải khi chọn text.
- `storage` — lưu token ngắn hạn và nội dung đang chọn giữa popup và background worker.
- `activeTab` / `scripting` — chèn nút chọn text và, chỉ trên origin của web app ProEnglish, cầu nối token.
- Quyền host `http://localhost:4200/*` và `https://learning-english-tools.vercel.app/*` — cầu nối chỉ chạy trên hai origin này để token không bao giờ lộ cho trang khác.
- `<all_urls>` — nút chọn text hoạt động trên mọi trang bạn duyệt; nội dung chỉ được gửi tới API ProEnglish sau khi bạn bấm dịch.
