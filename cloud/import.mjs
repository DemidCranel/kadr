/** Bootstrap the dedicated Kadr project using the authenticated CLI, never a key in source. */
import {execFileSync} from 'node:child_process';
import {readFileSync,readdirSync,existsSync,mkdirSync,writeFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import assert from 'node:assert/strict';
const ref=process.argv[2];
assert.match(ref||'',/^[a-z0-9]{20}$/);
const url='https://'+ref+'.supabase.co';
const cli=(...args)=>execFileSync(process.execPath,['node_modules/supabase/dist/supabase.js',...args],{encoding:'utf8'});
const keys=JSON.parse(cli('projects','api-keys','--remote='+ref,'--reveal','-o','json'));
const secret=keys.find(x=>x.api_key?.startsWith('sb_secret_'))?.api_key||keys.find(x=>x.name==='service_role')?.api_key;
const publicKey=keys.find(x=>x.api_key?.startsWith('sb_publishable_'))?.api_key||keys.find(x=>x.name==='anon')?.api_key;
assert(secret&&publicKey,'No project keys');
const db=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
async function data(request){
  const {data,error}=await request;
  if(error)throw new Error(error.message);
  return data;
}
const expected=readFileSync('supabase/migrations/20261216000200_demo.sql','utf8');
for(const [bucket,ext,mime] of [['kadr-video','.mp4','video/mp4'],['kadr-cover','.jpg','image/jpeg']]){
  const storage=db.storage.from(bucket);
  const stored=await data(storage.list('demo'));
  for(const file of readdirSync('../demo').filter(f=>/^\d+\.(mp4|jpg)$/.test(f)&&f.endsWith(ext)&&expected.includes("'demo/"+f+"'"))){
    const bytes=readFileSync('../demo/'+file);
    const existing=stored.find(x=>x.name===file);
    if(existing){assert.equal(existing.metadata.size,bytes.length); continue;}
    await data(storage.upload('demo/'+file,bytes,{contentType:mime,upsert:false}));
    console.log('Uploaded',file);
  }
}
mkdirSync('../instance',{recursive:true});
const file='../instance/'+ref+'-admin.txt';
if(!existsSync(file))writeFileSync(file,'admin-'+randomBytes(8).toString('hex')+'@kadr.example.org\n'+randomBytes(24).toString('base64url')+'\n',{flag:'wx',mode:0o600});
const [email,password]=readFileSync(file,'utf8').trim().split('\n');
const login=createClient(url,publicKey,{auth:{persistSession:false,autoRefreshToken:false}});
const {data:session}=await login.auth.signInWithPassword({email,password});
const {user}=session.user?session:await data(db.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{name:'Администратор'}}));
assert.match(user.id,/^[0-9a-f-]{36}$/);
cli('db','query','--remote='+ref,'--yes',"update kadr.profiles set admin=true where id='"+user.id+"'");
if(!session.user)await data(login.auth.signInWithPassword({email,password}));
assert.equal(await data(login.rpc('kadr_admin')),true);
await login.auth.signOut({scope:'local'});
console.log('Administrator verified, credentials in '+file);
writeFileSync('project.local.json',JSON.stringify({KADR_URL:url,KADR_PUBLIC_KEY:publicKey}));
