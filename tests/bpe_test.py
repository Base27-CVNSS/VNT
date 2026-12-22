"""Synthetic vocabulary to test loading and ID transport, not a trained vocabulary."""
import sys
from pathlib import Path
import subprocess
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tools'))
from tokenizers import Tokenizer
from tokenizers.models import BPE
import l1

vocab = {str(i):i for i in range(31998)}
vocab.update({'ệ':31998,'[UNK]':31999})
tok=Tokenizer(BPE(vocab, [], unk_token='[UNK]'))
tok.save('build/test.json')
l1.write('build/test-bpe.vnt',[],[],l1.metadata(tokenizer='vi-bpe-32k'))
p=subprocess.run([sys.executable,'tools/bpe.py','build/test-bpe.vnt','build/test.json'],
                 input='ệ\n',capture_output=True,encoding='utf8')
assert p.returncode==0 and p.stdout.strip()=='[31998]',(p.stderr,p.stdout)
