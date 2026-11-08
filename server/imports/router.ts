import {Router} from 'express';
import multer from 'multer';
import {PDF_IMPORT_LIMITS} from '../../shared/contract-import.ts';
import {analyzePdf} from './analyze-pdf.ts';
import {ImportError} from './errors.ts';
export const contractImportRouter=Router();
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:PDF_IMPORT_LIMITS.bytes,files:1,fields:0,parts:2},fileFilter:(_req,file,done)=>{
 if(!/\.pdf$/i.test(file.originalname))done(new ImportError('PDF_ONLY','Bitte genau eine Datei im PDF-Format auswählen.',415));else done(null,true);
}}).single('document');
contractImportRouter.post('/extract',(req,res)=>{
 upload(req,res,async(error)=>{
  if(error){
   const tooLarge=error instanceof multer.MulterError&&error.code==='LIMIT_FILE_SIZE';
   res.status(tooLarge?413:error instanceof ImportError?error.status:400).json({error:tooLarge?'Die PDF darf höchstens 10 MB groß sein.':error instanceof ImportError?error.message:'Bitte genau eine PDF im Feld „document“ hochladen.',code:tooLarge?'FILE_TOO_LARGE':error instanceof ImportError?error.code:'INVALID_UPLOAD'});return;
  }
  const file=req.file;
  if(!file){res.status(400).json({error:'Bitte eine PDF-Datei auswählen.',code:'FILE_REQUIRED'});return;}
  // MIME and file extensions alone cannot establish that the content is a PDF.
  if(!file.buffer.subarray(0,1024).includes(Buffer.from('%PDF-'))){res.status(415).json({error:'Die Datei ist keine gültige PDF. Bitte eine PDF-Datei auswählen.',code:'PDF_ONLY'});return;}
  const controller=new AbortController();
  const disconnect=()=>{if(!res.writableEnded)controller.abort();};res.once('close',disconnect);
  res.setHeader('Cache-Control','no-store');
  try{const result=await analyzePdf(file.buffer,controller.signal);if(!res.destroyed)res.json(result);}
  catch(caught){if(!res.destroyed){const e=caught instanceof ImportError?caught:new ImportError('PROCESSING_FAILED','Die PDF konnte nicht ausgewertet werden. Bitte erneut versuchen.',503);res.status(e.status).json({error:e.message,code:e.code});}}
  finally{res.off('close',disconnect);req.file=undefined;}
 });
});
