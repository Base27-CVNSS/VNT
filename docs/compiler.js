/* VNT 0.1 | Shared CVNSS4.0 frontend for Node and browsers. No eval. */
(function (root, make) {
  if (typeof module === 'object') module.exports = make(require('./cvnss.js'));
  else root.VNT = make(root.CVNSSConverter);
})(globalThis, function (converter) {
'use strict';
const encode = text => converter.fromCqn(text).cvss;
const words = {
  op:'toán tử', artifact:'gói', type:'kiểu', const:'hằng', import:'dùng', where:'khi',
  fn:'hàm', main:'chính', let:'đặt', if:'nếu', else:'khác', for:'cho', of:'trong',
  print:'in', return:'trả', true:'đúng', false:'sai', extern:'ngoài',
  text:'chuỗi', number:'số', bool:'đúng sai', Ternary:'tam phân',
  tokenize:'tách', join:'nối', len:'đếm', label:'nhãn', ids:'mã', norm:'chuẩn',
  lower:'nhỏ', cvss:'đổi', wer:'lỗi', dot:'tích', trit:'ba', input:'đọc',
  contains:'tìm', speech:'nói', prompt:'lời', group:'nhóm', linear:'nhân'
};
const codes = Object.fromEntries(Object.entries(words).map(([k,v])=>[k,encode(v).replace(/ /g,'_')]));
const lookup = new Map(Object.entries(codes).map(([k,v])=>[v,k]));
if (lookup.size !== Object.keys(words).length) throw Error('Trùng mã từ khóa CVNSS');
const primitives = new Set(('Ternary text number bool f16 f32 f64 string u8 u16 u32 u64 i8 i16 i32 i64 '+
  'FP16 OpSchema PrepackedBuffer MaskBitSlice Tokens Vector').split(' '));
const signatures = {
  linear:[['Vector']], tokenize:[['text'],['text','text']], join:[['Tokens','text']], len:[['Tokens'],['Vector'],['text']],
  label:[['Tokens','text','text'],['Tokens','text']], ids:[['Tokens'],['Tokens','text']], norm:[['text']], lower:[['text']],
  wer:[['Tokens','Tokens']], dot:[['Vector','Vector']], trit:[['number']], input:[[]],
  contains:[['text','text']], speech:[['text']], prompt:[['text','text']], cvss:[['text']]
};
const results = {linear:'Vector',tokenize:'Tokens',join:'text',len:'number',label:'Tokens',ids:'Vector',norm:'text',
  lower:'text',wer:'number',dot:'number',trit:'Ternary',input:'text',contains:'bool',
  speech:'text',prompt:'text',cvss:'text'};
const operators = new Map([['==',1],['!=',1],['>',1],['<',1],['>=',1],['<=',1],
  ['+',2],['-',2],['*',3],['/',3],['%',3]]);
const strings = new Set(['text','number','bool','Ternary','Vector','Tokens']);
const numeric = t => t==='number'||t==='Ternary';
const own = (o,k) => Object.prototype.hasOwnProperty.call(o,k);
function fail(t,msg) { throw SyntaxError('Dòng '+t.line+', cột '+t.col+' · '+msg); }
function lex(src) {
  if(src.length>1048576) throw Error('Nguồn vượt 1 MiB ký tự');
  const re=/\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:[^"\\\n\r]|\\.)*"|[\p{L}_][\p{L}\p{M}_0-9]*|[0-9]+(?:\.[0-9]+)?(?:[eE][-+]?[0-9]+)?|->|::|==|!=|<=|>=|[<>{}()\[\],;:.+*\/%=\-]/uy;
  const a=[];
  let i=0,line=1,col=1;
  while(i<src.length) {
    const m=re.exec(src);
    if(!m) fail({line,col},'Ký tự hoặc chuỗi không hợp lệ');
    const raw=m[0];
    if(!/^\s|^\/\/|^\/\*/u.test(raw)) {
      const name=raw.normalize('NFC');
      const k=lookup.get(name)||name;
      a.push({raw,name,k,line,col});
    }
    const lines=raw.split('\n');
    line+=lines.length-1;
    col=lines.length===1 ? col+raw.length : lines.at(-1).length+1;
    i+=raw.length;
  }
  a.push({raw:'EOF',name:'',k:'<end>',line,col});
  return a;
}

function parse(src) {
  const toks=lex(src), defs=[], fns=new Map(), aliases=new Map(), constants=new Map(), names=new Set();
  let at=0, serial=0;
  const cur=()=>toks[at], is=k=>cur().k===k;
  function take(k) { if(is(k)) return toks[at++]; }
  function need(k) { return take(k)||fail(cur(),'Cần “'+(codes[k]||k)+'”, gặp “'+cur().raw+'”'); }
  function ident() {
    if(!/^[\p{L}_]/u.test(cur().raw)) fail(cur(),'Cần tên định danh');
    return toks[at++];
  }
  function unique(t,set=names) {
    if(set.has(t.name)) fail(t,'Trùng tên '+t.name);
    set.add(t.name);
  }
  function str() {
    const t=cur(); let s;
    try { s=JSON.parse(t.raw); } catch {}
    if(typeof s!=='string'||/[\uD800-\uDFFF]/u.test(s)) fail(t,'Cần chuỗi Unicode hợp lệ');
    at++; return s;
  }
  function num() {
    if(!/^\d/.test(cur().raw)||!Number.isFinite(+cur().raw)) fail(cur(),'Cần số hữu hạn');
    return +toks[at++].raw;
  }
  function list(end,fn) {
    const out=[];
    if(!is(end)) do { out.push(fn()); } while(take(',')&&!is(end));
    need(end); return out;
  }
  function dim(bound,bind=false,prec=0) {
    let a;
    if(take('ceil')) { need('('); a='ceil('+dim(bound,false)+')'; need(')'); }
    else if(take('(')) { a='('+dim(bound,bind)+')'; need(')'); }
    else if(/^\d/.test(cur().raw)) {
      const t=cur(), n=num();
      if(!Number.isSafeInteger(n)) fail(t,'Kích thước cần số nguyên');
      a=String(n);
    } else {
      const t=ident();
      if(bind) bound.add(t.name);
      if(!bound.has(t.name)&&!constants.has(t.name)) fail(t,'Chưa ràng buộc '+t.name);
      a=String(constants.get(t.name)??t.name);
    }
    while(operators.get(cur().k)>Math.max(1,prec)) {
      const op=toks[at++].k;
      a+=op+dim(bound,false,operators.get(op));
    }
    return a;
  }
  function shape(bound,bind) {
    need('['); const t=cur(), dims=list(']',()=>dim(bound,bind));
    if(!dims.length||dims.length>8||dims.includes('0')) fail(t,'Shape cần từ 1 đến 8 trục dương');
    return dims;
  }
  function group() {
    need('group'); need('='); const t=cur(), g=/^\d/.test(t.raw)?num():constants.get(ident().name);
    if(![32,64,128].includes(g)) fail(t,'group chỉ nhận 32, 64 hoặc 128');
    return g;
  }
  function type(bound=new Set(),bind=false) {
    const t=ident(); let tag=t.k;
    while(take('::')) tag=ident().k;
    let r={tag};
    if(aliases.has(t.name)) r={...aliases.get(t.name)};
    else if(['Tensor','Scale'].includes(tag)) {
      need('<'); r.base=type(bound).tag;
      if(tag==='Scale'&&r.base!=='f16') fail(t,'Scale phải là f16');
      need(','); r.dims=shape(bound,bind&&tag==='Tensor'); need('>');
    } else if(tag==='TernaryWeight') {
      need('<'); r.dims=shape(bound,bind); need(','); r.group=group(); need('>');
    } else if(tag==='BitPlane') {
      need('<'); need('Ternary'); if(take(',')) r.group=group(); need('>');
    } else if(tag==='SimdVector') {
      need('<'); r.width=dim(bound,bind); need('>');
    } else if(!primitives.has(tag)) fail(t,'Kiểu không hợp lệ '+tag);
    if(is('[')) r.dims=shape(bound,bind);
    if(bind && aliases.has(t.name)) for(const d of r.dims||[]) if(/^[\p{L}_]\w*$/u.test(d)) bound.add(d);
    return r;
  }
  function params(bound,exec=false) {
    const seen=new Set(); need('(');
    return list(')',()=>{
      const t=ident(); unique(t,seen); bound.add(t.name); need(':');
      const ty=type(bound,true);
      if(exec&&(!strings.has(ty.tag)||ty.dims)) fail(t,'Kiểu chưa hỗ trợ trong thân hàm');
      return {name:t.name,id:serial++,ty};
    });
  }
  function op() {
    const t=ident(), b=new Set();
    unique(t);
    const ps=params(b); need('->'); const ret=type(b), conditions=[];
    if(take('where')) do {
      const a=dim(b), o=cur();
      if(operators.get(o.k)!==1) fail(o,'Cần phép so sánh');
      at++; conditions.push(a+o.k+dim(b));
    } while(take(','));
    need(';');
    const w=ps.find(x=>x.ty.tag==='TernaryWeight')?.ty;
    const sc=ps.find(x=>x.ty.tag==='Scale')?.ty;
    if(w&&sc) {
      const [k,...rest]=w.dims;
      const ceil=/^\d+$/.test(k)?String(Math.ceil(+k/w.group)):'ceil('+k+'/'+w.group+')';
      if(![ceil,'ceil('+k+'/'+w.group+')'].includes(sc.dims[0])||String(rest)!==String(sc.dims.slice(1)))
        fail(t,'Shape Scale không khớp trọng số và group');
    }
    if(t.name==='MatMulTernary') {
      const a=ps[0]?.ty;
      if(ps.length!==3 || !w || !sc || ps[1].ty!==w || ps[2].ty!==sc ||
         a.tag!=='Tensor'||!['f16','f32'].includes(a.base)||ret.tag!=='Tensor'||ret.base!==a.base||
         a.dims.length!==2||w.dims.length!==2||a.dims[1]!==w.dims[0]||
         String(ret.dims)!==String([a.dims[0],w.dims[1]])) fail(t,'Sai hợp đồng A[M,K] × B[K,N] → C[M,N]');
    }
    defs.push({kind:'op',name:t.name,params:ps,ret,conditions});
  }
  function fields(nested=false) {
    const obj=Object.create(null);
    need('{');
    while(!take('}')) {
      const t=ident(); if(own(obj,t.name)) fail(t,'Trùng trường '+t.name);
      need(':');
      obj[t.name]=is('{') ? fields(true) : cur().raw[0]==='"' ? str() :
        /^\d/.test(cur().raw)?num():type(new Set(),true);
      if(nested&&take(',')) continue;
      if(!nested||!is('}')) need(';');
    }
    return obj;
  }
  function artifact() {
    const t=ident(); unique(t); const a=fields();
    if(a.format!=='VNT1'||a.checksum_policy!=='sha256-per-tensor+file') fail(t,'Sai format hoặc checksum_policy');
    if(own(a,'quant_scheme')&&a.quant_scheme!=='ternary-bitplane-v1') fail(t,'Sai quant_scheme');
    if(own(a,'group_size_default')&&![32,64,128].includes(a.group_size_default)) fail(t,'Sai group_size_default');
    defs.push({kind:'artifact',name:t.name,fields:a});
  }
  function call(t,env) {
    const args=list(')',()=>expr(env));
    const ts=args.map(a=>a.ty).join(',');
    const fn=fns.get(t.name), key=t.k;
    if(fn) {
      if(fn.main||ts!==fn.params.map(p=>p.ty.tag).join(',')) fail(t,'Sai đối số '+t.raw);
      return {kind:'call',fn:fn.id,ty:fn.ret,args};
    }
    if(!own(signatures,key)||!signatures[key].some(sig=>sig.join(',')===ts)) fail(t,'Không có hàm '+t.raw+'('+ts+')');
    if(key==='cvss') {
      if(args[0].kind!=='lit') fail(t,'đổi nhận chuỗi hằng lúc biên dịch');
      return {kind:'lit',ty:'text',value:encode(args[0].value)};
    }
    return {kind:'builtin',key,args,ty:results[key]};
  }
  function expr(env,prev=0) {
    const t=cur(); let a;
    if(take('(')) { a=expr(env); need(')'); }
    else if(take('-')) {
      const x=expr(env,4); if(!numeric(x.ty)) fail(t,'Cần số sau dấu trừ');
      a={kind:'neg',ty:'number',x};
    } else if(take('[')) {
      const items=list(']',()=>expr(env));
      if(!items.every(x=>numeric(x.ty))) fail(t,'Vector chỉ nhận số');
      a={kind:'array',ty:'Vector',items};
    } else if(t.raw.startsWith('"')) a={kind:'lit',ty:'text',value:str()};
    else if(/^\d/.test(t.raw)) a={kind:'lit',ty:'number',value:num()};
    else if(take('true')||take('false')) a={kind:'lit',ty:'bool',value:t.k==='true'};
    else {
      ident();
      if(take('(')) a=call(t,env);
      else if(env.has(t.name)) a={kind:'var',...env.get(t.name)};
      else if(constants.has(t.name)) a={kind:'lit',ty:'number',value:constants.get(t.name)};
      else fail(t,'Tên chưa khai báo '+t.name);
    }
    while(operators.get(cur().k)>prev) {
      const op=toks[at++], p=operators.get(op.k), b=expr(env,p);
      if(!(numeric(a.ty)&&numeric(b.ty)) && !(a.ty===b.ty&&
         (['==','!='].includes(op.k)||(op.k==='+'&&a.ty==='text')))) fail(op,'Sai kiểu toán hạng');
      a={kind:'bin',op:op.k,a,b,ty:p===1?'bool':a.ty==='text'?'text':'number'};
    }
    return a;
  }
  function block(env,ret,root=false) {
    const stmts=[]; need('{');
    while(!take('}')) {
      const t=cur();
      if(take('let')) {
        const v=ident(); if(env.has(v.name)||constants.has(v.name)) fail(v,'Trùng biến '+v.name);
        const ty=take(':')?type():null; need('='); const x=expr(env); need(';');
        if(ty&&(ty.tag!==x.ty||ty.dims)) fail(v,'Sai kiểu khai báo '+v.name);
        const id=serial++; env.set(v.name,{ty:x.ty,id});
        stmts.push({kind:'let',id,x});
      } else if(take('print')) {
        need('('); const x=expr(env); need(')'); need(';'); stmts.push({kind:'print',x});
      } else if(take('if')) {
        const x=expr(env); if(x.ty!=='bool') fail(t,'Điều kiện phải là bool');
        const yes=block(new Map(env),ret), no=take('else')?block(new Map(env),ret):[];
        stmts.push({kind:'if',x,yes,no});
      } else if(take('for')) {
        const v=ident(); need('of'); const x=expr(env);
        if(!['Tokens','Vector'].includes(x.ty)) fail(t,'Cần Tokens hoặc Vector');
        const local=new Map(env), id=serial++;
        local.set(v.name,{ty:x.ty==='Tokens'?'text':'number',id});
        stmts.push({kind:'for',x,id,body:block(local,ret)});
      } else if(take('return')) {
        const x=expr(env); need(';');
        if(!ret||x.ty!==ret||!is('}')) fail(t,'Kiểm tra kiểu và vị trí trả về');
        stmts.push({kind:'return',x});
      } else fail(t,'Câu lệnh không hợp lệ');
    }
    if(root&&ret&&stmts.at(-1)?.kind!=='return') fail(cur(),'Cần trả về ở cuối hàm');
    return stmts;
  }
  function func(ffi=false) {
    const t=ident(), main=t.k==='main'; unique(t);
    const ps=params(new Set(),true);
    let ret=null;
    if(!main) { need('->'); ret=type().tag; if(!strings.has(ret)) fail(t,'Kiểu trả về chưa hỗ trợ'); }
    else if(ps.length||ffi||[...fns.values()].some(f=>f.main)) fail(t,'Hàm chính không có tham số và chỉ khai báo một lần');
    const env=new Map(ps.map(p=>[p.name,{ty:p.ty.tag,id:p.id}]));
    const fn={kind:'fn',id:serial++,name:t.name,main,params:ps,ret,ffi};
    if(ffi) {
      if(!/^[A-Za-z][a-zA-Z0-9_]*$/.test(t.name)||ret!=='number'||ps.some(p=>p.ty.tag!=='number'))
        fail(t,'FFI 0.1 nhận và trả double');
      need(';');
    } else fn.body=block(env,ret,true);
    fns.set(t.name,fn); defs.push(fn);
  }
  while(!is('<end>')) {
    if(take('op')) op();
    else if(take('artifact')) artifact();
    else if(take('type')) {
      const t=ident(); unique(t); need('='); const ty=type(new Set(),true); need(';');
      aliases.set(t.name,ty); defs.push({kind:'type',name:t.name,ty});
    } else if(take('const')) {
      const t=ident(); unique(t);
      if(take(':')) { const ty=type(); if(!['number','u32','i32','u64'].includes(ty.tag)) fail(t,'Cần hằng số nguyên'); }
      need('='); const n=num(); need(';');
      if(!Number.isSafeInteger(n)) fail(t,'Cần hằng số nguyên');
      constants.set(t.name,n); defs.push({kind:'const',name:t.name,value:n});
    } else if(take('import')) {
      let name=ident().name; while(take('::')) name+='::'+ident().name;
      need(';'); defs.push({kind:'import',name});
    } else if(take('fn')) func();
    else if(take('extern')) {
      need('"C"'); need('{'); while(!take('}')) { need('fn'); func(true); }
    } else fail(cur(),'Cần khai báo cấp cao nhất');
  }
  if(!defs.length) fail(cur(),'Chưa có khai báo');
  return defs;
}

const tokens = (s,d='')=>{
  const a=s.normalize('NFC').match(/[A-Za-zÀ-ÖØ-öø-ÿĀ-ỹ0-9_]+|[^\s]/gu)||[];
  if(!d) return a;
  const dict=new Set(d.normalize('NFC').split('|'));
  const out=[];
  for(let i=0;i<a.length;) {
    let n=Math.min(8,a.length-i);
    while(n>1&&!dict.has(a.slice(i,i+n).join(' '))) n--;
    out.push(a.slice(i,i+n).join(' ')); i+=n;
  }
  return out;
};
// Compile once per document. A trie keeps matching independent of dictionary size.
function tagger(rules) {
  if(new TextEncoder().encode(rules).length>1048576) throw Error('Từ điển vượt 1 MiB');
  const root=new Map();
  for(const [row,line] of rules.replace(/^\uFEFF/,'').split('\n').entries()) {
    if(/^[ \t]*\r?$/.test(line)) continue;
    const entry=/^([A-Z][A-Z0-9_-]{0,31})[ \t]+(.+)$/u.exec(line.replace(/\r$/,''));
    const phrase=entry?tokens(entry[2]):[];
    const where='Từ điển dòng '+(row+1)+' · ';
    if(!phrase.length||phrase.length>32||entry[1]==='O')
      throw Error(where+'cần mã nhãn và cụm từ có 1–32 token');
    let node=root;
    for(const word of phrase) {
      if(!node.has(word)) node.set(word,new Map());
      node=node.get(word);
    }
    if(node.label&&node.label!==entry[1]) throw Error(where+'cụm từ có hai nhãn khác nhau');
    node.label=entry[1];
  }
  if(!root.size) throw Error('Từ điển trống');
  return words=>{
    const labels=Array(words.length).fill('O');
    for(let i=0;i<words.length;) {
      let node=root, end=i+1, label;
      for(let j=i;j<words.length;j++) {
        node=node.get(words[j]);
        if(!node) break;
        if(node.label) {end=j+1;label=node.label;}
      }
      if(label) for(let j=i;j<end;j++) labels[j]=(j===i?'B-':'I-')+label;
      i=end;
    }
    return labels;
  };
}
function bio(a,text,tag) {
  if(tag===undefined) return tagger(text)(a);
  const b=tokens(text), out=a.map(()=> 'O');
  for(let i=0;b.length&&i+b.length<=a.length;) {
    if(b.every((v,j)=>a[i+j]===v)) {
      b.forEach((_,j)=>out[i+j]=(j?'I-':'B-')+tag);
      i+=b.length;
    } else i++;
  }
  return out;
}
function wer(a,b) {
  if(!a.length||a.length*b.length>1e7) throw Error('WER cần câu chuẩn khác rỗng, tối đa 10 triệu ô');
  const prev=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++) {
    let diag=prev[0]; prev[0]=i;
    for(let j=1;j<=b.length;j++) {
      const old=prev[j];
      prev[j]=Math.min(old+1,prev[j-1]+1,diag+(a[i-1]!==b[j-1]));
      diag=old;
    }
  }
  return prev[b.length]/a.length;
}
function ids(a,vocab) {
  if(vocab!==undefined) {
    const table=new Map(vocab.normalize('NFC').split('|').map((v,i)=>[v,i+1]));
    return a.map(w=>table.get(w)||0);
  }
  const utf=new TextEncoder();
  return a.map(w=>{
    let h=2166136261;
    for(const x of utf.encode(w)) h=Math.imul(h^x,16777619);
    return h>>>0;
  });
}
const builtin={
  linear:()=>{throw Error('nhany cần vntc build --model trên PC');},
  tokenize:tokens,join:(a,s)=>a.join(s),len:a=>typeof a==='string'?[...a].length:a.length,
  label:bio,ids,norm:s=>s.normalize('NFC'),lower:s=>s.toLowerCase(),wer,
  dot:(a,b)=>{
    if(a.length!==b.length||!b.every(t=>[-1,0,1].includes(t))) throw Error('Sai vector tam phân');
    return a.reduce((r,x,i)=>r+x*b[i],0);
  },
  trit:n=>{ if(![-1,0,1].includes(n)) throw Error('Ternary chỉ nhận -1, 0, 1'); return n; },
  contains:(a,b)=>a.includes(b),speech:s=>s.normalize('NFC').replace(/\s+/gu,' ').trim(),
  prompt:(task,s)=>task+'\n'+s
};
function show(x) {
  if(Array.isArray(x)) return x.map(show).join(' | ');
  if(typeof x==='number'&&!Number.isFinite(x)) throw Error('Kết quả không hữu hạn');
  return String(x);
}
function run(defs,input='') {
  const lines=[], funcs=new Map(defs.filter(d=>d.kind==='fn').map(f=>[f.id,f]));
  const main=defs.find(f=>f.main);
  if(!main) return defs.map(d=>d.kind+' '+d.name+' · hợp lệ').join('\n');
  let budget=100000, memory=4*1024*1024;
  function ev(e,env) {
    if(--budget<0) throw Error('Quá giới hạn bước chạy thử');
    let x;
    switch(e.kind) {
    case 'lit': return e.value;
    case 'var': return env.get(e.id);
    case 'array': return e.items.map(a=>ev(a,env));
    case 'neg': return -ev(e.x,env);
    case 'call': {
      const f=funcs.get(e.fn);
      if(f.ffi) throw Error('Hàm ngoài cần biên dịch AOT');
      return execute(f.body,new Map(f.params.map((p,i)=>[p.id,ev(e.args[i],env)])))?.value;
    }
    case 'builtin': {
      const a=e.args.map(t=>ev(t,env));
      if(e.key==='join'&&a[0].length*a[1].length>memory) throw Error('Chuỗi quá dài');
      if(e.key==='label'&&a.length===3&&a[0].length*(a[1].length+a[2].length)>1e7) throw Error('Vượt giới hạn gán nhãn');
      x=e.key==='input'?input:builtin[e.key](...a); break;
    }
    case 'bin': {
      const a=ev(e.a,env), b=ev(e.b,env);
      if(['%','/'].includes(e.op)&&b===0) throw Error('Chia cho 0');
      const eq=Array.isArray(a) ? a.length===b.length&&a.every((v,i)=>v===b[i]) : a===b;
      switch(e.op) {
      case '+': x=a+b; break;
      case '-': x=a-b; break;
      case '*': x=a*b; break;
      case '/': x=a/b; break;
      case '%': x=a%b; break;
      case '==': return eq;
      case '!=': return !eq;
      case '>': return a>b;
      case '<': return a<b;
      case '>=': return a>=b;
      case '<=': return a<=b;
      } break;
    }
    }
    if((memory-=show(x).length)<0) throw Error('Vượt giới hạn dữ liệu chạy thử');
    return x;
  }
  function execute(stmts,env) {
    for(const s of stmts) {
      const x=ev(s.x,env);
      if(s.kind==='let') env.set(s.id,x);
      if(s.kind==='print') {
        const line=show(x);
        if((memory-=line.length+1)<0) throw Error('Kết quả quá dài');
        lines.push(line);
      }
      if(s.kind==='return') return {value:x};
      if(s.kind==='if') {
        const r=execute(x?s.yes:s.no,env); if(r) return r;
      }
      if(s.kind==='for') for(const v of x) {
        if(--budget<0) throw Error('Quá giới hạn vòng lặp');
        env.set(s.id,v); const r=execute(s.body,env); if(r) return r;
      }
    }
  }
  execute(main.body,new Map());
  return lines.join('\n');
}
function cpp(defs,model='') {
  const types={number:'double',Ternary:'double',bool:'bool',text:'std::string',Tokens:'vnt::Tokens',Vector:'vnt::Vector'};
  const fns=new Map(defs.filter(d=>d.kind==='fn').map(f=>[f.id,f]));
  if(!defs.some(f=>f.main)) throw Error('Biên dịch chương trình cần haml chihj()');
  const fname=f=>f.ffi?'::'+f.name:'f'+f.id;
  function emit(x) {
    switch(x.kind) {
    case 'lit': {
      if(x.ty==='number') return 'double('+Number(x.value).toExponential()+')';
      if(x.ty==='bool') return String(x.value);
      const bytes=new TextEncoder().encode(x.value);
      const value=Array.from(bytes,v=>'\\'+v.toString(8).padStart(3,'0')).join('');
      return 'std::string("'+value+'",'+bytes.length+')';
    }
    case 'var': return 'v'+x.id;
    case 'neg': return '(-'+emit(x.x)+')';
    case 'array': return 'vnt::Vector{'+x.items.map(emit).join(', ')+'}';
    case 'call': return fname(fns.get(x.fn))+'('+x.args.map(emit).join(', ')+')';
    case 'builtin':
      if(x.key==='linear'&&!model) throw Error('nhany cần --model FILE.vnt');
      return 'vnt::'+x.key+'('+x.args.map(emit).join(', ')+')';
    case 'bin': {
      const a=emit(x.a),b=emit(x.b);
      if(x.op==='/'||x.op==='%') return 'vnt::divide('+a+','+b+','+(x.op==='%')+')';
      const term='('+a+' '+x.op+' '+b+')';
      return x.ty==='number'?'vnt::finite('+term+')':term;
    }
    }
  }
  function body(stmts,pad='  ') {
    return stmts.map(s=>{
      const x=emit(s.x), next=pad+'  ';
      if(s.kind==='let') return pad+'const auto& v'+s.id+' = '+x+';';
      if(s.kind==='print') return pad+'vnt::print('+x+');';
      if(s.kind==='return') return pad+'return '+x+';';
      if(s.kind==='if') return pad+'if ('+x+') {\n'+body(s.yes,next)+'\n'+pad+'} else {\n'+body(s.no,next)+'\n'+pad+'}';
      return pad+'for (const auto& v'+s.id+' : '+x+') {\n'+body(s.body,next)+'\n'+pad+'}';
    }).join('\n');
  }
  let out='#include "vnt_std.hpp"\n'+model;
  for(const f of fns.values()) {
    const ps=f.params.map(p=> (f.ffi?'double':'const '+types[p.ty.tag]+'&')+' v'+p.id).join(', ');
    if(f.ffi) out+='extern "C" double '+f.name+'('+ps+');\n';
    else if(!f.main) out+=types[f.ret]+' '+fname(f)+'('+ps+') {\n'+body(f.body)+'\n}\n';
    else out+='int main() try {\n  vnt::setup();\n'+body(f.body)+'\n  return 0;\n} catch(const std::exception& e) { std::cerr << e.what() << "\\n"; return 1; }\n';
  }
  return out;
}
return {words,codes,lex,parse,run,cpp,tokens,ids,tagger,version:'0.1.1'};
});
