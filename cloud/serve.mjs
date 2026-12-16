import {context} from 'esbuild';
await import('./build.mjs');
const ctx=await context({entryPoints:[],write:false});
const {port}=await ctx.serve({host:'127.0.0.1',port:0,servedir:'dist'});
console.log('Кадр запущен. Откройте в браузере http://127.0.0.1:'+port+'/');
console.log('Остановить сервер можно сочетанием Ctrl+C.');
