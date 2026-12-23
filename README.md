# VNT · VN-Ternary

VNT do **Long Ngo** phát triển và phát hành theo [giấy phép MIT](LICENSE).

**[Chạy thử VNT trên trình duyệt](https://base27-cvnss.github.io/VNT/)**

[![VNT PC](https://github.com/Base27-CVNSS/VNT/actions/workflows/test.yml/badge.svg)](https://github.com/Base27-CVNSS/VNT/actions/workflows/test.yml)

**Bản thử nghiệm 0.1.1.** Dùng cú pháp CVNSS4.0 để xử lý văn bản tiếng Việt và tính toán với trọng số −1, 0, +1 trên CPU. Mã nguồn là tệp UTF-8 `.vnts`. Tệp `.vnt` lưu dữ liệu mô hình theo VNT-SPEC-001.

[Tải Windows x64](https://github.com/Base27-CVNSS/VNT/releases/download/v0.1.1/VNT-0.1.1-windows-x64.zip) · [SHA-256](https://github.com/Base27-CVNSS/VNT/releases/download/v0.1.1/SHA256SUMS.txt) · [Mã nguồn](https://github.com/Base27-CVNSS/VNT/archive/refs/heads/main.zip) · [Ngữ pháp](spec/language.md) · [Mức tương thích và số đo](spec/PROFILE.md) · [Đặc tả gốc](spec/VNT-SPEC-001.md)

## Thử ngay trên Windows

1. Tải gói Windows x64, giải nén rồi mở **CHAY-VNT.cmd** hoặc **docs/index.html**. Trình soạn thảo, tra mã CVNSS4.0 và công cụ dán nhãn chạy cục bộ. Không cần cài Node.js hoặc Python cho các bước này.
2. Chọn [Gán nhãn](https://base27-cvnss.github.io/VNT/#bio). Nhập mỗi câu trên một dòng, sửa từ điển và kiểm tra từng cụm. Tải JSONL để giữ nguyên câu nguồn cùng mảng token và nhãn, hoặc CoNLL hai cột để rà soát. Nút **Tải mã VNT** tạo chương trình chứa từ điển của bạn, đọc một câu qua hàm đọc dữ liệu.
3. Để xử lý tệp lớn, mở Command Prompt ở thư mục đã giải nén. Thay tệp ví dụ bằng dữ liệu UTF-8 của bạn. Chọn tên đầu ra mới vì dấu chuyển hướng ghi đè nội dung nếu tệp đã tồn tại.

~~~bat
build\vnt-bio.exe examples\nhan.tsv < examples\corpus.txt > ket-qua.jsonl
build\vnt-bio.exe examples\nhan.tsv --conll < examples\corpus.txt > ket-qua.conll
~~~

Từ điển [nhan.tsv](examples/nhan.tsv) có một nhãn và một cụm từ trên mỗi dòng. Chương trình nạp từ điển một lần và xử lý lần lượt từng câu. Ví dụ đầu tiên tạo bản ghi sau.

~~~json
{"line":1,"text":"Tôi ở Bến Tre.","tokens":["Tôi","ở","Bến","Tre","."],"labels":["O","O","B-LOC","I-LOC","O"]}
~~~

Các EXE mẫu dùng runtime C++ liên kết tĩnh. Bản thử nghiệm chưa ký số. Để đối chiếu với tệp SHA256SUMS.txt, chạy PowerShell trước khi giải nén.

~~~powershell
Get-FileHash .\VNT-0.1.1-windows-x64.zip -Algorithm SHA256
~~~

## Chương trình VNT đầu tiên

```vnt
haml chihj() {
  dath ds = takj("Tôi đến Bến Tre.");
  in(ds);
  in(nhans(ds, "Bến Tre", "LOC"));
}
```

```text
Tôi | đến | Bến | Tre | .
O | O | B-LOC | I-LOC | O
```

Đây là gán nhãn theo cụm từ cho trước. B và I chỉ vị trí đầu và bên trong thực thể. O đánh dấu phần còn lại. Để thử với địa danh khác, thay cả câu và đối số thứ hai của `nhans`.

## Viết và biên dịch chương trình

Dùng Node.js 22 trở lên cho CLI. Không có bước npm install. Chạy từ thư mục gốc bằng cmd.exe.

```bat
vntc words
vntc check examples\schema.vnts
vntc ast examples\cpu.vnts
vntc run examples\nhan.vnts
vntc batch examples\batch.vnts < examples\corpus.txt > ket-qua.jsonl
vntc emit examples\llm.vnts -o llm.cpp
```

Cài Visual Studio Build Tools với Desktop development with C++ và Windows SDK. Chạy `build-windows.cmd` trong cmd.exe để tự tìm bộ công cụ x64, biên dịch DLL, kiểm tra ABI và tạo EXE. Để biên dịch riêng từng tệp bằng `vntc build`, dùng **x64 Native Tools Command Prompt**. Lệnh build cần C++17. Node chỉ tham gia giai đoạn biên dịch.

```bat
build-windows.cmd
vntc ffi-check examples\ffi.vnts bindings\double.h
vntc build examples\nhan.vnts -o build\dia-danh.exe
build\dia-danh.exe
```

Trên Linux x86-64 cần GCC, Make, libicuuc, Node và Python 3.10+. Thay `vntc` bằng `node vntc.js`. Biên dịch bằng `make -j2 check`, sau đó chạy `build/nhan`. Biến CXX chọn trình biên dịch. Lệnh `node vntc.js llvm examples/nhan.vnts -o nhan.ll` cần clang++. Backend số học `mlir` được mô tả trong [hướng dẫn](spec/language.md).

## Từ ma trận đến chương trình suy luận

Dùng Python 3.10+ 64-bit và bộ công cụ x64. Các lệnh sau tạo ma trận 4 × 2, tìm và ghi các bit dương, âm cùng thang FP16, kiểm tra checksum và chạy với x = [2, 3, 4, 5].

```bat
python tools\sample.py
python tools\vnt-quantize.py inspect build\demo.vnt
python tools\vnt-quantize.py run build\demo.vnt 2 3 4 5
vntc build examples\model.vnts --model build\demo.vnt -o build\model.exe
build\model.exe
```

Kết quả hai cột là **3 và −2**. Ví dụ `nhany(x)` nhúng tối đa 256 KiB plane và scale đã kiểm tra vào EXE. Dữ liệu lớn dùng `run` với thư viện đã dựng để ánh xạ tệp và tính trực tiếp trên plane. Với ma trận riêng, dùng `python tools/vnt-quantize.py pack W.raw W.vnt 4096 4096 --dtype f --group auto`. Tệp đầu vào là số thực little-endian liên tiếp theo hàng, không có header. Chọn `e` cho FP16, `f` cho FP32. Tìm nhóm tự động dùng sai số bình phương trung bình trên trọng số, chưa đo chất lượng mô hình.

## Xử lý dữ liệu tiếng Việt

| Công việc | Điểm bắt đầu | Đầu ra |
|---|---|---|
| Dán nhãn | [bio.vnts](examples/bio.vnts) và [nhan.tsv](examples/nhan.tsv) | Gán nhãn BIO theo từ điển với JSONL và CoNLL qua vnt-bio |
| Tách từ, chuẩn hóa | [llm.vnts](examples/llm.vnts) | Cụm từ, ID theo từ vựng và prompt |
| Trọng số tam phân | [cpu.vnts](examples/cpu.vnts), [model.vnts](examples/model.vnts) | Điểm số và phép nhân ma trận |
| Chép lời, đọc văn bản | [giong.vnts](examples/giong.vnts), [tts.vnts](examples/tts.vnts) | Tỷ lệ lỗi theo token và văn bản dùng cho TTS |
| C/C++, Rust và Mojo | [bindings](bindings) | Thư viện C ABI và các tệp gọi mẫu |
| ONNX Runtime | [src/ort.cpp](src/ort.cpp) | Ba custom op CPU, domain `vn.base27.vnt` |

**Tokenizer mô hình.** Token mặc định `vi-words-v1` dùng quy tắc. Nếu có mô hình được đóng gói với `--tokenizer vi-bpe-32k` và tệp tokenizer.json tương ứng, cài `python -m pip install tokenizers==0.22.1`, chạy `python tools/bpe.py W.vnt tokenizer.json < examples/corpus.txt > ids.jsonl`. Có thể chỉ định `--size 32768` thay cho 32000. Bộ chuyển tiếp gọi thư viện Tokenizers viết bằng Rust. Kiểm tra ID và số mục chưa đủ để xác nhận tương thích từ vựng, phải dùng đúng tệp của mô hình.

**Giọng nói trên Windows.** Trong Windows PowerShell 5.1 chạy `.\tools\speech.ps1 -Mode list`. Khi hệ thống có giọng hoặc engine SAPI vi-VN tương ứng, dùng `.\tools\speech.ps1 -Mode tts -Text "Xin chào" -Wav chao.wav` để tạo tệp mới, hoặc `.\tools\speech.ps1 -Mode stt -Wav chao.wav` để đọc bản chép lời. Nếu số engine là 0, phần WAV đó chưa dùng được trên máy. Dữ liệu văn bản, WER và chuẩn hóa vẫn chạy độc lập.

## Trang công khai và giấy phép

GitHub Pages xuất bản [trang VNT](https://base27-cvnss.github.io/VNT/) từ thư mục gốc của nhánh `main`. Khi sửa giao diện, chỉnh `docs/index.html` rồi chạy `node tools/pages.js` để cập nhật trang chủ. Hai bản dùng chung CSS, JavaScript và ví dụ trong `docs/`.

Trang dùng [Be Vietnam Pro, Newsreader và JetBrains Mono](docs/fonts/README.md) từ Google Fonts. Các phông WOFF2 đi kèm bản ngoại tuyến theo giấy phép SIL Open Font License 1.1. Khi sao chép trang, giữ nguyên thư mục `docs/fonts/` và các tệp giấy phép bên trong.

© 2026 Long Ngo. [MIT License](LICENSE) áp dụng cho phần mềm VNT và tài liệu đi kèm. Trường `license` trong tệp mô hình mô tả giấy phép của từng mô hình. Thư viện bên ngoài, mô hình và bộ dữ liệu do người dùng bổ sung có giấy phép riêng.

## Phạm vi

VNT 0.1 cung cấp công cụ ngôn ngữ, xử lý dữ liệu và suy luận ma trận. Cần bổ sung mô hình đã huấn luyện, từ vựng và ứng dụng điều phối cho một hệ LLM, STT hay TTS hoàn chỉnh. Các mục ghi "đã có" trong đặc tả gốc phản ánh nội dung tài liệu đầu vào. [Đối chiếu triển khai](spec/PROFILE.md) phân biệt kết quả đã chạy, giới hạn và các điểm còn mở.
