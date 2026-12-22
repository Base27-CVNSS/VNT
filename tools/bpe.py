"""Optional offline Hugging Face Tokenizers adapter for vi-bpe-32k artifacts."""
import argparse
import json
import sys
import unicodedata
import l1

p = argparse.ArgumentParser(description=__doc__)
p.add_argument('model')
p.add_argument('tokenizer', help='matching local tokenizer.json')
p.add_argument('--size', type=int, choices=[32000,32768], default=32000)
args = p.parse_args()
with open(args.model, 'rb') as f:
    _, meta, _ = l1.read(f)
l1.require(meta.get('tokenizer_id') == 'vi-bpe-32k', 'tokenizer_id')
try:
    from tokenizers import Tokenizer
    from tokenizers.models import BPE
except ImportError:
    p.error('Install tokenizers==0.22.1 for this optional adapter.')
tok = Tokenizer.from_file(args.tokenizer)
l1.require(hasattr(tok, 'encode'), 'Requires tokenizers==0.22.1')
l1.require(isinstance(tok.model, BPE), 'BPE required')
# Validate the serialized ID space including added tokens.
with open(args.tokenizer, encoding='utf-8') as config:
    data = json.load(config)
    ids = set(data['model']['vocab'].values())
    ids.update(entry['id'] for entry in data.get('added_tokens', []))
    l1.require(ids == set(range(args.size)), 'BPE vocabulary size or gaps')
    del data, ids
sys.stdin.reconfigure(encoding='utf8')
for line in sys.stdin:
    text = unicodedata.normalize('NFC', line.rstrip('\r\n'))
    print(json.dumps(tok.encode(text).ids))
