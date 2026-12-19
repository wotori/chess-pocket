// The educational identity is independent from the hosting account.
const issuer='https://zhong.wotori.io'
const origin='https://chess-archive-wotori.spry-acorn-7841.chatgpt.site'
const redirect_uri=origin+'/api/auth/callback/education'
const client_id='chess'
const alphabet=/^[\w-]{43}$/
const base64=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
const random=()=>base64(crypto.getRandomValues(new Uint8Array(32)))
const digest=async s=>base64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))))
const cookie=(key,value,age)=>'__Host-'+key+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age
const privateHeaders={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer'}
const json=(data,status=200)=>Response.json(data,{status,headers:privateHeaders})
const fail=(status=400)=>json({error:status},status)
function redirect(location,...cookies){
 const headers=new Headers({...privateHeaders,location})
 for(const value of cookies)headers.append('Set-Cookie',value)
 return new Response(null,{status:303,headers})
}
export async function api(request,db){
 const url=new URL(request.url), path=url.pathname, now=Date.now()
 const get=request.method==='GET'
 if(url.origin!==origin)return fail(403)
 if(!get && request.method!=='POST')return fail(405)
 const read=key=>request.headers.get('Cookie')?.split(/; */).find(c=>c.startsWith('__Host-'+key+'='))?.split('=')[1]||''
 const sql=(q,...args)=>db.prepare(q).bind(...args)
 const saveAccess=async(key,person,kind,ttl)=>sql('INSERT INTO access VALUES(?,?,?,?,?)',await digest(key),person.owner,person.name,kind,now+ttl*1000)
 if(get&&path==='/api/login'){
   const verifier=random(),state=random()
   const query=new URLSearchParams({client_id,redirect_uri,state,code_challenge:await digest(verifier),code_challenge_method:'S256'})
   return redirect(issuer+'/education/authorize?'+query,cookie('flow',state+'.'+verifier,600))
 }
 if(get&&url.origin+path===redirect_uri){
   const [state,code_verifier]=read('flow').split('.'),code=url.searchParams.get('code')
   if(!alphabet.test(state)||!alphabet.test(code_verifier)||!alphabet.test(code)||state!==url.searchParams.get('state'))return fail()
   const response=await fetch(issuer+'/api/education/token',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json'},body:JSON.stringify({client_id,redirect_uri,code,code_verifier}),signal:AbortSignal.timeout(12000)})
   if(!response.ok)return redirect('/?login=failed',cookie('flow','',0))
   const {id,name}=await response.json()
   if(!/^[a-f0-9-]{36}$/i.test(id)||typeof name!=='string'||name.length>200)return fail(502)
   const key=random(),age=604800
   await db.batch([sql('DELETE FROM access WHERE expires<=? OR digest=?',now,await digest(read('session'))),await saveAccess(key,{owner:id,name},'web',age)])
   return redirect('/',cookie('flow','',0),cookie('session',key,age))
 }
 const device=path.startsWith('/api/device/')
 if(!get&&!device&&request.headers.get('Origin')!==origin)return fail(403)
 if(!get&&!request.headers.get('Content-Type')?.startsWith('application/json'))return fail(415)
 const body=async limit=>{
   if(Number(request.headers.get('Content-Length'))>limit)return {}
   let data=''
   if(!request.body)return {}
   for await(const part of request.body){data+=new TextDecoder().decode(part);if(data.length>limit)return {}}
   try{return JSON.parse(data)||{}}catch{return {}}
 }
 if(!get&&path==='/api/device/pair'){
   const {code}=await body(96)
   if(!/^[0-9a-f]{16}$/.test(code))return fail()
   const user=await sql("DELETE FROM access WHERE digest=? AND kind='code' AND expires>? RETURNING owner,name",await digest(code),now).first()
   if(!user)return fail(401)
   const token=random()
   await (await saveAccess(token,user,'device',90*86400)).run()
   return json({token})
 }
 const key=device?request.headers.get('Authorization')?.match(/^Bearer ([\w-]{43})$/)?.[1]:read('session')
 if(!alphabet.test(key))return fail(401)
 const hash=await digest(key)
 const user=await sql('SELECT owner,name FROM access WHERE digest=? AND kind=? AND expires>?',hash,device?'device':'web',now).first()
 if(!user)return fail(401)
 const {owner,name}=user
 if(!get&&!device&&request.headers.get('X-Session')!==hash.slice(0,20))return fail(401)
 if(!get&&path==='/api/logout'){
   await sql('DELETE FROM access WHERE digest=?',hash).run()
   return new Response('{}',{headers:{...privateHeaders,'Set-Cookie':cookie('session','',0)}})
 }
 if(!get&&path==='/api/pair'){
   const code=Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>n.toString(16).padStart(2,'0')).join('')
   await db.batch([sql("DELETE FROM access WHERE owner=? AND kind='code'",owner),await saveAccess(code,user,'code',300)])
   return json({code})
 }
 if(!get&&path==='/api/revoke'){
   await sql("DELETE FROM access WHERE owner=? AND kind IN ('code','device')",owner).run()
   return json({})
 }
 if(get&&path==='/api/me'){
   const {results}=await sql('SELECT game,ply,total,completed,updated FROM study WHERE owner=? ORDER BY updated DESC LIMIT 1000',owner).all()
   return json({name,session:hash.slice(0,20),progress:results})
 }
 if(get&&path==='/api/device/latest'){
   const item=await sql('SELECT game,ply,total,title,result,moves,updated FROM study WHERE owner=? ORDER BY updated DESC LIMIT 1',owner).first()
   return item?json(item):fail(404)
 }
 if(!get&&(path==='/api/study'||path==='/api/device/study')){
   const {game,ply,total,title,result,moves,updated}=await body(10000)
   if(!Number.isInteger(game)||game<1||game>79921||!Number.isInteger(ply)||ply<0||ply>512)return fail()
   if(device){
     if(!Number.isSafeInteger(updated))return fail()
     const row=await sql('UPDATE study SET ply=?,completed=max(completed,?=total),updated=max(updated+1,?) WHERE owner=? AND game=? AND updated=? AND ?<=total RETURNING updated',ply,ply,now,owner,game,updated,ply).first()
     return row?json(row):fail(409)
   }
   if(!Number.isInteger(total)||total<1||total>512||ply>total||typeof title!=='string'||!/^[ -~]{1,39}$/.test(title)||!['1-0','0-1','1/2-1/2','*'].includes(result)||typeof moves!=='string'||moves.length!==total*16||!/^[a-zA-Z0-9+/]+$/.test(moves))return fail()
   const row=await sql(`INSERT INTO study VALUES(?,?,?,?,?,?,?,?,?)
     ON CONFLICT(owner,game) DO UPDATE SET ply=excluded.ply,completed=max(study.completed,excluded.completed),updated=max(study.updated+1,excluded.updated)
     WHERE study.updated=? RETURNING updated,completed`,owner,game,ply,total,+(ply===total),now,title,result,moves,Number.isSafeInteger(updated)?updated:0).first()
   return row?json(row):fail(409)
 }
 return fail(404)
}

export default {async fetch(request,env){
 const path=new URL(request.url).pathname
 if(path.startsWith('/api/'))return api(request,env.DB)
 return env.ASSETS.fetch(request)
}}
