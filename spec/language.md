# Ngôn ngữ VNT · Hồ sơ CVNSS4.0 phiên bản 0.1

Tệp nguồn `.vnts` là UTF-8, phân biệt hoa thường. Bộ chuyển đổi [CVNSS audit-safe 5.0.0](../docs/cvnss.js) được giữ nguyên. Cách chọn từ tiếng Việt cho từng cấu trúc và dấu nối gạch dưới là quy ước của dự án. Bộ chuyển đổi có 56 nhóm mã nhiều nghĩa. Lexer nhận đúng mã đã tạo từ bảng cố định, giữ nguyên chuỗi và chú thích, chuẩn hóa NFC tên định danh. Tên kỹ thuật vẫn dùng được để đọc tài liệu và nhận ví dụ §8.4. Tránh dùng tên từ khóa làm tên biến.

## Từ khóa và tên hàm

| Quốc ngữ | CVNSS4.0 | Tên kỹ thuật |
|---|---|---|
| toán tử | `tolj_tuv` | `op` |
| gói | `goij` | `artifact` |
| kiểu | `ciwq` | `type` |
| hằng | `hagk` | `const` |
| dùng | `zugl` | `import` |
| khi | `ki` | `where` |
| hàm | `haml` | `fn` |
| chính | `chihj` | `main` |
| đặt | `dath` | `let` |
| nếu | `neub` | `if` |
| khác | `kac` | `else` |
| cho | `cho` | `for` |
| trong | `trogp` | `of` |
| in | `in` | `print` |
| trả | `traz` | `return` |
| đúng | `dugj` | `true` |
| sai | `sai` | `false` |
| ngoài | `wojl` | `extern` |
| chuỗi | `chujg` | `text` |
| số | `sob` | `number` |
| đúng sai | `dugj_sai` | `bool` |
| tam phân | `tam_fany` | `Ternary` |
| tách | `takj` | `tokenize` |
| nối | `noib` | `join` |
| đếm | `demb` | `len` |
| nhãn | `nhans` | `label` |
| mã | `mas` | `ids` |
| chuẩn | `chalq` | `norm` |
| nhỏ | `nhoz` | `lower` |
| đổi | `doiq` | `cvss` |
| lỗi | `loig` | `wer` |
| tích | `tikj` | `dot` |
| ba | `ba` | `trit` |
| đọc | `docr` | `input` |
| tìm | `timl` | `contains` |
| nói | `noij` | `speech` |
| lời | `loik` | `prompt` |
| nhóm | `nhomj` | `group` |
| nhân | `nhany` | `linear` |

## Ngữ pháp rút gọn

```ebnf
file     = { op | artifact | alias | constant | use | function | foreign } ;
op       = "tolj_tuv", id, parameters, "->", type, [ "ki", constraint, {",", constraint} ], ";" ;
artifact = "goij", id, "{", { id, ":", value, ";" }, "}" ;
alias    = "ciwq", id, "=", type, ";" ;
constant = "hagk", id, [":", type], "=", uint, ";" ;
use      = "zugl", id, {"::", id}, ";" ;
function = "haml", ("chihj", "(", ")" | id, parameters, "->", type), block ;
foreign  = "wojl", '"C"', "{", { "haml", id, parameters, "->", "sob", ";" }, "}" ;
parameters = "(", [ id, ":", type, { ",", id, ":", type } ], ")" ;
block    = "{", { statement }, "}" ;
statement = "dath", id, [":", type], "=", expression, ";"
          | "in", "(", expression, ")", ";"
          | "neub", expression, block, [ "kac", block ]
          | "cho", id, "trogp", expression, block
          | "traz", expression, ";" ;
expression = primary, { operator, primary } ;
primary  = string | number | "dugj" | "sai" | id | "-", primary
         | id, "(", [ expression, { ",", expression } ], ")"
         | "[", [ expression, { ",", expression } ], "]"
         | "(", expression, ")" ;
```

Tên bắt đầu bằng chữ hoặc dấu gạch dưới, cho phép chữ số và dấu kết hợp tiếp theo. Chuỗi dùng dấu nháy kép và mã thoát JSON. Chú thích `//` hoặc `/* ... */`. Ưu tiên từ cao xuống thấp là dấu âm đơn, nhân chia và chia dư, cộng trừ, so sánh. Phép cùng mức kết hợp trái. Chia cho 0 báo lỗi. So sánh bằng kiểm tra từng phần tử của hai danh sách cùng kiểu.

Tên hàm phải khai báo trước nơi gọi. Hàm trả giá trị kết thúc bằng `traz`, không đệ quy. Hàm chính không tham số, không kiểu trả về. Biến bất biến theo khối. `sob` là số binary64, `tam_fany` nhận −1/0/1 qua `ba`, `chujg` là chuỗi, `dugj_sai` là logic, Vector chứa số và Tokens chứa chuỗi. Mảng số dùng dấu ngoặc vuông. Tham số FFI trong hồ sơ này dùng `sob` tương ứng C double. Không cho phép pointer tùy ý trong thân VNT. Chỉ liên kết thư viện tin cậy với chữ ký đúng.

Khai báo L1 và L2 nhận Tensor, TernaryWeight, Scale, BitPlane, SimdVector cùng các tên kiểu §8.3. Xem hai chương trình [CVNSS](../examples/schema.vnts) và [tương thích §8.4](../examples/reference.vnts). Kiểm tra kiểu phát hiện tham số trùng, group ngoài tập 32/64/128, biến chưa ràng buộc trong điều kiện, quan hệ shape theo K của MatMulTernary, sai format và chính sách checksum. Điều kiện được ghi vào AST. Chưa có bộ giải ràng buộc đại số tổng quát hay sinh kernel từ khai báo op. `zugl` ghi đường dẫn vào AST, các hàm chuẩn có sẵn, chưa có trình nạp module ngoài.

## Thư viện chuẩn

| Lời gọi | Kết quả |
|---|---|
| `docr()` | Một dòng UTF-8 hiện hành. Chế độ batch gọi lại chương trình cho từng dòng |
| `chalq(s)`, `nhoz(s)` | NFC, chữ thường. Native hỗ trợ tập chữ tiếng Việt cho đổi hoa thường |
| `doiq("Tiếng Việt")` | Chuyển chuỗi hằng thành CVNSS ở bước biên dịch |
| `takj(s, "Bến Tre\|Việt Nam")` | Tách dấu câu và ghép cụm dài nhất trong từ điển, tối đa 8 token. Từ điển tùy chọn |
| `nhans(ds, "Bến Tre", "LOC")` | BIO trên dãy token chưa ghép, khớp đúng hoa thường, không chồng lấn |
| `mas(ds, vocab)` | ID từ 1 theo thứ tự từ vựng phân cách bằng dấu gạch đứng. Từ lạ trả 0. Khi bỏ vocab dùng FNV-1a 32 bit trên UTF-8, có khả năng trùng |
| `loik(task, text)` | Nối chỉ dẫn và nội dung bằng xuống dòng |
| `noib(ds, sep)`, `demb(x)`, `timl(s, t)` | Ghép token, đếm phần tử hoặc điểm mã Unicode, tìm chuỗi con |
| `loig(ref, hyp)` | Khoảng cách Levenshtein chia số token chuẩn. Giới hạn 10 triệu ô, bộ nhớ một hàng, từ chối câu chuẩn rỗng |
| `noij(s)` | Chuẩn hóa NFC và khoảng trắng cho đầu vào TTS |
| `tikj(x, w)` | Tích vô hướng, yêu cầu w chỉ chứa −1/0/1 |
| `nhany(x)` | AOT nhân vector x với ma trận L1 đã nhúng qua --model |

## Gán nhãn theo từ điển

Mỗi dòng từ điển gồm mã nhãn và cụm từ, ngăn cách bằng tab hoặc khoảng trắng. Mã mở đầu bằng chữ cái in hoa ASCII, có tối đa 32 ký tự thuộc nhóm A–Z, 0–9, gạch nối và gạch dưới. Dành riêng O cho token ngoài thực thể. Mỗi cụm dài từ 1 đến 32 token. Chuẩn hóa NFC trước khi khớp. Hai nhãn khác nhau cho cùng dãy token gây lỗi. Duyệt từ trái sang phải, chọn cụm dài nhất, phân biệt hoa thường và bỏ qua phần đã gán. Ví dụ [bio.vnts](../examples/bio.vnts) dùng cú pháp CVNSS4.0.

~~~vnt
haml chihj() {
  dath ds = takj("Long Ngo về Bến Tre.");
  in(nhans(ds, "PER\tLong Ngo\nLOC\tBến Tre"));
}
~~~

Kết quả là **B-PER | I-PER | O | B-LOC | I-LOC | O**. Quy tắc này hỗ trợ tiền gán nhãn, cần người đọc kiểm tra các trường hợp tên trùng hoặc thay đổi nghĩa theo ngữ cảnh.

Trên trình duyệt, mỗi ô nhận tối đa 64 KiB UTF-8. Kết quả tải xuống gồm toàn bộ dữ liệu hợp lệ. Màn hình hiển thị tối đa 20 dòng và dừng trước câu dài hơn 1.500 token. Công cụ vnt-bio trên PC nhận tối đa 1 MiB từ điển và 1 MiB mỗi dòng đầu vào. Cả hai dùng LF hoặc CRLF. Đầu vào UTF-8 có thể có BOM ở đầu tệp. Nếu vnt-bio báo lỗi sau khi ghi một phần, bỏ phần kết quả đó và chạy lại sau khi sửa dữ liệu.

- JSONL có một đối tượng mỗi dòng, đánh số từ 1. Trường text giữ câu nguồn, tokens là mảng token NFC và labels là mảng BIO cùng chiều dài. Dòng rỗng tạo hai mảng rỗng.
- CoNLL hai cột dùng tab giữa token và nhãn, dòng trống ngăn câu. Từ chối token chứa ký tự điều khiển ASCII. Dạng này không lưu khoảng trắng gốc.
- Lệnh vntc batch vẫn ghi đầu ra chung của chương trình trong trường output. Dùng vnt-bio khi cần hai mảng riêng.

## Kiểm tra FFI

Lệnh sau yêu cầu trình biên dịch C++17 và header tương thích C++ khai báo các hàm C. Chỉ dùng header từ nguồn tin cậy.

~~~sh
node vntc.js ffi-check examples/ffi.vnts bindings/double.h
~~~

Trình biên dịch đối chiếu kiểu trả về và tham số double của từng khai báo ngoài qua static_assert. Bước này không liên kết hay chạy thư viện, không xác minh tệp nhị phân thực tế. Bộ kiểm ABI riêng trong tests/abi.cpp đối chiếu kích thước, căn hàng và vị trí trường trên PC 64 bit.

## Các đường thực thi

- `check` và `ast` phân tích đệ quy, kiểm tra ngữ nghĩa và xuất JSON. `run` và trang web duyệt AST có giới hạn bước, không dùng eval. `batch` giữ từng dòng trong bộ nhớ. Tránh dòng quá dài. Đầu ra lệnh in có dấu phân cách để rà soát. Dùng vnt-bio --conll để xuất hai cột.
- `emit` sinh C++17. `build` gọi MSVC hoặc GCC/Clang, xóa mã trung gian khi hoàn tất. `llvm` dùng Clang để xuất LLVM IR qua C++ cho chương trình thông thường. `--link` thêm đối tượng native. Tệp C++ sinh ra dùng include/vnt_std.hpp. Với `--model` cần cả src/kernel.cpp và vnt.h.
- `mlir` sinh trực tiếp dialect LLVM của MLIR cho phép toán số hữu hạn, biến, vector, cộng, trừ, nhân và tích với trọng số tam phân hằng trong hàm chính. Chỉ dùng với giá trị trung gian hữu hạn, chưa có kiểm tra tràn ở backend này. Không hỗ trợ xử lý chuỗi hay nhánh ở đường MLIR. Ví dụ chạy trên Ubuntu với MLIR 18 và Clang.

```sh
node vntc.js mlir examples/linear.vnts -o linear.mlir
mlir-translate-18 --mlir-to-llvmir linear.mlir -o linear.ll
clang linear.ll src/print.c -o linear
./linear
```

Kết quả là 4. Trọng số 0 không phát phép nhân, ±1 chuyển thành cộng và trừ. Đây là đường kiểm chứng mã máy cho tập con số học.
