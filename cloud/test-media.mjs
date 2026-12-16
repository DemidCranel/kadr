import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {transform} from 'esbuild';
import {createClient} from '@supabase/supabase-js';
import {runInNewContext} from 'node:vm';

// Exercise the real URL parser and Supabase client with mocked API responses.
const source=readFileSync('supabase/functions/media/index.ts','utf8');
const {code}=await transform(source.replace(/^import .*?;\s*/,''),{loader:'ts'});
let handle;
const domain='https://test.supabase.co';
const calls=[];
async function request(url,params){
  const path=new URL(url).pathname;
  calls.push(path);
  if(path==='/rest/v1/rpc/kadr_media'){
    const {vid}=JSON.parse(params.body);
    const row={file:'demo/123.mp4',cover:'demo/123.jpg'};
    return Response.json(vid===12?[row]:[]);
  }
  assert.match(path,/^\/storage\/v1\/object\/sign\/kadr-(video|cover)\/demo\/123\.(mp4|jpg)$/);
  assert.equal(JSON.parse(params.body).expiresIn,300);
  return Response.json({signedURL:'/object/sign/demo/'+path.split('/').pop()+'?token=test'});
}
const env={SUPABASE_URL:domain,SUPABASE_SECRET_KEYS:JSON.stringify({default:'test'})};
runInNewContext(code,{URL,Response,Request,
  Deno:{env:{get:key=>env[key]},serve:fn=>{handle=fn;}},
  createClient:(url,key,opts)=>createClient(url,key,{...opts,global:{fetch:request}})
});
const call=(path,method='GET')=>handle(new Request(domain+'/functions/v1/media/'+path,{method}));
assert.equal((await call('12/file','POST')).status,405);
assert.equal((await call('12/file.txt')).status,404);
assert.equal((await call('0/file')).status,404);
assert.equal(calls.length,0);
assert.equal((await call('34/file')).status,404);
assert.equal(calls.length,1);
for(const [method,kind,ext] of [['GET','file','mp4'],['HEAD','cover','jpg']]){
  const result=await call('12/'+kind,method);
  assert.equal(result.status,307);
  assert.equal(result.headers.get('cache-control'),'no-store');
  assert.equal(result.headers.get('location'),domain+'/storage/v1/object/sign/demo/123.'+ext+'?token=test');
}
console.log('OK: media redirects, unavailable videos and cover links');
