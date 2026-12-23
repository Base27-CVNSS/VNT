'use strict';
const fs=require('node:fs'), v=require('../docs/compiler'), assert=require('node:assert/strict');
const cv=require('../docs/cvnss');
const read=name=>fs.readFileSync('examples/'+name+'.vnts','utf8');
const check=s=>v.parse(s), run=(s,x)=>v.run(check(s),x);
const test=cv.selfTest();
assert.ok(test.ok);
const ref=read('reference'), alias=read('schema');
// Keep §8.4 verbatim in reference.vnts. The VNT example uses MIT for its sample metadata.
const reference=check(ref);
assert.equal(reference[1].fields.metadata.license,'Apache-2.0');
reference[1].fields.metadata.license='MIT';
assert.deepEqual(reference,check(alias));
for(const [from,to] of [
 ['B: Ternary','A: Ternary'], ['Tensor<f16, [M, N]>','void'],['group=64','group=16'],
 ['ceil(K/64)','ceil(K/32)'], ['"VNT1"','"VNT2"'], ['sha256-per-tensor+file','none'],
 ['N > 0','Q > 0'], ['[M, N]','[N, M]'], ['Scale<f16','Scale<f32'],
 ['group=64','group=65'],['[M, K]','[M, Q]'],['metadata:','format:']
]) assert.throws(()=>check(ref.replace(from,to)),SyntaxError,from);
check('hagk G: u32 = 64; ciwq W = TernaryWeight<[K,N],nhomj=G>; tolj_tuv Dot(w:W) -> Tensor<f32,[K,N]> ki K > 0;');
assert.equal(run(read('cpu')),'Dương\n4\nViệt\nNam');
assert.equal(run(read('nhan')),'Tôi | đến | Bến | Tre | .\nO | O | B-LOC | I-LOC | O\nTizb Vidf');
assert.equal(run(read('giong')),'0.25\nXin chào, Bến Tre!');
assert.equal(run(read('tts'),'  Việt   Nam '),'Việt Nam');
assert.equal(run('haml chihj(){in("haml \\"chihj\\"");in(2+3*4);in(nhoz("TIẾNG VIỆT"));}'),'haml "chihj"\n14\ntiếng việt');
assert.equal(run('haml chihj(){in(mas(takj("a b c"),"c|b"));}'),'0 | 2 | 1');
for(const s of ['dath x=3; dath x=4;', 'in(nope);', 'in(ba(2));','in(tikj([2],[2]));',
  'in(1/0);','in(takj(1));','dath v:sob="x";','neub 1 {}','in(constructor());'])
  assert.throws(()=>run('haml chihj(){'+s+'}'));
assert.throws(()=>run(read('ffi')));
console.log('CVNSS',test.tests,'· schema, grammar, interpreter OK');
assert.equal(run(read('bio'),'Long Ngo về Bến Tre.').split('\n')[1],'B-PER | I-PER | O | B-LOC | I-LOC | O');
assert.equal(run('haml chihj(){in(mas(takj("Huế"),"Huế"));}'),'1');
assert.deepEqual(v.tagger('LOC Hà\nCITY Hà Nội')(v.tokens('Hà Nội, Hà')),['B-CITY','I-CITY','O','B-LOC']);
for(const rules of ['','O Bến Tre', 'PER', 'PER Việt\nORG Việt']) assert.throws(()=>v.tagger(rules));
