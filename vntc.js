#!/usr/bin/env node
'use strict';
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const spawn=require('node:child_process').spawnSync, vnt=require('./docs/compiler');
const win=process.platform==='win32';
const [cmd,source,...rest]=process.argv.slice(2);
async function main(){
  if(cmd==='words') return console.table(Object.entries(vnt.codes).map(([k,code])=>({code,vi:vnt.words[k],alias:k})));
  if(!source||!['ffi-check','check','run','batch','build','emit','ast','llvm','mlir'].includes(cmd)) {
    console.log('VNT '+vnt.version+' · node vntc.js words | ffi-check file.vnts header.h | check|run|batch|ast|emit|mlir|llvm|build file.vnts [-o file] [--link object] [--model file.vnt]');
    if(cmd&&cmd!=='--help') process.exitCode=2;
    return;
  }
  const data=new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(source));
  const defs=vnt.parse(data);
  if(cmd==='ffi-check') {
    if(rest.length!==1) throw Error('Cần một tệp header C tương thích C++17');
    const symbols=defs.filter(f=>f.ffi);
    if(!symbols.length) throw Error('Không có khai báo FFI');
    const file=path.resolve(rest[0]);
    if(!fs.statSync(file).isFile()) throw Error('Cần tệp header');
    const cxx=process.env.CXX||(win?'cl':'g++');
    const msvc=/^(cl|clang-cl)(\.exe)?$/i.test(path.basename(cxx));
    const folder=fs.mkdtempSync(path.join(os.tmpdir(),'vnt-ffi-'));
    try {
      const unit=path.join(folder,'check.cpp');
      const lines=['#include <type_traits>', 'static_assert(sizeof(double)==8);'];
      for(const fn of symbols) {
        const signature='double(*)('+fn.params.map(()=>'double').join(',')+')';
        lines.push('static_assert(std::is_same_v<decltype(&::'+fn.name+'), '+signature+'>, "'+fn.name+'");');
      }
      fs.writeFileSync(unit,lines.join('\n')+'\n');
      const args=msvc?['/nologo','/std:c++17','/utf-8','/Zs','/FI'+file,unit]:
        ['-std=c++17','-fsyntax-only','-include',file,unit];
      const r=spawn(cxx,args,{stdio:'inherit',cwd:folder});
      if(r.error) throw r.error;
      if(r.status!==0) throw Error('Không xác nhận được chữ ký FFI');
      console.log('FFI OK · '+symbols.map(f=>f.name).join(', '));
    } finally {fs.rmSync(folder,{recursive:true,force:true});}
    return;
  }
  if(cmd==='check') return console.log('OK · '+source+' · '+defs.length+' khai báo');
  if(cmd==='ast') return console.log(JSON.stringify(defs,null,2));
  if(cmd==='run'||cmd==='batch') {
    const hasInput=defs.some(f=>f.main)&&vnt.lex(data).some(t=>t.k==='input');
    if(cmd==='run'&&!hasInput) return console.log(vnt.run(defs));
    const lines=require('node:readline').createInterface({input:process.stdin,crlfDelay:Infinity,terminal:false});
    let n=0;
    for await(const line of lines) {
      n++;
      if(cmd==='run') {console.log(vnt.run(defs,line));break;}
      try {
        const row=JSON.stringify({line:n,input:line,output:vnt.run(defs,line)})+'\n';
        if(!process.stdout.write(row)) await require('node:events').once(process.stdout,'drain');
      } catch(e) {throw Error('Bản ghi '+n+' · '+e.message);}
    }
    if(!n&&cmd==='run') console.log(vnt.run(defs));
    return;
  }
  let output,links=[],model='',modelPath;
  for(let i=0;i<rest.length;i+=2) {
    if(!rest[i+1]) throw Error('Thiếu đường dẫn');
    if(rest[i]==='-o') output=path.resolve(rest[i+1]);
    else if(rest[i]==='--model') {
      if(!['emit','build'].includes(cmd)) throw Error('--model cần build hoặc emit');
      modelPath=path.resolve(rest[i+1]);
      const result=spawn(win?'python':'python3',[path.join(__dirname,'tools','embed.py'),modelPath],
        {encoding:'utf8',maxBuffer:4*1024*1024});
      if(result.status!==0) throw Error(result.stderr||result.error?.message||'Đọc mô hình thất bại');
      model=result.stdout;
    }
    else if(rest[i]==='--link') links.push(path.resolve(rest[i+1]));
    else throw Error('Tùy chọn không hợp lệ');
  }
  const cpp=cmd==='mlir'?require('./tools/mlir')(defs):vnt.cpp(defs,model);
  if(output===path.resolve(source)||(modelPath&&output===modelPath)) throw Error('Trùng tệp nguồn');
  if(cmd==='emit'||cmd==='mlir') return output ? fs.writeFileSync(output,cpp) : process.stdout.write(cpp);
  const llvm=cmd==='llvm';
  output??=path.resolve(path.parse(source).name+(llvm?'.ll':win?'.exe':''));
  if(output===path.resolve(source)||(modelPath&&output===modelPath)) throw Error('Trùng tệp nguồn');
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'vnt-'));
  try {
    const file=path.join(folder,'vnt.cpp');
    fs.writeFileSync(file,cpp);
    const cxx=llvm?'clang++':process.env.CXX||(win?'cl':'g++');
    const inc=path.join(__dirname,'include');
    const msvc=/^(cl|clang-cl)(\.exe)?$/i.test(path.basename(cxx));
    if(model) links.push(msvc?'/DVNT_BUILD':'-DVNT_BUILD',path.join(__dirname,'src','kernel.cpp'));
    const args=msvc?['/nologo','/std:c++17','/utf-8','/EHsc','/O2','/MT','/fp:strict','/I'+inc,file,...links,'/Fe:'+output]:
      ['-std=c++17','-Os','-ffp-contract=off','-I'+inc,file,...links,...(llvm?['-S','-emit-llvm']:win?['-lnormaliz']:['-ldl']),'-o',output];
    const r=spawn(cxx,args,{stdio:'inherit',cwd:folder});
    if(r.error) throw r.error;
    if(r.status!==0) throw Error('Biên dịch thất bại');
    console.log(output);
  } finally { fs.rmSync(folder,{recursive:true,force:true}); }
}
main().catch(e=>{console.error('VNT · '+e.message);process.exitCode=1;});
