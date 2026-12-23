"""Cross-check native, interpreted and browser labelling on UTF-8 data."""
import json
import os
from pathlib import Path
from subprocess import run, PIPE
from tempfile import TemporaryDirectory
from unicodedata import normalize

exe = "build/vnt-bio" + (".exe" if os.name == "nt" else "")
with TemporaryDirectory() as d:
    path = Path(d, "từ điển.tsv")
    rules = "PER\tLong Ngo\r\nLOC Bến\r\nCITY Bến Tre\r\nORG Đại học Quốc gia\n"
    path.write_bytes(("\ufeff" + rules).encode())
    lines = ['"Long Ngo" ở Bến Tre.', "", normalize('NFD', "Bến Tre"), "Đại học Quốc gia", "A\tB \\ | 😄", "Bến Bến Tre"]
    corpus = ("\ufeff" + "\r\n".join(lines)).encode()
    def native(data=corpus, conll=False, ok=True):
        proc = run([exe, path] + (["--conll"] if conll else []), input=data, stdout=PIPE, stderr=PIPE)
        assert (proc.returncode == 0) == ok, proc.stderr.decode('utf-8', 'replace')
        return proc.stdout.decode().replace("\r\n", "\n")

    output = list(map(json.loads, native().splitlines()))
    assert [r["text"] for r in output] == lines
    assert output[-1]["labels"] == ["B-LOC", "B-CITY", "I-CITY"]
    assert output[0]["labels"][1:3] == ["B-PER", "I-PER"]
    assert output[2]["tokens"] == ["Bến", "Tre"]
    assert len(output) == 6
    shell = """const v=require('./docs/compiler');
    const [rules,lines]=JSON.parse(require('fs').readFileSync(0,'utf8'));
    const tag=v.tagger(rules);
    console.log(JSON.stringify(lines.map((text,i)=>{
      const tokens=v.tokens(text); return {line:i+1,text,tokens,labels:tag(tokens)};
    })));"""
    other = run(["node", "-e", shell], input=json.dumps([rules,lines]).encode(), stdout=PIPE, check=True)
    assert output == json.loads(other.stdout)
    assert native(b'') == ''
    assert native("Bến Tre.\n".encode(), True) == "Bến\tB-CITY\nTre\tI-CITY\n.\tO\n\n"
    assert native(b'X\x00Y\n').find('\\u0000') >= 0
    native(b'\xff\n', ok=False)
    native(b'x' * (1024 * 1024 + 1), ok=False)
    native(b'a\x02b', True, False)
    for invalid in ["O Hà Nội", "PER A\nLOC A", "abc", ""]:
        path.write_text(invalid,encoding="utf8")
        native(ok=False)
    if os.name == 'nt':
        inp = "Long Ngo về Bến Tre.\n".encode()
        for app in (['build/bio.exe'], ['node','vntc.js','run','examples/bio.vnts']):
            actual = run(app, input=inp, stdout=PIPE, check=True).stdout.decode().splitlines()
            assert actual == ["Long | Ngo | về | Bến | Tre | .", "B-PER | I-PER | O | B-LOC | I-LOC | O"], actual
print("VNT BIO · native and JS agree on Vietnamese, longest matches, Unicode and JSONL")
