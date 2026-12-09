import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';

function worker(online:boolean) {
  const handlers=new Map<string,(event:Record<string,unknown>)=>void>();
  const cached:string[]=[];
  const origin='http://localhost:3000';
  const network=(request:Request)=>online?Promise.resolve(request):Promise.reject(new Error('offline'));
  runInNewContext(readFileSync('public/sw.js','utf8'),{
    URL,fetch:network,
    self:{location:{origin},addEventListener:(name:string,handler:(event:Record<string,unknown>)=>void)=>handlers.set(name,handler),
      skipWaiting:()=>{},clients:{claim:()=>{}}},
    caches:{open:()=>Promise.resolve({addAll:(paths:string[])=>cached.push(...paths),match:()=>Promise.resolve('/offline')})}
  });
  return {origin,handlers,cached};
}

test('offline worker installs only public fallback and icons',async()=>{
  const {handlers,cached}=worker(true);
  let installed:Promise<unknown>|undefined;
  handlers.get('install')?.({waitUntil:(value:Promise<unknown>)=>{installed=value}});
  await installed;
  assert.deepEqual(cached,['/offline','/icons/icon-192.png','/icons/icon-512.png']);
});

test('private evidence, mutations, and foreign assets never enter the cache path',()=>{
  const {handlers,origin}=worker(true);
  for(const request of [
    {url:origin+'/api/evidence/private',mode:'cors',method:'GET'},
    {url:origin+'/api/workflow/submitProgress',mode:'cors',method:'POST'},
    {url:origin+'/operations?_rsc=private',mode:'cors',method:'GET'},
    {url:'https://example.com/icons/icon-192.png',mode:'cors',method:'GET'}
  ]){
    handlers.get('fetch')?.({request,respondWith:()=>assert.fail('Private request intercepted')});
  }
});

test('navigation uses network first and public fallback when offline',async()=>{
  for(const online of [true,false]){
    const {handlers,origin}=worker(online);
    const request={url:origin+'/operations',mode:'navigate',method:'GET'};
    let result:Promise<unknown>|undefined;
    handlers.get('fetch')?.({request,respondWith:(value:Promise<unknown>)=>{result=value}});
    assert.equal(await result,online?request:'/offline');
  }
});
