import json
import os
from pathlib import Path
import struct
from subprocess import run
import sys


def execute(cmd, line=''):
    return run(cmd, input=line, check=True, encoding='utf8', stdout=-1).stdout.strip()


for demo in ('nhan','llm','giong','cpu','tts'):
    path='examples/'+demo+'.vnts'
    output='build/'+demo+('.exe' if os.name=='nt' else '')
    execute(['node','vntc.js','build',path,'-o',output])
    line='Xin    chào   Việt Nam\n'
    assert execute([output],line)==execute(['node','vntc.js','run',path],line),demo
for dt in 'ef':
    Path('build/data.raw').write_bytes(struct.pack('<8'+dt,1,0,0,1,-1,0,1,-1))
    cmd=[sys.executable,'tools/vnt-quantize.py']
    execute(cmd+['pack','build/data.raw','build/t.vnt','4','2','--dtype',dt])
    assert json.loads(execute(cmd+['run','build/t.vnt','2','3','4','5']))==[3,-2]
print('5 native programs match preview. FP16/FP32 offline -> L1 -> C ABI OK')
