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
