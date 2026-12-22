# VNT: ĐẶC TẢ KỸ THUẬT TOÀN DIỆN CHO NGÔN NGỮ BIÊN DỊCH HƯỚNG TERNARY INFERENCE

**Số hiệu tài liệu:** VNT-SPEC-001 v1.0
**Loại tài liệu:** Đặc tả kỹ thuật (Technical Specification)
**Trạng thái:** Frozen — Phiên bản 1.0
**Ngày phát hành:** 2026-12-21
**Cấu trúc tuân thủ:** ISO/IEC Directives, Part 2 (Edition 9.0, 2021-05)
**Ngôn ngữ:** Tiếng Việt (bản gốc)

---

## LỜI NÓI ĐẦU

VNT (VN-Ternary) là ngôn ngữ lập trình biên dịch AOT (Ahead-Of-Time) được thiết kế chuyên biệt cho ternary inference — một miền tính toán nơi trọng số mô hình được lượng tử hóa về tập giá trị tam phân {−1, 0, +1}. VNT kế thừa hệ sinh thái C/C++ thông qua FFI (Foreign Function Interface), áp dụng triết lý tối ưu hóa bộ nhớ của Rust, và bản địa hóa tiếng Việt như một công dân hạng nhất trong toàn bộ hệ sinh thái ngôn ngữ.

Tài liệu này là đặc tả kỹ thuật toàn diện đầu tiên của VNT, hợp nhất các quyết định thiết kế đã được đóng băng (frozen) trong phiên bản 1.0, bao gồm: định dạng artifact L1, giao diện lập trình ứng dụng (API) cho lớp L2–L4, hệ thống kiểu của ngôn ngữ, cơ chế FFI, và kiến trúc runtime. Tài liệu được soạn thảo tuân theo các nguyên tắc cấu trúc của ISO/IEC Directives, Part 2, nhằm đảm bảo tính chính xác, khả năng kiểm chứng, và tính nhất quán trong toàn bộ hệ sinh thái.

**Định vị một dòng:** *VNT là ngôn ngữ biên dịch AOT cho ternary inference, kế thừa C/C++ qua FFI, tối ưu hóa bộ như Rust, và bản địa hóa cho tiếng Việt — nơi runtime, ONNX, lượng tử hóa và tam phân hợp nhất thành một hợp đồng ngôn ngữ–runtime byte-level.*

---

## 1. PHẠM VI (SCOPE)

### 1.1. Đối tượng áp dụng

Tài liệu này quy định:

a) Kiến trúc tổng thể của hệ thống VNT, bao gồm mô hình bốn lớp L1–L4 và kiến trúc ứng dụng A/B/C/D.

b) Đặc tả byte-level của định dạng artifact L1 (`.vnt`), bao gồm header, tensor directory, metadata, mã hóa bit-plane, checksum, và trailer.

c) Đặc tả giao diện lập trình ứng dụng (API) cho lớp L2 (custom op schema), lớp L3 (kernel SIMD), và lớp L4 (plugin Execution Provider).

d) Cú pháp và hệ thống kiểu của ngôn ngữ VNT cho các khai báo L1/L2.

e) Cơ chế FFI (Foreign Function Interface) giữa VNT và C/C++.

f) Các yêu cầu về bản địa hóa tiếng Việt trong hệ sinh thái VNT.

g) Quy trình kiểm thử conformance và các tiêu chí chấp nhận.

### 1.2. Đối tượng không thuộc phạm vi

Tài liệu này **không** quy định:

a) Chi tiết hiện thực của trình biên dịch (compiler implementation) cho từng nền tảng cụ thể.

b) Giao thức mạng hoặc giao diện người dùng của các ứng dụng VNT.

c) Quy trình huấn luyện (training) mô hình ternary — VNT chỉ quan tâm đến inference.

d) Các định dạng mô hình không phải `.vnt` (ví dụ: GGUF, safetensors, ONNX).

### 1.3. Tài liệu viện dẫn (Normative References)

Các tài liệu sau được viện dẫn trong văn bản và là không thể thiếu cho việc áp dụng tài liệu này:

| Số hiệu | Tiêu đề | Trạng thái |
|---|---|---|
| VNT-L1-BIN v1.0 | Đặc tả định dạng nhị phân L1 `.vnt` | Frozen |
| VNT-EP-ABI v1.0 | C ABI cho plugin EP Lớp 4 | Frozen |
| VNT-GRAMMAR v0.1 | Grammar EBNF cho VNT L1/L2 | Draft |
| VNT-CONFORMANCE v1.0 | Bộ kiểm thử conformance L1 | Frozen |
| ISO/IEC Directives, Part 2 (2021) | Principles and rules for the structure and drafting of ISO and IEC documents | Published |
| RFC 2119 | Key words for use in RFCs to Indicate Requirement Levels | Published |

---

## 2. THUẬT NGỮ VÀ ĐỊNH NGHĨA (TERMS AND DEFINITIONS)

### 2.1. Thuật ngữ chung

| Thuật ngữ | Định nghĩa |
|---|---|
| **AOT (Ahead-Of-Time)** | Phương thức biên dịch trong đó mã nguồn được chuyển đổi thành mã máy đích trước khi chương trình được thực thi. |
| **Artifact** | Tập tin nhị phân `.vnt` chứa trọng số đã lượng tử hóa, metadata, và checksum. Artifact là dữ liệu, không phải mã. |
| **Bit-plane** | Hai mặt phẳng bit (`pos` và `neg`) mã hóa trọng số ternary: bit trong `pos_plane` = 1 khi trọng số là +1; bit trong `neg_plane` = 1 khi trọng số là −1. |
| **Core engine** | Bốn lớp L1–L4 tạo thành ternary inference engine bất biến của VNT. |
| **EP (Execution Provider)** | Backend thực thi trong ONNX Runtime. VNT cung cấp một plugin EP cho ternary inference. |
| **FFI (Foreign Function Interface)** | Cơ chế cho phép mã VNT gọi hàm được viết bằng ngôn ngữ khác (C/C++) thông qua ABI (Application Binary Interface) chuẩn. |
| **Group size** | Số lượng trọng số được chia sẻ một giá trị scale trong quá trình lượng tử hóa. |
| **mpGEMM** | Mixed-precision General Matrix Multiplication — phép nhân ma trận tổng quát với độ chính xác hỗn hợp. |
| **Ternary** | Tập giá trị tam phân {−1, 0, +1}. Trong VNT, ternary là kiểu nguyên thủy (primitive type), không phải kiểu mô phỏng. |
| **TernaryWeight** | Kiểu dữ liệu biểu diễn tensor trọng số ternary, bao gồm shape và group_size. |
| **VNT** | Ngôn ngữ lập trình biên dịch AOT cho ternary inference, được định nghĩa trong tài liệu này. |

### 2.2. Quy ước ngôn ngữ

Tài liệu này sử dụng các từ khóa theo RFC 2119:

- **MUST** / **BẮT BUỘC**: Yêu cầu tuyệt đối. Không được vi phạm trong bất kỳ hoàn cảnh nào.
- **MUST NOT** / **KHÔNG ĐƯỢC**: Cấm tuyệt đối.
- **SHOULD** / **NÊN**: Khuyến nghị mạnh. Có thể bỏ qua nếu có lý do chính đáng, nhưng phải hiểu rõ hệ quả.
- **SHOULD NOT** / **KHÔNG NÊN**: Phản khuyến nghị mạnh.
- **MAY** / **CÓ THỂ**: Tùy chọn. Không bắt buộc.

### 2.3. Quy ước kỹ thuật

- **Endianness:** Mọi trường đa byte trong header và descriptor là **little-endian** (LE), trừ khi được ghi rõ là big-endian (BE).
- **Bit numbering:** Bit trong byte được đánh số **LSB-first** (bit 0 là bit thấp nhất).
- **Alignment:** Mọi vùng dữ liệu tensor phải được căn chỉnh theo bội số của **64 byte**.
- **Offset:** Mọi offset được tính từ byte đầu tiên của file (offset 0).

---

## 3. KIẾN TRÚC TỔNG THỂ (OVERALL ARCHITECTURE)

### 3.1. Mô hình bốn lớp L1–L4

VNT được xây dựng quanh một **ternary inference engine** gồm bốn lớp bất biến. Bốn lớp này tạo thành **core engine** — phần không thay đổi giữa các ứng dụng VNT.

```
┌─────────────────────────────────────────────────────────────┐
│  LỚP 4 — Plugin EP / ORT glue (Rust hoặc C++)               │
│    Đăng ký EP · nhận subgraph · quản lý buffer · ABI        │
├─────────────────────────────────────────────────────────────┤
│  LỚP 3 — Kernel SIMD (C++/intrinsics)                       │
│    mpGEMM ternary · bit-sliced masks · NEON/AVX             │
├─────────────────────────────────────────────────────────────┤
│  LỚP 2 — Custom op schema (Rust/C++)                        │
│    MatMulTernary · schema · validation · prepack            │
├─────────────────────────────────────────────────────────────┤
│  LỚP 1 — Định dạng bit-plane (artifact)                     │
│    Model đã pack · scale FP16 · metadata · checksum         │
└─────────────────────────────────────────────────────────────┘
```

**Bất biến:** L1–L4 là **core engine** không đổi. Mọi thay đổi phá vỡ tương thích trong bốn lớp này phải tuân theo chính sách phiên bản được quy định trong §12.

### 3.2. Kiến trúc ứng dụng A/B/C/D

Khi đóng gói thành ứng dụng hoàn chỉnh, bốn lớp L1–L4 trở thành **core engine** nằm dưới cùng. Ứng dụng bọc thêm các lớp phía trên và các lớp vận hành xung quanh:

```
┌─────────────────────────────────────────────────────────────┐
│  LỚP A — Giao diện người dùng / API service                 │
│    GUI · CLI · REST/gRPC · chat UI · web app                │
├─────────────────────────────────────────────────────────────┤
│  LỚP B — Điều phối ứng dụng (application orchestration)     │
│    Session manager · scheduler · request queue · auth ·     │
│    config · telemetry · logging · error handling            │
├─────────────────────────────────────────────────────────────┤
│  LỚP C — Quản lý mô hình (model management)                 │
│    Registry · loader · versioning · cache · tokenizer ·     │
│    prompt template · preprocessing                          │
├─────────────────────────────────────────────────────────────┤
│  ═══════════ ONNX RUNTIME (framework host) ═══════════      │
│  ┌───────────────────────────────────────────────────────┐  │
│  │  LỚP 4 — Plugin EP / ORT glue (Rust hoặc C++)         │  │
│  ├───────────────────────────────────────────────────────┤  │
│  │  LỚP 3 — Kernel SIMD (C++/intrinsics)                 │  │
│  ├───────────────────────────────────────────────────────┤  │
│  │  LỚP 2 — Custom op schema (Rust/C++)                  │  │
│  ├───────────────────────────────────────────────────────┤  │
│  │  LỚP 1 — Định dạng bit-plane (artifact)               │  │
│  └───────────────────────────────────────────────────────┘  │
│  ═══════════════════════════════════════════════════════    │
├─────────────────────────────────────────────────────────────┤
│  LỚP D — Nền tảng (OS · CPU · GPU · bộ nhớ · filesystem)    │
└─────────────────────────────────────────────────────────────┘
```

**Vai trò của từng lớp khi thành ứng dụng:**

| Lớp | Trong ứng dụng, nó là gì | Ai tạo ra / khi nào |
|---|---|---|
| **Lớp 1** | File artifact mô hình (`.vnt`). Được tạo **offline** bởi công cụ lượng tử hóa. | Tool offline (`vnt-quantize`): quantize → pack → scale → ghi file |
| **Lớp 2** | Đăng ký toán tử khi khởi tạo session: `Ort::CustomOpDomain`, schema `MatMulTernary`. | Khởi tạo app / session (một lần) |
| **Lớp 3** | Thư viện động/tĩnh (`libvnt_kernels.so/.dll/.dylib`) chứa kernel NEON/AVX2/AVX-512 + scalar fallback. | Biên dịch cùng app, ship kèm |
| **Lớp 4** | Plugin EP (`libvnt_ep.so/.dll/.dylib`) được ORT nạp qua Plugin-EP C ABI. | Ship kèm app, nạp khi tạo session |

Điểm quan trọng: **Lớp 1 là dữ liệu (artifact), Lớp 2–4 là mã (code)**. Ứng dụng phải ship cả hai.

### 3.3. Luồng chạy thực tế trong ứng dụng

**Giai đoạn chuẩn bị (offline, không thuộc app):**
```
Model gốc (FP16/FP32) → vnt-quantize → pack bit-plane → model.vnt + metadata
```

**Giai đoạn khởi động app:**
```
1. App đọc config → chọn model, chọn backend (ternary EP / CPU EP fallback)
2. Tạo Ort::Env, Ort::SessionOptions
3. Nạp Plugin EP (Lớp 4) → ORT gọi EP để nhận subgraph
4. Đăng ký custom op domain (Lớp 2)
5. Session load model.vnt (Lớp 1) → EP prepack trọng số
```

**Giai đoạn suy luận (mỗi request):**
```
UI/API (Lớp A) → orchestrator (Lớp B) → tokenizer/preprocess (Lớp C)
   → Ort::Session::Run()
      → ORT chọn EP (Lớp 4)
      → EP gọi kernel SIMD (Lớp 3)
      → kernel đọc bit-plane (Lớp 1) đã prepack
   → postprocess → trả kết quả
```

---

## 4. LỚP 1 — ĐỊNH DẠNG BIT-PLANE (`.vnt`)

### 4.1. Cấu trúc tổng thể file

```
┌──────────────────────────────────────────────────────────┐
│ 0                    File Header (64 B)                  │
├──────────────────────────────────────────────────────────┤
│ 64                   Tensor Directory (128 B × N)        │
├──────────────────────────────────────────────────────────┤
│ dir_end → pad to 64                                       │
├──────────────────────────────────────────────────────────┤
│ metadata_offset       Metadata Block (CBOR)              │
├──────────────────────────────────────────────────────────┤
│ data_offset → pad to 64                                   │
├──────────────────────────────────────────────────────────┤
│                       Tensor Data Region                 │
│                       (mỗi tensor align 64 B)            │
├──────────────────────────────────────────────────────────┤
│ checksum_offset       Checksum Table (32 B × N)          │
├──────────────────────────────────────────────────────────┤
│ file_size − 64        File Trailer (64 B)                │
└──────────────────────────────────────────────────────────┘
```

**Bất biến:**
- `data_offset` phải là bội số của 64.
- Mỗi `data_offset` của từng tensor phải là bội số của 64.
- `checksum_offset` và vị trí trailer phải nằm trong `[data_end, file_size)`.
- Trailer là **bắt buộc** trong v1.

### 4.2. File Header (64 byte)

| Offset | Size | Field | Type | Giá trị / Ràng buộc |
|---:|---:|---|---|---|
| 0 | 4 | `magic` | ASCII | `"VNTT"` = `56 4E 54 54` |
| 4 | 2 | `version_major` | u16 | v1 = `0x0001` |
| 6 | 2 | `version_minor` | u16 | v1.0 = `0x0000` |
| 8 | 4 | `flags` | u32 | xem §4.2.1 |
| 12 | 4 | `tensor_count` | u32 | N, số descriptor |
| 16 | 8 | `directory_offset` | u64 | must = 64 |
| 24 | 8 | `metadata_offset` | u64 | bội số 64 |
| 32 | 8 | `metadata_length` | u64 | byte |
| 40 | 8 | `data_offset` | u64 | bội số 64 |
| 48 | 8 | `file_size` | u64 | tổng kích thước file |
| 56 | 8 | `header_crc64` | u64 | CRC-64/ECMA của byte `[0, 56)` |

#### 4.2.1. File Flags (u32)

| Bit | Tên | Ý nghĩa |
|---:|---|---|
| 0 | `HAS_METADATA` | 1 = có metadata block |
| 1 | `CBOR_METADATA` | 1 = CBOR; 0 = JSON (chỉ khi bit 0 = 1) |
| 2 | `STRICT_MUTEX` | 1 = reader **must** từ chối nếu `pos & neg ≠ 0` |
| 3 | `BIG_ENDIAN_DATA` | 1 = dữ liệu tensor là big-endian; 0 = little-endian |
| 4–31 | reserved | **must = 0**; reader **should** bỏ qua |

### 4.3. Tensor Directory (128 byte × N)

Directory bắt đầu tại offset 64, gồm `tensor_count` descriptor, mỗi descriptor **128 byte**, liền nhau.

#### 4.3.1. Tensor Descriptor

| Offset | Size | Field | Type | Ghi chú |
|---:|---:|---|---|---|
| 0 | 2 | `name_len` | u16 | 0..32, số byte hợp lệ của `name` |
| 2 | 2 | `dtype` | u16 | xem §4.3.2 |
| 4 | 4 | `rank` | u32 | 0..8 |
| 8 | 8 | `data_offset` | u64 | phải align 64 |
| 16 | 8 | `data_size` | u64 | số byte vùng dữ liệu |
| 24 | 8 | `element_count` | u64 | số phần tử logic |
| 32 | 4 | `group_size` | u32 | 0 nếu không phải TERNARY |
| 36 | 4 | `flags` | u32 | xem §4.3.3 |
| 40 | 32 | `dims` | u32 × 8 | `dims[0..rank-1]`, row-major |
| 72 | 4 | `scale_index` | u32 | index tensor scale; `0xFFFFFFFF` nếu không có |
| 76 | 4 | `reserved0` | u32 | must = 0 |
| 80 | 16 | `reserved1` | bytes | must = 0 |
| 96 | 32 | `name` | char[32] | UTF-8, zero-padded; hợp lệ `name_len` byte |

#### 4.3.2. Dtype Codes

| Code | Tên | Kích thước phần tử | Ghi chú |
|---:|---|---:|---|
| `0x0001` | `TERNARY` | 2 bit (2 plane) | bit-plane pair |
| `0x0002` | `FP16_SCALE` | 2 byte | IEEE-754 binary16 |
| `0x0003` | `FP32` | 4 byte | IEEE-754 binary32 |
| `0x0004` | `U8_RAW` | 1 byte | dữ liệu thô |
| `0x0005` | `INT8` | 1 byte | dự phòng |
| `0x8000–0xFFFF` | vendor | — | dành riêng |

Reader **must** từ chối dtype lạ (không thuộc bảng trên và không phải vendor đã đăng ký).

#### 4.3.3. Tensor Flags (u32)

| Bit | Tên | Ý nghĩa |
|---:|---|---|
| 0 | `HAS_SCALE` | 1 = `scale_index` hợp lệ |
| 1–4 | `GROUP_AXIS` | 0..7 = trục nhóm; `0xF` = trục cuối (`rank−1`) |
| 5 | `STRICT_MUTEX` | 1 = reader từ chối nếu plane pos và neg cùng bật ở một phần tử |
| 6–31 | reserved | must = 0 |

### 4.4. Metadata Block (CBOR)

Bắt đầu tại `metadata_offset`, dài `metadata_length` byte. Nội dung là **CBOR map**, các khóa chuỗi UTF-8. Khóa bắt buộc:

| Key | Kiểu | Ý nghĩa |
|---|---|---|
| `format` | text | `"VNT1"` |
| `quant_scheme` | text | `"ternary-bitplane-v1"` |
| `group_size_default` | uint | mặc định nếu descriptor không ghi |
| `tokenizer_id` | text | ví dụ `"vi-bpe-32k"` |
| `version` | text | phiên bản artifact, ví dụ `"1.0.0"` |
| `created_by` | text | tool tạo artifact |
| `checksum_policy` | text | `"sha256-per-tensor+file"` |

Khóa tùy chọn: `prompt_template_id`, `license`, `source_model`, `custom`. Reader **must** bỏ qua khóa lạ (forward-compatible).

### 4.5. Tensor Data Region — Mã hóa

#### 4.5.1. Ternary — Bit-Plane Pair

Với tensor `TERNARY` kích thước logic `E = element_count`:

- Vùng dữ liệu = `pos_plane || neg_plane`, mỗi plane dài `P = ceil(E / 8)` byte.
- `data_size` **must** = `2 × P`.
- Ánh xạ phần tử `i` (row-major, 0 ≤ i < E) → byte `i >> 3`, bit `i & 7` (LSB-first).
- `pos_plane` bit = 1 ⇔ trọng số = **+1**.
- `neg_plane` bit = 1 ⇔ trọng số = **−1**.
- Trọng số = 0 ⇔ cả hai bit = 0.
- Nếu `STRICT_MUTEX` = 1 và tồn tại `i` với `pos[i] & neg[i] = 1` → reader **must** từ chối file.

**Ví dụ minh họa (hex):** Với 32 trọng số `[+1, −1, 0, +1, 0, −1, +1, 0, −1, 0, +1, 0, +1, 0, −1, +1, 0, +1, −1, 0, −1, +1, 0, +1, +1, 0, 0, −1, 0, 0, +1, −1]`, `pos_plane` = `49 94 A2 41`, `neg_plane` = `24 41 14 88`, vùng dữ liệu = `49 94 A2 41 24 41 14 88`.

#### 4.5.2. Scale — FP16

Tensor `FP16_SCALE` lưu `element_count` giá trị IEEE-754 binary16 liên tiếp, little-endian (trừ khi `BIG_ENDIAN_DATA` bật). Shape được lấy từ `dims`.

#### 4.5.3. Quy tắc nhóm (dequantization)

Cho tensor ternary 2D `dims = [d0, d1]` với `group_axis = A`, `group_size = G`:

- Số nhóm dọc trục `A`: `ceil(d_A / G)`.
- Shape scale = `dims` với `d_A` thay bằng `ceil(d_A / G)`.
- Với phần tử có multi-index `(i0, i1)`, chỉ số scale phẳng = flatten(row-major) của multi-index `(j0, j1)` với `j_A = floor(i_A / G)`, `j_k = i_k` (k ≠ A).
- Giá trị giải lượng tử: `w = scale[j]` nếu `pos = 1`; `w = −scale[j]` nếu `neg = 1`; `w = 0` nếu cả hai 0.

Quy tắc này **must** được L2/L3 dùng thống nhất; L1 chỉ lưu trữ, không áp đặt ngữ nghĩa toán học ngoài ánh xạ trên.

### 4.6. Checksum Table & Trailer

#### 4.6.1. Checksum Table

Bắt đầu tại `checksum_offset` (bội số 64), gồm `tensor_count` mục, mỗi mục **32 byte** = SHA-256 của vùng dữ liệu tensor tương ứng. Thứ tự mục khớp thứ tự descriptor.

#### 4.6.2. File Trailer (64 byte, cuối file)

| Offset (trong trailer) | Size | Field | Type | Giá trị |
|---:|---:|---|---|---|
| 0 | 4 | `magic` | ASCII | `"VNTF"` = `56 4E 54 46` |
| 4 | 4 | `reserved` | u32 | 0 |
| 8 | 32 | `file_sha256` | bytes | SHA-256 của `[0, trailer_offset)` |
| 40 | 24 | `reserved` | bytes | 0 |

`trailer_offset = file_size − 64`.

### 4.7. Trình tự đọc chuẩn (Reference Reader)

1. Đọc 64 byte header; kiểm `magic`; kiểm `version_major`; tính CRC-64/ECMA của `[0,56)` so `header_crc64`.
2. Kiểm `directory_offset == 64`; đọc `tensor_count` descriptor (128 B mỗi cái).
3. Kiểm từng descriptor: `rank ≤ 8`, `name_len ≤ 32`, `data_offset % 64 == 0`, `data_offset + data_size ≤ file_size`.
4. Nếu `HAS_METADATA`: đọc CBOR tại `metadata_offset`, kiểm `format == "VNT1"`.
5. Đọc trailer 64 byte tại `file_size − 64`; kiểm `magic == "VNTF"`; tính SHA-256 của `[0, file_size − 64)` so `file_sha256`.
6. Với mỗi descriptor: đọc `data_size` byte tại `data_offset`; tính SHA-256 so mục tương ứng trong Checksum Table.
7. Kiểm ngữ nghĩa: nếu `TERNARY` và `STRICT_MUTEX` → kiểm `(pos & neg) == 0` trên toàn vùng; kiểm `data_size == 2 × ceil(E/8)`.
8. Trả về tập tensor; lỗi ở bất kỳ bước nào → từ chối toàn bộ file (không partial load).

### 4.8. Trình tự ghi chuẩn (Reference Writer)

1. Ghi header placeholder 64 byte.
2. Ghi N descriptor (128 B mỗi cái) với `data_offset` chưa điền.
3. Ghi metadata CBOR; pad tới 64.
4. Với mỗi tensor: pad tới 64; ghi dữ liệu; ghi lại `data_offset`, `data_size` vào descriptor.
5. Ghi Checksum Table (N × 32 B); pad nếu cần.
6. Ghi trailer với `file_sha256` tính trên `[0, trailer_offset)`.
7. Quay lại ghi `file_size` và `header_crc64` vào header.

---

## 5. LỚP 2 — CUSTOM OP SCHEMA

### 5.1. Op chính: `MatMulTernary`

| Hạng mục | Đặc tả |
|---|---|
| **Tên** | `MatMulTernary` |
| **Input A** | FP16/FP32, shape `[M, K]` |
| **Input B** | Hai bit-plane `uint8` đã pack, shape `[K/8, N]` mỗi plane |
| **Input scales** | FP16, shape `[ceil(K/group_size), N]` |
| **Output C** | FP16/FP32, shape `[M, N]` |
| **Attributes** | `group_size`, `M`, `K`, `N`, `transB` |
| **Validation** | Kiểm tra alignment, kích thước plane khớp `K`, scale khớp group, checksum khớp L1 |
| **Prepack** | Reorder sang bố cục SIMD-friendly (block theo cache line), thực hiện **một lần** khi load session |
| **Đăng ký** | Qua `Ort::CustomOpDomain` khi khởi tạo session |
| **Ngữ nghĩa** | `C = A × dequant(B)`, dequant = `scale × (pos − neg)` |
| **Fallback** | Nếu thiếu scale → lỗi validation (không đoán) |

### 5.2. Các op phụ trợ

| Op | Input | Output | Mục đích |
|---|---|---|---|
| `Tokenize` | `text: string`, `tokenizer: string` | `Tensor<u32, [T]>` | Tokenize văn bản (hỗ trợ tiếng Việt) |
| `EmbeddingLookup` | `ids: Tensor<u32, [T]>`, `table: TernaryWeight` | `Tensor<f16, [T, D]>` | Tra cứu embedding từ bảng ternary |

---

## 6. LỚP 3 — KERNEL SIMD

### 6.1. Hàm lõi

```c
void mpgemm_ternary(
    const void* A,          // FP16/FP32, shape [M, K]
    const uint8_t* B_pos,   // bit-plane pos, shape [K/8, N]
    const uint8_t* B_neg,   // bit-plane neg, shape [K/8, N]
    const void* scales,     // FP16, shape [ceil(K/G), N]
    void* C,                // output, shape [M, N]
    int M, int K, int N,
    int group_size
);
```

### 6.2. Thuật toán

Bit-sliced: `popcount(A_bits & plane_pos) − popcount(A_bits & plane_neg)` hoặc mpGEMM blocked. Kernel phải đạt **bit-exact** so với reference scalar.

### 6.3. Đường SIMD và phát hiện

| Đường | Độ rộng | Ghi chú |
|---|---|---|
| AVX-512 | 512-bit | Ưu tiên cao nhất trên x86_64 |
| AVX2 | 256-bit | Fallback trên x86_64 |
| NEON | 128-bit | aarch64 / Apple Silicon |
| Scalar | — | Fallback cuối cùng, luôn đúng |

Phát hiện runtime CPUID dispatch; không hardcode. Đa luồng: threadpool nội bộ hoặc OpenMP; chia theo `M`/`N` block.

### 6.4. Yêu cầu hiệu năng

- **Bit-exact:** Kết quả **khớp từng bit** với reference scalar trên cùng input (0 ULP).
- **Hiệu năng mục tiêu:** ≥ 60% đỉnh lý thuyết của đường SIMD tương ứng trên GEMM `K,N ≥ 512`.
- **Ngân sách sai số:** 0 ULP cho đường SIMD so với scalar reference.

---

## 7. LỚP 4 — PLUGIN EP / ORT GLUE

### 7.1. Nguyên tắc thiết kế C ABI

- **ABI versioning độc lập** với ORT: `VNT_EP_ABI_VERSION = 1`.
- **Chỉ dùng kiểu C trần** qua biên giới (`uint32_t`, `void*`, `const char*`).
- **Entry point duy nhất được export**: `VntEpGetApi()` trả con trỏ tới bảng hàm (vtable).
- **Kiểm tra ORT API version** ở `Init`.
- **Không allocate xuyên biên giới**: dùng allocator callback do ORT cung cấp.
- **Thread-safe**: mọi function pointer phải an toàn đa luồng trừ khi ghi rõ.

### 7.2. Giao diện C ABI (trích yếu)

```c
#define VNT_EP_ABI_VERSION        1u
#define VNT_ORT_API_VERSION_MIN   16u
#define VNT_ORT_API_VERSION_MAX   20u

typedef enum VntStatus {
    VNT_OK                    = 0,
    VNT_ERR_INVALID_ARG       = 1,
    VNT_ERR_ABI_MISMATCH      = 2,
    VNT_ERR_ORT_VERSION       = 3,
    VNT_ERR_UNSUPPORTED_OP    = 4,
    VNT_ERR_OUT_OF_MEMORY     = 5,
    VNT_ERR_ARTIFACT_INVALID  = 6,
    VNT_ERR_KERNEL_UNAVAILABLE= 7,
    VNT_ERR_NOT_IMPLEMENTED   = 8,
    VNT_ERR_INTERNAL          = 9
} VntStatus;

typedef struct VntEpApi {
    VntStatus (*get_version)(VntEpVersion* out);
    VntStatus (*init)(const VntHostApi* host, const VntAllocator* alloc,
                      VntEpFactory** out_factory);
    VntStatus (*factory_release)(VntEpFactory* f);
    VntStatus (*factory_create_ep)(VntEpFactory* f, void* session_options,
                                   VntEp** out_ep);
    VntStatus (*ep_release)(VntEp* ep);
    VntStatus (*ep_get_capability)(VntEp* ep, VntCapability* out_cap);
    VntStatus (*ep_compile)(VntEp* ep, const VntSubgraph* sg,
                            void** out_subgraph_ctx);
    VntStatus (*ep_run)(VntEp* ep, void* subgraph_ctx,
                        const VntTensorView* inputs, uint32_t input_count,
                        VntTensorView* outputs, uint32_t output_count,
                        VntRunResult* out_result);
    VntStatus (*ep_subgraph_release)(void* subgraph_ctx);
    VntStatus (*ep_get_info)(VntEp* ep, const char** out_json);
} VntEpApi;

VNT_EXPORT const VntEpApi* VntEpGetApi(uint32_t requested_abi_version);
```

### 7.3. Trình tự nạp điển hình

1. Host `dlopen("libvnt_ep.so")`.
2. `api = VntEpGetApi(VNT_EP_ABI_VERSION)`.
3. `api->get_version(&ver)` — kiểm tra `ort_api_version`.
4. `api->init(&host_api, &alloc, &factory)`.
5. `api->factory_create_ep(factory, session_options, &ep)`.
6. `api->ep_get_capability(ep, &cap)` — ORT hỏi op nào EP nhận.
7. Với mỗi subgraph: `api->ep_compile(ep, &sg, &sg_ctx)`.
8. Mỗi inference: `api->ep_run(ep, sg_ctx, inputs, n_in, outputs, n_out, &result)`.
9. Dọn dẹp: `ep_subgraph_release`, `ep_release`, `factory_release`.

### 7.4. Tương thích với ONNX Runtime

ONNX Runtime hỗ trợ plugin EP thông qua cơ chế `RegisterExecutionProviderLibrary`, trong đó thư viện plugin export các hàm C `CreateEpFactories()` và `ReleaseEpFactory()`. VNT tuân thủ cơ chế này, đồng thời bổ sung lớp kiểm tra `ORT_API_VERSION` và fallback tự động. Các EP plugin hiện có như `nxrt-ep-cpu` cũng sử dụng cùng cơ chế C ABI này, cho thấy tính khả thi của thiết kế VNT.

### 7.5. Fallback & lỗi

- Nếu `VntEpGetApi` trả `NULL` hoặc `init` fail → ORT **must** dùng CPU EP chuẩn.
- Nếu `ep_run` trả `VNT_ERR_KERNEL_UNAVAILABLE` → host có thể fallback per-node.
- Mọi `error_message` phải là chuỗi tĩnh hoặc do host sở hữu.

---

## 8. NGÔN NGỮ VNT — CÚ PHÁP VÀ HỆ THỐNG KIỂU

### 8.1. Phạm vi grammar

Grammar mô tả cú pháp khai báo cho L2 (`op` declaration, `type` alias, `constraint`) và L1 (`artifact` declaration). Grammar **không** mô tả thân hàm thực thi (thuộc L3/L4).

### 8.2. EBNF (trích yếu)

```ebnf
program         = { top_level } ;
top_level       = op_decl | artifact_decl | type_alias | const_decl
                | import_decl | comment ;

op_decl         = "op" , IDENT , "(" , [ param_list ] , ")"
                  , "->" , type_expr
                  , [ "where" , constraint_list ]
                  , ";" ;

artifact_decl   = "artifact" , IDENT , "{" , { artifact_item } , "}" ;
artifact_item   = artifact_field | artifact_nested ;
artifact_field  = IDENT , ":" , artifact_value , ";" ;

type_expr       = primary_type | generic_type | array_type | qualified_type ;
generic_type    = IDENT , "<" , type_arg_list , ">" ;
array_type      = type_expr , "[" , shape_expr , "]" ;
```

### 8.3. Hệ thống kiểu first-class

| Kiểu | Lớp | Ý nghĩa |
|---|---|---|
| `BitPlane<Ternary>` | L1 | Mặt phẳng bit trọng số ternary |
| `TernaryWeight<shape, group>` | L1 | Trọng số ternary kèm group size |
| `Scale<f16, shape>` | L1 | Hệ số scale FP16 |
| `OpSchema` | L2 | Schema toán tử, validation |
| `PrepackedBuffer` | L2 | Buffer đã prepack |
| `SimdVector<W>` | L3 | Vector SIMD độ rộng W bit |
| `MaskBitSlice` | L3 | Mặt nạ bit-sliced |

### 8.4. Ví dụ chương trình VNT hợp lệ

```vnt
// L2: khai báo custom op
op MatMulTernary(
    A: Tensor<f16, [M, K]>,
    B: TernaryWeight<[K, N], group=64>,
    scales: Scale<f16, [ceil(K/64), N]>
) -> Tensor<f16, [M, N]>
where M > 0, K % 64 == 0, N > 0;

// L1: mô tả artifact
artifact ModelTernary {
    format: "VNT1";
    version: "1.0.0";
    quant_scheme: "ternary-bitplane-v1";
    group_size_default: 64;
    tokenizer_id: "vi-bpe-32k";
    created_by: "vnt-quantize 1.0.0";
    checksum_policy: "sha256-per-tensor+file";
    weights: BitPlane<Ternary, group=64>;
    scale: FP16;
    metadata: {
        prompt_template_id: "chatml",
        license: "Apache-2.0",
    };
}
```

### 8.5. Ràng buộc ngữ nghĩa

1. `op` phải có `params` không trùng tên; `ret` không được là `void`.
2. `TernaryWeight<shape, group=G>`: `G` **must** là lũy thừa của 2, `G ∈ {32, 64, 128}`.
3. `Scale<f16, shape>`: shape **must** khớp `ceil(dims/group)` theo trục nhóm.
4. `artifact`: `format` **must** = `"VNT1"`; `checksum_policy` **must** = `"sha256-per-tensor+file"` trong v1.0.
5. `where`: mọi biến xuất hiện phải được ràng buộc bởi `param` hoặc `const` đã khai báo.

---

## 9. FFI VÀ TƯƠNG TÁC C/C++

### 9.1. Nguyên tắc

VNT **must** kế thừa hệ sinh thái C/C++ qua FFI. Mọi thư viện C/C++ hiện có **should** có binding trong VNT nếu chức năng đã tồn tại. `extern "C"` là cơ chế chính thức; `#[repr(C)]` là yêu cầu cho struct qua biên giới ABI.

### 9.2. Mô hình an toàn

Nghiên cứu về FFI Rust–C++ cho thấy ranh giới FFI là vùng bug cao phát: mã sinh ra có thể không trung thành với ý định gốc, và bố cục bộ nhớ không khớp là thách thức lớn nhất. VNT áp dụng ba lớp bảo vệ:

| Lớp | Cơ chế | Mục đích |
|---|---|---|
| **Safe wrapper** | Mọi hàm C được bọc trong hàm VNT `safe` | Người dùng cuối không gọi trực tiếp C |
| **ABI check** | `static_assert` (hoặc macro tương đương) kiểm tra `sizeof`, `alignof`, `offsetof` | Phát hiện thay đổi ABI tại compile-time |
| **Runtime guard** | Kiểm tra null, alignment, bounds trong debug build | Phát hiện lỗi runtime |

### 9.3. Ví dụ FFI

```vnt
extern "C" {
    fn cblas_sgemm(
        order: i32, trans_a: i32, trans_b: i32,
        m: i32, n: i32, k: i32,
        alpha: f32,
        a: *const f32, lda: i32,
        b: *const f32, ldb: i32,
        beta: f32,
        c: *mut f32, ldc: i32
    );
}

fn matmul_f32(a: &Tensor<f32, [M, K]>, b: &Tensor<f32, [K, N]>) -> Tensor<f32, [M, N]> {
    let mut c = Tensor::zeros([M, N]);
    unsafe {
        cblas_sgemm(101, 111, 111, M as i32, N as i32, K as i32,
                    1.0, a.as_ptr(), K as i32, b.as_ptr(), N as i32,
                    0.0, c.as_mut_ptr(), N as i32);
    }
    c
}
```

---

## 10. BẢN ĐỊA HÓA TIẾNG VIỆT

### 10.1. Nguyên tắc

Tiếng Việt **must** là công dân hạng nhất trong VNT. Tokenizer tiếng Việt **must** có trong `vnt-std`. Tài liệu tiếng Việt **should** được ưu tiên.

### 10.2. Thành phần

| Thành phần | Lớp | Đặc tả |
|---|---|---|
| Tokenizer tiếng Việt | L1 metadata | `tokenizer_id = "vi-bpe-32k"` nhúng trong artifact |
| Thư viện tokenize | L2/L4 | Binding `vn-nlp`/`vi-tokenizer` (Rust) qua FFI `extern "C"` |
| Op xử lý token | L2 | `Tokenize`, `EmbeddingLookup` đăng ký custom op domain |
| Glue gọi kernel | L4 | EP dispatch token op → kernel L3 |
| Chuẩn hóa | — | Unicode NFC, xử lý dấu tiếng Việt, tách từ theo từ điển |

### 10.3. Ví dụ

```vnt
import vnt_vi::tokenizer;

let tok = vi::Tokenizer::from_artifact(&model)?;
let ids: Tensor<u32, [T]> = tok.encode("Xin chào thế giới");
```

---

## 11. CÔNG CỤ VÀ TOOLCHAIN

### 11.1. Thành phần toolchain

| Công cụ | Vai trò | Trạng thái |
|---|---|---|
| `vntc` | Compiler (frontend → MLIR → LLVM IR) | Đang phát triển |
| `vnt-parser` | Lexer + Parser (recursive descent) | Đã có |
| `vnt-l1` | Reference Reader/Writer cho `.vnt` | Đã có (frozen) |
| `vnt-ep` | Plugin EP mẫu (Rust) | Đã có |
| `vnt-quantize` | Tool lượng tử hóa offline | Chưa có |
| `vnt-pkg` | Package manager | Chưa có |
| `vnt-fmt` | Formatter | Chưa có |
| `vnt-lint` | Linter | Chưa có |
| `vnt-ffi-check` | Kiểm tra FFI tự động | Chưa có |

### 11.2. Conformance test suite (L1)

| Test | Mô tả | Kỳ vọng |
|---|---|---|
| `RT-01` | Round-trip write → read | Tensor khớp bit-exact |
| `RT-02` | Round-trip với `STRICT_MUTEX=1` | Không từ chối nếu dữ liệu hợp lệ |
| `NEG-01` | Sửa 1 byte trong vùng dữ liệu | Reader từ chối (checksum lệch) |
| `NEG-02` | Sửa `magic` | Từ chối |
| `NEG-03` | `version_major = 2` | Từ chối |
| `NEG-04` | `data_offset` không align 64 | Từ chối |
| `NEG-05` | `pos & neg ≠ 0` với `STRICT_MUTEX=1` | Từ chối |
| `NEG-06` | `dtype` lạ | Từ chối |
| `NEG-07` | `rank = 9` | Từ chối |
| `NEG-08` | `name_len = 33` | Từ chối |
| `END-01` | File big-endian (`BIG_ENDIAN_DATA=1`) | Reader byte-swap đúng |
| `FWD-01` | Thêm khóa CBOR lạ | Bỏ qua, đọc thành công |
| `FWD-02` | Bật bit flags lạ | Bỏ qua, đọc thành công |
| `PERF-01` | File 2 GB | Đọc streaming, không OOM |
| `BOUND-01` | `tensor_count = 0` | Hợp lệ (file rỗng metadata) |

**Cổng phát hành:** 100% test trên phải pass trước khi L1 được coi là “conformant v1.0”.

---

## 12. QUY TẮC TƯƠNG THÍCH VÀ PHIÊN BẢN

| Tình huống | Hành vi reader |
|---|---|
| `version_major` khác 1 | **Must** từ chối |
| `version_minor` cao hơn | Đọc được; bỏ qua khóa/bit lạ |
| `flags` bit lạ | Bỏ qua |
| `dtype` lạ (không phải vendor) | **Must** từ chối |
| `dims` vượt `rank` | **Must** từ chối |
| `name_len > 32` | **Must** từ chối |
| `data_offset % 64 ≠ 0` | **Must** từ chối |
| Checksum lệch | **Must** từ chối |
| `STRICT_MUTEX` vi phạm | **Must** từ chối |

**Chính sách thay đổi sau freeze:**

| Loại thay đổi | Cơ chế |
|---|---|
| Sửa lỗi đặc tả (không đổi byte) | Tăng `version_minor`, ghi changelog |
| Thêm khóa metadata / flags mới | Tăng `version_minor`, reader cũ bỏ qua |
| Đổi offset/size/field đã frozen | **Cấm trong v1.x**; phải tăng `version_major` → v2 |
| Thêm dtype | Tăng `version_minor`; reader v1 phải từ chối dtype lạ |

---

## 13. SO SÁNH VỚI CÁC HỆ THỐNG HIỆN CÓ

### 13.1. Bitnet.cpp (Microsoft)

Bitnet.cpp là inference system tối ưu cho BitNet b1.58 và ternary LLMs, với hai giải pháp cốt lõi: **Ternary Lookup Table (TL)** và **Int2 with a Scale (I2_S)**, đạt tốc độ tăng lên **6.25×** so với full-precision baselines. Bitnet.cpp hỗ trợ fast CPU inference (6.17× trên x86, 5.07× trên ARM) và có sẵn trên GitHub.

**Khác biệt cốt lõi của VNT:** VNT không cạnh tranh về tốc độ kernel. VNT cung cấp **hợp đồng byte-level** (`.vnt` frozen v1.0), **hệ thống kiểu first-class** cho ternary, và **plugin EP chuẩn hóa** cho ONNX Runtime. VNT có thể sử dụng Bitnet.cpp làm reference cho kernel L3, nhưng định dạng artifact và ABI là của riêng VNT.

### 13.2. Ternlang (RFI-IRFOS)

Ternlang là ngôn ngữ lập trình hệ thống với kiểu nguyên thủy là `trit` (−1 reject, 0 hold, +1 affirm), trong đó trạng thái 0 là **chỉ thị định tuyến hạng nhất** — không phải giá trị thiếu. Ternlang cung cấp `quantize` (f32 → balanced ternary), `bitnet_threshold`, và `sparse_matmul`.

**Khác biệt cốt lõi của VNT:** Ternlang thực thi trên **VM bytecode** (BET), trong khi VNT là **AOT native**. Ternlang không có định dạng artifact byte-level chuẩn hóa (`.vnt`), không có plugin EP cho ONNX Runtime, và không có bản địa hóa tiếng Việt. VNT lấp khoảng trống này.

### 13.3. Mojo

Mojo hỗ trợ ternary conditional expression (`if`-`else`) nhưng **không có ternary weights first-class** — ternary chỉ là toán tử điều kiện, không phải kiểu dữ liệu cho inference.

**Khác biệt cốt lõi của VNT:** VNT biến ternary thành **kiểu nguyên thủy** (`Ternary`, `BitPlane<Ternary>`, `TernaryWeight`), không phải đường cú pháp.

### 13.4. Bảng so sánh tổng quát

| Tiêu chí | Bitnet.cpp | Ternlang | Mojo | **VNT** |
|---|---|---|---|---|
| Biên dịch AOT native | ✅ | ❌ (VM) | ✅ | ✅ |
| Ternary first-class | ⚠️ (kernel) | ✅ (trit) | ❌ | ✅ (bit-plane) |
| Artifact byte-level | ❌ | ❌ | ❌ | ✅ (`.vnt` frozen) |
| Plugin EP cho ONNX | ❌ | ❌ | ❌ | ✅ (C ABI) |
| Bản địa tiếng Việt | ❌ | ❌ | ❌ | ✅ |
| Bit-exact conformance | ⚠️ | ❌ | ⚠️ | ✅ (cổng bắt buộc) |

---

## 14. ĐÁNH GIÁ VÀ LỘ TRÌNH

### 14.1. Điểm mạnh

1. **Hợp đồng byte-level L1–L4** — định dạng xác định `.vnt` frozen v1.0 là thứ khan hiếm trong các công cụ ternary hiện có.
2. **Hệ thống kiểu mã hóa ràng buộc ternary** — `TernaryWeight<shape, group>`, `BitPlane<Ternary>` nâng hợp đồng của inference engine lên tầng ngôn ngữ.
3. **Bản địa hóa tiếng Việt first-class** — không phải dịch tài liệu, mà nhúng tokenizer và nguyên thủy `vi` vào artifact và stdlib.

### 14.2. Điểm yếu cần khắc phục

1. **Cold-start hệ sinh thái** — toolchain chưa đầy đủ (quantizer, SIMD kernel, stdlib, package manager).
2. **Chi phí ký sinh của ORT plugin** — cơ chế double-load của ORT có thể gây độ trễ khởi động.
3. **Ranh giới FFI** — cần kỷ luật cao hơn Rust để tránh bug FFI.
4. **Độ nhạy group_size** — cần `vnt-quantize` với grid search tự động.

Nghiên cứu về lượng tử hóa ternary cho thấy độ chính xác mô hình **phụ thuộc cao vào độ chi tiết scale**: scale per-tensor thường không đủ trên LLM, trong khi scale bổ sung mang theo chi phí metadata và lưu lượng bộ nhớ. Dữ liệu đánh giá trên Llama-3.2-3B cho thấy điểm trung bình dao động **0.395–0.416** giữa các group size Per16/Per32/Per64/Per128. VNT cần cung cấp công cụ tìm kiếm group_size tối ưu thay vì mặc định cứng 64.

### 14.3. Lộ trình 12 tháng

| Quý | Hạng mục | Mục tiêu |
|---|---|---|
| **Q1** | L1 freeze + Reader/Writer | ✅ Đã xong |
| **Q1** | L4 ABI + plugin mẫu | ✅ Đã xong |
| **Q1** | Grammar EBNF + parser | ✅ Đã xong |
| **Q2** | `vnt-quantize` tool | Tạo `.vnt` từ model FP16 |
| **Q2** | L2 custom op schema | `MatMulTernary`, `Tokenize` |
| **Q2** | L3 SIMD kernels | AVX2/NEON bit-exact |
| **Q3** | `vnt-std` core | BitPlane, Tensor, IO |
| **Q3** | `vnt-vi-tokenizer` | FFI tới `vn-nlp` |
| **Q3** | `vntc` frontend | Sema + MLIR dialect |
| **Q4** | `vnt-pkg` | Package manager |
| **Q4** | Reference apps | `vnt-chat`, `vnt-translate` |
| **Q4** | Mobile/embedded targets | arm64 build |

### 14.4. Tiêu chí thành công

| Tiêu chí | Đo lường | Mục tiêu |
|---|---|---|
| Conformance L1 | 15 test | 100% pass |
| ABI L4 | 7 test | 100% pass |
| Grammar VNT | 10 test | 100% pass |
| Hiệu năng kernel | % đỉnh SIMD | ≥ 60% |
| Bit-exact | ULP difference | 0 ULP |
| Độ chính xác so với Bitnet.cpp | % chênh lệch | ≤ 1% |

---

## 15. KẾT LUẬN

VNT là ngôn ngữ biên dịch AOT cho ternary inference — nơi C/C++ được kế thừa qua FFI, Rust được học về tối ưu bộ nhớ, ONNX Runtime là framework host, lượng tử hóa là quy trình offline, tam phân là kiểu first-class, và tiếng Việt là công dân hạng nhất.

VNT không làm lại C++. Nó làm điều C++ chưa làm: biến ternary inference thành một hợp đồng ngôn ngữ–runtime byte-level, bit-exact, bản địa hóa. Đặc tả này là nền tảng cho mọi implementation tương thích VNT, và là cơ sở để cộng đồng xây dựng hệ sinh thái công cụ, thư viện, và ứng dụng.

---

## TÀI LIỆU THAM KHẢO (REFERENCES — APA 7th Edition)

### Tài liệu kỹ thuật nội bộ VNT

VNT Contributors. (2026a). *VNT-L1-BIN v1.0: Đặc tả định dạng nhị phân L1 `.vnt`* [Technical specification]. GitHub. https://github.com/vnt-lang/vnt-l1

VNT Contributors. (2026b). *VNT-EP-ABI v1.0: C ABI cho plugin EP Lớp 4* [Technical specification]. GitHub. https://github.com/vnt-lang/vnt-ep

VNT Contributors. (2026c). *VNT-GRAMMAR v0.1: Grammar EBNF cho VNT L1/L2* [Technical specification]. GitHub. https://github.com/vnt-lang/vnt-grammar

VNT Contributors. (2026d). *VNT-CONFORMANCE v1.0: Bộ kiểm thử conformance L1* [Conformance test suite]. GitHub. https://github.com/vnt-lang/vnt-conformance

VNT Contributors. (2026e). *VNT-FREEZE-01 v1.0: Tuyên bố freeze L1 v1.0 + Reference Reader/Writer* [Technical report]. GitHub. https://github.com/vnt-lang/vnt-freeze

### Tài liệu tham khảo bên ngoài

International Organization for Standardization. (2021). *ISO/IEC Directives, Part 2: Principles and rules for the structure and drafting of ISO and IEC documents* (9th ed.). ISO/IEC. https://www.prd.iec.ch/system/files/2021-07/isoiecdir2%7Bed9.0.rlv%7Den.pdf

Wang, J., Zhou, H., Song, T., Cao, S., Xia, Y., Cao, T., Wei, J., Ma, S., Wang, H., & Wei, F. (2025). Bitnet.cpp: Efficient edge inference for ternary LLMs. In *Proceedings of the 63rd Annual Meeting of the Association for Computational Linguistics (Volume 1: Long Papers)* (pp. 9305–9322). Association for Computational Linguistics. https://aclanthology.org/2025.acl-long.457/

Microsoft. (2024). *BitNet: Official inference framework for 1-bit LLMs* [GitHub repository]. https://github.com/microsoft/BitNet

RFI-IRFOS. (2026). *Ternary Intelligence Stack: Ternlang — A systems programming language, compiler, and inference runtime built on balanced ternary logic* [GitHub repository]. https://github.com/rfi-irfos/ternary-intelligence-stack

ONNX Runtime Contributors. (2026). *Developing a plugin execution provider library*. ONNX Runtime Documentation. https://onnxruntime.ai/docs/execution-providers/plugin-ep-libraries/development.html

Chromium Project. (2026). *CXX — Safe FFI between Rust and C++* [Documentation]. https://chromium.googlesource.com/chromium/src/+/main/third_party/rust/cxx/book/

Justinchuby. (2026). *EP plugin export: Run our Rust execution providers inside upstream ONNX Runtime* (Pull Request #762). GitHub. https://github.com/justinchuby/onnx-genai/pull/762

### Tài liệu nghiên cứu về lượng tử hóa ternary

ACM. (2026). *Model Per16 Per32 Per64 Per128 Llama-3.2-3B*. In *Proceedings of the ACM on Measurement and Analysis of Computing Systems*. https://dl.acm.org/

Zenodo. (2026). *When shift hurts: Block-wise multiplicative scales outperform additive shifts in ternary quantization* (Version v1). https://zenodo.org/

---

*Tài liệu này được soạn thảo tuân theo ISO/IEC Directives, Part 2 (Edition 9.0, 2021-05) và sử dụng quy ước ngôn ngữ của RFC 2119. Mọi thay đổi đối với các phần đã frozen (L1, L4 ABI) phải tuân theo chính sách phiên bản trong §12.*