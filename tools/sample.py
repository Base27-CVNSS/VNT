"""Create the example used by examples/model.vnts."""
import struct
from pathlib import Path
import subprocess
import sys

Path('build').mkdir(exist_ok=True)
Path('build/data.raw').write_bytes(struct.pack('<8f',1,0,0,1,-1,0,1,-1))
subprocess.run([sys.executable,'tools/vnt-quantize.py','pack','build/data.raw',
                'build/demo.vnt','4','2','--group','32'],check=True)
