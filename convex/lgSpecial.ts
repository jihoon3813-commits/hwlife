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
       tokenHash:v.string(),phoneHash:v.string(),ipHash:v.string()},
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
    name:a.name,phone:formatKoreanPhone(a.phone),productName:"LG 가전구독 특별 할인전",
    status:"대기",source:"lg_care",inflow:"landing",supplier:senderName,appliance,
    message:"[특별 할인전] "+appliance+" | 상담·가격 안내 요청 | "+a.receipt,
    createdAt:now,trafficChannel:"lg_special",trafficLabel:"LG 가전구독 특별 할인전",
    consentVersion:"lg-special-v2",requestKey:a.requestKey,payloadHash:a.payloadHash,receipt:a.receipt,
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
  if(!row||row.trafficChannel!=="lg_special"||row.createdAt+DAY<=Date.now())return null;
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
