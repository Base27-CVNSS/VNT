/* Optional numeric backend. Emit the standard LLVM dialect of MLIR.
   No implicit fallback when the source leaves the supported subset. */
'use strict';
module.exports=function emitMLIR(defs) {
  const main=defs.find(f=>f.main);
  if(!main) throw Error('Thiếu hàm chính');
  const code=['module {','  llvm.func @vnt_print(f64)','  llvm.func @main() -> i32 {'];
  const env=new Map();
  function emit(line) {
    const id='%r'+code.length;
    code.push('    '+id+' = '+line);
    return id;
  }
  function scalar(v) {
    if(typeof v!=='string') throw Error('MLIR cần đối số vô hướng');
    return v;
  }
  function literal(n) {
    return emit('llvm.mlir.constant('+n.toExponential(17)+' : f64) : f64');
  }
  function expr(e) {
    if(e.kind==='lit'&&e.ty==='number') return literal(e.value);
    if(e.kind==='var') return env.get(e.id);
    if(e.kind==='neg') return emit('llvm.fneg '+scalar(expr(e.x))+' : f64');
    if(e.kind==='array') return e.items.map(expr);
    if(e.kind==='bin'&&['+','-','*'].includes(e.op)&&e.ty==='number') {
      const op={'+':'fadd','-':'fsub','*':'fmul'}[e.op];
      return emit('llvm.'+op+' '+scalar(expr(e.a))+', '+scalar(expr(e.b))+' : f64');
    }
    if(e.kind==='builtin'&&e.key==='dot') {
      const a=expr(e.args[0]), w=e.args[1];
      if(w.kind!=='array'||w.items.length!==a.length) throw Error('MLIR cần trọng số hằng cùng độ dài');
      let acc=literal(0);
      w.items.forEach((v,i)=>{
        const n=v.kind==='lit'?v.value:v.kind==='neg'&&v.x.kind==='lit'?-v.x.value:NaN;
        if(![-1,0,1].includes(n)) throw Error('Sai trọng số tam phân');
        if(n) acc=emit('llvm.'+(n>0?'fadd':'fsub')+' '+acc+', '+scalar(a[i])+' : f64');
      });
      return acc;
    }
    throw Error('Ngoài tập con số học MLIR 0.1');
  }
  for(const s of main.body) {
    if(s.kind==='let') env.set(s.id,expr(s.x));
    else if(s.kind==='print') {
      const value=scalar(expr(s.x));
      code.push('    llvm.call @vnt_print('+value+') : (f64) -> ()');
    } else throw Error('MLIR 0.1 hỗ trợ đặt biến và in số');
  }
  const zero=emit('llvm.mlir.constant(0 : i32) : i32');
  code.push('    llvm.return '+zero+' : i32','  }','}');
  return code.join('\n')+'\n';
};
