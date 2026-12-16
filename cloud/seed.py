"""Export only the public demo collection. No account IDs, emails or secrets leave SQLite."""
from pathlib import Path
import sqlite3
import uuid

base = Path(__file__).resolve().parent
db = sqlite3.connect((base.parent / 'instance/kadr.sqlite').as_uri()+'?mode=ro', uri=True)
db.row_factory = sqlite3.Row
def quote(x):
    if x is None: return 'null'
    if isinstance(x,int): return str(x)
    return "'"+str(x).replace("'","''")+"'"
def values(*args):
    return '('+', '.join(map(quote,args))+');'
def uid(n):
    return uuid.uuid5(uuid.NAMESPACE_URL, 'kadr/demo/'+str(n))

sql=['begin;']
for u in db.execute('select id,name,avatar from users where email is null and avatar is not null'):
    sql.append('insert into kadr.profiles(id,name,avatar) values'+values(uid(u[0]),u[1],u[2]))
for v in db.execute('select * from videos where demo=1 order by id'):
    sql.append('insert into kadr.videos(id,author,title,description,category,created,file,cover,duration,views,initial_likes,initial_dislikes,featured,hidden,locked) values'+
        values(v['id'],uid(v['author']),v['title'],v['description'],v['category'],v['created']+'+00','demo/'+v['file'],'demo/'+v['cover'],v['duration'],v['views'],v['initial_likes'],v['initial_dislikes'],v['featured'],bool(v['hidden']),bool(v['locked'])))
for c in db.execute('select c.* from comments c join videos v on v.id=c.video join users u on u.id=c.author where v.demo=1 and u.email is null'):
    sql.append('insert into kadr.comments(video,author,body,created) values'+values(c['video'],uid(c['author']),c['body'],c['created']+'+00'))
sql += ["select setval('kadr.videos_id_seq',(select max(id) from kadr.videos));","commit;"]
(base/'supabase/migrations/20261216000200_demo.sql').write_text('\n'.join(sql)+'\n',encoding='utf-8')
