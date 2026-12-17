import {record} from "./metrics.js";
import {prune} from "../../retention.mjs";
const again = (body,status) => new Response(body,{status,headers:{"Cache-Control":"no-store","Content-Type":"text/plain","X-Robots-Tag":"noindex"}});
export async function onRequestGet({request,env}) {
 if(new URL(request.url).hostname!=="analytics-preview.matchtag-landing.pages.dev" || !env.METRICS_DB) return again("Not found",404);
 const db=env.METRICS_DB;
 const marker="web04-synthetic-run";
 try {
   const claim=await db.prepare("UPDATE qa_analytics_fixture SET phase='running' WHERE marker=? AND phase='ready'").bind(marker).run();
   if(claim.meta.changes!==1){
      const state=await db.prepare("SELECT phase FROM qa_analytics_fixture WHERE marker=?").bind(marker).first("phase");
      return again(state==="passed"?"Synthetic checks passed":state==="failed"?"Synthetic checks failed":"Not ready",state==="passed"?200:state==="failed"?500:425);
   }
   const secret="test-only-never-used-in-production";
   const first=new Date("2098-12-01T00:12:00Z"), second=new Date("2098-12-01T01:12:00Z");
   for(const [type,addr,at] of [
     ["view","192.0.2.5",first],["view","192.0.2.5",first],
     ["view","192.0.2.6",first],["click",null,first],["view","192.0.2.5",second]
   ]) await record(db,secret,type,addr,at);
   const check=await db.prepare("SELECT views,clicks,unique_ips FROM counts WHERE scope=? AND bucket=?").bind("month","2098-12").first();
   const hour=await db.prepare("SELECT views,clicks,unique_ips FROM counts WHERE scope=? AND bucket=?").bind("hour","2098-12-01T00").first();
   if(!check||check.views!==4||check.clicks!==1||check.unique_ips!==2||!hour||hour.views!==3||hour.clicks!==1||hour.unique_ips!==2)throw new Error("totals");
   // The fixture database contains synthetic events only; bounded queries never touch counters.
   const cleaned=await prune(db,new Date("2099-01-03T00:00:00Z"));
   const count=await db.prepare("SELECT count(*) AS n FROM seen WHERE bucket LIKE '2098-12%'").first("n");
   const keep=await db.prepare("SELECT unique_ips FROM counts WHERE scope='month' AND bucket='2098-12'").first("unique_ips");
   if(count!==0||keep!==2||cleaned.hour!==3||cleaned.month!==2)throw new Error("retention");
   await db.prepare("UPDATE qa_analytics_fixture SET phase='passed' WHERE marker=?").bind(marker).run();
   return again("Synthetic checks passed",200);
 }catch {
   try{await db.prepare("UPDATE qa_analytics_fixture SET phase='failed' WHERE marker=? AND phase='running'").bind(marker).run();}catch{}
   return again("Synthetic checks failed",500);
 }
}