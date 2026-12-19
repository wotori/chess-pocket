import {account,Profile,record} from './account.jsx'
import React,{useState as state,useMemo as memo,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import init from 'sql.js/dist/sql-asm-memory-growth.js'
import {Chess} from 'chess.js'

const root=createRoot(document.getElementById('root'))
const fmt=n=>n.toLocaleString('ru')
const date=d=>d?d.split('-').reverse().join('.'):'Без даты'
const symbols={k:'♚',q:'♛',r:'♜',n:'♞',b:'♝',p:'♟'}
const aliases={'фишер':'fischer','спасский':'spassky','карлсен':'carlsen','таль':'tal','каспаров':'kasparov','карпов':'karpov','морфи':'morphy','капабланка':'capablanca','алехин':'alekhine','крамник':'kramnik','ананд':'anand','ботвинник':'botvinnik','накамура':'nakamura','непомнящий':'nepomniachtchi','смыслов':'smyslov','широв':'shirov','корчной':'korchnoi','бронштейн':'bronstein','петросян':'petrosian','полгар':'polgar','иванчук':'ivanchuk','гукеш':'gukesh','каруана':'caruana','штейниц':'steinitz','ласкер':'lasker','дин':'ding'}
function Replay({db,row,user,notify}){
 const [id,d,w,b,res,event,round]=row
 const [step,set]=state(user?.byGame.get(id)?.ply||0),[blind,hide]=state(false),[playing,play]=state(false)
 const moves=memo(()=>db.exec('SELECT moves FROM games WHERE rowid='+id)[0].values[0][0].split(' '),[id])
 const positions=memo(()=>{
   let c=new Chess(), a=[{board:c.board()}]
   for(const san of moves){let m=c.move(san);a.push({move:m,board:c.board(),from:m.from,to:m.to})}
   return a
 },[moves])
 const p=positions[step],last=moves.length
 const changed=React.useRef(false)
 const pending=React.useRef(null)
 useEffect(()=>{
   const flush=()=>pending.current?.()
   if(user)user.flush=flush
   window.addEventListener('pagehide',flush)
   return ()=>{window.removeEventListener('pagehide',flush);flush()}
 },[])
 useEffect(()=>{
   if(!changed.current || !user)return
   pending.current=()=>{
     pending.current=null
     record(user,row,positions,step,notify)
   }
   const timer=setTimeout(()=>pending.current?.(),400)
   return ()=>clearTimeout(timer)
 },[step])
 function go(n){changed.current=true;play(false);set(Math.max(0,Math.min(n,last)))}
 useEffect(()=>{if(!playing)return
   if(step===last){play(false);return}
   const t=setTimeout(()=>{changed.current=true;set(step+1)},1800);return()=>clearTimeout(t)
 },[playing,step])
 return <aside><div className="split"><small>{date(d)} · {event}{round!=='?'?' · № '+round:''}</small><button onClick={()=>hide(!blind)}>{blind?'К доске':'Вслепую'}</button></div>
 <h2>{w} — {b}</h2>
 <div className="board">{blind?<strong>{moves[step-1]||'Начало'}</strong>:p.board.flat().map((piece,i)=>{
 const sq='abcdefgh'[i%8]+(8-(i>>3))
 return <div key={i} className={sq===p.from||sq===p.to?'hit':(i+(i>>3))%2?'dark':''}>
 {piece&&<span className={piece.color}>{symbols[piece.type]}</span>}</div>})}</div>
 <div className="split move"><b>{step?Math.ceil(step/2)+(step%2?'. ':'... ')+moves[step-1]:'Начало партии'} {step===last&&res}</b><small>{step} / {last}</small></div>
 <input aria-label="Полуход" type="range" min="0" max={last} value={step} onChange={e=>go(+e.target.value)}/>
 <div className="controls"><button disabled={!step} onClick={()=>go(0)}>В начало</button><button disabled={!step} onClick={()=>go(step-1)}>Назад</button><button className="accent" onClick={()=>{if(step===last)set(0);play(!playing)}}>{playing?'Пауза':'Авто'}</button><button disabled={step===last} onClick={()=>go(step+1)}>Далее</button></div></aside>
}
function App({db,rows,blob,user}){
 const [status,notify]=state('')
 const [q,query]=state(''),[lo,from]=state(''),[hi,to]=state(''),[asc,sort]=state(false),[page,turn]=state(0),[id,pick]=state(null)
 const list=memo(()=>{
 const words=q.toLowerCase().trim().split(/\s+/).map(x=>aliases[x]||x)
 const filtered=rows.filter(r=>(!lo||+r[1].slice(0,4)>=+lo)&&(!hi||r[1]&&+r[1].slice(0,4)<=+hi)&&words.every(x=>r[7].includes(x)))
 if(asc)filtered.sort((a,b)=>a[1]&&b[1]?a[1].localeCompare(b[1]):+!!b[1]-+!!a[1])
 return filtered
 },[q,lo,hi,asc])
 const portion=list.slice(page*12,page*12+12),row=portion.find(r=>r[0]===id)||portion[0]
 function reset(){query('');from('');to('');turn(0);sort(false)}
 return <><header><nav><b>♞ Chess Pocket</b><div><a href="https://github.com/wotori/chess-pocket">GitHub</a><a href={blob} download="games.sqlite">Скачать SQLite</a></div></nav></header>
 <main><section><h1>Картотека партий</h1>
 <Profile user={user} rows={rows} status={status} resume={r=>{
 reset();pick(r[0]);turn(Math.floor(rows.indexOf(r)/12))
 requestAnimationFrame(()=>document.querySelector('aside')?.scrollIntoView({block:'nearest'}))
 }}/>
 <div className="search"><input type="search" placeholder="Игроки или турнир" aria-label="Поиск" value={q} onChange={e=>{query(e.target.value);turn(0)}}/>
 {[['Год от',lo,from],['Год до',hi,to]].map(([label,v,f])=><input key={label} aria-label={label} inputMode="numeric" placeholder={label} value={v} onChange={e=>{f(e.target.value.replace(/\D/g,'').slice(0,4));turn(0)}}/>)}</div>
 <div className="chips">{['Фишер','Спасский','Таль','Каспаров','Карлсен'].map(n=><button key={n} className={q===n?'accent':''} onClick={()=>{query(q===n?'':n);turn(0)}}>{n}</button>)}<button onClick={reset}>Сбросить</button></div>
 <div className="split meta"><b>{fmt(list.length)} партий</b><button onClick={()=>{sort(!asc);turn(0)}}>{asc?'Сначала старые':'Сначала новые'} ⇅</button></div>
 {portion.map(([i,d,w,b,r,e,num])=><button className={'row '+(row[0]===i?'chosen':'')} key={i} onClick={()=>{pick(i);if(innerWidth<800)requestAnimationFrame(()=>document.querySelector('aside').scrollIntoView({behavior:'smooth'}))}}>
 <time>{date(d)}</time><div><b>{w} — {b}</b><small>{e}{num!=='?'?' · № '+num:''}</small></div><em>{r.replace('1/2-1/2','½–½')}</em></button>)}
 {!row?<p>Нет партий. Проверьте фамилию и годы или сбросьте фильтры.</p>:<div className="split pages"><button disabled={!page} onClick={()=>turn(page-1)}>Назад</button>{page+1} / {Math.ceil(list.length/12)}<button disabled={(page+1)*12>=list.length} onClick={()=>turn(page+1)}>Дальше</button></div>}
 <footer>Данные · <a href="https://www.pgnmentor.com/files.html">PGN Mentor</a>. <a href="https://en.wikipedia.org/wiki/World_Chess_Championship_1972">Рейкьявик 1972</a>. Неполные даты показаны как есть.</footer>
 </section>{row&&<Replay user={user} notify={notify} db={db} key={row[0]} row={row}/>}</main></>
}
async function start(){
 const profile=account()
 const SQL=await init()
 const resp=window.packed?new Response(Uint8Array.from(atob(window.packed),s=>s.charCodeAt(0))):await fetch('./archive.gz')
 const bytes=new Uint8Array(await new Response(resp.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
 const db=new SQL.Database(bytes)
 const rows=db.exec('SELECT rowid,day,w,b,result,event,round FROM games ORDER BY day DESC')[0].values
 rows.forEach(r=>r.push([r[2],r[3],r[5]].join(' ').toLowerCase()))
 root.render(<App user={await profile} db={db} rows={rows} blob={URL.createObjectURL(new Blob([bytes]))}/>)
}
start().catch(e=>{console.error(e);root.render(<p>Не удалось открыть базу партий. Обновите страницу в современном браузере.</p>)})
