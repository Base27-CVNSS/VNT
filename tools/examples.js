const fs=require('node:fs');
const entries=['nhan','llm','cpu','giong','schema'].map(name=>[name,fs.readFileSync('examples/'+name+'.vnts','utf8').replace(/\r\n/g,'\n').trimEnd()]);
fs.writeFileSync('docs/examples.js','const samples = '+JSON.stringify(Object.fromEntries(entries),null,2)+';\n');
