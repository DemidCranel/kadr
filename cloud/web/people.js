const listUrl='?page=admin&tab=users';
const kinds={all:'Все действия',view:'Просмотры',rating:'Оценки',upload:'Загрузки',comment:'Комментарии'};
const time=value=>value?new Date(value).toLocaleString('ru-RU',{
  day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'
}):'Нет данных';
const online=u=>u.online?'<span class="here">В сети</span>':'';
const last=u=>online(u)+'<time>'+time(u.last_seen)+'</time>';
export function adminNav(users){
  return `<h1>Панель администратора</h1><nav class="staff-nav" aria-label="Разделы администратора">
  <a href="?page=admin" ${users?'':'aria-current="page"'}>Видео</a>
  <a href="${listUrl}" ${users?'aria-current="page"':''}>Пользователи</a></nav>`;
}
function action(event){
  if(event.kind==='view')return ['eye','Просмотр'];
  if(event.kind==='comment')return ['user','Комментарий'];
  if(event.kind==='upload')return ['upload','Загрузка'];
  const value=event.rating||event.previous;
  const label=value===1?'Лайк':'Дизлайк';
  return [value===1?'thumbs-up':'thumbs-down',event.rating===0?label+' снят':
    event.previous?(value===1?'Дизлайк → лайк':'Лайк → дизлайк'):label];
}
export async function people({root,db,data,rpc,icon,avatar,esc,notify,explain}){
  root.innerHTML=adminNav(true)+'<section class="people"><p>Загружаем пользователей…</p></section>';
  const pane=root.querySelector('.people');
  const users=[];
  let generation=0,filter='',limit=30;
  try{
    for(let start=0;;start+=250){
      const batch=await data(db.rpc('kadr_members').order('registered',{ascending:false}).order('member').range(start,start+249));
      users.push(...batch);
      if(batch.length<250)break;
    }
  }catch(e){
    if(e.code!=='PGRST202')throw e;
    pane.innerHTML='<p class="notice">Сначала установите <a href="./admin-update.html">обновление базы для админки</a>.</p>';
    return;
  }
  users.sort((a,b)=>(b.last_seen?Date.parse(b.last_seen):0)-(a.last_seen?Date.parse(a.last_seen):0));
  const identity=u=>`<div class="identity">${avatar(u)}<div><b>${esc(u.name)}</b>
    ${u.admin?'<small class="role">Администратор</small>':''}
    <small>${esc(u.email||u.member)}</small></div></div>`;
  const dates=u=>`<div><small>Регистрация</small>${time(u.registered)}</div>
    <div><small>Последняя активность</small>${last(u)}</div>`;
  const hint='<p class="staff-note">Время указано в вашем часовом поясе. «В сети» означает активность на сайте за последние две минуты.</p>';
  function list(){
    pane.innerHTML=`<div class="staff-tools"><h2>Пользователи · ${users.length}</h2>
      <label>${icon('search')}<input type="search" aria-label="Поиск пользователей" placeholder="Имя или почта" value="${esc(filter)}"></label>
      <button class="btn" id="refresh">Обновить</button></div>${hint}<div id="members"></div>`;
    pane.querySelector('#refresh').onclick=()=>location.reload();
    const draw=()=>{
      const q=filter.trim().toLowerCase();
      const matches=users.filter(u=>(u.name+' '+(u.email||'')+' '+u.member).toLowerCase().includes(q));
      const rows=pane.querySelector('#members');
      rows.innerHTML=matches.slice(0,limit).map(u=>`<a href="${listUrl}#${esc(u.member)}" class="member">
        ${identity(u)}${dates(u)}${icon('chevron-right')}</a>`).join('')||
        '<div class="empty">'+(users.length?'Никого не нашли':'Зарегистрированных пользователей пока нет')+'</div>';
      if(matches.length>limit){
        rows.insertAdjacentHTML('beforeend','<button class="btn more">Показать ещё</button>');
        rows.querySelector('.more').onclick=()=>{limit+=30;draw();};
      }
    };
    pane.querySelector('input').oninput=e=>{filter=e.target.value;limit=30;draw();};
    draw();
  }
  function entry(e){
    const [glyph,label]=action(e);
    const video=e.removed?esc(e.label)+' · Видео удалено':`<a href="?page=watch&id=${Number(e.video)}">${esc(e.label)}</a>${e.hidden?' · Скрыто':''}`;
    return `<article class="event"><span>${icon(glyph)}</span><div><b>${label}</b>
      <div>${video}</div>${e.body?'<p>'+esc(e.body)+'</p>':''}</div>
      <time>${e.happened?time(e.happened):'Дата неизвестна'}</time></article>`;
  }
  function profile(u){
    pane.innerHTML=`<a class="back" href="${listUrl}">${icon('chevron-left')}Все пользователи</a>
      <div class="member chosen">${identity(u)}${dates(u)}</div>${hint}
      <h2>История действий</h2>
      <nav class="activity-filters" aria-label="Тип действия">${Object.entries(kinds).map(([key,label])=>
       `<button class="btn" data-kind="${key}">${label}</button>`).join('')}</nav>
      <div id="records" aria-live="polite"></div><button class="btn more" hidden>Показать ещё</button>`;
    const records=pane.querySelector('#records'),more=pane.querySelector('.more');
    let category='all',offset=0;
    async function load(reset){
      const token=++generation;
      if(reset){offset=0;records.innerHTML='<p>Загружаем историю…</p>';}
      more.hidden=true;
      pane.querySelectorAll('[data-kind]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.kind===category));
      try{
        const rows=await rpc('history',{person:u.member,category,skip_rows:offset});
        if(token!==generation)return;
        if(reset)records.innerHTML=rows.length?'':'<div class="empty">В этом разделе пока нет действий</div>';
        records.insertAdjacentHTML('beforeend',rows.slice(0,30).map(entry).join(''));
        offset+=Math.min(rows.length,30);
        more.hidden=rows.length<=30;
        more.textContent='Показать ещё';
      }catch(e){
        if(token!==generation)return;
        if(reset)records.innerHTML='';
        notify(explain(e));more.hidden=false;more.textContent='Повторить';
      }
    }
    more.onclick=()=>load(false);
    pane.querySelectorAll('[data-kind]').forEach(b=>b.onclick=()=>{category=b.dataset.kind;load(true);});
    load(true);
  }
  function route(){
    generation++;
    const chosen=users.find(u=>u.member===location.hash.slice(1));
    if(chosen)profile(chosen);else list();
  }
  window.addEventListener('hashchange',route);
  route();
}
