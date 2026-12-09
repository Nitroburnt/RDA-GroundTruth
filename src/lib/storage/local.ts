import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
export const MAX_IMAGE_BYTES=5*1024*1024;
export function validImage(bytes:Uint8Array, mime:string):boolean {
 if (!bytes.length || bytes.length>MAX_IMAGE_BYTES) return false;
 const b=Buffer.from(bytes);
 if(mime==='image/jpeg') return b.length>=3 && b[0]===0xff && b[1]===0xd8 && b[2]===0xff;
 if(mime==='image/png') return b.length>=8 && b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
 if(mime==='image/webp') return b.length>=12 && b.toString('ascii',0,4)==='RIFF' && b.toString('ascii',8,12)==='WEBP';
 return false;
}
function location(key:string){if(!/^[a-f0-9-]{36}$/.test(key)) throw new Error('Invalid storage key');const root=path.resolve(process.env.LOCAL_EVIDENCE_DIR || './storage/evidence');
 const fromPublic=path.relative(path.resolve('public'),root);
 if (!fromPublic || (!fromPublic.startsWith('..'+path.sep) && fromPublic!=='..' && !path.isAbsolute(fromPublic))) throw new Error('Evidence storage must be outside the public directory');
 return path.join(root,key)}
export const localStorage = {
 async put(bytes:Uint8Array,mime:string){if(!validImage(bytes,mime)) throw new Error('Invalid image'); try {
  await sharp(bytes,{limitInputPixels:24_000_000,failOn:'warning'}).stats();
 } catch { throw new Error('The selected image is damaged or too large to process.'); }
 const key=randomUUID();const file=location(key);await mkdir(path.dirname(file),{recursive:true});await writeFile(file,bytes,{flag:'wx'});return key},
 async get(key:string){return readFile(location(key))},
 async delete(key:string){await unlink(location(key))}
};
