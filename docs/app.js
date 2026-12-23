'use strict';
const $=id=>document.getElementById(id);
const source=$('code'), output=$('result');
function diagram() {
  const parts=[];
  function polygon(points,color,stroke='none') {
    parts.push('<polygon points="'+points.map(p=>p.join(',')).join(' ')+'" fill="'+color+'" stroke="'+stroke+'" stroke-linejoin="round"/>');
  }
  const W=20,H=9;
  const data=[1,0,1,-1,0,0,-1,0,0,1,0,0,1,-1,0,1,1,1,-1,0,-1,0,-1,0,0,-1,1,0,0,1,1,-1,
             0,1,-1,0,1,-1,0,1,-1,0,0,-1,1,0,1,0,1,0,-1,0,-1,1,1,0,0,-1,1,0,1,0,0,-1];
  parts.push('<path d="M80 98v118M400 98v118M240 26v118M240 170v118" stroke="#829e94" stroke-dasharray="4 5" fill="none"/>');
  for(const plane of [-1,1]) {
    const cy=plane===1?108:231, base=cy-H*8;
    const dark=plane===1?'#006749':'#923e22', light=plane===1?'#42d7a6':'#fc9660';
    for(let i=0;i<8;i++) for(let j=0;j<8;j++) {
      const active=data[i*8+j]===plane;
      const x=240+(i-j)*W, y=base+(i+j)*H-(active?11:0), z=active?18:7;
      const a=[x,y], b=[x+19.3,y+8.65], c=[x,y+17.3], d=[x-19.3,y+8.65];
      const down=([u,v])=>[u,v+z];
      polygon([d,c,down(c),down(d)],active?(plane===1?'#06926e':'#cd663d'):'#aecac1');
      polygon([c,b,down(b),down(c)],active?dark:'#7fa59a');
      polygon([a,b,c,d],active?light:'#e9f4ee',active?dark:'#91b7ab');
      if(active) parts.push('<path d="M'+(x-4)+' '+(y+8.6)+'h8'+(plane===1?'m-4 -3v6':'')+'" stroke="'+dark+'" stroke-width="1.6"/>');
    }
    const y=cy-35;
    parts.push('<path d="M348 '+y+'l46 -26h36" stroke="'+dark+'" fill="none"/><circle cx="348" cy="'+y+'" r="3.4" fill="'+dark+'"/><text x="437" y="'+(y-21)+'" fill="'+dark+'">'+(plane===1?'+1':'−1')+'</text>');
  }
  parts.push('<text x="240" y="344" text-anchor="middle" fill="#41635a" letter-spacing="1.2">POS  +  NEG   /   2 BIT</text>');
  $('plane').innerHTML=parts.join('');
}
diagram();
const names={nhan:'Gán nhãn',llm:'Token LLM',cpu:'Tam phân',giong:'STT / TTS',schema:'Lược đồ'};
const notes={nhan:'BIO · LOC đánh dấu địa danh',llm:'Từ vựng mẫu gồm 4 mục',cpu:'Tích vô hướng với trọng số −1, 0, +1',giong:'WER theo token và câu đã chuẩn hóa',schema:'Kiểm tra khai báo L1 và L2'};
const buffers={...samples};
let current='nhan',tab='output';
const sync=()=>{
  $('lines').scrollTop=$('color').scrollTop=source.scrollTop;
  $('color').scrollLeft=source.scrollLeft;
};
const keywords=new Set(Object.values(VNT.codes));
function paint() {
  const text=source.value;
  $('lines').textContent=text.split('\n').map((_,i)=>i+1).join('\n')+'\n ';
  const color=$('color'); color.replaceChildren();
  const re=/\/\/[^\n]*|"(?:[^"\\\n]|\\.)*"|[\p{L}_][\p{L}\p{M}_0-9]*|\d+(?:\.\d+)?/gu;
  let i=0;
  for(const m of text.matchAll(re)) {
    const word=m[0], span=document.createElement('span');
    span.className=word.startsWith('"')?'string':word.startsWith('//')?'comment':/^\d/.test(word)?'literal':
      text[m.index+word.length]==='('?'fn':keywords.has(word)?'keyword':'';
    span.textContent=word; color.append(text.slice(i,m.index),span); i=m.index+word.length;
  }
  color.append(text.slice(i)+'\n ');
  document.querySelector('.stdin').hidden=!/\b(?:docr|input)\s*\(/.test(text);
  sync();
}
function run(view='output') {
  tab=view;
  for(const k of ['output','cpp','ast']) $(k).classList.toggle('on',tab===k);
  const st=$('status');
  st.className=output.className='';
  try {
    const parsed=VNT.parse(source.value);
    output.textContent=tab==='output'?VNT.run(parsed,$('input').value)||'Không có dữ liệu in ra.':
      tab==='cpp'?VNT.cpp(parsed):JSON.stringify(parsed,null,2);
    st.textContent='Thành công';
    $('hint').textContent=tab==='cpp'?'Cần vnt_std.hpp':tab==='ast'?'Cây cú pháp':source.value===samples[current]?notes[current]:'Chạy trong trình duyệt';
  } catch(e) {
    output.textContent=e.message;
    st.textContent='Lỗi'; st.className=output.className='error';
    $('hint').textContent='Kiểm tra mã nguồn hoặc chọn Đặt lại.';
  }
  output.scrollTop=0;
}
function select(name) {
  current=name; source.value=buffers[name]; source.scrollTop=source.scrollLeft=0;
  $('file').textContent=name+'.vnts';
  for(const b of $('demos').children) {
    b.classList.toggle('active',b.dataset.name===name);
    b.setAttribute('aria-pressed',b.dataset.name===name);
  }
  paint();run();
}
for(const [name,title] of Object.entries(names)) {
  const b=document.createElement('button');
  b.textContent=title; b.dataset.name=name;
  b.onclick=()=>select(name);
  $('demos').append(b);
}
source.onscroll=sync;
source.oninput=()=>{ buffers[current]=source.value; paint(); $('status').textContent='Đã sửa'; };
source.onkeydown=e=>{
  if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)) {e.preventDefault();run();}
  if(e.key==='Tab'&&!e.shiftKey) {e.preventDefault();source.setRangeText('  ',source.selectionStart,source.selectionEnd,'end');source.oninput();}
  if(e.key==='Escape') $('run').focus();
};
$('run').onclick=()=>run();
$('reset').onclick=()=>{buffers[current]=samples[current];select(current);};
for(const k of ['output','cpp','ast']) $(k).onclick=()=>run(k);
$('copy').onclick=async()=>{
  try {await navigator.clipboard.writeText(output.textContent);$('copy').textContent='Đã chép';}
  catch {window.getSelection().selectAllChildren(output);$('copy').textContent='Nhấn Ctrl+C';}
  setTimeout(()=>$('copy').textContent='Sao chép',1800);
};
$('save').onclick=()=>{
  const a=document.createElement('a');
  a.download=current+'.vnts'; a.href=URL.createObjectURL(new Blob([source.value+'\n'],{type:'text/plain;charset=utf-8'}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
};
select(current);
$('convert').oninput=()=>{$('cv').textContent=CVNSSConverter.fromCqn($('convert').value).cvss;};
$('convert').oninput();
const key=s=>s.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/đ/g,'d');
$('search').oninput=()=>{
  const table=$('dict'); table.replaceChildren();
  for(const [k,code] of Object.entries(VNT.codes)) {
    const row=[VNT.words[k],code,k];
    if(key(row.join(' ')).includes(key($('search').value))) {
      const tr=table.insertRow();
      for(const val of row) tr.insertCell().textContent=val;
    }
  }
  if(!table.rows.length) {
    const cell=table.insertRow().insertCell(); cell.colSpan=3;cell.textContent='Không tìm thấy từ khóa.';
  }
};
$('search').oninput();
function estimate() {
  const [k,n,g]=['k','n','group'].map(id=>Number($(id).value));
  const box=$('meters'); box.replaceChildren();
  if(![k,n].every(v=>Number.isInteger(v)&&v>=1&&v<=1e6)) {
    $('ratio').textContent='Nhập số nguyên từ 1 đến 1.000.000.';$('note').textContent='';return;
  }
  const bytes=2*Math.ceil(k*n/8)+2*Math.ceil(k/g)*n;
  const fmt=x=>x<1024?x+' B':(x/1048576).toLocaleString('vi-VN',{maximumFractionDigits:4})+' MiB';
  const percent=(1-bytes/(4*k*n))*100;
  $('ratio').textContent=(percent>=0?'Giảm ':'Tăng ')+Math.abs(percent).toLocaleString('vi-VN',{maximumFractionDigits:2})+'% so với FP32';
  for(const [label,value] of [['FP32',4*k*n],['FP16',2*k*n],['VNT + scale',bytes]]) {
    const row=document.createElement('div'), num=document.createElement('b'), bar=document.createElement('i');
    num.textContent=fmt(value); row.append(label,num);bar.style.width=100*value/(4*k*n)+'%';box.append(row,bar);
  }
  $('note').textContent='Riêng hai plane và hệ số. Chưa tính header, căn lề, bộ đệm, activation hay KV cache.';
}
for(const k of ['k','n','group']) $(k).oninput=estimate;
estimate();

// The preview shows a bounded excerpt. Exports always use all validated records.
function annotate() {
  const view=$('preview'),count=$('count');
  view.replaceChildren();
  const formats=['jsonl','conll','vnts'];
  for(const id of formats) { $(id).disabled=true; $(id).onclick=null; }
  count.className='';
  try {
    const rules=$('rules').value, corpus=$('corpus').value;
    if([rules,corpus].some(s=>new TextEncoder().encode(s).length>65536))
      throw Error('Mỗi ô nhận tối đa 64 KiB dữ liệu UTF-8.');
    const match=VNT.tagger(rules);
    if(!corpus.trim()) throw Error('Nhập ít nhất một câu.');
    const lines=corpus.split('\n');
    if(!lines.at(-1)) lines.pop();
    let entities=0,total=0;
    const rows=lines.map((text,i)=>{
      const tokens=VNT.tokens(text), labels=match(tokens);
      total+=tokens.length;
      for(const tag of labels) if(tag.startsWith('B-')) entities++;
      return {line:i+1,text,tokens,labels};
    });
    let shown=0;
    const frag=document.createDocumentFragment();
    for(const row of rows) {
      if(shown>=20||row.tokens.length>1500) break;
      const line=document.createElement('div'),num=document.createElement('span');
      num.textContent=row.line;line.append(num);
      for(let i=0;i<row.tokens.length;) {
        if(row.labels[i]==='O') {line.append(document.createTextNode(row.tokens[i++]));continue;}
        const tag=row.labels[i].slice(2), start=i++;
        while(i<row.tokens.length&&row.labels[i]==='I-'+tag) i++;
        const mark=document.createElement('mark'),b=document.createElement('b');
        b.textContent=tag;mark.dataset.tag=tag;
        mark.append(row.tokens.slice(start,i).join(' '),b);line.append(mark);
      }
      frag.append(line);shown++;
    }
    view.append(frag);
    count.textContent=rows.length+' dòng · '+total+' token · '+entities+' cụm'+
        (shown<rows.length?' · Xem trước '+shown+' dòng, tệp tải đủ dữ liệu.':'');
    const convert={
      jsonl:()=>rows.map(row=>JSON.stringify(row)+'\n').join(''),
      conll:()=>rows.map(row=>row.tokens.map((t,i)=>{
        if(/[\x00-\x1f\x7f]/.test(t)) throw Error('Dòng '+row.line+' chứa ký tự điều khiển không hợp lệ trong CoNLL.');
        return t+'\t'+row.labels[i]+'\n';
      }).join('')+'\n').join(''),
      vnts:()=> 'haml chihj() {\n  dath ds = takj(docr());\n  in(ds);\n  in(nhans(ds, '+JSON.stringify(rules)+'));\n}\n'
    };
    for(const id of formats) {
      $(id).disabled=false;
      $(id).onclick=()=>{
        try {
          const a=document.createElement('a');
          a.download='nhan.'+id;
          a.href=URL.createObjectURL(new Blob([convert[id]()],{type:'text/plain;charset=utf-8'}));
          a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
        } catch(e) {count.textContent=e.message;count.className='error';}
      };
    }
  } catch(e) {count.textContent=e.message; count.className='error';}
}
for(const id of ['rules','corpus']) $(id).oninput=annotate;
for(const b of document.querySelectorAll('[data-file]')) b.onclick=()=>{
  const input=document.createElement('input');
  input.type='file';input.accept='.txt,.tsv';
  input.onchange=async()=>{
    const file=input.files[0];
    if(!file) return;
    try {
      if(file.size>65536) throw Error();
      const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
      $(b.dataset.file).value=text;annotate();
    } catch {
      $('count').textContent='Cần tệp UTF-8 tối đa 64 KiB. Dữ liệu cũ vẫn được giữ.';
      $('count').className='error';
    }
  };
  input.click();
};
annotate();
