import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {api} from './worker.mjs'
const sql=new DatabaseSync(':memory:')
sql.exec(readFileSync('drizzle/0000_chess.sql','utf8'))
const db={
 prepare(q){return {bind(...args){const s=sql.prepare(q)
   return {first:()=>s.get(...args),all:()=>({results:s.all(...args)}),run:()=>s.run(...args)}
 }}},
 batch(cmds){return cmds.map(c=>c.run())}
}
const origin='https://chess-archive-wotori.spry-acorn-7841.chatgpt.site'
const call=(path,h={},data)=>api(new Request(origin+'/api/'+path,data?{headers:{'Content-Type':'application/json',Origin:origin,...h},method:'POST',body:JSON.stringify(data)}:{headers:h}),db)
const cookie=r=>r.headers.getSetCookie().at(-1).split(';')[0]
async function login(){
 const start=await call('login')
 const auth=new URL(start.headers.get('location'))
 const params=auth.searchParams
 assert.equal(auth.origin,'https://zhong.wotori.io')
 const cb='auth/callback/education?code='+'c'.repeat(43)+'&state='+params.get('state')
 assert.equal((await call(cb)).status,400)
 const id=crypto.randomUUID()
 const before=global.fetch
 global.fetch=async(url,opt)=>{
   const data=JSON.parse(opt.body)
   assert.equal(data.client_id,'chess')
   assert.equal(params.get('code_challenge'),Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(data.code_verifier))).toString('base64url'))
   return Response.json({id,name:'Tester'})
 }
 const r=await call(cb,{Cookie:cookie(start)})
 global.fetch=before
 assert.equal(r.status,303)
 const Cookie=cookie(r)
 const {session}=await (await call('me',{Cookie})).json()
 return {Cookie,'X-Session':session}
}
const a=await login(),b=await login()
const save={game:1,ply:1,total:2,title:'Test',moves:'A'.repeat(32),result:'1-0'}
assert.equal((await call('study',{...a,Origin:'https://example.org'},save)).status,403)
assert.equal((await call('study',{...a,Cookie:b.Cookie},save)).status,401)
assert.equal((await call('study',a,save)).status,200)
assert.deepEqual((await (await call('me',b)).json()).progress,[])
const pair=await (await call('pair',a,{})).json()
const {token}=await (await call('device/pair',{},pair)).json()
assert.equal((await call('device/pair',{},pair)).status,401)
const device={Authorization:'Bearer '+token}
assert.equal((await call('me',device)).status,401)
const last=await (await call('device/latest',device)).json()
assert.equal(last.ply,1)
assert.equal((await call('device/study',device,{...last,ply:3})).status,409)
assert.equal((await call('device/study',device,{...last,ply:2})).status,200)
assert.equal((await call('device/study',device,last)).status,409)
assert.equal((await (await call('me',a)).json()).progress[0].completed,1)
await call('revoke',a,{})
assert.equal((await call('device/latest',device)).status,401)
await call('logout',a,{})
assert.equal((await call('me',a)).status,401)
console.log('Education callback, account isolation, pairing, replay, conflict, logout and revocation passed')
