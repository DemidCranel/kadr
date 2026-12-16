import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const load=file=>readFileSync(file,'utf8').trim();
const migrations='supabase/migrations/20261216000';
const schema=load(migrations+'100_kadr.sql');
const demo=load(migrations+'200_demo.sql');
const original='case when public.kadr_admin() then v.';
assert.equal(schema.split(original).length,3);
export const setup=[
  '-- Кадр. Только для нового пустого проекта Supabase. Выполните один раз.',
  schema.replaceAll(original,'case when not v.hidden or public.kadr_admin() then v.').replace(/commit;$/,''),
  demo.replace(/^begin;/,'').replace(/commit;$/,''),
  load('browser.sql')
].join('\n');
assert.equal(setup.split(/^commit;/m).length,2);
mkdirSync('dist',{recursive:true});
writeFileSync('dist/setup.html',load('web/setup.html').replace('SQL_CONTENT',()=>setup.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')));
const activity=load('supabase/migrations/20261216000300_activity.sql');
const update=load('web/setup.html').replaceAll('Настройка Supabase','Обновление админки')
 .replace(/<p>Выполните скрипт.*?<\/p>/,'<p>Для проекта с уже созданным каталогом «Кадр». Скрипт добавит список пользователей и историю действий. Ролики и аккаунты сохранятся.</p>')
 .replace('«Кадр готов» и число 12','«Админка обновлена»')
 .replace('SQL для нового проекта','SQL обновления')
 .replace('SQL_CONTENT',()=>activity.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'));
writeFileSync('dist/admin-update.html',update);
