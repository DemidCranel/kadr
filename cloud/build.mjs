import { build } from 'esbuild';
import {createHash} from 'node:crypto';
import { mkdirSync, copyFileSync, cpSync, writeFileSync, readFileSync, appendFileSync } from 'node:fs';
const config=JSON.parse(readFileSync('public-config.json','utf8'));
const url=process.env.KADR_URL??config.KADR_URL, key=process.env.KADR_PUBLIC_KEY??config.KADR_PUBLIC_KEY;
process.env.KADR_BROWSER??=config.KADR_BROWSER;
const preview=process.argv[1]?.endsWith('preview.mjs') ? JSON.parse(readFileSync('preview.local.json','utf8')) : null;
const initial=process.env.KADR_BOOTSTRAP==='1' ? JSON.parse(readFileSync('preview.local.json','utf8')) : null;
if(!preview && (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url) ||
 !(key?.startsWith('sb_publishable_') || (key?.startsWith('eyJ') && JSON.parse(Buffer.from(key.split('.')[1],'base64url')).role==='anon'))))
 throw Error('Set KADR_URL and KADR_PUBLIC_KEY. Only publishable/anon keys are accepted.');
mkdirSync('dist/static',{recursive:true});
for (const file of ['logo.svg','icons.svg','manrope.ttf','lucide-LICENSE.txt','manrope-OFL.txt'])
 copyFileSync('../static/'+file,'dist/static/'+file);
cpSync('../static/avatars','dist/static/avatars',{recursive:true});
copyFileSync('web/base.css','dist/static/style.css');
if(process.env.KADR_BROWSER==='1'||preview)cpSync('../demo','dist/demo',{recursive:true});
appendFileSync('dist/static/style.css','\n'+readFileSync('web/people.css','utf8'));
appendFileSync('dist/static/style.css','\nvideo.embedded{width:100vw;height:100dvh;object-fit:contain;background:#000}code,.notice{overflow-wrap:anywhere}\n');
copyFileSync('node_modules/@supabase/supabase-js/LICENSE','dist/static/supabase-LICENSE.txt');
copyFileSync('../SOURCES.md','dist/SOURCES.md');
writeFileSync('dist/.nojekyll','');
const html=readFileSync('web/index.html','utf8');
await build({entryPoints:['web/main.js'],bundle:true,minify:true,format:'esm',outfile:'dist/app.js',
 plugins:preview?[{name:'readonly',setup(b){
   b.onResolve({filter:/^@supabase\/supabase-js$/},()=>({path:'no-auth',namespace:'preview'}));
   b.onLoad({filter:/.*/,namespace:'preview'},()=>({contents:'export const createClient = () => null;'}));
 }}]:[],
 define:{KADR_INITIAL_CATALOG:JSON.stringify(initial),KADR_BROWSER:String(!preview && process.env.KADR_BROWSER==='1'),KADR_PREVIEW:JSON.stringify(preview),KADR_URL:JSON.stringify(preview?'':url),KADR_PUBLIC_KEY:JSON.stringify(preview?'':key)},target:'es2020'});
const asset=file=>file+'?v='+createHash('sha256').update(readFileSync('dist/'+file)).digest('hex').slice(0,12);
writeFileSync('dist/index.html',html.replace('media-src blob:',"media-src 'self' blob:")
  .replaceAll(' SUPABASE_HOST',preview?'':' '+url)
  .replace('./app.js','./'+asset('app.js')).replace('./static/style.css','./'+asset('static/style.css')));
