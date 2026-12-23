"""Generate an ONNX MatMulTernary conformance graph with embedded weights."""
import struct
from pathlib import Path


def var(n):
    return bytes([n]) if n < 128 else bytes([128 | (n & 127)])+var(n >> 7)


def field(i, data):
    if isinstance(data, int):
        return var(i*8)+var(data)
    if isinstance(data, str):
        data = data.encode()
    return var(i*8+2)+var(len(data))+data


def tensor(name, dtype, dims, data):
    return (b''.join(field(1,x) for x in dims) + field(2,dtype) +
            field(8,name)+field(9,data))


def value(name, dims):
    shape = b''.join(field(1,field(1,d)) for d in dims)
    return field(1,name)+field(2,field(1,field(1,1)+field(2,shape)))


domain = 'vn.base27.vnt'
attrs = dict(M=1,K=2,N=1,group_size=32,transB=0)
node = (b''.join(field(1,x) for x in ['A','P','Q','S'])+field(2,'Y')+
        field(4,'MatMulTernary')+field(7,domain))
for name, x in attrs.items():
    node += field(5,field(1,name)+field(3,x)+field(20,2))
graph = field(1,node)+field(2,'vnt-smoke')
for name, dt, data in [('P',2,b'\1'),('Q',2,b'\2'),('S',10,struct.pack('<e',0.5))]:
    graph += field(5,tensor(name,dt,[1,1],data))
graph += field(11,value('A',[1,2]))+field(12,value('Y',[1,1]))
model = field(1,9)+field(7,graph)+field(8,field(2,18))+field(8,field(1,domain)+field(2,1))
Path('build/test.onnx').write_bytes(model)


def typed(name, dtype, dims):
    shape = b''.join(field(1, field(1, d)) for d in dims)
    return field(1, name) + field(2, field(1, field(1, dtype) + field(2, shape)))


def write_op(op, names, inputs, output, initializers=(), attrs=None):
    node = (b''.join(field(1, name) for name in names) + field(2, 'Y') +
            field(4, op) + field(7, domain))
    for key, n in (attrs or {}).items():
        node += field(5, field(1, key) + field(3, n) + field(20, 2))
    graph = field(1, node) + field(2, op)
    for t in initializers:
        graph += field(5, t)
    for item in inputs:
        graph += field(11, item)
    graph += field(12, output)
    model = field(1, 9) + field(7, graph) + field(8, field(2, 18)) + field(8, field(1, domain) + field(2, 1))
    Path('build/' + op + '.onnx').write_bytes(model)


# The token count is dynamic. The lookup graph takes bounded vocabulary IDs,
# not the raw 32-bit token hashes returned by vi-words-v1.
unknown = field(1, 'Y') + field(2, field(1, field(1, 12) + field(2, field(1, field(2, 'T')))))
write_op('Tokenize', ['input', 'codec'], [typed('input', 8, [1]), typed('codec', 8, [1])], unknown)
write_op('EmbeddingLookup', ['ids', 'pos', 'neg', 'scale'], [typed('ids', 12, [3])], typed('Y', 10, [3, 2]),
         [tensor('pos', 2, [1, 2], b'\x01\x02'), tensor('neg', 2, [1, 2], b'\x04\x01'),
          tensor('scale', 10, [1, 2], struct.pack('<ee', 0.5, 2.0))], dict(K=3, N=2, group_size=32))
