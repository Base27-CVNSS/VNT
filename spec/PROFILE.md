# VNT 0.1.1 · Đối chiếu VNT-SPEC-001 v1.0

Kho ban đầu trống. [Tài liệu gốc](VNT-SPEC-001.md) được lưu để đối chiếu, giữ nguyên nội dung, chuẩn hóa xuống dòng LF. Những số liệu so sánh, liên kết và trạng thái trong tài liệu gốc chưa được thẩm định độc lập. Hồ sơ này mô tả mã thực tế. Bản 0.1 chưa được chứng nhận tương thích v1.0.

## Các quyết định triển khai

| Mục | Cách xử lý và giới hạn |
|---|---|
| §4.5.1 | Dùng thứ tự LSB-first. Dãy 8 phần tử đầu đặt bit âm tại chỉ số 1 và 5, byte đúng theo quy tắc là 0x22. Ví dụ hex trong bản gốc ghi 0x24. Dữ liệu dùng trong test là `49 94 a2 41 22 41 14 88`. |
| §4.6, §4.8 | Header không có trường checksum_offset. Bảng bắt đầu tại file_size − 64 − 32N, căn 64, liền trước trailer. Không chèn pad giữa bảng và trailer kể cả khi N lẻ. Writer biết trước kích thước nên chốt header và CRC trước khi băm toàn tệp. Đây là điều kiện cần để reader kiểm lại SHA. |
| §4.2–4.4 | Reader nhận JSON hoặc CBOR độ dài xác định. Bỏ qua khóa mở rộng và cờ chưa biết. Giới hạn 100.000 descriptor, 8 MiB metadata và 100.000 mục CBOR, sâu dưới 32 cấp. Chưa đăng ký dtype vendor. Dùng CRC64/ECMA-182 và SHA-256 để phát hiện thay đổi, không xác thực danh tính nhà phát hành. |
| §4.5, §5 | L1 đóng bit theo chỉ số phẳng k×N+n. L2 dùng byte (k/8)×N+n và bit k%8. Gọi vnt_prepack một lần rồi giữ hai plane cho các lần chạy. Với K lẻ, làm tròn lên ceil(K/8). Kernel suy luận ma trận dùng group_axis=0, transB=0, scale FP16 bắt buộc. Reader hỗ trợ trục nhóm tổng quát. |
| §6 | vnt_linear đọc L1 trực tiếp, không bung toàn ma trận. vnt_mm đọc L2, FP32 có dispatch AVX-512, AVX2/F16C, NEON hoặc scalar tùy bản dựng. FP16 có đường scalar. mpgemm_ternary dùng FP32 ở A và C vì ABI void* không chứa dtype. Dùng hàm trả status để phát hiện lỗi. |
| §7 | Tách ABI VNT khỏi adapter ORT. Bảng 10 hàm giữ đúng thứ tự trong tài liệu. Các struct phụ thiếu định nghĩa được ghi rõ tại include/vnt_ep.h, cần đối chiếu khi có bộ header chuẩn. |
| §8–9 | Giữ cú pháp khai báo tương thích §8.4 và thêm CVNSS4.0, hàm thực thi, nhánh, vòng lặp và FFI scalar. Kiểm tra chữ ký qua ffi-check, kiểm tra bố cục struct của EP qua static_assert. Chưa hiện thực đầy đủ kiểu con trỏ và mẫu SGEMM §9.3. |
| §10 | Có NFC, tách theo từ điển, ID từ vựng, BIO một cụm hoặc từ điển nhiều nhãn, JSONL, CoNLL, chuẩn hóa bản chép lời, WER. vi-bpe-32k cần tokenizer.json do người dùng cung cấp. Không gắn nhãn BPE cho ID băm. |
| §11–14 | Có compiler AOT và MLIR số học, chưa có dialect riêng cho toàn bộ ngôn ngữ, package manager, formatter, linter hay bộ kiểm FFI tổng quát. Chưa đo 60% đỉnh SIMD hay độ chính xác so với BitNet. |

## Bộ nhớ và phép đo

Với E = K × N, dữ liệu hai plane dùng `2 × ceil(E / 8)` byte, scale FP16 thêm `2 × ceil(K / G) × N` byte. Ví dụ K = N = 4096 và G = 64, FP32 dùng 64 MiB, VNT dùng 4,5 MiB kể cả scale. Tỷ lệ giảm là 92,97% cho trọng số. Tổng RAM ứng dụng còn phụ thuộc KV cache, tensor trung gian, chỉ mục, runtime, prepack và page cache.

Chạy trên Linux x86-64, AMD EPYC 9V74, Python 3.12, GCC 14, 22/12/2026. Kết quả một lần chạy, chưa phải đánh giá trên nhiều máy.

| Kiểm tra | Kết quả |
|---|---|
| `python3 tests/l1_test.py --large` | Đủ 15 tình huống §11.2 của bộ kiểm nội bộ, thêm 5 trường hợp biên. PERF-01 ghi và đọc lại tệp 2.147.483.936 byte, một tensor U8 2 GiB. Đỉnh RSS của tiến trình Python 14.976 KiB, khoảng 14,6 MiB, 14,83 giây tính cả ghi, đọc và xác minh. |
| `python3 tests/kernel_test.py build/libvnt.so build/avx2.so build/scalar.so` | 9 shape × 3 group, A ngẫu nhiên seed 42, đầu ra FP32 khớp byte với đường scalar L1, kiểm tra làm tròn FP16. Chưa đo NEON trên thiết bị ARM. |
| `node tests/frontend.js` | 23 phép thử tích hợp của bộ chuyển đổi. AST ví dụ §8.4 và bản CVNSS khớp nhau sau khi quy về cùng giá trị trường license. Bản tham chiếu giữ nguyên Apache-2.0 của ví dụ trong đặc tả, bản chạy thử dùng MIT. Có test âm và kiểm tra thực thi. |
| `build/abi` | Version, tham số, OOM, capability, compile, run và giải phóng. Kiểm tra cấp phát theo callback, số handle còn lại bằng 0. Chưa có bộ fixture ngoài để công nhận ABI đầy đủ. |
| `make ort` | Thư viện ORT 1.21.0 dùng header API 20. Nạp domain và chạy MatMulTernary trên đồ thị ONNX với x = [8,2], w = [1,−1], scale = 0,5 cho kết quả 3. Ngày 23/12/2026, kiểm thêm hai đồ thị riêng. Tokenize chuẩn hóa Bến Tre từ dấu kết hợp rồi trả ba ID gồm dấu chấm, EmbeddingLookup khớp cả 6 giá trị FP16 trên ba hàng truy vấn. |

Reader băm theo khối 1 MiB. Bộ nhớ phụ thuộc số descriptor và kích thước metadata. Bộ lượng tử hóa giữ tối đa G hàng mỗi lượt, chi phí O(GN) số và con trỏ Python. Dữ liệu đầu vào là ma trận thô 2D, N ≤ 65536. Dùng tệp tạm cho hai plane và scale. Group auto quét ba lần rồi lượng tử hóa với group có MSE thấp nhất, ưu tiên group lớn nếu hòa. Không quy số đo RSS reader thành RAM lúc lượng tử hóa hay suy luận LLM.

## Bổ sung cho 0.1.1

Bản thử nghiệm này có bộ gán nhãn nhiều thực thể theo từ điển. Trên PC, chương trình giữ cây tiền tố của từ điển và dữ liệu của một dòng. Bộ nhớ phụ thuộc số tiền tố, độ dài dòng và số token. Xem [định dạng và giới hạn](language.md#gán-nhãn-theo-từ-điển). Kiểm thử đối chiếu bộ gán nhãn JavaScript với bản native nằm ở tests/bio_test.py. Bộ kiểm trình duyệt mở cả hai trang ngoại tuyến, thử tải JSONL, CoNLL và chạy lại mã VNT xuất ra.

## Giao tiếp native

- [vnt.h](../include/vnt.h) dùng C ABI, máy 64 bit, dữ liệu row-major, buffer liên tục đúng kích thước, không alias, scale binary16 theo byte order máy. Các con trỏ thuộc bên gọi, phải hợp lệ trong suốt lần gọi. vnt_mm không nhận độ dài byte của A và C, host chịu trách nhiệm kiểm tra trước. vnt_tokens trả số ID khi out là null, trả −1 nếu sai đầu vào, −2 khi thiếu dung lượng. Không chuyển ngoại lệ C++ qua C.
- [vnt_ep.h](../include/vnt_ep.h) xuất duy nhất VntEpGetApi ở thư viện EP, từ chối ABI khác 1 và host ORT ngoài 16–20. Compile nhận một op mỗi context. Với MatMulTernary, đầu vào tuần tự là A, pos, neg, scale. Với EmbeddingLookup thay A bằng ID u32, m là số ID, k là số dòng bảng. Tokenize nhận một chuỗi UTF-8, trả ID u32 theo vi-words-v1. Giải phóng context, EP và factory sau khi hoàn thành mọi lệnh chạy. Nếu Init lỗi, host cần chọn CPU hoặc dừng với lỗi. Chưa có cơ chế tự chia graph và fallback trong ORT.
- [ort.cpp](../src/ort.cpp) xuất RegisterCustomOps cho CPUExecutionProvider. MatMulTernary dùng A/C FP32, hai plane u8, scale f16 và các thuộc tính nguyên M, K, N, group_size, transB. Tokenize nhận văn bản và tên tokenizer dưới dạng hai tensor chuỗi mỗi tensor một phần tử. EmbeddingLookup nhận ID u32 một chiều, hai plane, scale và thuộc tính K, N, group_size. Dữ liệu model phải được kiểm ở bước nạp L1 trước khi truyền sang ORT.
- [ORT Plugin EP](https://onnxruntime.ai/docs/execution-providers/plugin-ep-libraries/usage.html) đòi hai export CreateEpFactories và ReleaseEpFactory. [OrtEpApi](https://onnxruntime.ai/docs/api/c/struct_ort_ep_api.html) có từ 1.22, ngoài dải §7. Không đưa DLL VNT ABI 1 vào RegisterExecutionProviderLibrary. Adapter Plugin EP chính thức là phần còn mở.

## Lệnh kiểm chứng trên Linux

```sh
make -j2 check
make large
make rust
python3 tools/sample.py
node vntc.js build examples/model.vnts --model build/demo.vnt -o build/model
./build/model
python3 -m pip install mojo==1.3.0
mojo build bindings/demo.mojo -Xlinker -Lbuild -Xlinker -lvnt -o build/mojo-client
LD_LIBRARY_PATH=build build/mojo-client
```

Mojo gọi trực tiếp phiên bản ABI và phép tích của 8 bit qua [external_call](https://mojolang.org/docs/manual/interop/libraries/). Rust kiểm tra phép nhân và tokenizer. Windows dùng MSVC mặc định, đường scalar để tương thích CPU x64. Tùy chọn VNT_CLANG=1 cho clang-cl chưa nằm trong bộ kiểm Windows. GCC hỗ trợ OpenMP qua CXXFLAGS="-O2 -fopenmp". Giữ -ffp-contract=off, không dùng -ffast-math khi kiểm bit-exact.

Để chạy lại thử nghiệm ONNX trên Linux, đặt ORT_INCLUDE tới thư mục chứa onnxruntime_c_api.h, onnxruntime_cxx_api.h, onnxruntime_cxx_inline.h và onnxruntime_float16.h từ [bản v1.20.1](https://github.com/microsoft/onnxruntime/tree/v1.20.1/include/onnxruntime/core/session). Cài thư viện chia sẻ tương thích và khai báo đường dẫn nếu cần.

```sh
make ort ORT_INCLUDE=/opt/ort/include ORT_LIB="-L/opt/ort/lib -lonnxruntime"
```

Các tệp mà trang thực hành sử dụng nằm trong docs. Sau khi sửa ví dụ trong examples, chạy `node tools/examples.js` để đồng bộ bản ngoại tuyến. Xem [lịch sử kiểm thử](https://github.com/Base27-CVNSS/VNT/actions/workflows/test.yml) để đối chiếu bản dựng theo commit.
