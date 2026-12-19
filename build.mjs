import {build} from 'esbuild'
import {readFileSync as read, writeFileSync as write, mkdirSync,copyFileSync} from 'node:fs'
mkdirSync('dist',{recursive:true})
const js=(await build({entryPoints:['app.jsx'],bundle:true,minify:true,write:false,platform:'browser',external:['node:*','fs','path','crypto']})).outputFiles[0].text
const notices=read('NOTICES','utf8').replaceAll('--','—');const page='<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Картотека · Chess Pocket</title><style>'+read('style.css')+'</style><div id="root">Загружаем шахматный архив…</div>'
write('dist/index.html',page+'<script src="app.js"></script></html>')
write('dist/app.js',js)
copyFileSync('archive.gz','dist/archive.gz')
if(process.argv.includes('--offline')) write('offline.html',page+'<script>window.packed="'+read('archive.gz').toString('base64')+'"</script><script>'+js.replaceAll('</script','<\\/script')+'</script></html>')
if(process.argv.includes('--worker')){
 mkdirSync('dist/server',{recursive:true})
 mkdirSync('dist/client',{recursive:true})
 for (const file of ['app.js','index.html','archive.gz'])copyFileSync('dist/'+file,'dist/client/'+file)
 const fallback=read('worker.mjs','utf8').replace('return env.ASSETS.fetch(request)',`
 if(path==='/'||path==='/index.html')return new Response(${JSON.stringify(read('dist/index.html','utf8'))},{headers:{'Content-Type':'text/html;charset=UTF-8'}})
 if(path==='/app.js')return new Response(${JSON.stringify(js)},{headers:{'Content-Type':'application/javascript'}})
 if(path!=='/archive.gz')return new Response('Not found',{status:404})
 if(env.ASSETS){
   const response=await env.ASSETS.fetch(request)
   if(response.ok)return response
 }
 return fetch('https://raw.githubusercontent.com/wotori/chess-pocket/9ca7d34066b0424d067fe2debf4b80fb6a379858/archive.gz')
 `)
 write('dist/server/index.js',fallback)
}
