export function readRoute(){
 const match=location.hash.match(/^#contracts\/([a-f0-9-]+)$/i);
 return match?{page:'contract',contractId:match[1]}:{page:location.hash==='#payments'?'payments':location.hash==='#insights'?'insights':'dashboard',contractId:null};
}
