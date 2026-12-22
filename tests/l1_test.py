"""Run from repository root, add --large for the 2 GiB payload."""
import sys
import struct
import tempfile
import hashlib
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'tools'))
import l1

def suite(folder):
    path=folder/'model.vnt'
    assert l1.crc64(b'123456789')==0x6C40DF5F0B497347
    payload=bytes.fromhex("49 94 a2 41 22 41 14 88")
    weight=l1.Tensor("trọng số",1,(32,1),32,1,1)
    scales=l1.Tensor("scale",2,(1,1))
    def save(flags=4,m=None):
        raw=struct.pack('>e' if flags&8 else '<e',1.5)
        l1.write(path,[weight,scales],[[payload],[raw]],m or l1.metadata(32),flags)
        with path.open('rb') as f:
            ts,meta,fl=l1.read(f)
            assert l1.get(f,ts[0].offset,8)==payload and fl==flags|3
            assert list(l1.values(f,ts[1],fl))==[1.5]
            assert ts[0]==weight and ts[1]==scales and meta==(m or l1.metadata(32))
    save(0);print("RT-01")
    save();print("RT-02")
    orig=path.read_bytes()
    def change(case,i,fmt,v,reason,repair=True,tensor=False):
        b=bytearray(orig)
        struct.pack_into(fmt,b,i,v)
        if repair:
            struct.pack_into('<Q',b,56,l1.crc64(b[:56]))
            if tensor:
                b[-128:-96]=hashlib.sha256(b[weight.offset:weight.offset+8]).digest()
            b[-56:-24]=hashlib.sha256(b[:-64]).digest()
        path.write_bytes(b)
        try:
            with path.open('rb') as f:
                l1.read(f)
        except ValueError as e:
            assert reason in str(e),(case,e)
        else:
            assert not reason,case
        print(case)
    change('NEG-01',weight.offset,'B',9,'file SHA256',False)
    change('NEG-02',0,'B',9,'magic')
    change('NEG-03',4,'<H',2,'version_major')
    change('NEG-04',72,'<Q',weight.offset+1,'data_offset')
    change('NEG-05',weight.offset,'B',0x4b,'STRICT_MUTEX',tensor=True)
    change('NEG-06',66,'<H',99,'dtype')
    change('NEG-07',68,'<I',9,'rank')
    change('NEG-08',64,'<H',33,'name_len')
    save(12);print('END-01')
    save(4,{**l1.metadata(32),'future':{'unknown':[0,1,False]}});print('FWD-01')
    change('FWD-02',8,'<I',0x80000007,'')
    l1.write(path,[],[],l1.metadata())
    with path.open('rb') as f:
        assert l1.read(f)[0]==[]
    print('BOUND-01')
    change('EXTRA-tensor',weight.offset,'B',9,'tensor SHA256')
    change('EXTRA-dims',112,'<I',1,'dims')
    change('EXTRA-minor',6,'<H',9,'')
    change('EXTRA-scale',136,'<I',5,'axis/scale')
    change('EXTRA-crc',8,'<I',0,'CRC64',False)
    if '--large' in sys.argv:
        import resource,time
        start=time.monotonic()
        chunk=bytes(l1.CHUNK)
        l1.write(path,[l1.Tensor("raw",4,(2**31,))],[(chunk for _ in range(2048))])
        with path.open('rb') as f:
            assert l1.read(f)[0][0].size==2**31
        print('PERF-01',path.stat().st_size,'bytes',resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,
              'maxrss (KiB on Linux)',round(time.monotonic()-start,2),'s including write and verification')

with tempfile.TemporaryDirectory() as d:
    suite(Path(d))
