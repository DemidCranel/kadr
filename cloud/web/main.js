import { createClient } from '@supabase/supabase-js';
import { people,adminNav } from './people.js';

const emailRedirectTo=new URL('./',location.href).href;
// The email link verifies the address at Supabase. Require normal password
// sign-in and clear the callback before any application network requests.
function confirmationResult(){
  const hash=new URLSearchParams(location.hash.slice(1));
  const query=new URLSearchParams(location.search);
  const value=k=>hash.get(k)||query.get(k);
  const failed=value('error')||value('error_code');
  if(!failed&&!value('access_token')&&!value('code')&&!value('refresh_token'))return null;
  history.replaceState(null,'','?page=login');
  if(failed)return value('error_code')==='otp_expired'
    ?'Ссылка устарела или уже использована. Попробуйте войти. Если почта не подтверждена, запросите новое письмо.'
    :'Не удалось проверить ссылку. Попробуйте войти или запросите новое письмо.';
  return 'Ссылка из письма открыта. Войдите с паролем, который указали при регистрации.';
}
const confirmation=confirmationResult();
let preview = typeof KADR_PREVIEW !== 'undefined' ? KADR_PREVIEW : null;
const initialCatalog=typeof KADR_INITIAL_CATALOG!=='undefined'?KADR_INITIAL_CATALOG:null;
const browserSetup=typeof KADR_BROWSER!=='undefined'&&KADR_BROWSER;
const embedded=new URLSearchParams(location.search).get('page')==='embed';
const db = preview ? null : createClient(KADR_URL, KADR_PUBLIC_KEY, {auth:{detectSessionInUrl:false,persistSession:!embedded,autoRefreshToken:!embedded}});
const $ = s => document.querySelector(s);
const all = s => [...document.querySelectorAll(s)];
const params = new URLSearchParams(location.search);
const page = params.get('page') || 'home';
const id = Number(params.get('id'));
const root = $('#page');
const topics = {'Путешествия':'plane','Музыка':'music-2','Спорт':'dumbbell','Природа':'mountain','Творчество':'palette','Город':'building-2','Другое':'shapes'};
const sorts = {new:'Сначала новые',popular:'По просмотрам',likes:'По лайкам'};
let user, admin=false, videos=[];
const esc = s => String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon = n => `<svg class="icon i-${n}" aria-hidden="true"><use href="./static/icons.svg#${n}"></use></svg>`;
const avatar = p => p.avatar==null ? `<span class="avatar">${esc(Array.from(p.name)[0]?.toUpperCase())}</span>` : `<img class="avatar" src="./static/avatars/${Number(p.avatar)}.jpg" alt="">`;
const num = n => n.toLocaleString('ru-RU');
const date = s => new Date(s).toLocaleDateString('ru-RU',{day:'numeric',month:'short',year:'numeric'});
const dur = n => [Math.floor(n/3600)||null,Math.floor(n/60)%60,n%60].filter(v=>v!==null).map((v,i)=>i?String(v).padStart(2,'0'):v).join(':');
const watch = v => '?page=watch&id='+v.id;
const demo = v => browserSetup && /^demo\/\d+\.mp4$/.test(v.file);
const link = (v,kind) => esc(preview||demo(v) ? new URL(v[kind],location.href).href :
  browserSetup||v.hidden ? v[kind+'Url'] : KADR_URL+'/functions/v1/media/'+v.id+'/'+kind);
const embedLink = v => new URL('?page=embed&id='+v.id,location.href).href;
const title = name => document.title=name+' · Кадр';
async function data(request) {
  const {data,error}=await request;
  if(error) throw error;
  return data;
}
const rpc = (name,args={}) => data(db.rpc('kadr_'+name,args));
function notify(text) {
  const n=$('#notice');
  n.textContent=text;
  n.hidden=false;
  n.scrollIntoView({block:'nearest'});
}
function explain(e) {
  if(e instanceof InputError) return e.message;
  if(e.code==='invalid_credentials') return 'Неверная почта или пароль.';
  if(e.code==='email_not_confirmed') return 'Почта ещё не подтверждена. Откройте последнее письмо или нажмите «Отправить письмо повторно».';
  if(e.code==='email_address_not_authorized') return 'Отправка писем на этот адрес ещё не настроена владельцем сайта.';
  if(e.code==='user_already_exists') return 'Этот адрес уже используется.';
  if(e.code==='weak_password') return 'Выберите более сложный пароль.';
  if(e.code==='over_email_send_rate_limit') return 'Лимит писем исчерпан. Проверьте входящие и спам. Повторите попытку позже.';
  if(e.status===429) return 'Слишком много запросов. Повторите позже.';
  if(e.message?.includes('closed')) return 'Автор больше не принимает комментарии.';
  if(e.message?.includes('row-level')) return 'Проверьте формат файлов и лимит публикаций.';
  return 'Не удалось выполнить запрос. Проверьте соединение и повторите попытку.';
}
class InputError extends Error {}
// Bound UI waits even if refreshing a session or downloading a response stalls.
async function bounded(request,ms=10000){
  let timer;
  try{
    return await Promise.race([request,new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(new InputError('Сервер долго не отвечает. Повторите попытку.')),ms);
    })]);
  }finally{clearTimeout(timer);}
}
function form(selector,handler) {
  all(selector).forEach(el=>el.onsubmit=async event=>{
    event.preventDefault();
    const buttons=[...el.querySelectorAll('button')];
    buttons.forEach(b=>b.disabled=true);
    $('#notice').hidden=true;
    try { await handler(new FormData(el),event.submitter,el); }
    catch(e) {notify(explain(e));}
    finally {buttons.forEach(b=>b.disabled=false);}
  });
}
function header() {
  const dark=localStorage.getItem('kadr-theme')==='dark';
  document.documentElement.classList.toggle('dark',dark);
  $('.tools').innerHTML=`<button id="theme" title="Сменить тему" aria-label="Сменить тему" aria-pressed="${dark}">${icon('moon')}${icon('sun')}</button>`+
    (preview?'<a class="btn" href="?page=about">О сервисе</a>':user?`<a class="btn primary add" href="?page=upload" aria-label="Добавить видео">${icon('plus')}<span>Добавить видео</span></a>
    <details class="account"><summary aria-label="Меню аккаунта">${avatar(user)}${icon('chevron-down')}</summary>
    <div class="menu"><strong>${esc(user.name)}</strong>
    <a href="?page=profile">${icon('user')}Личный кабинет</a>
    ${admin?`<a href="?page=admin">${icon('shield-check')}Модерация</a>`:''}
    <button data-logout>${icon('log-out')}Выйти</button></div></details>`:
    `<a class="login" href="?page=login&id=${id}">Войти</a><a class="btn primary" href="?page=register&id=${id}">Регистрация</a>`);
  $('#theme').onclick=()=>{
    const on=document.documentElement.classList.toggle('dark');
    $('#theme').setAttribute('aria-pressed',on);
    localStorage.setItem('kadr-theme',on?'dark':'light');
  };
}
document.addEventListener('click',async e=>{
  all('details[open]').forEach(d=>{if(!d.contains(e.target)) d.open=false;});
  if(e.target.closest('[data-logout]')){
    try{await bounded(data(db.auth.signOut({scope:'local'}))); location.replace('./');}
    catch(err){notify(explain(err));}
  }
});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape') all('details').forEach(d=>d.open=false);
  if(e.key==='/'&&!e.target.matches('input,textarea,select')){e.preventDefault();$('.search input').focus();}
});
function card(v,mine=false) {
  const off=v.hidden&&(!admin||(mine&&!v.coverUrl));
  return `<article class="card">
  <a class="cover" ${off?'':'href="'+watch(v)+'"'} tabindex="-1" aria-label="${esc(v.title)}">
  ${off?icon('eye-off'):`<img src="${link(v,'cover')}" loading="lazy" alt=""><span class="hover-play">${icon('play')}</span>`}
  <span class="duration">${dur(v.duration)}</span></a>
  <div class="card-body">${avatar(v)}<div class="card-text">
  <h3>${off?esc(v.title):`<a href="${watch(v)}">${esc(v.title)}</a>`}</h3>
  <div class="by">${esc(v.name)}</div><div class="stats">
  <span>${icon('eye')}${num(v.views)}</span><span>${icon('thumbs-up')}${num(v.likes)}</span><span>${date(v.created)}</span></div>
  ${mine&&v.hidden?'<small>Скрыто администратором</small>':''}
  ${mine&&v.locked?'<small>Комментарии закрыты</small>':''}</div></div></article>`;
}
function home() {
  const q=(params.get('q')||'').trim().slice(0,100);
  const category=Object.hasOwn(topics,params.get('category'))?params.get('category'):'';
  const sort=Object.hasOwn(sorts,params.get('sort'))?params.get('sort'):'new';
  $('.search input').value=q;
  const matches=videos.filter(v=>!v.hidden&&(!category||v.category===category)&&
    (v.title+' '+v.name+' '+v.description).toLowerCase().includes(q.toLowerCase()));
  if(sort!=='new')matches.sort((a,b)=>sort==='popular'?b.views-a.views:b.likes-a.likes);
  const featured=q||category?[]:matches.filter(v=>v.featured).sort((a,b)=>a.featured-b.featured);
  const filter=(category,sort)=>'?'+new URLSearchParams({q,category,sort});
  title(q||category||'Главная');
  root.innerHTML=(featured.length?`<section class="hero" aria-label="Выбор редакции">
    ${featured.map((v,i)=>`<article class="slide slide-${v.featured}" ${i?'hidden':''}>
    <img class="backdrop" src="${link(v,'cover')}" alt="">
    <div class="pitch"><span class="badge">${icon('sparkles')}Выбор редакции</span>
    <h1>${esc(v.title)}</h1><div class="details">${avatar(v)}<b>${esc(v.name)}</b><i></i>
    <span>${icon('eye')}${num(v.views)}</span><i></i><span>${date(v.created)}</span></div>
    <a class="btn primary watch" href="${watch(v)}&play=1">${icon('play')}Смотреть</a></div></article>`).join('')}
    ${featured.length>1?`<div class="dots">${featured.map((v,i)=>`<button aria-label="${esc(v.title)}" aria-pressed="${!i}"></button>`).join('')}</div>
    <div class="arrows"><button aria-label="Предыдущее видео">${icon('chevron-left')}</button><button aria-label="Следующее видео">${icon('chevron-right')}</button></div>`:''}</section>`:
    `<h1>${q?'Поиск по запросу «'+esc(q)+'»':category||'Все видео'}</h1>`)+
    `<div class="filters"><nav aria-label="Категории" class="chips">
    ${Object.entries({'':'layout-grid',...topics}).map(([k,g])=>`<a href="${filter(k,sort)}" ${category===k?'aria-current="page"':''}>${icon(g)}${k||'Все'}</a>`).join('')}</nav>
    <details class="sort"><summary aria-label="Сортировка">${icon('arrow-down-wide-narrow')}<span>${sorts[sort]}</span>${icon('chevron-down')}</summary>
    <div class="menu">${Object.entries(sorts).map(([k,s])=>`<a href="${filter(category,k)}">${s}${sort===k?icon('check'):''}</a>`).join('')}</div></details></div>
    <section class="grid" aria-label="Видеоролики">${matches.map(v=>card(v)).join('')}</section>
    ${matches.length?'':`<div class="empty">${icon('search')}<h2>Здесь пока нет видео</h2><p>Попробуйте другой запрос или категорию.</p><a class="btn" href="./">Все видео</a></div>`}`;
  carousel();
}

function carousel(){
const slides = all('.slide');
const dots = all('.dots button');
let active = 0;
function show(index) {
  active = (index + slides.length) % slides.length;
  slides.forEach((el, i) => el.hidden = i !== active);
  dots.forEach((el, i) => el.setAttribute('aria-pressed', i === active));
}
dots.forEach((el, i) => el.onclick = () => show(i));
all('.arrows button').forEach((el, i) => el.onclick = () => show(active + (i ? 1 : -1)));
if (slides.length > 1) {
  let start;
  $('.hero').addEventListener('touchstart', e => start = e.touches[0].clientX);
  $('.hero').addEventListener('touchend', e => {
    const delta = e.changedTouches[0].clientX - start;
    if (Math.abs(delta) > 50) show(active - Math.sign(delta));
  });
}
const selected = $('.chips [aria-current]');
if (selected) {
  const strip = selected.parentElement;
  strip.scrollLeft = selected.offsetLeft - strip.offsetLeft - (strip.clientWidth - selected.clientWidth) / 2;
}

}

async function player() {
  const v=videos.find(v=>v.id===id&&(!v.hidden||admin));
  if(!v) return unavailable();
  title(v.title);
  const related=videos.filter(x=>x.id!==id&&!x.hidden).slice(0,5);
  root.innerHTML=`<div class="watch-page"><section>
    ${v.hidden?'<p class="notice">Видео скрыто. Просмотр доступен только администратору.</p>':''}
    <video id="player" src="${link(v,'file')}" poster="${link(v,'cover')}" controls playsinline preload="metadata" ${params.has('play')?'autoplay':''}></video>
    <h1>${esc(v.title)}</h1><div class="watch-row">${avatar(v)}<div><b>${esc(v.name)}</b>
    <div class="stats"><span>${icon('eye')}<span id="views">${num(v.views)}</span></span><span>${date(v.created)}</span></div></div>
    <form class="votes"></form></div>
    <div class="description"><a href="?category=${encodeURIComponent(v.category)}">${v.category}</a>
    ${v.description?'<p>'+esc(v.description)+'</p>':''}</div>
    ${v.hidden?'':'<div class="actions"><button class="btn" id="copy">Скопировать ссылку на видео</button><button class="btn" id="embed">Код для вставки</button></div>'}
    <h2 id="comments">Комментарии</h2>
    ${preview?'<p class="notice">В демоверсии комментарии доступны только для чтения.</p>':v.locked?'<p class="notice">Администратор закрыл комментарии.</p>':user?
    '<form class="comment-form stack"><textarea aria-label="Комментарий" name="body" maxlength="1500" rows="2" required placeholder="Напишите комментарий"></textarea><button class="btn primary">Отправить</button></form>':
    `<p class="notice"><a href="?page=login&id=${id}">Войдите</a>, чтобы оценить видео и оставить комментарий.</p>`}
    <div id="discussion"></div></section>
    <aside>${related.length?'<h2>Смотрите также</h2>':''}${related.map(x=>card(x)).join('')}</aside></div>`;
  if(!v.hidden){
    const copy=async(button,value)=>{
      try{await navigator.clipboard.writeText(value);button.textContent='Скопировано';}
      catch{notify(value);}
    };
    $('#copy').onclick=()=>copy($('#copy'),browserSetup&&!demo(v)?embedLink(v):link(v,'file'));
    $('#embed').onclick=()=>copy($('#embed'),`<iframe src="${embedLink(v)}" title="Кадр" width="640" height="360" style="border:0;max-width:100%" allowfullscreen></iframe>`);
    if(!preview)$('#player').addEventListener('playing',async()=>{
      try { const n=await rpc('watch',{vid:id}); if(n) $('#views').textContent=num(n); } catch {}
    },{once:true});
  }
  const votes=x=>{
    $('.votes').innerHTML=[[1,'thumbs-up',x.likes,'Лайк'],[-1,'thumbs-down',x.dislikes,'Дизлайк']].map(([value,g,count,label])=>
      `<button value="${value}" aria-label="${label}" aria-pressed="${x.vote===value}" ${user?'':'disabled title="Войдите, чтобы оценить видео"'}>${icon(g)}<span>${num(count)}</span></button>`).join('');
  };
  votes(v);
  if(user) form('.votes',async(_,btn)=>{
    await rpc('vote',{vid:id,rating:btn.getAttribute('aria-pressed')==='true'?0:Number(btn.value)});
    votes(await data(db.rpc('kadr_catalog').eq('id',id).single()));
  });
  async function comments(){
    const rows=preview?preview.comments.filter(c=>c.video===id):await rpc('comments',{vid:id});
    $('#comments').textContent='Комментарии · '+rows.length;
    $('#discussion').innerHTML=rows.map(c=>`<article class="comment">${avatar(c)}<div><strong>${esc(c.name)}</strong> <small>${date(c.created)}</small><p>${esc(c.body)}</p></div></article>`).join('');
  }
  form('.comment-form',async(f,btn,el)=>{
    if(!f.get('body').trim())throw new InputError('Введите текст комментария.');
    await rpc('comment',{vid:id,msg:f.get('body').trim()});
    el.reset();await comments();
  });
  await comments();
}
function auth(signup) {
  title(signup?'Регистрация':'Вход');
  root.innerHTML=`<section class="panel auth"><h1>${signup?'Регистрация':'Вход в Кадр'}</h1>
    <form class="stack" method="post">
    ${signup?'<label>Имя<input type="text" autocomplete="name" name="name" minlength="2" maxlength="40" required></label>':''}
    <label>Электронная почта<input type="email" name="email" autocomplete="email" maxlength="254" required></label>
    <label>Пароль<input type="password" autocomplete="${signup?'new-password':'current-password'}" name="password" minlength="8" maxlength="128" required ${signup?'placeholder="От 8 символов"':''}></label>
    <button class="btn primary">${signup?'Зарегистрироваться':'Войти'}</button></form>
    <p><button type="button" id="resend">Отправить письмо повторно</button></p>
    <p>${signup?'Уже есть аккаунт?':'Нет аккаунта?'} <a href="?page=${signup?'login':'register'}&id=${id}">${signup?'Войти':'Зарегистрироваться'}</a></p>
    <p>Данные входа передаются напрямую в Supabase.</p>
    <p>В аккаунте сохраняются время активности, просмотры, оценки, публикации и комментарии. Историю видят администраторы.</p></section>`;
  const resend=$('#resend');
  const emailField=$('.auth [name=email]');
  if(confirmation)notify(confirmation);
  const waitForMail=()=>{
    resend.disabled=true;
    const until=Date.now()+60000;
    const update=()=>{
      const left=Math.ceil((until-Date.now())/1000);
      resend.textContent=left>0?'Повторить через '+left+' с':'Отправить письмо повторно';
      if(left<=0){clearInterval(timer);resend.disabled=false;}
    };
    const timer=setInterval(update,1000);
    update();
  };
  resend.onclick=async()=>{
    if(!emailField.reportValidity())return;
    resend.disabled=true;
    try{
      await data(db.auth.resend({type:'signup',email:emailField.value.trim(),options:{emailRedirectTo}}));
      notify('Если почта ещё не подтверждена, на неё придёт письмо. Откройте самую новую ссылку, затем войдите с паролем.');
      waitForMail();
    }catch(e){resend.disabled=false;notify(explain(e));}
  };
  form('.auth form',async f=>{
    const creds={email:f.get('email').trim(),password:f.get('password')};
    if(signup&&f.get('name').trim().length<2)throw new InputError('Укажите имя из двух или более символов.');
    const result=await bounded(data(signup?db.auth.signUp({...creds,options:{emailRedirectTo,data:{name:f.get('name').trim()}}}):db.auth.signInWithPassword(creds)),20000);
    if(!result.session){waitForMail();return notify('Подтвердите адрес по ссылке из письма и войдите в аккаунт.');}
    location.replace(id>0?watch({id}):'./');
  });
}
function profile(){
  title('Личный кабинет');
  root.innerHTML=`<section class="profile">${avatar(user)}<div><h1>${esc(user.name)}</h1><span>${esc(user.email)}</span></div>
    <div class="actions"><a id="admin-link" class="btn" href="?page=admin" hidden>Панель администратора</a>
    <button class="btn" data-logout>Выйти</button></div></section>
    <div id="role-status" role="status"></div>
    ${browserSetup&&!admin?`<details class="owner"><summary>Доступ для владельца проекта</summary><p>Чтобы стать администратором, выполните запрос для своего аккаунта в SQL Editor и обновите страницу.</p><code>select kadr.make_admin('${esc(user.id)}');</code>
    <div class="actions"><button class="btn" id="copy-admin">Скопировать запрос</button><a class="btn" href="https://supabase.com/dashboard/project/${new URL(KADR_URL).hostname.split('.')[0]}/sql/new" target="_blank" rel="noopener">SQL Editor</a></div></details>`:''}
    <section id="my-videos" aria-live="polite"></section>`;
  if($('#copy-admin'))$('#copy-admin').onclick=async()=>{
    const sql=$('.owner code').textContent;
    try{await navigator.clipboard.writeText(sql);$('#copy-admin').textContent='Скопировано';}
    catch{notify(sql);}
  };
  function retry(box,message,action){
    box.innerHTML=`<p>${esc(message)}</p><button class="btn">Повторить</button>`;
    box.querySelector('button').onclick=action;
  }
  async function role(){
    const box=$('#role-status');
    box.textContent='';
    try{
      admin=await bounded(rpc('admin'),8000);
      $('#admin-link').hidden=!admin;
      if($('.owner'))$('.owner').hidden=admin;
      if(admin)header();
    }catch{retry(box,'Не удалось проверить права администратора.',role);}
  }
  async function uploads(){
    const box=$('#my-videos');
    box.innerHTML='<h2>Мои видео</h2><p>Загружаем публикации…</p>';
    try{
      const own=[];
      for(let start=0;;start+=250){
        const rows=await bounded(data(db.rpc('kadr_catalog').eq('mine',true).order('id',{ascending:false}).range(start,start+249)));
        own.push(...rows.filter(v=>v.mine));
        if(rows.length<250)break;
      }
      if(browserSetup)await bounded(signMedia(own.filter(v=>!demo(v)&&v.file&&!v.hidden),'cover'));
      box.innerHTML=`<h2>Мои видео · ${own.length}</h2><div class="grid">${own.map(v=>card(v,true)).join('')}</div>
      ${own.length?'':`<div class="empty"><p>Здесь появятся ваши публикации.</p><a href="?page=upload" class="btn primary">${icon('plus')}Добавить видео</a></div>`}`;
    }catch{retry(box,'Не удалось загрузить ваши видео.',uploads);}
  }
  role();
  uploads();
}
function upload(){
  title('Добавить видео');
  root.innerHTML=`<section class="panel"><h1>Добавить видео</h1>
  <form class="stack" id="upload">
  <label>Название<input name="title" placeholder="Как называется ваше видео?" required maxlength="120"></label>
  <label>Описание<textarea name="description" rows="4" maxlength="3000" placeholder="Расскажите о видео"></textarea></label>
  <label>Категория<select name="category">${Object.keys(topics).map(t=>`<option ${t==='Другое'?'selected':''}>${t}</option>`).join('')}</select></label>
  <div class="files">
  <label>${icon('video')}Видеофайл<small>MP4 или WebM, до 50 МБ</small><input type="file" accept="video/mp4,video/webm" name="video" required><video hidden controls playsinline></video></label>
  <label>${icon('image')}Обложка<small>JPG, PNG или WebP, до 10 МБ</small><input type="file" accept="image/jpeg,image/png,image/webp" name="cover" required><img hidden alt="Предпросмотр обложки"></label>
  </div>${admin?'':'<small>На одном аккаунте можно разместить до 5 видео.</small>'}
  <button class="btn primary">${icon('upload')}Опубликовать</button></form></section>`;
  const ext={'video/mp4':'mp4','video/webm':'webm','image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
  all('input[type=file]').forEach(input=>input.onchange=()=>{
    const preview=input.nextElementSibling, file=input.files[0];
    if(preview.src)URL.revokeObjectURL(preview.src);
    const max=input.name==='video'?50:10;
    input.setCustomValidity(file&&(!ext[file.type]||file.size>max*1e6)?'Проверьте формат и размер файла.':'');
    preview.hidden=!file||!input.reportValidity();
    if(!preview.hidden)preview.src=URL.createObjectURL(file);
  });
  form('#upload',async(f,btn)=>{
    const label=f.get('title').trim(),seconds=Math.ceil($('#upload video').duration);
    if(!label)throw new InputError('Введите название.');
    if(!Number.isFinite(seconds)||seconds<1||seconds>86400||!$('#upload img').naturalWidth)
      throw new InputError('Проверьте, что видео и обложка открываются в предпросмотре.');
    const path=user.id+'/'+crypto.randomUUID();
    const uploaded=[];
    try{
      btn.textContent='Загружаем…';
      for(const k of ['cover','video']){
        const file=f.get(k), name=path+'.'+ext[file.type], bucket=db.storage.from('kadr-'+k);
        await data(bucket.upload(name,file,{contentType:file.type}));
        uploaded.push({bucket,name});
      }
      const vid=await rpc('publish',{label,details:f.get('description').trim(),topic:f.get('category'),seconds,clip:uploaded[1].name,poster:uploaded[0].name});
      location.assign(watch({id:vid}));
    }catch(e){
      await Promise.allSettled(uploaded.map(x=>x.bucket.remove([x.name])));
      throw e;
    }finally{btn.textContent='Опубликовать';}
  });
}

function moderation(){
  title('Модерация');
  root.innerHTML=adminNav(false)+`<h2>Все видео · ${videos.length}</h2>`+
  videos.map(v=>`<article class="entry" id="v${v.id}">
    <a href="${watch(v)}"><img loading="lazy" src="${link(v,'cover')}" alt=""></a>
    <div><h3><a href="${watch(v)}">${esc(v.title)}</a></h3><small>${esc(v.name)} · ${date(v.created)}</small>
    <div class="state">${v.hidden?'Скрыто':'Опубликовано'} · Комментарии ${v.locked?'закрыты':'открыты'}</div></div>
    <form class="actions" data-vid="${v.id}">
    <button class="btn" value="${v.hidden?'show':'hide'}">${v.hidden?'Показать':'Скрыть'}</button>
    <button class="btn" value="${v.locked?'unlock':'lock'}">${v.locked?'Открыть':'Закрыть'} комментарии</button>
    <button class="btn danger" value="delete">${icon('trash-2')}Удалить</button>
    </form></article>`).join('');
  form('.entry form',async(_,btn,el)=>{
    const vid=Number(el.dataset.vid), operation=btn.value;
    const v=videos.find(x=>x.id===vid);
    if(operation==='delete'){
      if(!confirm('Удалить видео «'+v.title+'» и все комментарии? Отменить удаление нельзя.'))return;
      await rpc('moderate',{vid,operation:'hide'});
      if(!demo(v)){
        await data(db.storage.from('kadr-video').remove([v.file]));
        await data(db.storage.from('kadr-cover').remove([v.cover]));
      }
    }
    await rpc('moderate',{vid,operation});
    location.replace('?page=admin#v'+vid);
    location.reload();
  });
}
function unavailable(){
  title('Страница недоступна');
  root.innerHTML='<div class="empty"><h1>Страница недоступна</h1><a class="btn" href="./">К каталогу</a></div>';
}
async function signMedia(list,kind){
  if(!list.length)return;
  const bucket=db.storage.from(kind==='file'?'kadr-video':'kadr-cover');
  const urls=await data(bucket.createSignedUrls(list.map(v=>v[kind]),300));
  urls.forEach((entry,i)=>{list[i][kind+'Url']=entry.signedUrl||'';});
}
async function embed(){
  const v=preview?preview.videos.find(v=>v.id===id):await data(db.rpc('kadr_catalog').eq('id',id).maybeSingle());
  if(!v||v.hidden)return unavailable();
  if(browserSetup&&!demo(v))await signMedia([v],'file');
  title(v.title);
  document.body.innerHTML=`<video class="embedded" controls playsinline preload="metadata" src="${link(v,'file')}"></video>`;
}
async function run(){
  let firstBatch;
  if(initialCatalog&&page!=='profile'){
    const initial=await bounded(db.rpc('kadr_catalog').order('id',{ascending:false}).range(0,249));
    if(initial.error?.code==='PGRST202')preview=initialCatalog;
    else if(initial.error)throw initial.error;
    else firstBatch=initial.data;
  }
  if(embedded)return embed();
  if(window.top!==window.self)return unavailable();
  const session=preview?null:(await bounded(data(db.auth.getSession()))).session;
  if(session){
    user={id:session.user.id,email:session.user.email,name:String(session.user.user_metadata?.name||'Автор').slice(0,40)};
    if(page!=='profile')admin=await bounded(rpc('admin'));
    const ping=()=>{if(!document.hidden)rpc('ping').catch(()=>{});};
    ping();
    setInterval(ping,60000);
    document.addEventListener('visibilitychange',ping);
    db.auth.onAuthStateChange((event,next)=>{
      if(event==='SIGNED_OUT'||(next&&next.user.id!==user.id))location.replace('./');
    });
    window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
  }
  header();
  if(page==='about'){
    title('О сервисе');
    root.innerHTML=`
<article class="panel">
<h1>О сервисе</h1>
<p>Кадр — видеохостинг для коротких и длинных роликов. Смотрите видео без регистрации, находите авторов через поиск и выбирайте интересные темы в каталоге.</p>
    <p>${preview?'Сейчас доступен просмотр видео. Регистрация, загрузка и обсуждения появятся после подключения базы данных.':'После регистрации вы сможете публиковать видео, ставить оценки и общаться в комментариях. Все ваши публикации собраны в личном кабинете.'}</p>
<h2 id="rules">Правила платформы</h2>
<p>Когда вы вошли в аккаунт, администраторы видят дату регистрации, время последней активности и историю просмотров, оценок, публикаций и комментариев. Гостевые просмотры учитываются только в общем счётчике.</p>
<ul>
<li>Загружайте только материалы, на публикацию которых у вас есть права.</li>
<li>Уважайте других участников. Не публикуйте оскорбления, спам или чужие персональные данные.</li>
<li>Выбирайте обложку, название и категорию, которые соответствуют содержанию ролика.</li>
<li>При нарушении правил администратор может закрыть комментарии, скрыть публикацию или удалить её.</li>
</ul>
<p>Учебная версия. Имена каналов и начальная статистика вымышлены. Демонстрационные видео взяты с Pexels, фотографии профилей — с Unsplash.</p>
<a class="btn" href="./">К каталогу</a>
</article>
`;
    if(location.hash==='#rules')$('#rules').scrollIntoView();
    return;
  }
  if(preview){
    videos=preview.videos;
    if(page==='watch')await player();
    else home();
    return;
  }
  if(!user&&['register','login','admin','profile','upload'].includes(page))return auth(page==='register');
  if(page==='profile')return profile();
  if(page==='upload')return upload();
  if(page==='admin'&&!admin)return unavailable();
  if(page==='admin'&&params.get('tab')==='users'){
    title('Пользователи');
    return people({root,db,data,rpc,icon,avatar,esc,notify,explain});
  }
  for(let start=0;;start+=250){
    const rows=start===0&&firstBatch?firstBatch:await bounded(data(db.rpc('kadr_catalog').order('id',{ascending:false}).range(start,start+249)));
    videos.push(...rows);
    if(rows.length<250)break;
  }
  if(browserSetup){
    const clips=videos.filter(v=>!demo(v)&&v.file&&(!v.hidden||admin));
    await bounded(Promise.all([signMedia(clips,'cover'),signMedia(clips.filter(v=>page==='watch'&&v.id===id),'file')]));
  }else if(admin)await Promise.all(videos.filter(v=>v.hidden&&(page==='admin'||page==='watch'&&v.id===id)).map(async v=>{
    for(const kind of ['cover','file']){
      if(kind==='file'&&page!=='watch')continue;
      const bucket=db.storage.from(kind==='file'?'kadr-video':'kadr-cover');
      const {data}=await bucket.createSignedUrl(v[kind],300);
      v[kind+'Url']=data?.signedUrl||'';
    }
  }));
  if(page==='admin')moderation();
  else if(page==='watch')await player();
  else home();
  if(/^#v\d+$/.test(location.hash))$(location.hash)?.scrollIntoView({block:'center'});
}
run().catch(e=>{
  if(root.querySelector('#startup'))root.innerHTML='<div class="actions"><button class="btn primary" id="retry">Попробовать снова</button><a class="btn" href="./">Вернуться в каталог</a></div>';
  if($('#retry'))$('#retry').onclick=()=>location.reload();
  notify(explain(e));
});
