# Kho từ vựng luyện thi (tự soạn)

Nội dung trong thư mục này do LearnAndType tự soạn: nghĩa, định nghĩa tiếng Anh, IPA, câu ví dụ, bản dịch, từ đồng nghĩa, collocation và họ từ. Vì vậy thư mục được commit. Dữ liệu chép từ sách hoặc tài liệu có bản quyền thì đặt ở `data-sources/`, thư mục này không commit (xem `data-sources.example/`).

`npm run dev` và `npm run build` tự chạy `scripts/build-exam-packs.mjs`. Script này dựng:

- `src/renderer/src/data/packs/<gói>.json`: gói từ vựng đóng kèm app. Cài ở trang **Luyện thi**.
- `src/renderer/src/data/cefr-levels.json`: bảng cấp độ, dùng cho mục **Phân loại từ vựng đang có**.

## Gói hiện có

| Gói | Số từ | Chủ đề |
|---|---|---|
| `toeic/` | ~540 | 16 bối cảnh: văn phòng, nhân sự, họp, tài chính, ngân hàng, marketing, hợp đồng, mua hàng, vận chuyển, sản xuất, du lịch, nhà hàng, sức khỏe, bất động sản, công nghệ, chăm sóc khách hàng |
| `ielts/` | ~510 | 17 chủ đề: động từ, danh từ và tính từ học thuật, AWL mở rộng, mô tả số liệu (Task 1), lập luận (Task 2), Speaking, môi trường, giáo dục, công nghệ, sức khỏe, xã hội, kinh tế, chính phủ, đô thị, truyền thông, văn hóa, khoa học |
| `idioms/` | 300 | 5 nhóm: thành ngữ thông dụng (100), cụm động từ (phrasal verbs), cụm từ công sở, cụm từ học thuật, câu nói hằng ngày. Loại từ `idiom` (thành ngữ) hoặc `phr` (cụm từ) |

`_levels/core.csv` chứa cấp độ CEFR cho 360 từ có sẵn của app (18 chủ đề). Cấp độ ở đây là ước lượng gần với Oxford 3000/5000.

## Định dạng CSV

```
word,meaning,definition,ipa,pos,cefr,example,exampleVi,synonyms,collocations,family[,tags]
```

Script đọc theo tên cột nên thứ tự cột không quan trọng.

- Tên file trùng `id` của một chủ đề trong `pack.json` (ví dụ `finance.csv`) thì toàn bộ từ trong file thuộc chủ đề đó.
- Các danh sách cách nhau bằng `;`.
- Họ từ ghi kèm loại từ, ví dụ `decision (n);decisive (adj)`. Chế độ **Họ từ** cần phần loại từ này để biết phải hỏi dạng nào.
- Collocation phải chứa đúng từ đang học, ví dụ `meet a deadline`. App tạo chỗ trống từ cụm này.
- `definition`: định nghĩa tiếng Anh ngắn kiểu từ điển cho người học (khoảng ≤ 15 từ), đúng nghĩa tiếng Việt đang dạy. **Không được chứa chính từ đó** (kể cả dạng thêm -s/-ed/-ing) vì chế độ **Định nghĩa → gõ từ** dùng nó làm đề bài. Test `core/vocab.test.ts` kiểm tra mọi dòng có định nghĩa và không lộ từ.
- Thêm nhiều từ mới chưa có định nghĩa: `node scripts/draft-definitions.mjs <gói>` điền nháp từ WordNet (chỉ ô trống), sau đó **rà lại từng dòng** — WordNet hay chọn sai nghĩa. Hoặc `npm run build:packs -- --enrich` (Gemini) cũng điền `definition`.
- Câu ví dụ nên chứa từ đang học ở dạng gốc hoặc thêm `-s/-es/-ed/-ing`. Khi đó từ dùng được cho **Điền vào câu** và **Trắc nghiệm** dạng Part 5.

## Từ có sẵn của app

18 chủ đề có sẵn (20 từ mỗi chủ đề) nằm trong `src/renderer/src/data/builtin/*.ts`; định nghĩa tiếng Anh của chúng ở `builtin/definitions.ts` (khoá là từ viết thường). Sửa dữ liệu có sẵn thì tăng `BUILTIN_VERSION` để app nạp lại (giữ tiến độ vì id từ không đổi).

## Phân loại & duyệt

- Trang chủ đề có **bộ lọc nhiều chiều**: trạng thái học, CEFR, loại từ, nguồn (có sẵn / gói / của tôi), có định nghĩa, tìm kiếm. Khi đang lọc, các chế độ luyện chỉ dùng những từ đang hiện.
- Trang **Duyệt theo nhóm** (`/browse`) gom toàn bộ kho từ theo nhóm nghĩa (bộ phân loại trong `core/classify.ts` + WordNet + định nghĩa tiếng Anh), theo CEFR hoặc theo loại từ, rồi luyện cả nhóm. Chỉ là cách xem, không chuyển từ sang chủ đề khác.

## Câu & đoạn văn (trang “Câu & đoạn văn”)

Bộ câu lẻ và đoạn văn soạn sẵn nằm ở `src/renderer/src/data/texts/*.json` (có commit). App tự đồng bộ vào IndexedDB khi nội dung file đổi; bài giữ nguyên `id` thì giữ tiến độ. Định dạng (chi tiết trong `src/renderer/src/core/texts.ts`):

```json
{
  "app": "LearnAndType-texts", "id": "daily", "name": "Câu giao tiếp hằng ngày", "emoji": "💬",
  "items": [
    { "id": "s001", "cefr": "A1", "en": "Nice to meet you.", "vi": "Rất vui được gặp bạn." },
    { "id": "p01", "title": "My morning routine", "cefr": "A2",
      "s": [["I usually wake up at half past six.", "Tôi thường thức dậy lúc sáu rưỡi."]],
      "questions": [{ "q": "…", "options": ["A", "B", "C", "D"], "answer": 1, "explainVi": "…" }] }
  ]
}
```

- Mục có `s` (danh sách cặp [tiếng Anh, tiếng Việt]) là **đoạn văn**; mục chỉ có `en`/`vi` là **câu lẻ**.
- `id` viết thường, không trùng trong bộ. Test `core/texts.test.ts` kiểm tra mọi câu có bản dịch và câu hỏi có ít nhất 3 phương án.
- Bài người dùng tự dán thì nhập ở trang **Câu & đoạn văn → Thêm bài**, không cần file.

| Bộ | Nội dung |
|---|---|
| `daily` | 110 câu giao tiếp A1–B1 |
| `toeic` | 100 câu công sở / TOEIC B1–B2 |
| `ielts` | 100 câu học thuật IELTS B2–C1 (gồm mô tả biểu đồ) |
| `passages-basic` | 25 đoạn văn A2–B1 có câu hỏi |
| `passages-advanced` | 25 đoạn văn B2–C1 (email, thông báo, bài báo, IELTS Reading) có câu hỏi |
