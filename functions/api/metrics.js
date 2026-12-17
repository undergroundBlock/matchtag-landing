const home='https://www.matchtag.bot';
const totalsSql=`INSERT INTO counts(scope,bucket,views,clicks) VALUES(?,?,?,?)
ON CONFLICT(scope,bucket) DO UPDATE SET views=views+excluded.views,clicks=clicks+excluded.clicks`;
const knownSql='INSERT OR IGNORE INTO seen(scope,bucket,tag) VALUES(?,?,?)';
const enc=new TextEncoder();
export async function tagFor(secret,scope,bucket,ip) {
 const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const mac=await crypto.subtle.sign('HMAC',key,enc.encode(JSON.stringify([scope,bucket,ip])));
 return Array.from(new Uint8Array(mac).slice(0,16),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function record(db,secret,event,ip,at) {
 if(event!=='view'&&event!=='click')throw new TypeError('event');
 const hour=at.toISOString().slice(0,13);
 const batch=[];
 for (const [scope,bucket] of [['hour',hour],['month',hour.slice(0,7)]]) {
  batch.push(db.prepare(totalsSql).bind(scope,bucket,+(event==='view'),+(event==='click')));
  if(event==='view'&&ip)batch.push(db.prepare(knownSql).bind(scope,bucket,await tagFor(secret,scope,bucket,ip)));
 }
 await db.batch(batch);
}
export async function onRequestPost({request,env,waitUntil}) {
 const reply=()=>new Response(null,{status:204,headers:{'Cache-Control':'no-store'}});
 const h=request.headers;
 if(env.METRICS_ACTIVE!=='1'||!env.METRICS_DB||!(env.METRICS_KEY?.length>=32)||
    new URL(request.url).origin!==home||h.get('origin')!==home||h.get('sec-fetch-site')!=='same-origin'||
    h.get('sec-gpc')==='1'||h.get('dnt')==='1'||!request.body)return reply();
 const reader=request.body.getReader();
 const bytes=new Uint8Array(5);let n=0;
 try {
  while(true){const {value,done}=await reader.read(); if(done)break;
   if(n+value.length>bytes.length){void reader.cancel().catch(()=>{});return reply();}
   bytes.set(value,n);n+=value.length;
  }
 }catch{return reply();}
 const event=new TextDecoder().decode(bytes.slice(0,n));
 if(event!=='view'&&event!=='click')return reply();
 const raw=event==='view'?h.get('cf-connecting-ip'):null;
 const ip=raw && raw.length<=45 && /^[0-9a-f:.]+$/i.test(raw)?raw.toLowerCase():null;
 waitUntil(record(env.METRICS_DB,env.METRICS_KEY,event,ip,new Date()).catch(()=>console.warn('Aggregate write failed')));
 return reply();
}
