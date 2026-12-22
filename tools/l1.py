"""VNT-SPEC-001 §4. Bounded I/O, independent of numpy and inference libraries."""
import hashlib
import json
import math
import os
import struct
import tempfile
from dataclasses import dataclass
from pathlib import Path

CHUNK = 1 << 20
NONE = 0xffffffff
HEADER = struct.Struct("<4sHHII6Q")
DESC = struct.Struct("<HHIQQQII8III16s32s")
assert (HEADER.size, DESC.size) == (64, 128)


def require(ok, why):
    if not ok:
        raise ValueError(why)


def align(n):
    return (n + 63) & ~63


def crc64(data):
    c = 0
    for x in data:
        c ^= x << 56
        for _ in range(8):
            c = ((c << 1) ^ (0x42F0E1EBA9EA3693 if c >> 63 else 0)) & ((1 << 64) - 1)
    return c


def metadata(group=64, tokenizer="vi-words-v1"):
    return dict(format="VNT1", version="1.0.0", quant_scheme="ternary-bitplane-v1",
                tokenizer_id=tokenizer, group_size_default=group, created_by="vnt-quantize 0.1",
                checksum_policy="sha256-per-tensor+file")


def check_meta(m):
    require(isinstance(m, dict) and all(isinstance(k, str) for k in m), "metadata map")
    for k, v in metadata().items():
        require(k in m and type(m[k]) is type(v) and bool(m[k]), "metadata." + k)
        if k in ("format", "quant_scheme", "checksum_policy"):
            require(m[k] == v, k)
    require(m["group_size_default"] in (32, 64, 128), "group_size_default")


def cbor(x):
    def head(t, n):
        if n < 24:
            return bytes([t * 32 + n])
        i = next(i for i in range(4) if n < (1 << (8 << i)))
        return bytes([32 * t + 24 + i]) + n.to_bytes(1 << i, "big")
    if x is None or type(x) is bool:
        return b"\xf6" if x is None else b"\xf5" if x else b"\xf4"
    if isinstance(x, int):
        return head(0, x) if x >= 0 else head(1, ~x)
    if isinstance(x, str):
        b = x.encode()
        return head(3, len(b)) + b
    if isinstance(x, list):
        return head(4, len(x)) + b"".join(map(cbor, x))
    if isinstance(x, dict):
        return head(5, len(x)) + b"".join(cbor(k) + cbor(v) for k, v in x.items())
    raise ValueError("CBOR type")


def decode(b):
    i = 0
    budget = 100000

    def take(n):
        nonlocal i
        require(i+n <= len(b), "CBOR EOF")
        i += n
        return b[i-n:i]

    def item(depth=0):
        nonlocal budget
        budget -= 1
        require(depth < 32 and budget >= 0, "CBOR nesting/size")
        t, a = divmod(take(1)[0], 32)
        require(a < 28, "CBOR requires definite length")
        n = a if a < 24 else int.from_bytes(take(1 << (a-24)), "big")
        if t == 0:
            return n
        if t == 1:
            return ~n
        if t == 2:
            return take(n)
        if t == 3:
            return take(n).decode()
        if t == 4:
            return [item(depth+1) for _ in range(n)]
        if t == 5:
            m = {}
            for _ in range(n):
                k = item(depth+1)
                require(isinstance(k, (int, str, bytes)) and k not in m, "CBOR key")
                m[k] = item(depth+1)
            return m
        if t == 6:
            return item(depth+1)
        if 25 <= a <= 27:
            return struct.unpack(">" + "efd"[a-25], n.to_bytes(1 << (a-24), "big"))[0]
        return {20: False, 21: True}.get(n)
    result = item()
    require(i == len(b), "CBOR trailing bytes")
    return result


def get(f, offset, n):
    f.seek(offset)
    b = f.read(n)
    require(len(b) == n, "EOF")
    return b


def blocks(f, start, size):
    while size:
        b = get(f, start, min(size, CHUNK))
        yield b
        start += len(b)
        size -= len(b)


def digest(f, start, size):
    h = hashlib.sha256()
    for b in blocks(f, start, size):
        h.update(b)
    return h.digest()


@dataclass
class Tensor:
    name: str
    dtype: int
    dims: tuple
    group: int = 0
    flags: int = 0
    scale: int = NONE
    offset: int = 0

    @property
    def count(self):
        return math.prod(self.dims)

    @property
    def size(self):
        require(self.dtype in range(1, 6), "dtype")
        if self.dtype == 1:
            return 2 * ((self.count+7)//8)
        return self.count * (0, 0, 2, 4, 1, 1)[self.dtype]

    def pack(self):
        b = self.name.encode()
        require(len(b) <= 32 and len(self.dims) <= 8, "name or rank")
        require(not self.flags & ~63, "reserved tensor flags")
        return DESC.pack(len(b), self.dtype, len(self.dims), self.offset, self.size,
                         self.count, self.group, self.flags, *self.dims,
                         *([0]*(8-len(self.dims))), self.scale, 0, bytes(16), b)

    @classmethod
    def unpack(cls, b):
        length, dt, r, off, sz, count, group, flags, *tail = DESC.unpack(b)
        require(length <= 32, "name_len")
        require(r <= 8, "rank")
        require(not any(tail[r:8]), "dims")
        require(not tail[9] and not any(tail[10]) and not any(tail[11][length:]), "padding")
        t = cls(tail[11][:length].decode(), dt, tuple(tail[:r]), group, flags, tail[8], off)
        require(t.count == count, "element_count")
        require(t.size == sz, "data_size")
        return t


def read(f):
    size = f.seek(0, os.SEEK_END)
    require(size >= 128, "header")
    raw = get(f, 0, 64)
    magic, major, minor, flags, n, directory, mo, ml, data, fs, crc = HEADER.unpack(raw)
    require(magic == b"VNTT", "magic")
    require(major == 1, "version_major")
    require(crc64(raw[:56]) == crc, "CRC64")
    require(fs == size and directory == 64, "file_size/directory")
    # v1 profile: checksum table contiguous with trailer, including odd N.
    checksum = fs-64-32*n
    require(64+128*n <= mo <= mo+ml <= data <= checksum and
            mo % 64 == data % 64 == checksum % 64 == 0, "offsets")
    require(n <= 100000 and ml <= 8*CHUNK, "profile limits")
    ts = []
    for i in range(n):
        t = Tensor.unpack(get(f, 64+128*i, 128))
        require(t.offset % 64 == 0 and data <= t.offset <= t.offset+t.size <= checksum, "data_offset")
        ts.append(t)
    prev = data
    for t in sorted(ts, key=lambda x: x.offset):
        require(t.offset >= prev, "overlap")
        prev = t.offset+t.size
        require((t.scale != NONE) == bool(t.flags & 1), "scale_index")
        require(t.group in (0, 32, 64, 128) if t.dtype == 1 else not t.group, "group_size")
        require(t.dtype == 1 or t.scale == NONE, "HAS_SCALE")
    m = {}
    if flags & 1:
        b = get(f, mo, ml)
        m = decode(b) if flags & 2 else json.loads(b.decode())
        check_meta(m)
    else:
        require(ml == 0, "metadata length")
    for t in ts:
        if t.scale == NONE:
            continue
        axis = (t.flags >> 1) & 15
        if axis == 15:
            axis = len(t.dims)-1
        require(0 <= axis < len(t.dims) and t.scale < n, "axis/scale")
        shape = list(t.dims)
        g = t.group or m.get("group_size_default")
        require(g, "group_size")
        shape[axis] = (shape[axis]+g-1)//g
        require(ts[t.scale].dtype == 2 and ts[t.scale].dims == tuple(shape), "scale shape")
    tail = get(f, size-64, 64)
    require(tail[:8] == b"VNTF"+bytes(4) and not any(tail[40:]), "trailer")
    require(digest(f, 0, size-64) == tail[8:40], "file SHA256")
    for i, t in enumerate(ts):
        require(digest(f, t.offset, t.size) == get(f, checksum+32*i, 32), "tensor SHA256")
        if t.dtype == 1 and (flags & 4 or t.flags & 32):
            p = t.size//2
            for a, b in zip(blocks(f, t.offset, p), blocks(f, t.offset+p, p)):
                require(not (int.from_bytes(a, "little") & int.from_bytes(b, "little")), "STRICT_MUTEX")
    return ts, m, flags


def values(f, t, flags):
    require(t.dtype in (2, 3), "FP16/32")
    dt = (">" if flags & 8 else "<") + ("e" if t.dtype == 2 else "f")
    for b in blocks(f, t.offset, t.size):
        for (x,) in struct.iter_unpack(dt, b):
            yield x


def write(path, tensors, sources, meta=None, flags=4):
    """sources is a sequence of iterables of bytes, one per descriptor."""
    require(len(tensors) == len(sources) and flags & ~12 == 0, "writer arguments")
    if meta is not None:
        check_meta(meta)
        flags |= 3
    b = b"" if meta is None else cbor(meta)
    n = len(tensors)
    mo = 64+128*n
    data = pos = align(mo+len(b))
    for t in tensors:
        t.offset = pos
        pos = align(pos+t.size)
    size = pos+32*n+64
    head = HEADER.pack(b"VNTT", 1, 0, flags, n, 64, mo, len(b), data, size, 0)[:56]
    tmp = tempfile.NamedTemporaryFile(dir=Path(path).parent, delete=False)
    try:
        with tmp as f:
            f.write(head + struct.pack("<Q", crc64(head)))
            for t in tensors:
                f.write(t.pack())
            f.write(b)
            sums = []
            for t, src in zip(tensors, sources):
                f.write(bytes(t.offset-f.tell()))
                h = hashlib.sha256()
                for chunk in src:
                    require(f.tell()+len(chunk) <= t.offset+t.size, "oversize")
                    f.write(chunk)
                    h.update(chunk)
                require(f.tell() == t.offset+t.size, "short source")
                sums.append(h.digest())
            f.write(bytes(pos-f.tell()))
            f.write(b"".join(sums))
            sha = digest(f, 0, size-64)
            f.seek(size-64)
            f.write(b"VNTF" + bytes(4) + sha + bytes(24))
            read(f)
        os.replace(tmp.name, path)
    finally:
        Path(tmp.name).unlink(missing_ok=True)
