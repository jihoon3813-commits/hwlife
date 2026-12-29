import {v} from "convex/values";
import {internal} from "./_generated/api";
import {internalAction,internalMutation,internalQuery} from "./_generated/server";
import {formatKoreanPhone,hasAligoCredentials,sendViaAligoApi} from "./sms";
import {safeCalcHyowonFee} from "./lgOfficialPricing";

const DAY=86400000;
const categories:Record<string,string>={
  "냉장고":"fridge","워시타워":"washtower","정수기":"water","공기청정기":"airpurifier",
  "식기세척기":"dishwasher","스타일러":"styler","에어컨":"aircon","TV":"tv"
};
const title="가전구독 회원할인가 안내";
const smsType="특별전 가격 안내";
const senderName="라이프앤조이";
const tags=v.object({source:v.optional(v.string()),medium:v.optional(v.string()),campaign:v.optional(v.string()),content:v.optional(v.string()),term:v.optional(v.string())});

export const receive=internalMutation({
 args:{name:v.string(),phone:v.string(),model:v.string(),choices:v.array(v.string()),tags,
       requestKey:v.string(),payloadHash:v.string(),receipt:v.string(),link:v.string(),
       tokenHash:v.string(),phoneHash:v.string(),ipHash:v.string(),igLead:v.optional(v.boolean())},
 handler:async(ctx,a):Promise<{status:number;accepted?:boolean;receipt?:string}>=>{
  const now=Date.now();
  if(process.env.LG_SPECIAL_SMS_MODE!=="live")return {status:503};
  if(!/^010[2-9]\d{7}$/.test(a.phone)||!a.name.trim()||!a.choices.length||a.choices.length>9||
     !/^https:\/\/[a-z0-9.-]+\/lg-special\/price#[-_A-Za-z0-9]{32}$/.test(a.link))return {status:400};
  const existing=await ctx.db.query("inquiries").withIndex("by_requestKey",q=>q.eq("requestKey",a.requestKey)).first();
  if(existing)return existing.payloadHash===a.payloadHash?{status:200,accepted:true,receipt:existing.receipt}:{status:409};
  const prior=await ctx.db.query("lg_special_passes").withIndex("by_phoneHash_and_createdAt",
    q=>q.eq("phoneHash",a.phoneHash).gte("createdAt",now-DAY)).order("desc").take(3);
  if(prior.length>=3||(prior[0]&&now-prior[0].createdAt<120000))return {status:429};
  const recent=await ctx.db.query("lg_special_passes").withIndex("by_ipHash_and_createdAt",
    q=>q.eq("ipHash",a.ipHash).gte("createdAt",now-600000)).take(10);
  if(recent.length>=10)return {status:429};
  const total=await ctx.db.query("lg_special_passes").withIndex("by_createdAt",q=>q.gte("createdAt",now-3600000)).take(100);
  if(total.length>=100)return {status:429};
  const sms=(await ctx.db.query("settings").first())?.sms;
  if(!sms)return {status:503};
  const bridge=sms.provider==="phone_bridge";
  if(bridge?!sms.bridgeSecret&&!process.env.SMS_WEBHOOK_SECRET:!hasAligoCredentials(sms))return {status:503};
  const appliance=a.choices.join(" · ")+(a.model?" ("+a.model+")":"");
  const inquiryId=await ctx.db.insert("inquiries",{
    name:a.name,phone:formatKoreanPhone(a.phone),productName:a.igLead?"LG 가전구독 특별 할인전 (IG 즉석양식)":"LG 가전구독 특별 할인전",
    status:"대기",source:a.igLead?"lg_only_subscription":"lg_care",inflow:a.igLead?"meta_lead":"landing",supplier:senderName,appliance,
    ...(a.igLead?{lgDiscountMemberType:"guest" as const,lgSubscribeConsult:"네"}:{}),
    message:(a.igLead?"[인스타 즉석양식] ":"[특별 할인전] ")+appliance+" | 상담·가격 안내 요청 | "+a.receipt,
    createdAt:now,trafficChannel:a.igLead?"lg_ig_form":"lg_special",trafficLabel:a.igLead?"인스타그램 즉석양식 · LG 특별 할인전":"LG 가전구독 특별 할인전",
    consentVersion:a.igLead?"ig-lg-2443538819778728-v1":"lg-special-v2",requestKey:a.requestKey,payloadHash:a.payloadHash,receipt:a.receipt,
    utmSource:a.tags.source,utmMedium:a.tags.medium,utmCampaign:a.tags.campaign,
    utmContent:a.tags.content,utmTerm:a.tags.term
  });
  const passId=await ctx.db.insert("lg_special_passes",{
   inquiryId,tokenHash:a.tokenHash,ipHash:a.ipHash,phoneHash:a.phoneHash,choices:a.choices,
   createdAt:now,expiresAt:now+DAY,failures:0
  });
  await ctx.scheduler.runAfter(DAY+60000,internal.lgSpecial.expire,{passId});
  // Never include customer-provided text or model names in the outbound message.
  const message=["[가전구독 제휴상담] 요청하신 LG 가전구독 회원할인가 안내입니다.",a.link,
    "발급 후 24시간 내 1회 확인 · 신청한 번호 끝 4자리 입력","접수번호 "+a.receipt].join("\n");
  if(bridge){
    await ctx.runMutation(internal.sms.enqueuePhoneOutbox,{
      inquiryId,customerName:a.name,customerPhone:a.phone,smsType,title,message,senderName
    });
  }else{
    await ctx.scheduler.runAfter(0,internal.lgSpecial.aligo,{inquiryId,message});
  }
  return {status:201,accepted:true,receipt:a.receipt};
 }
});

export const expire=internalMutation({
 args:{passId:v.id("lg_special_passes")},
 handler:async(ctx,{passId})=>{
  const grant=await ctx.db.get(passId);
  if(grant&&grant.expiresAt<=Date.now())await ctx.db.delete(passId);
 }
});

export const deliveryContext=internalQuery({
 args:{inquiryId:v.id("inquiries")},
 handler:async(ctx,{inquiryId})=>{
  const row=await ctx.db.get(inquiryId);
  if(!row||(row.trafficChannel!=="lg_special"&&row.trafficChannel!=="lg_ig_form")||row.createdAt+DAY<=Date.now())return null;
  const sms=(await ctx.db.query("settings").first())?.sms;
  return {name:row.name,phone:row.phone,sms};
 }
});

export const aligo=internalAction({
 args:{inquiryId:v.id("inquiries"),message:v.string()},
 handler:async(ctx,{inquiryId,message}):Promise<void>=>{
  const data=await ctx.runQuery(internal.lgSpecial.deliveryContext,{inquiryId});
  if(!data)return;
  const cfg=data.sms;
  let ok=false,reason="문자 설정 확인 필요";
  if(process.env.LG_SPECIAL_SMS_MODE==="live"&&cfg&&hasAligoCredentials(cfg)){
    try{
      const result=await sendViaAligoApi({apiKey:cfg.apiKey!,userId:cfg.userId!,sender:cfg.sender!,
       receiver:data.phone,title,message,msgType:"LMS"});
      ok=result.ok;reason="알리고에서 요청을 거절했습니다. 발송 내역 확인 필요";
    }catch{reason="알리고 응답 미확인. 중복 발송 방지를 위해 발송 내역 확인 필요"}
  }
  await ctx.runMutation(internal.sms.logSms,{inquiryId,customerName:data.name,customerPhone:data.phone,
   smsType,title,message:message.replace(/#[-_A-Za-z0-9]{32}/g,"#(비공개)"),status:ok?"성공":"실패",
   senderName,errorMessage:ok?undefined:reason});
 }
});

export const redeem=internalMutation({
 args:{tokenHash:v.string(),last4:v.string()},
 handler:async(ctx,a)=>{
  const pass=await ctx.db.query("lg_special_passes").withIndex("by_tokenHash",q=>q.eq("tokenHash",a.tokenHash)).unique();
  if(!pass||pass.usedAt!==undefined||pass.failures>=5||pass.expiresAt<=Date.now())return {status:410};
  const row=await ctx.db.get(pass.inquiryId);
  if(!row)return {status:410};
  if(!/^\d{4}$/.test(a.last4)||row.phone.replace(/\D/g,"").slice(-4)!==a.last4){
    await ctx.db.patch(pass._id,{failures:pass.failures+1});
    return {status:pass.failures>=4?410:403};
  }
  const visible=(await ctx.db.query("lg_official_categories").withIndex("by_order").take(100)).filter(c=>c.isVisible&&!c.isDeleted);
  const requested=pass.choices.map(c=>categories[c]).filter(Boolean);
  const keys=visible.filter(c=>!requested.length||requested.includes(c.key)).map(c=>c.key).slice(0,20);
  const rows:Array<{category:string;name:string;model:string;months:number;care:string;regular:number;member:number}>=[];
  for(const key of keys){
    const products=await ctx.db.query("lg_official_products").withIndex("by_categoryKey_and_order",q=>q.eq("categoryKey",key)).take(requested.length?30:10);
    let count=0;
    for(const p of products){
      if(!p.isVisible||p.isDotcomOnly||!p.isOfficialVerified||p.hasPendingDiff||p.rankStatus!=="active")continue;
      const options=p.options.filter(o=>o.normalMonthly>0&&safeCalcHyowonFee(o.normalMonthly)===o.hyowonMonthly&&o.hyowonMonthly>0);
      const chosen=options.find(o=>o.isDefault)??options.find(o=>o.isPopular)??options[0];
      if(!chosen)continue;
      rows.push({category:p.categoryName,name:p.name,model:p.sku,months:chosen.months,
       care:[chosen.careCycle,chosen.careType].filter(Boolean).join(" · "),
       regular:chosen.normalMonthly,member:chosen.hyowonMonthly});
      if(++count>=(requested.length?6:2))break;
    }
  }
  if(!rows.length)return {status:409};
  await ctx.db.patch(pass._id,{usedAt:Date.now()});
  return {status:200,rows};
 }
});

export const ready=internalQuery({
 args:{},
 handler:async(ctx):Promise<boolean>=>{
  const sms=(await ctx.db.query("settings").first())?.sms;
  if(!sms||process.env.LG_SPECIAL_SMS_MODE!=="live")return false;
  if(sms.provider==="phone_bridge"?!sms.bridgeSecret&&!process.env.SMS_WEBHOOK_SECRET:!hasAligoCredentials(sms))return false;
  const list=await ctx.db.query("lg_official_categories").withIndex("by_order").take(100);
  for(const c of list){
    if(c.isDeleted||!c.isVisible||!Object.values(categories).includes(c.key))continue;
    const products=await ctx.db.query("lg_official_products").withIndex("by_categoryKey_and_order",q=>q.eq("categoryKey",c.key)).take(10);
    if(products.some(p=>p.isVisible&&!p.isDotcomOnly&&p.isOfficialVerified&&!p.hasPendingDiff&&p.rankStatus==="active"&&p.options.some(o=>o.normalMonthly>0&&safeCalcHyowonFee(o.normalMonthly)===o.hyowonMonthly&&o.hyowonMonthly>0)))return true;
  }
  return false;
 }
});

// This short campaign uses first-party browser estimates, independent from the lead records.
const fromIG=Date.parse("2026-12-29T06:00:00+09:00");
const untilIG=Date.parse("2027-01-03T00:00:00+09:00");
const creatives=["home","kitchen","wash","water","air"];
const stages=["view","open","start","submit","success","catalog","terms","invalid","consentMissing","rateLimit","otherError","closed","product","faq"];
const kstDay=(time:number)=>new Date(time+9*3600000).toISOString().slice(0,10);

export const markFunnel=internalMutation({
 args:{creative:v.string(),visitor:v.string(),steps:v.array(v.string())},
 handler:async(ctx,{creative,visitor,steps}):Promise<boolean>=>{
   const time=Date.now(),day=kstDay(time);
   if(time<fromIG||time>=untilIG||!creatives.includes(creative)||!/^[a-f0-9]{64}$/.test(visitor)||
     !steps.includes("view")||steps.length>stages.length||steps.some(s=>!stages.includes(s)))return false;
   const old=await ctx.db.query("lg_special_funnel").withIndex("day_ad_browser",
     q=>q.eq("day",day).eq("creative",creative).eq("visitor",visitor)).first();
   const merged=stages.filter(s=>steps.includes(s)||old?.steps.includes(s));
   if(old){
     if(merged.length>old.steps.length)await ctx.db.patch(old._id,{steps:merged});
   }else{
     const id=await ctx.db.insert("lg_special_funnel",{day,creative,visitor,steps:merged});
     await ctx.scheduler.runAt(untilIG+7*DAY,internal.lgSpecial.eraseFunnel,{id});
   }
   return true;
 }
});

export const eraseFunnel=internalMutation({
 args:{id:v.id("lg_special_funnel")},
 handler:async(ctx,{id})=>{
   if(Date.now()>=untilIG+7*DAY&&await ctx.db.get(id))await ctx.db.delete(id);
 }
});

// Only visible to operators in the authenticated Convex dashboard. No raw rows returned.
export const campaignReport=internalQuery({
 args:{},
 handler:async ctx=>{
   const visits=await ctx.db.query("lg_special_funnel").take(4001);
   const records=await ctx.db.query("inquiries").withIndex("by_creation_time",
     q=>q.gte("_creationTime",fromIG).lt("_creationTime",untilIG))
     .filter(q=>q.eq(q.field("trafficChannel"),"lg_special")).take(2001);
   const leads=records.filter(r=>r.createdAt>=fromIG&&r.createdAt<untilIG&&r.utmCampaign==="lg_special_5d"&&
     r.utmMedium==="paid_social"&&r.utmSource==="instagram"&&creatives.includes(r.utmContent||""));
   const row=(ad?:string,day?:string)=>{
     const users=new Map<string,Set<string>>();
     for(const v of visits){
       if((ad&&v.creative!==ad)||(day&&day!==v.day))continue;
       const set=users.get(v.visitor)??new Set<string>();for(const s of v.steps)set.add(s);users.set(v.visitor,set);
     }
     const values=[...users.values()];
     const count=(s:string)=>values.filter(x=>x.has(s)).length;
     const lost=(s:string)=>values.filter(x=>x.has(s)&&!x.has("success")).length;
     const matches=leads.filter(q=>(!ad||ad===q.utmContent)&&(!day||kstDay(q.createdAt)===day));
     const people=new Set(matches.map(q=>q.phone.replace(/\D/g,"")).filter(Boolean));
     return {ad:ad||"all",date:day||"all",browsers:users.size,opened:count("open"),started:count("start"),
       submitted:count("submit"),completed:count("success"),leads:matches.length,uniqueApplicants:people.size,
       viewedProducts:count("catalog"),productClicks:count("product"),faq:count("faq"),
       noSuccess:{closed:lost("closed"),termsVisible:lost("terms"),invalid:lost("invalid"),
       missingConsent:lost("consentMissing"),rateLimited:lost("rateLimit"),otherErrors:lost("otherError")}};
   };
   const dates=creatives.map((_,k)=>kstDay(fromIG+k*DAY)).filter(d=>d<=kstDay(Date.now()));
   return {asOfKST:new Date(Date.now()+9*3600000).toISOString().slice(0,19),
     partial:visits.length>4000||records.length>2000,expired:Date.now()>=untilIG+7*DAY,
     total:row(),byDay:dates.map(d=>row(undefined,d)),byAd:creatives.map(a=>row(a)),
     byDayAndAd:dates.flatMap(d=>creatives.map(a=>row(a,d)).filter(v=>v.browsers||v.leads)),
     unattributedSpecial:records.length-leads.length};
 }
});
