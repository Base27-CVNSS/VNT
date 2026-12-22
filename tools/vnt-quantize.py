"""Offline quantizer, inspector and CPU runner. All file inputs row-major."""
import argparse
import ctypes as C
import json
import math
import os
from pathlib import Path
import struct
import tempfile
import l1

ROOT = Path(__file__).resolve().parents[1]


def rows(f, k, n, fmt):
    layout = struct.Struct("<"+fmt*n)
    l1.require(f.seek(0, 2) == k*layout.size, "size != K*N*sizeof(dtype)")
    f.seek(0)
    for _ in range(k):
        row = layout.unpack(f.read(layout.size))
        l1.require(all(map(math.isfinite, row)), "NaN/Inf")
        yield row


def group_rows(f, k, n, fmt, group):
    it = rows(f, k, n, fmt)
    for i in range(0, k, group):
        yield [next(it) for _ in range(min(k-i, group))]


def fit(block):
    # Per output channel. Use FP16-rounded scales in both grid search and export.
    means = [sum(map(abs, col))/len(block) for col in zip(*block)]
    signs = [tuple((1 if x > 0 else -1) if abs(x) > 0.7*m else 0
                   for x, m in zip(row, means)) for row in block]
    totals = [0.0]*len(means)
    counts = [0]*len(means)
    for row, sign in zip(block, signs):
        for j, s in enumerate(sign):
            if s:
                totals[j] += abs(row[j])
                counts[j] += 1
    layout = struct.Struct("<"+"e"*len(means))
    raw = layout.pack(*(s/max(1, c) for s, c in zip(totals, counts)))
    scales = layout.unpack(raw)
    err = sum((x-s*y)**2 for row, sign in zip(block, signs)
              for x, s, y in zip(row, sign, scales))
    return signs, raw, err


def pack(f, args):
    k, n, fmt = args.k, args.n, args.dtype
    l1.require(0 < k <= 0xffffffff and 0 < n <= 65536, "K/N")
    if args.group == "auto":
        scores = {}
        for g in (32, 64, 128):
            err = sum(fit(b)[2] for b in group_rows(f, k, n, fmt, g))
            scores[g] = err/(k*n)
        group = min(scores, key=lambda g: (scores[g], -g))
        print("MSE", scores)
    else:
        group = int(args.group)
    print("group_size", group)
    with tempfile.TemporaryFile() as pos, tempfile.TemporaryFile() as neg, tempfile.TemporaryFile() as scale:
        bit = p = q = 0
        for b in group_rows(f, k, n, fmt, group):
            signs, raw, _ = fit(b)
            scale.write(raw)
            for row in signs:
                for s in row:
                    p |= (s == 1) << bit
                    q |= (s == -1) << bit
                    bit += 1
                    if bit == 8:
                        pos.write(bytes([p]))
                        neg.write(bytes([q]))
                        bit = p = q = 0
        if bit:
            pos.write(bytes([p]))
            neg.write(bytes([q]))
        ts = [l1.Tensor("weight", 1, (k, n), group, 33, 1),
              l1.Tensor("scale", 2, ((k+group-1)//group, n))]
        def planes():
            for stream in (pos, neg):
                yield from l1.blocks(stream, 0, stream.tell())
        l1.write(args.output, ts, [planes(), l1.blocks(scale, 0, scale.tell())],
                 l1.metadata(group, args.tokenizer))


def infer(f, args):
    ts, meta, flags = l1.read(f)
    l1.require(ts and ts[0].dtype == 1 and ts[0].flags & 31 == 1 and len(ts[0].dims) == 2,
               "expected scaled K,N weight grouped on K")
    t = ts[0]
    k, n = t.dims
    g = t.group or meta["group_size_default"]
    l1.require(0 < k < 2**31 and 0 < n < 2**31 and len(args.x) == k, "input K")
    lib = C.CDLL(str(Path(args.lib).resolve()))
    fn = lib.vnt_linear
    fn.argtypes = [C.c_void_p, C.c_void_p, C.c_uint64, C.c_void_p, C.c_uint64,
                   C.c_void_p, C.c_int, C.c_int, C.c_int, C.c_int]
    fn.restype = C.c_int
    x, out = (C.c_float*k)(*args.x), (C.c_float*n)()
    s = ts[t.scale]
    # Keep the packed planes mapped. Byte swap FP16 only when requested.
    import mmap
    with mmap.mmap(f.fileno(), 0, access=mmap.ACCESS_COPY) as mm:
        base = C.addressof(C.c_char.from_buffer(mm))
        if flags & 8:
            for i in range(s.offset, s.offset+s.size, 2):
                mm[i], mm[i+1] = mm[i+1], mm[i]
        rc = fn(x, base+t.offset, t.size, base+s.offset, s.size, out, 1, k, n, g)
        l1.require(rc == 0, "kernel error "+str(rc))
    print(json.dumps(list(out), allow_nan=False))


def main():
    p = argparse.ArgumentParser(description=__doc__)
    sub = p.add_subparsers(required=True, dest="action")
    q = sub.add_parser("pack")
    q.add_argument("input")
    q.add_argument("output")
    q.add_argument("k", type=int)
    q.add_argument("n", type=int)
    q.add_argument("--dtype", choices=("e", "f"), default="f", help="e = FP16, f = FP32 (LE)")
    q.add_argument("--group", choices=("auto", "32", "64", "128"), default="auto")
    q.add_argument("--tokenizer", default="vi-words-v1")
    sub.add_parser("inspect").add_argument("input")
    r = sub.add_parser("run")
    r.add_argument("input")
    r.add_argument("x", nargs="+", type=float)
    r.add_argument("--lib", default=ROOT/"build"/("vnt.dll" if os.name == "nt" else "libvnt.so"))
    args = p.parse_args()
    try:
        with open(args.input, "rb") as f:
            if args.action == "pack":
                l1.require(Path(args.input).resolve() != Path(args.output).resolve(), "same path")
                pack(f, args)
            elif args.action == "run":
                infer(f, args)
            else:
                ts, m, flags = l1.read(f)
                print(json.dumps(dict(tensors=[vars(t) for t in ts], metadata=m, flags=flags),
                                 ensure_ascii=False, indent=2, default=str))
    except (ValueError, OSError, OverflowError, struct.error, RecursionError) as e:
        p.error(str(e))


if __name__ == "__main__":
    main()
