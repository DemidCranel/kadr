import {JSDOM} from 'jsdom';
import {readFileSync} from 'node:fs';

import {build} from 'esbuild';
import assert from 'node:assert/strict';
const url='https://abcdefghijklmnopqrst.supabase.co';
const key='sb_publishable_build_test';
const browserSetup=process.argv.includes('--browser');
const html=readFileSync('web/index.html','utf8').replaceAll('SUPABASE_HOST',url);
const js=(await build({entryPoints:['web/main.js'],write:false,bundle:true,minify:true,format:'iife',
  define:{KADR_BROWSER:String(browserSetup),KADR_URL:JSON.stringify(url),KADR_PUBLIC_KEY:JSON.stringify(key)},target:'es2020'})).outputFiles[0].text;
const video={id:1,name:'Автор',avatar:1,title:'Волна',description:'Природа',category:'Спорт',views:123,likes:12,
 dislikes:1,created:'2026-12-16T01:00:00Z',duration:8,featured:1,hidden:false,mine:true,file:'demo/123.mp4',cover:'demo/123.jpg'};
const testPages=[
  ['?page=profile&stall=kadr_admin',true,'.profile',1],
  ['?page=profile&stall=kadr_catalog',true,'.profile',1],
  ['?page=profile&stall=token',true,'#retry',1],
  ['?page=profile',false,'.auth form',1],
  ['#error=access_denied&error_code=otp_expired',false,'#resend',1],
  ['#access_token=test&refresh_token=test&type=signup',false,'.auth form',1],
  ['?page=login',false,'#resend',1],
  ['',false,'.grid .card',2],['?q=Волна',false,'.grid .card',1],
  ['?page=watch&id=1',false,'.votes button:disabled',2],['?page=register',false,'.auth input',3],
  ['?page=admin',false,'.auth input',2],['?page=about',false,'#rules',1],
  ['?page=profile',true,'.card',1],['?page=upload',true,'input[type=file]',2],
  ['?page=admin',true,'.entry',2],['?page=watch&id=1',true,'.comment-form',1],
  ['?page=watch&id=999',false,'.empty',1],['?q=%3Cscript%3E',false,'.empty',1],
  ['?page=watch&id=2',false,'video',1],['?page=embed&id=2',false,'video.embedded',1],
  ['?page=admin&tab=users',true,'a.member',2],['?page=admin&tab=users#test',true,'.event',4],
  ['?page=admin&tab=users',false,'.auth input',2],['?page=admin&tab=users&limited=1',true,'.empty',1]
];
for (const [query,login,selector,count] of testPages) {
  const {window:w}=new JSDOM(html,{url:'https://example.github.io/kadr/'+query,runScripts:'outside-only'});
  Object.assign(w,{Response,Request,Headers,TextDecoder,TextEncoder,AbortController,AbortSignal,structuredClone,ReadableStream,WritableStream,TransformStream,MessageChannel});
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  const requests=[];
  const stall=new URL(w.location.href).searchParams.get('stall');
  let blocked=Boolean(stall);
  if(stall){
    const schedule=w.setTimeout.bind(w);
    w.setTimeout=(fn,ms,...args)=>schedule(fn,ms===8000||ms===10000?25:ms,...args);
  }
  let mail;
  w.fetch=async (input,opts)=>{
    const name=String(input.url||input).split('?')[0].split('/').pop();
    requests.push(name);
    if(name===stall&&blocked)return new Promise(()=>{});
    if(name==='resend'){
      mail={body:JSON.parse(opts.body),target:new URL(String(input.url||input)).searchParams.get('redirect_to')};
      return Response.json({});
    }
    if(name.startsWith('kadr-'))return Response.json(JSON.parse(opts.body).paths.map(path=>({path,signedURL:'/object/sign/'+name+'/'+path+'?token=test'})));
    const second={...video,id:2,name:'<img onerror=alert(1)>',title:'Рассвет',description:'Город',featured:2,mine:false,file:'a/2.mp4',cover:'a/2.jpg'};
    if(name==='kadr_ping')return new Response(null,{status:204});
    if(name==='kadr_history'){
      const {person,category}=JSON.parse(opts.body);
      assert.equal(person,'test');
      return Response.json(['view','comment','rating','upload'].filter(k=>category==='all'||k===category)
        .map(kind=>({kind,label:video.title,happened:video.created,video:1,body:kind==='comment'?'<img onerror=alert(1)>':null,rating:1})));
    }
    const r={kadr_admin:!query.includes('limited'),kadr_members:[{member:'test',name:'Тест',registered:video.created,last_seen:video.created,online:true},
       {member:'two',name:'Второй',registered:video.created,email:'two@example.org'}],
      kadr_comments:[{name:'Имя',body:'<script>alert(1)</script>',created:video.created}],
      kadr_catalog:query.includes('embed')?[second]:[video,second]}[name];
    if(r===undefined)throw Error(name);
    return Response.json(r);
  };
  if(login)w.localStorage.setItem('sb-abcdefghijklmnopqrst-auth-token',JSON.stringify({
    access_token:'test',refresh_token:'test',expires_at:Date.now()/1000+(stall==='token'?-10:3600),
    user:{id:'test',email:'test@example.org',user_metadata:{name:'<script>test()</script>'}}}));
  w.eval(js);
  await new Promise(resolve=>setTimeout(resolve,80));
  const d=w.document;
  assert.equal(d.querySelectorAll(selector).length,count,query+' '+requests+' '+d.body.textContent.slice(-200));
  assert.equal(d.querySelectorAll('#page script,[onerror]').length,0);
  if(stall){
    assert.equal(d.querySelector('#startup'),null);
    if(stall!=='token'){
      const retry=d.querySelector(stall==='kadr_admin'?'#role-status button':'#my-videos button');
      assert(retry&&d.querySelector('.profile [data-logout]'));
      assert.equal(d.querySelector('#admin-link').hidden,stall==='kadr_admin');
      blocked=false;
      retry.click();
      await new Promise(r=>setTimeout(r,40));
      assert(!d.querySelector('#admin-link').hidden);
      assert.equal(d.querySelectorAll('#my-videos .card').length,1);
    }
  }
  if(query.startsWith('#')){
    assert.equal(w.location.hash,'');
    assert.equal(w.location.search,'?page=login');
    assert(d.querySelector('#notice').textContent.includes(query.includes('error')?'устарела':'паролем'));
  }
  if(query==='?page=login'){
    d.querySelector('[name=email]').value='test@example.org';
    d.querySelector('#resend').click();
    await new Promise(r=>setTimeout(r,40));
    assert.equal(mail.target,'https://example.github.io/kadr/');
    assert.equal(mail.body.type,'signup');
    assert.equal(mail.body.email,'test@example.org');
    assert(!('password' in mail.body));
    assert(d.querySelector('#resend').disabled);
  }
  if(query.includes('tab=users')&&(!login||query.includes('limited')))assert(!requests.includes('kadr_members'));
  if(selector==='a.member'){
    assert(d.querySelector('.here'));
    const input=d.querySelector('.staff-tools input');
    input.value='two@';input.dispatchEvent(new w.Event('input'));
    assert.equal(d.querySelectorAll('a.member').length,1);
    assert(d.querySelector('a.member').textContent.includes('Второй'));
  }
  if(selector==='.event'){
    d.querySelector('[data-kind="comment"]').click();
    await new Promise(r=>setTimeout(r,30));
    assert.equal(d.querySelectorAll('.event').length,1);
    assert.equal(d.querySelector('.event p').textContent,'<img onerror=alert(1)>');
    assert.equal(d.querySelectorAll('.event img').length,0);
  }
  if(query===''){
    d.querySelector('.arrows button').click();
    assert.equal(d.querySelector('.slide:not([hidden]) h1').textContent,'Рассвет');
    assert.equal(new URL(d.querySelector('.card h3 a').href).pathname,'/kadr/');
  }
  if(query.includes('watch&id=1'))assert.equal(d.querySelector('video').src,browserSetup?'https://example.github.io/kadr/demo/123.mp4':url+'/functions/v1/media/1/file');
  if(query.includes('id=2'))assert.equal(d.querySelector('video').src,url+(browserSetup?'/storage/v1/object/sign/kadr-video/a/2.mp4?token=test':'/functions/v1/media/2/file'));
  w.close();
}
console.log('OK: '+testPages.length+' UI scenarios with mocked Supabase responses');
