export function readRoute(){
 const match=location.hash.match(/^#contracts\/([a-f0-9-]+)(\?from=archive)?$/i);
 return match?{page:'contract',contractId:match[1],fromArchive:!!match[2]}:{page:location.hash==='#archive'?'archive':location.hash==='#payments'?'payments':location.hash==='#insights'?'insights':'dashboard',contractId:null,fromArchive:false};
}
