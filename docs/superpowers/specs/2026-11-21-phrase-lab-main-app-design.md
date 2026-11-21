# Phrase Lab trong Main App — thiết kế ngắn

## Intent / why
Phrase Lab hiện chỉ là sub-app nhúng trong The Hub (`/sub-app/phrase-lab`, đứng ngoài `authGuard` và `MainLayoutComponent`). Muốn dùng nó như các tính năng chính (Flashcards, Think aloud, Dictionary) từ giao diện app chính, mà không nhân bản code.

## Goals
- Có route `/phrase-lab` trong main app, dùng chung component/service hiện có.
- Có entry điều hướng trong bottom-nav, gom nhóm "Khác" để không làm mobile 5 tab.
- Giữ nguyên `/sub-app/phrase-lab` cho The Hub iframe.

## Non-goals / anti-goals
- Không tạo `features/phrase-lab/` riêng hay copy component (tránh drift như dictionary).
- Không đổi logic SM-2, auth Hub, hay schema Mongo. Chỉ một điểm sửa service: nhận Firebase user trong `PhraseProgressService`.
- Không seed dữ liệu trong change này (cần MONGODB_URI production riêng).

## Constraints
- Angular 18 standalone, RxJS, mobile-first, Tailwind + glassmorphism.
- `authGuard` + `MainLayoutComponent` bọc mọi route main-app.
- ⚠️ Phát hiện khi review: `PhraseProgressService.authedHeaders()` có nhánh Firebase, nhưng `read()`/`write()` chỉ gọi API khi có Hub user. Khi chạy standalone trong main app, tiến độ vẫn ghi localStorage. Cần sửa **duy nhất** service này để nhận Firebase user; Hub path giữ nguyên ưu tiên.
- Vercel Hobby: không thêm serverless function.

## Approaches
1. **(Chọn)** Host trực tiếp `PhraseLabPageComponent` ở route `/phrase-lab` dưới MainLayout; nav gom "Khác". Ít code nhất, dùng lại 100%.
2. Tạo `features/phrase-lab/` wrapper rồi host component sub-app — thêm thư mục nhưng không thêm hành vi.
3. Copy riêng bản feature như dictionary — duplication lớn, dễ drift. Loại.

## Design
- `app.routes.ts`: thêm `{ path: 'phrase-lab', loadComponent: () => import('./sub-app/phrase-lab/pages/phrase-lab-page.component').then(m => m.PhraseLabPageComponent) }` vào `children` của `MainLayoutComponent` (sau `dictionary`). Giữ nguyên route `/sub-app/phrase-lab`.
- `bottom-nav.component.ts/.html/.css`: thay 4 tab bằng Flashcards · Think aloud · Dictionary · **Khác**. Nút "Khác" mở popup/sheet chứa 2 link: **Phrases** (`/phrase-lab`) và **Minigames** (`/minigames`). Đây là **quyết định của tôi**: đưa cả Minigames vào "Khác" để menu có 2 mục và nav còn 4 tab như cũ; route `/minigames` không đổi.
- Tab "Khác" được active khi URL là `/phrase-lab` hoặc `/minigames`.
- Sửa `PhraseProgressService`: nếu không có Hub user nhưng có Firebase `auth.currentUser` thì set `authed=true`, `uid=firebase.uid`, và dùng API `/api/phrase-progress` với Bearer ID token. Hub user vẫn được ưu tiên; không đổi luồng Hub. Badge "Đồng bộ Cloud" sẽ hiện đúng.
- Test: cập nhật `bottom-nav.component.spec.ts` cho cấu trúc nav mới + route smoke test cho `/phrase-lab`.

## Left to builder
- Cập nhật nav active-state trong spec.
- Verify `tsc`, build, ng test, deploy.
- Sau khi có dữ liệu: seed phrases (việc riêng, block bởi MONGODB_URI production).
