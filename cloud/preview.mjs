import {PGlite} from '@electric-sql/pglite';
import {readFileSync, writeFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();
await db.exec('create role anon; create role authenticated;');
const schema=readFileSync('supabase/migrations/20261216000100_kadr.sql','utf8');
await db.exec(schema.slice(0,schema.indexOf('create function kadr.signup'))+'commit;');
await db.exec(readFileSync('supabase/migrations/20261216000200_demo.sql','utf8'));
const {rows:videos}=await db.query(`select v.id,v.title,v.description,v.category,v.duration,v.created,v.views,v.featured,
 v.initial_likes as likes,v.initial_dislikes as dislikes,v.file,v.cover,p.name,p.avatar
 from kadr.videos v join kadr.profiles p on p.id=v.author where not v.hidden order by v.id desc`);
const {rows:comments}=await db.query(`select c.video,c.body,c.created,p.name,p.avatar from kadr.comments c
 join kadr.profiles p on p.id=c.author order by c.id desc`);
assert.equal(videos.length,12);
for(const v of videos)for(const path of [v.file,v.cover]) {
  assert.match(path,/^demo\/\d+\.(mp4|jpg)$/);
  assert(existsSync('../'+path));
}
await db.close();
writeFileSync('preview.local.json',JSON.stringify({videos,comments}));
await import('./build.mjs');
