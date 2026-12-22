#!/usr/bin/env node
'use strict';
const fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const spawn=require('node:child_process').spawnSync, vnt=require('./docs/compiler');
const win=process.platform==='win32';
const [cmd,source,...rest]=process.argv.slice(2);
function main(){
  if(cmd==='words') return console.table(Object.entries(vnt.codes).map(([k,code])=>({code,vi:vnt.words[k],alias:k})));
  if(!source||!['check','run','build','emit','ast','llvm','mlir'].includes(cmd)) {
    console.log('VNT '+vnt.version+' · node vntc.js words | check|run|ast|emit|mlir|llvm|build file.vnts [-o file] [--link object]');
    if(cmd&&cmd!=='--help') process.exitCode=2;
    return;
  }
  const data=new TextDecoder('utf-8',{fatal:true}).decode(fs.readFileSync(source));
  const defs=vnt.parse(data);
  if(cmd==='check') return console.log('OK · '+source+' · '+defs.length+' khai báo');
  if(cmd==='ast') return console.log(JSON.stringify(defs,null,2));
  if(cmd==='run') {
    let line='';
    if(defs.some(f=>f.main)&&vnt.lex(data).some(t=>t.k==='input'))
      line=fs.readFileSync(0,'utf8').split(/\r?\n/)[0];
    return console.log(vnt.run(defs,line));
  }
  let output,links=[];
  for(let i=0;i<rest.length;i+=2) {
    if(!rest[i+1]) throw Error('Thiếu đường dẫn');
    if(rest[i]==='-o') output=path.resolve(rest[i+1]);
    else if(rest[i]==='--link') links.push(path.resolve(rest[i+1]));
    else throw Error('Tùy chọn không hợp lệ');
  }
  const cpp=cmd==='mlir'?require('./tools/mlir')(defs):vnt.cpp(defs);
  if(output===path.resolve(source)) throw Error('Trùng tệp nguồn');
  if(cmd==='emit'||cmd==='mlir') return output ? fs.writeFileSync(output,cpp) : process.stdout.write(cpp);
  const llvm=cmd==='llvm';
  output??=path.resolve(path.parse(source).name+(llvm?'.ll':win?'.exe':''));
  if(output===path.resolve(source)) throw Error('Trùng tệp nguồn');
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'vnt-'));
  try {
    const file=path.join(folder,'vnt.cpp');
    fs.writeFileSync(file,cpp);
    const cxx=llvm?'clang++':process.env.CXX||(win?'cl':'g++');
    const inc=path.join(__dirname,'include');
    const msvc=/^(cl|clang-cl)(\.exe)?$/i.test(path.basename(cxx));
    const args=msvc?['/nologo','/std:c++17','/utf-8','/EHsc','/O2','/MT','/fp:strict','/I'+inc,file,...links,'/Fe:'+output]:
      ['-std=c++17','-Os','-ffp-contract=off','-I'+inc,file,...links,...(llvm?['-S','-emit-llvm']:win?['-lnormaliz']:['-ldl']),'-o',output];
    const r=spawn(cxx,args,{stdio:'inherit',cwd:folder});
    if(r.error) throw r.error;
    if(r.status!==0) throw Error('Biên dịch thất bại');
    console.log(output);
  } finally { fs.rmSync(folder,{recursive:true,force:true}); }
}
try { main(); } catch(e) {console.error('VNT · '+e.message);process.exitCode=1;}
