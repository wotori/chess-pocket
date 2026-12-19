import {build} from 'esbuild'
import {readFileSync as read, writeFileSync as write, mkdirSync,copyFileSync} from 'node:fs'
mkdirSync('dist',{recursive:true})
const js=(await build({entryPoints:['app.jsx'],bundle:true,minify:true,write:false,platform:'browser',external:['node:*','fs','path','crypto']})).outputFiles[0].text
const notices=read('NOTICES','utf8').replaceAll('--','—');const page='<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Картотека · Chess Pocket</title><style>'+read('style.css')+'</style><div id="root">Загружаем шахматный архив…</div>'
write('dist/index.html',page+'<script src="app.js"></script></html>')
write('dist/app.js',js)
copyFileSync('archive.gz','dist/archive.gz')
if(process.argv.includes('--offline')) write('offline.html',page+'<script>window.packed="'+read('archive.gz').toString('base64')+'"</script><script>'+js.replaceAll('</script','<\\/script')+'</script></html>')
