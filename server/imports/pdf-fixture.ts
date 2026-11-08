// Synthetic PDF fixtures for parser/API tests. No user documents or rendering.
export function textPdf(pages:string[][],encrypted=false):Uint8Array {
 const objects:string[]=['<< /Type /Catalog /Pages 2 0 R >>','', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'];
 const kids:string[]=[];
 for(const lines of pages){
  const pageId=objects.length+1,streamId=pageId+1;kids.push(`${pageId} 0 R`);
  const stream='BT /F1 11 Tf '+lines.map((line,i)=>`1 0 0 1 40 ${780-i*18} Tm (${line.replaceAll('\\','\\\\').replaceAll('(','\\(').replaceAll(')','\\)')}) Tj`).join('\n')+' ET';
  objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${streamId} 0 R >>`,`<< /Length ${Buffer.byteLength(stream,'latin1')} >>\nstream\n${stream}\nendstream`);
 }
 objects[1]=`<< /Type /Pages /Count ${pages.length} /Kids [${kids.join(' ')}] >>`;
 if(encrypted)objects.push('<< /Filter /Standard /V 1 /R 2 /Length 40 /O <'+'00'.repeat(32)+'> /U <'+'00'.repeat(32)+'> /P -4 >>');
 let pdf='%PDF-1.4\n';const offsets=[0];
 objects.forEach((obj,i)=>{offsets.push(Buffer.byteLength(pdf,'latin1'));pdf+=`${i+1} 0 obj\n${obj}\nendobj\n`;});
 const xref=Buffer.byteLength(pdf,'latin1');
 pdf+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n`+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('');
 pdf+=`trailer\n<< /Size ${objects.length+1} /Root 1 0 R${encrypted?` /Encrypt ${objects.length} 0 R /ID [<${'01'.repeat(16)}> <${'01'.repeat(16)}>]`:''} >>\nstartxref\n${xref}\n%%EOF`;
 return new Uint8Array(Buffer.from(pdf,'latin1'));
}
