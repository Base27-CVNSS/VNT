from std.ffi import external_call, c_int

def main() raises:
    var version = external_call["vnt_version", c_int]()
    if version != 1:
        raise Error("Unsupported VNT ABI")
    var score = external_call["vnt_dot8", Float32](UInt8(7), UInt8(8), Float32(2))
    if score != 4:
        raise Error("Unexpected score")
    print("VNT", version, score)
