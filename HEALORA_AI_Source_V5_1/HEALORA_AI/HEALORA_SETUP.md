# HEALORA AI — phát triển cục bộ V6.5

Mã nguồn kế thừa từ MedChat_AI do người dùng cung cấp. Giữ thông tin tác giả/giấy phép upstream khi phân phối. Bộ nhận diện duy nhất: HEALORA_AI_Brand_V64_Approved; không áp dụng lại Visual Patch cũ.

## Khởi động

Cần Node.js 22+, MongoDB Community đang chạy, Ollama và hai model qwen2.5:3b / nomic-embed-text. Không yêu cầu VPS, tên miền hay API trả phí. Chạy RUN_HEALORA.bat; hoặc `node scripts/run-healora.mjs --no-browser`. Kiểm tra không khởi động tiến trình: `node scripts/run-healora.mjs --check-only`.

Launcher dùng đường dẫn của chính script, kiểm tra MongoDB ping và model, chọn cổng loopback, xác nhận đúng phiên bản/project Backend, chờ readiness rồi mở trình duyệt. Không reset database, không tự tải model. Cấu hình riêng tư trong back_end/.env theo back_end/.env.example; JWT_SECRET, MEMORY_ENCRYPTION_KEY và OTP_SECRET phải là các khóa ngẫu nhiên độc lập. Không thay khóa mã hóa trí nhớ khi chưa có quy trình di chuyển khóa. Các thư mục tài nguyên gốc, backups và .cache bị chặn khỏi HTTP/bundle/watch của Vite.

Chọn AI_PROVIDER=ollama và RAG_PROVIDER=local để chạy tài liệu cục bộ. Neo4j chỉ dành cho chế độ graph được cấu hình riêng, không được coi là đã hoạt động. Tài liệu RAG có quyền sử dụng/phiên bản/ngày rà soát; quá hạn sẽ không được sử dụng. Đây không phải hệ thống chẩn đoán, không cung cấp xác suất mắc bệnh được kiểm định.

## Tài khoản phát triển

Từ back_end chạy `npm.cmd run seed:dev` trong terminal tương tác. Công cụ hỏi email và mật khẩu ẩn cho DA2HP/admin và ND1/user, không ghi đè tài khoản đã tồn tại. Người dùng tự nhập mật khẩu; không đặt mật khẩu trong câu lệnh, log hoặc Git. Việc tạo tài khoản phát triển được đánh dấu rõ, không thay thế kiểm thử đăng ký OTP thật.

Admin có thể cấp Premium Sandbox được ghi rõ và có hạn, không tạo bản ghi thanh toán giả. Backend kiểm tra hạn mức tháng UTC bằng token ước tính; metadata chưa được coi là số đo tokenizer thật. Giá PayPal kế thừa là giá kiểm thử, chưa phải giá bán được phê duyệt. Không dùng tiền thật hoặc gia hạn tự động.

## Dịch vụ ngoài — BLOCKED đến khi cấu hình và kiểm thử thật

- Google: tạo Web Client ID, khai báo Authorized JavaScript Origins khớp chính xác URL launcher; đặt GOOGLE_CLIENT_ID ở Backend (Client ID công khai được API config cung cấp). Dùng Google Identity Services, callback nonce và xác minh ID token phía server. Không tự liên kết theo email. Với email bên thứ ba Google không có thẩm quyền, xác minh hộp thư riêng trước khi dùng làm liên hệ đã xác minh. [Thiết lập chính thức](https://developers.google.com/identity/gsi/web/guides/get-google-api-clientid), [xác minh token](https://developers.google.com/identity/gsi/web/guides/verify-google-id-token).
- Facebook: cấu hình ứng dụng Meta, Facebook Login, domain/origin và người dùng thử theo chế độ Development; đặt FACEBOOK_APP_ID, FACEBOOK_APP_SECRET và FACEBOOK_GRAPH_VERSION được ứng dụng hỗ trợ. Không mặc định mọi tài khoản dùng được trong Development. Kiểm tra cả từ chối cấp quyền và không có email. [Meta Graph API](https://developers.facebook.com/docs/graph-api/get-started/). Chưa nghiệm thu đăng nhập thật.
- Turnstile: tạo widget, khai báo hostname cục bộ được phép, đặt TURNSTILE_SITE_KEY, TURNSTILE_SECRET_KEY và TURNSTILE_ALLOWED_HOSTNAMES. Backend kiểm tra hostname/action/tuổi token và dùng một lần. [Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/), [khóa kiểm thử chính thức](https://developers.cloudflare.com/turnstile/troubleshooting/testing/). Khóa test chỉ cho kiểm thử; không dùng ở production.
- SMTP: đặt SMTP_HOST, SMTP_PORT, SMTP_SECURE, SMTP_USER, SMTP_PASS, SMTP_FROM và OTP_SECRET. Nếu dùng Gmail SMTP, có thể cần 2-Step Verification và App Password; một số loại tài khoản không có tùy chọn này. Dùng SMTP credential riêng, không mật khẩu tài khoản Google thông thường. [Hướng dẫn App Password](https://support.google.com/accounts/answer/185833). SMTP cục bộ đạt không có nghĩa email đã tới Gmail thật; phải kiểm tra hộp thư nhận thực tế.
- PayPal: tạo ứng dụng Sandbox cùng tài khoản business/buyer Sandbox, đặt PAYPAL_MODE=sandbox, PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET và PAYPAL_WEBHOOK_ID. Chỉ dùng sandbox credentials; callback/webhook phải được Backend xác minh. [Tài khoản Sandbox](https://developer.paypal.com/sandbox-testing/accounts). Không chuyển sang live để nghiệm thu đồ án.

Không gửi secret qua chat hoặc đưa vào Frontend. Không tạo credential giả để bật nút đăng nhập.

## Mở đăng ký thật bằng Gmail SMTP và Turnstile

`back_end/.env` là cấu hình development cục bộ và không được đưa lên Git. `OTP_SECRET` đã được tạo bằng CSPRNG; giữ nguyên khóa này và không sao chép sang frontend, log hoặc báo cáo. SMTP đang dùng Gmail submission (`smtp.gmail.com`, cổng `587`, STARTTLS). Hostname Turnstile development hiện được đặt là `localhost,127.0.0.1`; Site Key, Secret Key, `SMTP_USER` và `SMTP_PASS` vẫn cần được chủ dự án nhập trực tiếp. `SMTP_FROM` cần khớp hộp thư gửi. Nếu Secret Key từng xuất hiện trong ảnh chụp hoặc bị chia sẻ, hãy xoay/revoke khóa đó trong Cloudflare trước khi nhập khóa mới; không dùng khóa đã lộ.

### Đăng ký tài khoản cục bộ không cần dịch vụ ngoài

`back_end/.env` hiện bật `AUTH_DEV_ALLOW_UNVERIFIED_SIGNUP=true`. Cờ này chỉ được chấp nhận khi `NODE_ENV=development` và `CLIENT_ORIGIN` là `localhost`, `127.0.0.1` hoặc loopback. Luồng này tạo tài khoản role `user`, hash mật khẩu, lưu email ở trạng thái chưa xác minh và yêu cầu người dùng đăng nhập thủ công. Không gửi OTP, không bỏ qua kiểm tra email ở Production, và không cho email chưa xác minh dùng khôi phục mật khẩu. Không sao chép cờ bật này sang môi trường Production.

Mở HEALORA AI cục bộ, chọn Đăng ký, hoàn thành các trường và đồng ý điều khoản/chính sách; sau khi tạo thành công, giao diện chuyển về Đăng nhập với username đã điền sẵn. Chạy `npm.cmd run auth:check` trong `back_end` để xác nhận trạng thái `DEVELOPMENT_UNVERIFIED`. SMTP, OTP và Turnstile vẫn được giữ nguyên cho luồng xác minh email và các môi trường yêu cầu xác minh.

### Gmail SMTP

1. Trong Google Account của bạn, bật 2-Step Verification. Tạo App Password riêng cho HEALORA AI nếu tài khoản cho phép; không dùng mật khẩu đăng nhập Google. Google yêu cầu 2-Step Verification để tạo App Password và có thể không cung cấp tính năng này cho một số tài khoản. [Hướng dẫn App Password chính thức](https://support.google.com/mail/answer/185833).
2. Mở `back_end/.env` trên máy này. Tự điền các biến sau bằng thông tin của chính bạn; bỏ khoảng trắng trong App Password nếu Google hiển thị theo nhóm:

   ```dotenv
   SMTP_USER=địa-chỉ-Gmail-của-bạn
   SMTP_PASS=App-Password-của-bạn
   SMTP_FROM=HEALORA AI <cùng-địa-chỉ-Gmail>
   ```

   `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` đã có giá trị Gmail chuẩn. Giữ nguyên `OTP_SECRET` vừa sinh. Không gửi các giá trị này vào chat.
3. Kiểm tra cấu hình mà không in secrets: từ `back_end`, chạy `npm.cmd run auth:check`. Sau khi điền SMTP, chạy `npm.cmd run auth:check -- --verify-smtp` để thử bắt tay SMTP; lệnh này không gửi email. Nếu báo lỗi, kiểm tra App Password, quyền SMTP và mạng. Không ghi lại raw SMTP exception vào báo cáo.

### Cloudflare Turnstile

1. Đăng nhập Cloudflare Dashboard của bạn → Turnstile → tạo widget development riêng. Chọn Managed hoặc chế độ phù hợp, và thêm hostname đúng với URL trong thanh địa chỉ: hiện ứng dụng dùng `localhost`; nếu truy cập bằng `127.0.0.1`, thêm hostname đó vào widget. Widget production nên tách riêng và không cho phép hostname local.
2. Lưu Site Key và Secret Key do Cloudflare cấp vào `back_end/.env`:

   ```dotenv
   TURNSTILE_SITE_KEY=site-key-cua-widget
   TURNSTILE_SECRET_KEY=secret-key-cua-widget
   TURNSTILE_ALLOWED_HOSTNAMES=localhost,127.0.0.1
   ```

   Frontend lấy Site Key từ `/api/auth/config`; không có `VITE_TURNSTILE_*` và không đưa Secret Key sang trình duyệt. Backend gửi token tới Siteverify, kiểm tra kết quả, hostname, action, tuổi và chống dùng lại. Client widget đơn lẻ không đủ để bảo vệ đăng ký. [Cloudflare: tạo widget](https://developers.cloudflare.com/turnstile/get-started/), [bắt buộc xác minh Siteverify](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).
3. Test keys chính thức chỉ dùng với môi trường `NODE_ENV=test`; dự án từ chối test secret khi chạy development/production. Để đăng ký tài khoản thật trên máy, cần key của widget thật cho hostname local. Cloudflare cho phép cấu hình hostname local cho widget development; không dùng cấu hình đó cho production. [Quy tắc test và hostname](https://developers.cloudflare.com/turnstile/troubleshooting/testing/).
4. Sau khi lưu `.env`, khởi động lại Backend/HEALORA để nạp cấu hình mới, rồi chạy `npm.cmd run auth:check`. Khi cả email và Turnstile đầy đủ, trạng thái sẽ là `CONFIGURED`; điều đó chỉ xác nhận cấu hình, chưa chứng minh email đã tới hộp thư hay CAPTCHA thật đã qua.

### Kiểm thử đăng ký và đăng nhập thủ công trên Chrome/Edge

Tự hoàn tất CAPTCHA thật trong trình duyệt (không tự động giải CAPTCHA): mở HEALORA → Đăng ký → nhập họ tên, username, Gmail, mật khẩu và xác nhận → đồng ý điều khoản/chính sách → hoàn tất Turnstile → gửi biểu mẫu. Kiểm tra email thật và thư mục Spam/Junk, nhập OTP 6 chữ số trong 5 phút. Sau khi xác minh, trang phải chuyển về Đăng nhập, không tự tạo phiên; đăng nhập lần lượt bằng username và email (đăng xuất giữa hai lần) và xác nhận User tới Chat Workspace. Lịch sử tài khoản được lưu trong MongoDB.

Hiện chưa thể tuyên bố luồng Gmail thật hoàn tất: chưa có Gmail App Password, widget Turnstile thật hoặc thao tác người dùng trên CAPTCHA. Browser E2E tự động vẫn BLOCKED do Chrome timeout tại `Page.enable`; chạy `cd back_end` rồi `node scripts/run-isolated-tests.mjs verify-v65-browser.mjs` để kiểm tra lại sau khi môi trường trình duyệt được khắc phục. Không tắt sandbox. API integration hiện tại dùng SMTP loopback và CAPTCHA Siteverify mô phỏng, không thay thế kiểm thử thủ công thật.

### Google và Facebook

- Google cần `GOOGLE_CLIENT_ID` từ Web OAuth Client, cùng Authorized JavaScript Origins khớp URL ứng dụng. `VITE_GOOGLE_CLIENT_ID` trong root `.env` chỉ là fallback phía frontend; Backend Client ID vẫn cần thiết để xác minh ID token.
- Facebook cần `FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET`, `FACEBOOK_GRAPH_VERSION` lấy từ Meta App. Khai báo app domains/origin và tài khoản test trong chế độ Development. Chưa có credentials và chưa nghiệm thu bằng đăng nhập provider thật.

## Kiểm thử

Frontend: `npm.cmd test`, `npm.cmd run build`, `npm.cmd run test:ui:http`.
Backend: `npm.cmd test`, `npm.cmd run test:auth:integration`, `npm.cmd run test:v65`, `npm.cmd run test:integration:local`.
Browser: từ back_end chạy `node scripts/run-isolated-tests.mjs verify-v65-browser.mjs` (Chrome/Edge được cài sẵn, hồ sơ TEMP riêng). Đây là kiểm thử trình duyệt thật; nếu renderer/GPU bị Windows chặn thì ghi BLOCKED, không tắt sandbox để che lỗi.

Các integration suites chỉ dùng database tạm tên ngẫu nhiên healora_test_*, khóa ngẫu nhiên riêng và dọn đúng database vừa tạo. Kiểm thử phá hủy không được chạy trên database ứng dụng. API auth dùng SMTP loopback thật, nhưng Google/Facebook/Siteverify trong suite đó là mô phỏng và được ghi rõ. Kết quả kiểm chứng hiện tại và checklist: docs/audit/V65_TRACEABILITY.json. Gate 1 giữ BLOCKED; chưa nghiệm thu production hoặc lâm sàng.
