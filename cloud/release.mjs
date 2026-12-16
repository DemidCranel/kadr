/** Run from cloud/ after applying the SQL, deploying media, and importing the files. */
import {execFileSync} from 'node:child_process';
import {readdirSync, readFileSync, existsSync} from 'node:fs';
import {createClient} from '@supabase/supabase-js';
import assert from 'node:assert/strict';
if(existsSync('project.local.json')){
  const config=JSON.parse(readFileSync('project.local.json','utf8'));
  process.env.KADR_URL??=config.KADR_URL;
  process.env.KADR_PUBLIC_KEY??=config.KADR_PUBLIC_KEY;
}
const url=process.env.KADR_URL;
const browserSetup=process.env.KADR_BROWSER==='1';
const key=process.env.KADR_PUBLIC_KEY;
const repo=process.env.KADR_REPO||'kadr';
const owner=process.env.KADR_OWNER;
assert.match(owner||'',/^[a-zA-Z0-9-]+$/);
assert.match(repo,/^[a-zA-Z0-9-]+$/);
assert.match(url||'',/^https:\/\/[a-z0-9]{20}\.supabase\.co$/);
await import('./build.mjs');
const gh=(...args)=>execFileSync('gh',args,{encoding:'utf8'}).trim();
assert.equal(gh('api','user','--jq','.login'),owner);
const target=owner+'/'+repo, site='https://'+owner.toLowerCase()+'.github.io/'+repo+'/';
const db=createClient(url,key,{auth:{persistSession:false}});
let {data:rows,error}=await db.rpc('kadr_catalog');
if(error){
  if(!browserSetup || process.env.KADR_BOOTSTRAP!=='1'||error.code!=='PGRST202')throw error;
  const settings=await fetch(url+'/auth/v1/settings',{headers:{apikey:key,'Accept-Encoding':'identity'}});
  assert.equal(settings.status,200);
  console.log('Connected to Supabase, using static data until SQL is applied.');
  rows=JSON.parse(readFileSync('preview.local.json','utf8')).videos;
}else console.log('Supabase catalog loaded:',rows.length);
assert(rows.length>0);
async function checkMedia(v,type){
  let path=url+'/functions/v1/media/'+v.id+'/'+type;
  if(browserSetup){
    if(/^demo\/\d+\.(jpg|mp4)$/.test(v[type]))path=site+v[type];
    else{
      const result=await db.storage.from(type==='file'?'kadr-video':'kadr-cover').createSignedUrl(v[type],300);
      assert(result.data?.signedUrl);
      path=result.data.signedUrl;
    }
  }
  const res=await fetch(path,{headers:{Range:'bytes=0-1023','Accept-Encoding':'identity'}});
  assert.equal(res.status,206,'No range response for '+v.id+' '+type);
  if(res.headers.has('content-type'))assert(res.headers.get('content-type').startsWith(type==='file'?'video/':'image/'));
  const bytes=await res.arrayBuffer();
  assert.equal(bytes.byteLength,1024);
  if(browserSetup&&path.startsWith(site))assert(Buffer.from(bytes).equals(readFileSync('../'+v[type]).subarray(0,1024)));
}
for(const v of rows.slice(0,12))await Promise.all(['file','cover'].map(type=>checkMedia(v,type)));
console.log('Public catalog and media verified.');
const dir='dist';
const git=(...args)=>execFileSync('git',['-C',dir,...args],{encoding:'utf8'}).trim();
const allowed=/^(?:index\.html|app\.js|\.nojekyll|SOURCES\.md|static\/(?:avatars\/[0-9]+\.jpg|icons\.svg|logo\.svg|style\.css|manrope\.ttf|(?:manrope-OFL|lucide-LICENSE|supabase-LICENSE)\.txt))$/;
for(const file of readdirSync(dir,{recursive:true,withFileTypes:true})){
  if(!file.isFile()) continue;
  const path=(file.parentPath+'/'+file.name).replaceAll('\\','/').replace(/^dist\//,'');
  if(path.startsWith('.git/'))continue;
  assert(allowed.test(path)||['setup.html','admin-update.html'].includes(path)||/^demo\/\d+\.(mp4|jpg)$/.test(path),'Unexpected file: '+path);
  if(path.startsWith('demo/'))continue;
  if(!/\.(jpg|ttf)$/.test(path)){
    const body=readFileSync(dir+'/'+path,'utf8');
    assert(!/sb_secret_[A-Za-z0-9_-]{10,}|gh[pousr]_[A-Za-z0-9]{15,}|sbp_[a-f0-9]{20,}|postgres(ql)?:\/\//.test(body));
    for(const m of body.matchAll(/eyJ[\w-]+\.(eyJ[\w-]+)\.[\w-]+/g))
      assert.notEqual(JSON.parse(Buffer.from(m[1],'base64url')).role,'service_role');
  }
}
if(!existsSync('dist/.git')){
  gh('repo','create',target,'--public','--description','Кадр · Учебный видеохостинг');
  git('init','-b','main');
  git('remote','add','origin','https://github.com/'+target+'.git');
}
assert.equal(git('remote','get-url','origin'),'https://github.com/'+target+'.git');
git('add','--','index.html','app.js','.nojekyll','SOURCES.md','static');
if(!browserSetup&&git('ls-files','demo/'))git('add','-u','--','demo/');
if(git('diff','--cached','--name-only'))
  git('-c','user.name='+owner,'-c','user.email='+gh('api','user','--jq','.id')+'+'+owner+'@users.noreply.github.com','commit','-m','Publish Kadr web app');
git('-c','credential.helper=','-c','credential.helper=!gh auth git-credential','push','origin','main');
const endpoint='repos/'+target+'/pages';
try{gh('api',endpoint);}catch(e){
  if(!String(e.stderr).includes('404'))throw e;
  gh('api','--method','POST',endpoint,'-f','source[branch]=main','-f','source[path]=/');
}
for(let i=0;i<48;i++){
  const res=await fetch(site+'app.js?version='+git('rev-parse','--short','HEAD'),{cache:'no-store',headers:{'Accept-Encoding':'identity'}});
  if(res.ok&&(await res.text())===readFileSync('dist/app.js','utf8')){
    const html=await fetch(site+'?page=watch&id='+rows[0].id,{headers:{'Accept-Encoding':'identity'}});
    assert(html.ok&&(await html.text()).includes(url));
    console.log('Published and verified: '+site);
    process.exit(0);
  }
  await new Promise(resolve=>setTimeout(resolve,5000));
}
throw Error('Pages publication not verified, check '+site);
