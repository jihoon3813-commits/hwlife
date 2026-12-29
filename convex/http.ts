import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";

const http = httpRouter();

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Bridge-Secret",
};

http.route({
  path: "/api/daangn-lead",
  method: "OPTIONS",
  handler: httpAction(async () => {
    return new Response(null, { status: 204, headers: corsHeaders });
  }),
});

http.route({
  path: "/api/daangn-lead",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    try {
      const body = await req.json();
      const items = Array.isArray(body) ? body : [body];
      const createdIds: string[] = [];

      for (const item of items) {
        const name = String(item.name || item.고객명 || item.성함 || "").trim();
        const phone = String(item.phone || item.연락처 || item.전화번호 || item.휴대폰 || "").trim();
        if (!name || !phone) continue;

        const id = await ctx.runMutation(internal.inquiries.createDaangnLead, {
          name,
          phone,
          productName: item.productName || item.신청상품 || item.상품명 || undefined,
          appliance: item.appliance || item.결합제품 || item.관심가전 || item.가전 || undefined,
          account: item.account || item.구좌수 || undefined,
          supplier: item.supplier || item.공급사 || undefined,
          subscriptionPeriod: item.subscriptionPeriod || item.구독기간 || undefined,
          careCycle: item.careCycle || item.케어주기 || undefined,
          careType: item.careType || item.케어유형 || undefined,
          address: item.address || item.주소 || undefined,
          detailAddress: item.detailAddress || item.상세주소 || undefined,
          message: item.message || item.문의내용 || item.메모 || item.리드폼명 || undefined,
          channelId: item.channelId || item.채널 || undefined,
          isLgCare: item.isLgCare !== undefined ? Boolean(item.isLgCare) : undefined,
        });
        createdIds.push(id);
      }

      return new Response(
        JSON.stringify({ ok: true, count: createdIds.length, ids: createdIds }),
        {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    } catch (err: any) {
      return new Response(
        JSON.stringify({ ok: false, error: err?.message || "Invalid request" }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }
  }),
});

function jsonReply(data: unknown, status: number) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...corsHeaders,
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    },
  });
}

http.route({
  path: "/api/lg144/applications",
  method: "OPTIONS",
  handler: httpAction(async () => {
    return new Response(null, { status: 204, headers: corsHeaders });
  }),
});

http.route({
  path: "/api/lg144/applications",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    try {
      const contentType = req.headers.get("content-type") || "";
      if (!contentType.toLowerCase().startsWith("application/json")) {
        return jsonReply({ error: "요청 형식을 확인해 주세요." }, 415);
      }

      const raw = await req.text();
      if (raw.length > 8000) {
        return jsonReply({ error: "입력 내용을 줄여주세요." }, 413);
      }

      let data: any;
      try {
        data = JSON.parse(raw);
      } catch {
        return jsonReply({ error: "신청 내용을 읽을 수 없습니다." }, 400);
      }

      const name = typeof data?.name === "string" ? data.name.trim() : "";
      const phone = typeof data?.phone === "string" ? data.phone.replace(/-/g, "").trim() : "";
      const note = typeof data?.note === "string" ? data.note.trim() : "";
      const key = typeof data?.key === "string" ? data.key.trim() : "";
      const productId = typeof data?.productId === "string" ? data.productId.trim() : "";
      const model = typeof data?.model === "string" ? data.model.trim() : "";
      const optionIndex = data?.optionIndex;

      if (
        !name ||
        name.length > 40 ||
        !/^01(?:0\d{8}|[16789]\d{7,8})$/.test(phone) ||
        note.length > 300 ||
        data?.consent !== true ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(key)
      ) {
        return jsonReply({ error: "이름, 휴대폰 번호와 필수 동의를 확인해 주세요." }, 422);
      }

      if (!productId || !model || !Number.isInteger(optionIndex) || optionIndex < -1) {
        return jsonReply({ error: "모델의 구독 조건을 다시 선택해 주세요." }, 422);
      }

      const encoded = JSON.stringify([name, phone, note, productId, optionIndex, true]);
      const hashBuffer = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(encoded));
      const payloadHash = Array.from(new Uint8Array(hashBuffer), (n) =>
        n.toString(16).padStart(2, "0")
      ).join("");

      const kstNow = new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString();
      const randomPart = crypto.randomUUID().replace(/-/g, "").slice(0, 12).toUpperCase();
      const receipt = `HW-${kstNow.slice(0, 10).replace(/-/g, "")}-${randomPart}`;

      const attr = data?.attribution && typeof data.attribution === "object" ? data.attribution : {};

      const result = await ctx.runMutation(internal.inquiries.createLg144Application, {
        name,
        phone,
        note: note || undefined,
        productId,
        model,
        applianceName: typeof data?.applianceName === "string" ? data.applianceName.trim() || undefined : undefined,
        optionIndex,
        subscriptionPeriod: typeof data?.subscriptionPeriod === "string" ? data.subscriptionPeriod.trim() || undefined : undefined,
        careCycle: typeof data?.careCycle === "string" ? data.careCycle.trim() || undefined : undefined,
        careType: typeof data?.careType === "string" ? data.careType.trim() || undefined : undefined,
        monthlySale: typeof data?.monthlySale === "number" ? data.monthlySale : undefined,
        catalogDate: typeof data?.catalogDate === "string" ? data.catalogDate : undefined,
        consentVersion: typeof data?.consentVersion === "string" ? data.consentVersion : undefined,
        requestKey: key,
        payloadHash,
        receipt,
        channelId: typeof attr.ch === "string" ? attr.ch.slice(0, 100) : undefined,
        utmSource: typeof attr.utm_source === "string" ? attr.utm_source.slice(0, 180) : undefined,
        utmMedium: typeof attr.utm_medium === "string" ? attr.utm_medium.slice(0, 180) : undefined,
        utmCampaign: typeof attr.utm_campaign === "string" ? attr.utm_campaign.slice(0, 180) : undefined,
        utmContent: typeof attr.utm_content === "string" ? attr.utm_content.slice(0, 180) : undefined,
        utmTerm: typeof attr.utm_term === "string" ? attr.utm_term.slice(0, 180) : undefined,
      });

      if (!result.ok) {
        return jsonReply({ error: result.error }, result.status);
      }

      return jsonReply({ receipt: result.receipt }, result.status);
    } catch {
      return jsonReply(
        { error: "저장이 완료되지 않았습니다. 잠시 후 같은 정보로 다시 시도해 주세요." },
        503
      );
    }
  }),
});

http.route({
  path: "/api/sms-inbound",
  method: "OPTIONS",
  handler: httpAction(async () => {
    return new Response(null, { status: 204, headers: corsHeaders });
  }),
});

function pickFirstString(obj: Record<string, any>, keys: string[]): string {
  for (const key of keys) {
    const val = obj?.[key];
    if (typeof val === "string" && val.trim()) return val.trim();
    if (typeof val === "number") return String(val);
  }
  return "";
}

http.route({
  path: "/api/sms-inbound",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    try {
      const configuredSecret = process.env.SMS_WEBHOOK_SECRET;
      if (configuredSecret) {
        const url = new URL(req.url);
        const headerSecret = req.headers.get("x-webhook-secret") || "";
        const querySecret = url.searchParams.get("secret") || "";
        if (headerSecret !== configuredSecret && querySecret !== configuredSecret) {
          return jsonReply({ ok: false, error: "Unauthorized" }, 401);
        }
      }

      const contentType = (req.headers.get("content-type") || "").toLowerCase();
      let items: Record<string, any>[] = [];

      if (contentType.includes("application/json")) {
        const parsed = await req.json();
        if (Array.isArray(parsed)) {
          items = parsed;
        } else if (Array.isArray(parsed?.messages)) {
          items = parsed.messages;
        } else if (parsed?.data && typeof parsed.data === "object") {
          items = Array.isArray(parsed.data) ? parsed.data : [parsed.data];
        } else if (parsed && typeof parsed === "object") {
          items = [parsed];
        }
      } else if (contentType.includes("application/x-www-form-urlencoded")) {
        const text = await req.text();
        const params = new URLSearchParams(text);
        const obj: Record<string, string> = {};
        params.forEach((v, k) => {
          obj[k] = v;
        });
        items = [obj];
      } else if (contentType.includes("multipart/form-data")) {
        const form = await req.formData();
        const obj: Record<string, string> = {};
        form.forEach((v, k) => {
          if (typeof v === "string") obj[k] = v;
        });
        items = [obj];
      } else {
        const raw = await req.text();
        try {
          const parsed = JSON.parse(raw);
          items = Array.isArray(parsed) ? parsed : [parsed];
        } catch {
          const params = new URLSearchParams(raw);
          const obj: Record<string, string> = {};
          params.forEach((v, k) => {
            obj[k] = v;
          });
          items = [obj];
        }
      }

      const results = [];
      for (const item of items) {
        const senderPhone = pickFirstString(item, [
          "from",
          "sender",
          "senderPhone",
          "phone",
          "caller",
          "발신번호",
        ]);
        const receiverNumber = pickFirstString(item, [
          "to",
          "receiver",
          "receiverNumber",
          "called",
          "수신번호",
        ]);
        const message = pickFirstString(item, [
          "text",
          "msg",
          "message",
          "content",
          "body",
          "내용",
        ]);
        const title = pickFirstString(item, ["subject", "title", "제목"]);

        if (!senderPhone || !message) continue;

        const res = await ctx.runMutation(internal.sms.recordInboundSms, {
          senderPhone,
          receiverNumber: receiverNumber || undefined,
          message,
          title: title || undefined,
        });
        results.push(res);
      }

      return jsonReply({ ok: true, processed: results.length, results }, 200);
    } catch (err: any) {
      return jsonReply({ ok: false, error: err?.message || "Invalid request" }, 400);
    }
  }),
});

http.route({
  path: "/api/sms-bridge/poll",
  method: "OPTIONS",
  handler: httpAction(async () => new Response(null, { status: 204, headers: corsHeaders })),
});

http.route({
  path: "/api/sms-bridge/poll",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    try {
      const body = await req.json().catch(() => ({}));
      const secret = String(req.headers.get("x-bridge-secret") || body?.secret || "").trim();
      const deviceName = typeof body?.deviceName === "string" ? body.deviceName.trim() : undefined;
      const appVersion = typeof body?.appVersion === "string" ? body.appVersion.trim() : undefined;

      const res = await ctx.runMutation(internal.sms.pollBridgeOutbox, {
        secret,
        deviceName,
        appVersion,
      });
      return jsonReply(res, res.ok ? 200 : 401);
    } catch (err: any) {
      return jsonReply({ ok: false, error: err?.message || "Invalid request", jobs: [] }, 400);
    }
  }),
});

http.route({
  path: "/api/sms-bridge/ack",
  method: "OPTIONS",
  handler: httpAction(async () => new Response(null, { status: 204, headers: corsHeaders })),
});

http.route({
  path: "/api/sms-bridge/ack",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    try {
      const body = await req.json();
      const secret = String(req.headers.get("x-bridge-secret") || body?.secret || "").trim();
      const outboxId = body?.outboxId;
      if (!outboxId) {
        return jsonReply({ ok: false, error: "outboxId is required" }, 400);
      }

      const res = await ctx.runMutation(internal.sms.ackBridgeOutbox, {
        secret,
        outboxId,
        success: Boolean(body?.success),
        errorMessage: typeof body?.errorMessage === "string" ? body.errorMessage : undefined,
      });
      return jsonReply(res, res.ok ? 200 : 401);
    } catch (err: any) {
      return jsonReply({ ok: false, error: err?.message || "Invalid request" }, 400);
    }
  }),
});

http.route({
  path: "/api/sms-bridge/sync",
  method: "OPTIONS",
  handler: httpAction(async () => new Response(null, { status: 204, headers: corsHeaders })),
});

http.route({
  path: "/api/sms-bridge/sync",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    try {
      const body = await req.json();
      const secret = String(req.headers.get("x-bridge-secret") || body?.secret || "").trim();
      const deviceName = typeof body?.deviceName === "string" ? body.deviceName.trim() : undefined;
      const rawMessages = Array.isArray(body?.messages) ? body.messages : [];

      const messages = rawMessages
        .filter(
          (m: any) =>
            (m?.direction === "inbound" || m?.direction === "outbound") &&
            typeof m?.phone === "string" &&
            typeof m?.message === "string"
        )
        .map((m: any) => ({
          direction: m.direction as "inbound" | "outbound",
          phone: String(m.phone),
          message: String(m.message),
          timestamp: typeof m.timestamp === "number" ? m.timestamp : undefined,
        }));

      const res = await ctx.runMutation(internal.sms.syncBridgeMessages, {
        secret,
        deviceName,
        messages,
      });
      return jsonReply(res, res.ok ? 200 : 401);
    } catch (err: any) {
      return jsonReply({ ok: false, error: err?.message || "Invalid request" }, 400);
    }
  }),
});

// LG Special gateway v2 — no browser CORS or public caller-supplied callback URL.
http.route({
  path: "/api/lg-special",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const json = (status:number, data:object = {ok:false}) => new Response(JSON.stringify(data),{
      status,headers:{"Content-Type":"application/json","Cache-Control":"private, no-store"}
    });
    const secret=process.env.LG_SPECIAL_SECRET || "";
    if(secret.length < 32 || req.headers.get("Authorization") !== "Bearer "+secret) return json(403);
    try{
      const {kind,data}=await req.json();
      if(kind==="ready"){const ok=await ctx.runQuery(internal.lgSpecial.ready,{});return json(ok?200:503,{ok});}
      if(kind==="funnel"){
        const ok=await ctx.runMutation(internal.lgSpecial.markFunnel,data);
        return json(ok?200:400,{ok});
      }
      if(kind==="apply"){
        if(data?.igLead!==undefined)return json(400);
        if(process.env.LG_SPECIAL_SMS_MODE!=="live")return json(503);
        const out=await ctx.runMutation(internal.lgSpecial.receive,data);
        return json(out.status,out);
      }
      if(kind==="price"){
        const out=await ctx.runMutation(internal.lgSpecial.redeem,data);
        return json(out.status,out);
      }
      return json(400);
    }catch{return json(503)}
  }),
});


// Dedicated, short-lived inbound channel for one restricted Instagram form.
// Only a SHA-256 verifier is configured in Convex. Never return identifiers or log contacts.
http.route({
  path:"/api/ig-lg-1230",method:"POST",
  handler:httpAction(async (ctx,req)=>{
    const reply=(status:number)=>new Response(JSON.stringify({ok:status===200}),{
      status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}
    });
    const enc=new TextEncoder();
    const hex=(b:ArrayBuffer)=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,"0")).join("");
    const verifier=process.env.IG_LG_1230_VERIFIER||"";
    const secret=process.env.LG_SPECIAL_SECRET||"";
    const bearer=req.headers.get("Authorization")||"";
    const now=Date.now();
    if(now>=Date.parse("2027-01-04T00:00:00+09:00"))return reply(410);
    if(!/^[a-f0-9]{64}$/.test(verifier)||secret.length<32||!/^Bearer [a-f0-9]{64}$/.test(bearer))return reply(403);
    const tokenDigest=hex(await crypto.subtle.digest("SHA-256",enc.encode(bearer.slice(7))));
    let diff=0;for(let i=0;i<64;i++)diff|=verifier.charCodeAt(i)^tokenDigest.charCodeAt(i);
    if(diff)return reply(403);
    try{
      if(Number(req.headers.get("Content-Length")||0)>4096)return reply(413);
      const body=await req.text(); if(body.length>4096)return reply(413);
      const d=JSON.parse(body);
      if(d?.form!=="2443538819778728")return reply(400);
      if(d.kind==="ready")return reply((await ctx.runQuery(internal.lgSpecial.ready,{}))?200:503);
      if(d.kind!=="lead"||d.platform!=="ig"||d.paid!==true||d.consent!==true||
        typeof d.id!=="string"||!/^\d{7,24}$/.test(d.id)||
        typeof d.ad!=="string"||!/^\d{7,24}$/.test(d.ad)||
        typeof d.name!=="string"||!/^\p{L}[\p{L}\p{M} .·'-]{0,39}$/u.test(d.name)||
        /^(test|테스트|가상고객|샘플)/i.test(d.name)||
        typeof d.phone!=="string"||!/^010[2-9]\d{7}$/.test(d.phone)||
        !["냉장고","워시타워","정수기","공기청정기","에어컨","기타 가전"].includes(d.product)||
        !Number.isSafeInteger(d.time)||d.time>now+60000||d.time<Date.parse("2026-12-30T06:00:00+09:00")||
        d.time>=Date.parse("2027-01-03T00:00:00+09:00"))return reply(400);
      const key=await crypto.subtle.importKey("raw",enc.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
      const mac=async (type:string,value:string)=>hex(await crypto.subtle.sign("HMAC",key,enc.encode(type+"|"+value)));
      const token=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,"0")).join("");
      const out=await ctx.runMutation(internal.lgSpecial.receive,{
        name:d.name,phone:d.phone,model:"",choices:[d.product],igLead:true,
        tags:{source:"instagram",medium:"paid_social",campaign:"lg_special_ig_form_4d",content:d.ad,term:d.form},
        requestKey:"IGLG-"+await mac("ig-id",d.form+"|"+d.id),
        receipt:"IG-"+crypto.randomUUID().slice(0,8).toUpperCase(),
        payloadHash:await mac("ig-body",JSON.stringify([d.id,d.ad,d.phone,d.name,d.product])),
        tokenHash:await mac("link",token),phoneHash:await mac("phone",d.phone),
        ipHash:await mac("ig-form",d.form),link:"https://hyowon-life.com/lg-special/price#"+token
      });
      return reply(out.accepted?200:out.status);
    }catch{return reply(503)}
  })
});

export default http;
