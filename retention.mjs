const statement=`DELETE FROM seen WHERE (scope,bucket,tag) IN (
 SELECT scope,bucket,tag FROM seen WHERE scope=? AND bucket<?
 ORDER BY scope,bucket,tag LIMIT ?
)`;
export async function prune(db, now, chunk=500, cap=8) {
 if(!Number.isInteger(chunk)||chunk<1||chunk>500||!Number.isInteger(cap)||cap<1||cap>8) throw new Error('invalid bounds');
 const hour=new Date(now.getTime()-48*3600000).toISOString().slice(0,13);
 const month=now.toISOString().slice(0,7);
 const summary={hour:0,month:0,retryNeeded:false};
 for(const [scope, cutoff] of [['hour',hour],['month',month]]) {
   for(let i=0;i<cap;i++){
     const result=await db.prepare(statement).bind(scope,cutoff,chunk).run();
     const n=Number(result.meta.changes);
     if(!Number.isSafeInteger(n)||n<0||n>chunk)throw new Error('unknown cleanup result');
     summary[scope]+=n;
     if(n<chunk)break;
     if(i===cap-1)summary.retryNeeded=true;
   }
 }
 return summary; // no addresses or identifiers in logs, only counts.
}
export default {
 async scheduled(_controller,env,ctx) {
   if(env.METRICS_RETENTION_ACTIVE!=='1'||!env.METRICS_DB)return;
   ctx.waitUntil(prune(env.METRICS_DB,new Date()).then(x=>{
     console.info(JSON.stringify({event:'aggregate_retention',...x}));
   }));
 }
};

