import React,{useEffect,useMemo,useState} from 'react'

export const online=!window.packed && (location.hostname==='chess-archive-wotori.spry-acorn-7841.chatgpt.site'||location.hostname==='localhost')
async function api(path,session,data={}){
 const response=await fetch('/api/'+path,session?{
   method:'POST',headers:{'Content-Type':'application/json','X-Session':session},
   body:JSON.stringify(data),keepalive:true
 }:{cache:'no-store'})
 if(!response.ok)throw new Error(response.status===409?'Позиция уже изменена. Обновите страницу.':response.status===401?'Войдите заново':'Нет связи с сервером')
 return response.json()
}
export async function account(){
 if(!online)return null
 try{
   const user=await api('me')
   user.byGame=new Map(user.progress.map(p=>[p.game,p]))
   user.queue=Promise.resolve()
   return user
 }catch{return null}
}
function square(s){return (s.charCodeAt(0)-97)+8*(Number(s[1])-1)}
export function pack(positions){
 let bytes=''
 for(const {move:m} of positions.slice(1)){
   const promo=m.promotion?(m.color==='w'?m.promotion.toUpperCase():m.promotion):'\0'
   bytes+=m.san.padEnd(9,'\0')+String.fromCharCode(square(m.from),square(m.to))+promo
 }
 return btoa(bytes)
}
export function record(user,row,positions,ply,notify){
 if(!user)return
 const [game,d,w,b,result]=row
 const title=(d.slice(0,4)+' '+w+' - '+b).normalize('NFKD').replace(/[^ -~]/g,'').slice(0,39)
 const total=positions.length-1
 const item={game,ply,total,title,result,moves:pack(positions)}
 notify('Сохранение…')
 user.queue=user.queue.then(async()=>{
   const saved=await api('study',user.session,{...item,updated:user.byGame.get(game)?.updated})
   user.byGame.set(game,{...saved,game,ply,total})
   notify('Сохранено')
 }).catch(e=>notify(e.message))
}
export function Profile({user,rows,resume,status}){
 const [code,setCode]=useState(''),[msg,message]=useState('')
 useEffect(()=>{if(code){const t=setTimeout(()=>setCode(''),300000);return()=>clearTimeout(t)}},[code])
 const catalog=useMemo(()=>user?new Map(rows.map(row=>[row[0],row])):null,[user,rows])
 if(!online)return null
 if(!user)return <div className="account"><a href="/api/login">Войти через Learn Chinese</a>
 <small>{location.search.includes('login=failed')?'Не удалось войти. Повторите вход.':'Сохраняйте позиции и продолжайте на Cardputer.'}</small></div>
 const studies=Array.from(user.byGame.values()).sort((a,b)=>b.updated-a.updated)
 const recent=studies[0], row=recent&&catalog.get(recent.game)
 async function action(path){
   try{
     user.flush?.()
     await user.queue
     const data=await api(path,user.session)
     if(path==='logout'){location.replace('/');return}
     setCode(data.code||'')
     message(data.code?'':'Устройства отключены')
   }catch(e){message(e.message)}
 }
 return <div className="account">
 <div className="split"><b>{user.name}</b><button onClick={()=>action('logout')}>Выйти</button></div>
 <small>Партий в истории · {studies.length}　 До конца · {studies.filter(s=>s.completed).length}</small>
 {row&&<button onClick={()=>resume(row)}>Продолжить · {row[2]} — {row[3]} · {recent.ply}/{recent.total}</button>}
 <details><summary>Мои партии и M5Stack</summary>
 <button onClick={()=>action('pair')}>Код для Cardputer</button>
 <button onClick={()=>action('revoke')}>Отключить устройства</button>
 {code&&<p><b>{code}</b> · 5 минут. На устройстве нажмите P, введите код и нажмите Enter. Затем Y загрузит партию.</p>}
 <p>После синхронизации с Cardputer обновите страницу.</p>
 <div className="history">{studies.map(s=>{
   const r=catalog.get(s.game)
   return r&&<button key={s.game} onClick={()=>resume(r)}>{r[2]} — {r[3]} · {s.ply}/{s.total}{s.completed?' ✓':''}</button>
 })}</div></details><small role="status">{status} {msg}</small>
 </div>
}
