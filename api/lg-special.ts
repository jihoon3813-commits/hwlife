// Vercel only. Secrets and bearer links never go to the landing response.
import {createHmac, randomBytes, randomUUID} from 'node:crypto';
import type {IncomingMessage,ServerResponse} from 'node:http';
const allowed=['냉장고','워시타워','정수기','공기청정기','식기세척기','스타일러','에어컨','TV','기타 가전','아직 고민 중'];
const isText=(s:unknown,max:number):s is string=>typeof s==='string'&&s.length<=max&&!/[\x00-\x1f\x7f<>]/u.test(s);
const permitted=new Set([200,201,400,403,409,410,429,503]);
type Req=IncomingMessage & {body?:unknown};
export default async function handler(req:Req,res:ServerResponse){
 const reply=(code:number,data:object={ok:false})=>{
   res.setHeader('Content-Type','application/json; charset=utf-8');
   res.setHeader('Cache-Control','private, no-store');
   res.setHeader('X-Content-Type-Options','nosniff');
   res.statusCode=code;res.end(JSON.stringify(data));
 };
 if(req.method!=='POST'&&req.method!=='GET')return reply(405);
 const secret=process.env.LG_SPECIAL_SECRET||'';
 const origin=(process.env.LG_SPECIAL_ORIGIN||'').replace(/\/$/,'');
 const convex=(process.env.LG_SPECIAL_CONVEX_SITE_URL||process.env.VITE_CONVEX_SITE_URL||
   process.env.VITE_CONVEX_URL?.replace(/\.convex\.cloud\/?$/,'.convex.site')||'').replace(/\/$/,'');
 if(secret.length<32||!/^https:\/\/[a-z0-9.-]+$/i.test(origin)||!/^https:\/\/[a-z0-9-]+\.convex\.site$/i.test(convex))return reply(503);
 if(req.method==='GET'){
   if(req.headers.host!==new URL(origin).host)return reply(403);
   try{
     const check=await fetch(convex+'/api/lg-special',{method:'POST',redirect:'error',cache:'no-store',headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify({kind:'ready'}),signal:AbortSignal.timeout(7500)});
     if(check.ok&&(await check.json()).ok===true)return reply(200,{ok:true});
   }catch{}
   return reply(503);
 }
 if(req.headers.origin!==origin||req.headers.host!==new URL(origin).host)return reply(403);
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))return reply(415);
 if(req.body && typeof req.body==="object" && "kind" in req.body && req.body.kind==="funnel"){
   // No network address, referrer, form data or arbitrary query strings in analytics.
   const b=req.body as {creative?:unknown,steps?:unknown,browser?:unknown};
   const now=Date.now();
   if(now<Date.parse("2026-12-29T06:00:00+09:00")||now>=Date.parse("2027-01-03T00:00:00+09:00"))return reply(403);
   if(!isText(b.creative,8)||!["home","kitchen","wash","water","air"].includes(b.creative)||
     !isText(b.browser,36)||!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(b.browser)||
     !Array.isArray(b.steps)||b.steps.length>14||!b.steps.includes('view')||
     b.steps.some((s:unknown)=>typeof s!=="string"||!['view','open','start','submit','success','catalog','terms','invalid','consentMissing','rateLimit','otherError','closed','product','faq'].includes(s))||
     Object.keys(b).some(k=>!["kind","creative","browser","steps"].includes(k)))return reply(400);
   const visitor=createHmac("sha256",secret).update("ig5d/"+b.browser).digest("hex");
   try{
     const resp=await fetch(convex+'/api/lg-special',{method:'POST',redirect:'error',cache:'no-store',
       headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},
       body:JSON.stringify({kind:'funnel',data:{creative:b.creative,visitor,steps:b.steps}}),signal:AbortSignal.timeout(4500)});
     return resp.ok ? reply(200,{ok:true}) : reply(503);
   }catch{return reply(503)}
 }
 const network=String(req.headers['x-vercel-forwarded-for']||req.headers['x-real-ip']||'').split(',')[0].trim();
 if(!network||network.length>64)return reply(503);
 const hash=(label:string,v:string)=>createHmac('sha256',secret).update(label+'|'+v).digest('hex');
 let b;
 try{
   if(Number(req.headers['content-length'])>8192||JSON.stringify(req.body).length>8192)return reply(413);
   b=typeof req.body==='string'?JSON.parse(req.body):req.body;
   if(!b||typeof b!=='object')return reply(400);
 }catch{return reply(400)}
 let payload;
 if(b.kind==='apply'){
  if(!isText(b.name,20)||!/^\p{L}[\p{L}\p{M} .·'-]*$/u.test(b.name.trim())||
    !isText(b.phone,11)||!/^010[2-9]\d{7}$/.test(b.phone)||b.trap!==''||
    !isText(b.requestId,36)||!/^\w{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(b.requestId)||
    !Array.isArray(b.choices)||!b.choices.length||b.choices.length>9||
    b.choices.some((v:unknown)=>typeof v!=='string'||!allowed.includes(v))||
    (b.choices.includes('아직 고민 중')&&b.choices.length>1)||!isText(b.model,50)||
    b.agreed!==true||b.version!=='lg-special-v2')return reply(400);
  const tags:Record<string,string>={};
  for(const k of ['source','medium','campaign','content','term']){
    const val=b.tags?.[k];
    if(isText(val,80)&&/^[\p{L}\p{N} _./-]+$/u.test(val))tags[k]=val;
  }
  const info={name:b.name.trim(),phone:b.phone,choices:[...new Set<string>(b.choices)],
    model:b.choices.includes('기타 가전')?b.model.trim():'',tags};
  const token=randomBytes(24).toString('base64url');
  payload={kind:'apply',data:{...info,ipHash:hash('network',network),phoneHash:hash('phone',b.phone),
    requestKey:'LGSP-'+b.requestId,receipt:'SP-'+randomUUID().slice(0,8).toUpperCase(),
    payloadHash:hash('data',JSON.stringify(info)),tokenHash:hash('link',token),
    link:origin+'/lg-special/price#'+token}};
 }else if(b.kind==='price'){
  if(!isText(b.token,32)||!/^[-_a-zA-Z0-9]{32}$/.test(b.token)||!isText(b.last4,4)||!/^\d{4}$/.test(b.last4))return reply(400);
  payload={kind:'price',data:{tokenHash:hash('link',b.token),last4:b.last4}};
 }else return reply(400);
 try{
   const response=await fetch(convex+'/api/lg-special',{method:'POST',redirect:'error',cache:'no-store',
    headers:{Authorization:'Bearer '+secret,'Content-Type':'application/json'},body:JSON.stringify(payload),
    signal:AbortSignal.timeout(11500)});
   if(!permitted.has(response.status)||!response.ok)return reply(permitted.has(response.status)?response.status:503);
   const result=await response.json();
   if(payload.kind==='apply'&&result.accepted===true&&/^SP-[0-9A-F]{8}$/.test(result.receipt))
     return reply(200,{accepted:true,receipt:result.receipt});
   if(payload.kind==='price'&&Array.isArray(result.rows))return reply(200,{rows:result.rows});
   return reply(503);
 }catch{return reply(503)}
}
