import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { validImage, MAX_IMAGE_BYTES } from '../src/lib/storage/local';
describe('evidence validation',()=>{
 it('accepts matching supported signatures',()=>{assert.equal(validImage(Buffer.from([137,80,78,71,13,10,26,10]),'image/png'),true);assert.equal(validImage(Buffer.from([255,216,255]),'image/jpeg'),true);assert.equal(validImage(Buffer.from('RIFFxxxxWEBP'),'image/webp'),true)});
 it('rejects mismatch, unsupported types and oversized images',()=>{assert.equal(validImage(Buffer.from('hello'),'image/png'),false);assert.equal(validImage(Buffer.from([255,216,255]),'image/gif'),false);assert.equal(validImage(new Uint8Array(MAX_IMAGE_BYTES+1),'image/jpeg'),false)});
});
