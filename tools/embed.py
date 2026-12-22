"""Generate a packed C++ constant from an checksum-verified L1 matrix."""
import sys
import math
import l1

with open(sys.argv[1], "rb") as f:
    ts, meta, flags = l1.read(f)
    l1.require(ts and ts[0].dtype == 1 and len(ts[0].dims) == 2 and ts[0].flags & 31 == 1,
               "embed requires a scaled [K,N] tensor at index 0, group_axis=0")
    w = ts[0]
    k, n = w.dims
    g = w.group or meta["group_size_default"]
    s = ts[w.scale]
    l1.require(k and n and w.size+s.size <= 256*1024, "use mmap runner above 256 KiB")
    weights = l1.get(f, w.offset, w.size)
    scales = l1.get(f, s.offset, s.size)
    l1.require(all(math.isfinite(v) for v in l1.values(f,s,flags)), "non-finite scale")
    endian = "big" if flags & 8 else "little"
    bits = [int.from_bytes(scales[i:i+2],endian) for i in range(0,len(scales),2)]


def array(name, ctype, values):
    print("alignas(64) static constexpr "+ctype+" "+name+"[]={")
    for i in range(0, len(values), 32):
        print(",".join(map(str, values[i:i+32]))+",")
    print("};")


print('#include "vnt.h"\nnamespace vnt {\ninline Vector linear(const Vector& x) {')
array("planes","uint8_t",weights)
array("scales","uint16_t",bits)
print(f"""
    if(x.size()!={k}) throw std::domain_error("Expected K={k}");
    std::vector<float> a(x.begin(),x.end()), out({n});
    if(vnt_linear(a.data(),planes,sizeof(planes),scales,sizeof(scales),out.data(),1,{k},{n},{g}))
        throw std::domain_error("Invalid matmul");
    return Vector(out.begin(),out.end());
}}
}}
""")
