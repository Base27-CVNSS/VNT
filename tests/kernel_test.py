import ctypes as c
import random
import struct
import sys
from pathlib import Path


def load(path):
    lib=c.CDLL(str(Path(path).resolve()))
    lib.vnt_backend.restype=c.c_char_p
    lib.vnt_mm.argtypes=lib.vnt_mm_f16.argtypes=[c.c_void_p]*5+[c.c_int]*4
    lib.vnt_prepack.argtypes=[c.c_void_p,c.c_uint64,c.c_void_p,c.c_uint64,c.c_int,c.c_int]
    lib.vnt_linear.argtypes=[c.c_void_p,c.c_void_p,c.c_uint64,c.c_void_p,c.c_uint64,c.c_void_p]+[c.c_int]*4
    return lib


libs=list(map(load,sys.argv[1:]))
assert libs
print([x.vnt_backend().decode() for x in libs])
rng=random.Random(42)
for k,n in [(1,1),(7,3),(8,8),(31,16),(32,17),(33,31),(67,51),(129,35),(513,512)]:
    m=2
    b=rng.choices([-1,0,1],k=k*n)
    size=(k*n+7)//8
    src=(c.c_uint8*(2*size))()
    for i,w in enumerate(b):
        if w:
            src[i//8+size*(w<0)] |= 1<<(i%8)
    stride=((k+7)//8)*n
    dst=(c.c_uint8*(2*stride))()
    assert libs[0].vnt_prepack(src,len(src),dst,len(dst),k,n)==0
    neg=c.byref(dst,stride)
    a=(c.c_float*(m*k))(*(rng.uniform(-2,2) for _ in range(m*k)))
    ah=struct.pack('<'+'e'*len(a),*a)
    for g in (32,64,128):
        ns=((k+g-1)//g)*n
        scales=(c.c_uint16*ns).from_buffer_copy(struct.pack('<'+'e'*ns,*(rng.random() for _ in range(ns))))
        ref=(c.c_float*(m*n))()
        assert not libs[0].vnt_linear(a,src,len(src),scales,2*ns,ref,m,k,n,g)
        for lib in libs:
            out=(c.c_float*(m*n))()
            assert not lib.vnt_mm(a,dst,neg,scales,out,m,k,n,g)
            assert bytes(out)==bytes(ref),(k,n,g,lib)
            assert lib.vnt_mm(a,dst,neg,None,out,m,k,n,g)!=0
        out16=(c.c_uint16*(m*n))()
        assert not libs[0].vnt_mm_f16(ah,dst,neg,scales,out16,m,k,n,g)
        ah32=(c.c_float*len(a))(*struct.unpack('<'+'e'*len(a),ah))
        assert not libs[0].vnt_linear(ah32,src,len(src),scales,2*ns,ref,m,k,n,g)
        assert bytes(out16)==struct.pack('<'+'e'*len(ref),*ref)
print('L1 -> L2 -> L3 · 27 shapes/groups bit-exact, FP16 rounding OK')
