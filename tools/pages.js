'use strict';
// Publish the offline editor at the project root without a redirect or a second asset tree.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8').replace(/\r\n/g,'\n');
const html=read('docs/index.html');
const home=html.replace(/\b(href|src)="(?![a-z]+:|#|\/)([^"]+)"/gi,
    (_,attr,file)=>attr+'="docs/'+file+'"');
if(process.argv.includes('--check')) {
    assert.equal(read('index.html'),home,'Refresh the home page with node tools/pages.js');
    for(const [,file] of home.matchAll(/\b(?:href|src)="(docs\/[^"]+)"/g))
        assert.ok(fs.statSync(path.join(root,file)).isFile(),file);
    assert.match(home,/name="author" content="Long Ngo"/);
    assert.match(home,/Giấy phép MIT/);
    assert.match(read('LICENSE'),/^MIT License\n\nCopyright \(c\) 2026 Long Ngo/);
    console.log('GitHub Pages and offline editor match');
} else {
    fs.writeFileSync(path.join(root,'index.html'),home);
}
