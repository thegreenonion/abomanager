import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

test('UI- und API-Quelldateien enthalten korrektes UTF-8 ohne beschädigte Sonderzeichen',async()=>{
 const root=new URL('../',import.meta.url);
 for(const folder of ['src','shared','server']){
  const base=new URL(folder+'/',root);
  for(const file of await readdir(base,{recursive:true})){
   if(!/\.(tsx?|css)$/.test(file))continue;
   const path=join(fileURLToPath(base),file);
   const source=new TextDecoder('utf-8',{fatal:true}).decode(await readFile(path));
   assert.ok(!/[\ufffd]|\u00c3[\u0080-\u00bf\u0153\u0178]|\u00c2[\u0080-\u00bf]|\u00e2\u20ac/.test(source),`Beschädigte Zeichen in ${folder}/${file}`);
  }
 }
});
