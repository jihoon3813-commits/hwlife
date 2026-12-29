'use strict';
const $ = (q,scope=document)=>scope.querySelector(q);
const $$ = (q,scope=document)=>[...scope.querySelectorAll(q)];
const mq = matchMedia('(prefers-reduced-motion: reduce)');
const dialog = $('#request');
const hero = $('.hero');
const slides = [
 ['LG 가전구독','같은 가전, 매달 내는 구독료는 다르게.','상담 신청하고 나만의 할인가를 문자로 받아보세요.'],
 ['LG 주방가전','냉장고부터 정수기, 식기세척기까지.','주방에 필요한 가전의 회원할인가를 받아보세요.'],
 ['LG 세탁가전','한 자리에서 세탁부터 건조까지.','워시타워의 월 구독료를 문자로 확인하세요.']
];
const sceneNames=['관심 가전','상담 신청','문자 메시지'];
const sceneNotes=['관심 가전에 담았어요','상담 신청을 마쳤어요','할인가 링크가 도착했어요'];
const sceneIcons=['heart','check','mail'];
let scene=0,slide=0,paused=mq.matches,timer,sceneTimer;
const onScreen = el => {const box=el.getBoundingClientRect();return box.top<innerHeight && box.bottom>0};
function clock(){
 clearTimeout(timer);
 if(!paused && !document.hidden && !dialog.open && onScreen(hero)) timer=setTimeout(()=>showSlide(slide+1),slide===0?16000:6500);
}
function showSlide(n){
 slide=(n+slides.length)%slides.length;
 const [heading,line1,line2]=slides[slide];
 hero.dataset.current=slide;
 $$('.shot').forEach((s,i)=>s.classList.toggle('current',i===slide));
 $('#heroIntro').textContent=heading;
 $('#heroDetail').replaceChildren(line1,document.createElement('br'),line2);
 const text=$('.headline');
 text.classList.remove('enter');
 void text.offsetHeight;
 text.classList.add('enter');
 $('.index').textContent=String(slide+1).padStart(2,'0');
 $('.meter div').style.transform='scaleX('+((slide+1)/slides.length)+')';
 clock();
}
function setPause(b){
 paused=b;
 hero.classList.toggle("still",b);
 $('.pause').classList.toggle('stopped',b);
 $('.pause').setAttribute('aria-label',b?'배너 재생':'배너 멈추기');
 clock();
}
$('.pause').onclick=()=>setPause(!paused);
$('.back').onclick=()=>showSlide(slide-1);
$('.forward').onclick=()=>showSlide(slide+1);
setPause(paused);
mq.addEventListener('change',()=>{setPause(mq.matches);stepClock()});
let touch=null;
hero.addEventListener('touchstart',e=>{touch=e.touches.length===1?e.touches[0]:null},{passive:true});
hero.addEventListener('touchend',e=>{
 if(!touch)return;
 const dx=e.changedTouches[0].clientX-touch.clientX,dy=e.changedTouches[0].clientY-touch.clientY;
 if(Math.abs(dx)>52 && Math.abs(dx)>Math.abs(dy)*1.7)showSlide(slide+(dx<0?1:-1));
 touch=null;
},{passive:true});
function menu(open){
 $('.hamb').setAttribute('aria-expanded',String(open));
 $('.hamb').setAttribute('aria-label',open?'메뉴 닫기':'메뉴 열기');
 $('#nav').classList.toggle('visible',open);
}
$('.hamb').onclick=()=>menu(!$('#nav').classList.contains('visible'));
document.addEventListener('click',e=>{if(!e.target.closest('.hamb'))menu(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)});
const navLinks=$$('#nav a');
function indicate(){
 const current=navLinks.filter(a=>$(a.hash).getBoundingClientRect().top<innerHeight*.35).pop()||navLinks[0];
 navLinks.forEach(a=>{a.classList.toggle('active',a===current);if(a===current)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')});
}
indicate();window.addEventListener('scroll',indicate,{passive:true});
const items=[
 ['냉장고','kitchen'],['워시타워','wash'],['정수기','kitchen'],['공기청정기','living'],
 ['식기세척기','kitchen'],['스타일러','wash'],['에어컨','living'],['TV','living']
];
const icon = name => '<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
const saved=new Set();
const grid=$('.catalogGrid');
function renderCards(type){
 grid.innerHTML='';
 items.forEach(([name,group],i)=>{
  if(type!=='all'&&group!==type)return;
  const card=document.createElement('article');
  card.className='product appear';
  card.dataset.item=i;
  card.style.setProperty('--delay',String(grid.children.length*.045)+'s');
  card.innerHTML='<button class="showPrice" aria-label="'+name+' 회원할인가 확인"><h3>'+name+'</h3><span class="prodImage sprite" style="--x:'+((i%4)*100/3)+'%;--y:'+(i>=4?100:0)+'%"></span><span class="getPrice">'+icon('lock')+'회원할인가 확인</span></button><button aria-pressed="false" class="like" aria-label="'+name+' 관심 가전에 담기">'+icon('heart')+'</button>';
  $('.showPrice',card).onclick=()=>openForm(i);
  $('.like',card).onclick=()=>{
   if(saved.has(i))saved.delete(i);else saved.add(i);
   $('#status').textContent=name+(saved.has(i)?' 관심 가전에 담았습니다.':' 관심 가전에서 뺐습니다.');
   renderSaved();
  };
  grid.append(card);
 });
 renderSaved();
}
function renderSaved(){
 $$('.product').forEach(card=>{
  const i=Number(card.dataset.item),selected=saved.has(i);
  card.classList.toggle('selected',selected);
  $('.like',card).setAttribute('aria-pressed',String(selected));
  $('.like',card).setAttribute('aria-label',items[i][0]+(selected?' 관심 가전에서 빼기':' 관심 가전에 담기'));
 });
 $('.selection').hidden=!saved.size;
 document.body.classList.toggle('hasSelection',!!saved.size);
 $('.summaryText').textContent=saved.size?(items[[...saved][0]][0]+(saved.size===1?' 선택':' 외 '+(saved.size-1)+'개')):'';
}
renderCards('all');
$$('.filters button').forEach(btn=>btn.onclick=()=>{
 $$('.filters button').forEach(b=>b.setAttribute('aria-pressed',String(btn===b)));
 renderCards(btn.dataset.filter);
 $('#status').textContent=btn.textContent+' '+grid.children.length+'개';
});
const guide=$('.illustration');
function stepClock(){
 clearTimeout(sceneTimer);
 if(!mq.matches && !paused && !dialog.open && !document.hidden && onScreen(guide))sceneTimer=setTimeout(()=>step((scene+1)%3),4300);
}
function step(i){
 scene=i;
 guide.dataset.scene=String(i);
 $$('.instructions button').forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
 $$('.page',guide).forEach((p,j)=>p.classList.toggle('show',i===j));
 $('#screenTitle').textContent=sceneNames[i];
 $('#floatLabel').textContent=sceneNotes[i];
 $('#floatUse').setAttribute('href','#'+sceneIcons[i]);
 stepClock();
}
$$('.instructions button').forEach((button,i)=>button.onclick=()=>step(i));
new IntersectionObserver(clock).observe(hero);
new IntersectionObserver(stepClock).observe(guide);
document.addEventListener('visibilitychange',()=>{clock();stepClock()});
const form=$('#contact'),privacy=$('#privacy'),done=$('.done');
const names=[...items.map(x=>x[0]),'기타 가전','아직 고민 중'];
let selected=new Set();
function updateChoices(){
 $$('#choices button').forEach((b,i)=>b.setAttribute('aria-pressed',String(selected.has(i))));
 $('.model').hidden=!selected.has(8);
}
names.forEach((name,i)=>{
 const b=document.createElement('button');
 b.type='button';b.textContent=name;
 b.onclick=()=>{
  if(i===9)selected.clear();
  else selected.delete(9);
  if(selected.has(i))selected.delete(i);else selected.add(i);
  if(!selected.size)selected.add(9);
  updateChoices();
 };
 $('#choices').append(b);
});
function disclose(on){
 privacy.hidden=!on;
 $('.agree button').textContent=on?'접기':'보기';
 $('.agree button').setAttribute('aria-expanded',String(on));
}
$('.agree button').onclick=()=>disclose(privacy.hidden);
function openForm(id){
 selected=new Set(saved);
 if(typeof id==='number')selected.add(id);
 if(!selected.size){
  const ref=new URLSearchParams(location.search).get('utm_content')||'';
  const match={wash:1,water:2,air:3};
  if(Object.hasOwn(match,ref))selected.add(match[ref]);
  else selected.add(9);
 }
 updateChoices();
 form.reset();tel.setCustomValidity("");$("#customer").setCustomValidity("");form.hidden=false;done.hidden=true;
 dialog.setAttribute('aria-labelledby','dialogTitle');
 disclose(false);
 dialog.showModal();dialog.scrollTop=0;milestone('open');
 document.body.classList.add('hasDialog');
 clock();stepClock();
}
$$('[data-apply]').forEach(b=>b.onclick=()=>openForm(b.dataset.apply==='other'?8:undefined));
$('.dismiss').onclick=$('.finish').onclick=()=>dialog.close();
dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
dialog.addEventListener('close',()=>{
 form.reset();document.body.classList.remove('hasDialog');clock();stepClock();
});
const tel=$('#tel');
tel.oninput=()=>{
 const digits=tel.value.replace(/\D/g,'').slice(0,11);
 tel.value=[digits.slice(0,3),digits.slice(3,7),digits.slice(7)].filter(Boolean).join('-');
 tel.setCustomValidity('');
};
tel.oninvalid=()=>tel.setCustomValidity('010으로 시작하는 휴대폰 번호 11자리를 입력해 주세요.');
$('#customer').oninput=e=>e.target.setCustomValidity('');
$('#customer').oninvalid=e=>e.target.setCustomValidity('이름을 입력해 주세요.');
// Design preview — no remote side effects.
const previewOnly=document.documentElement.dataset.mode!=="connected";
// Anonymous milestones for the five Instagram ads. Never read input contents.
// This code only runs during the campaign and cannot block form submission.
const milestone=(()=>{
 const noop=()=>{};
 try{
  const qs=new URLSearchParams(location.search),creative=qs.get('utm_content');
  const stop=Date.parse('2027-01-03T00:00:00+09:00');
  if(previewOnly||qs.get('utm_source')!=='instagram'||qs.get('utm_medium')!=='paid_social'||
    qs.get('utm_campaign')!=='lg_special_5d'||!['home','kitchen','wash','water','air'].includes(creative)||
    Date.now()<Date.parse('2026-12-29T06:00:00+09:00')||Date.now()>=stop||
    navigator.globalPrivacyControl===true||navigator.doNotTrack==='1')return noop;
  let browser='',date='',seen=new Set();
  const mark=step=>{
   try{
    if(Date.now()>=stop||(!browser&&document.visibilityState!=='visible'))return;
    const day=new Date(Date.now()+32400000).toISOString().slice(0,10);
    if(date!==day){date=day;seen.clear()}
    if(seen.has(step))return;
    if(!browser){
     browser=crypto.randomUUID();
     try{
      const prior=document.cookie.split('; ').find(pair=>pair.startsWith('ig5dBrowser='))?.slice('ig5dBrowser='.length);
      if(prior&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(prior))browser=prior;
      else document.cookie='ig5dBrowser='+browser+'; Path=/lg-special/; Secure; SameSite=Strict; Expires='+new Date(stop).toUTCString();
     }catch{}
    }
    seen.add('view');
    if(['start','terms','submit','success','invalid','consentMissing','closed','rateLimit','otherError'].includes(step))seen.add('open');
    if(['submit','success','rateLimit','otherError'].includes(step))seen.add('start');
    if(['success','rateLimit','otherError'].includes(step))seen.add('submit');
    seen.add(step);
    const data=JSON.stringify({kind:'funnel',browser,creative,steps:[...seen]});
    fetch('/api/lg-special',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'omit',
      cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',keepalive:true,body:data}).catch(noop);
   }catch{}
  };
  mark('view');
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')mark('view')});
  dialog.addEventListener('close',()=>{if(!form.hidden)mark('closed')});
  form.addEventListener('input',e=>{if(e.target===tel||e.target===$('#customer'))mark('start')});
  form.addEventListener('invalid',e=>{
   if(e.target.matches('.agree input'))mark('consentMissing');
   else mark('invalid');
  },true);
  grid.addEventListener('click',e=>{if(e.target.closest('.showPrice,.like'))mark('product')});
  $('#questions').addEventListener('click',e=>{if(e.target.closest('summary'))mark('faq')});
  if('IntersectionObserver' in window){
   const watcher=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting&&entry.intersectionRatio>=0.2){
     mark(entry.target===grid?'catalog':'terms');
   }},{threshold:[0.2]});
   watcher.observe(grid);watcher.observe($('.conditions',dialog));
  }
  return mark;
 }catch{return noop}
})();

if(previewOnly)form.onsubmit=e=>{
 e.preventDefault();
 $('.chosen').textContent=selected.has(9)?'LG 가전구독':[...selected].map(i=>names[i]).join(' · ');
 form.reset();form.hidden=true;done.hidden=false;
 $('.done h2').id='demoTitle';dialog.setAttribute('aria-labelledby','demoTitle');
 dialog.scrollTop=0;$('.done h2').focus();
};

// 운영 페이지는 설치 도구가 connected로 전환한다. 예시 모드에서는 서버 호출이 없다.
if(!previewOnly){
 $('.demo').hidden=true;
 const notice=$('.notice'),submit=$('.submit'),submitLabel=submit.innerHTML;
 let busy=false, lastBody='', requestId='';
 const noticeText=text=>{notice.hidden=!text;notice.textContent=text};
 dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
 dialog.addEventListener('click',e=>{if(busy&&e.target===dialog)e.stopImmediatePropagation()},true);
 dialog.addEventListener('close',()=>{lastBody='';requestId='';noticeText('')});
 form.onsubmit=async e=>{
  e.preventDefault();
  if(busy||!form.reportValidity())return;
  const model=selected.has(8)?$('.model input').value.trim():'';
  const tags={};
  const qs=new URLSearchParams(location.search);
  for(const key of ['source','medium','campaign','content','term']){
   const v=qs.get('utm_'+key);if(v)tags[key]=v.slice(0,80);
  }
  const payload={kind:'apply',name:$('#customer').value.trim(),phone:tel.value.replace(/\D/g,''),
   choices:[...selected].sort().map(i=>names[i]),model,agreed:$('.agree input').checked,
   version:'lg-special-v2',trap:$('#website').value,...{tags}};
  const body=JSON.stringify(payload);
  if(lastBody!==body){lastBody=body;requestId=crypto.randomUUID()}
  milestone('submit');busy=true;noticeText('');
  const controls=$$('button,input',dialog);
  controls.forEach(el=>el.disabled=true);submit.textContent='접수 중…';
  try{
   const response=await fetch('/api/lg-special',{method:'POST',headers:{'Content-Type':'application/json'},
    cache:'no-store',redirect:'error',body:JSON.stringify({...payload,requestId}),signal:AbortSignal.timeout(15000)});
   const result=await response.json();
   if(!response.ok || result.accepted!==true){
    milestone(response.status===429?'rateLimit':response.status===400?'invalid':'otherError');
    if(response.status===429)noticeText('신청이 많습니다. 잠시 후 다시 시도하거나 먼저 받은 문자를 확인해 주세요.');
    else if(response.status===400)noticeText('이름, 휴대폰 번호와 관심 가전을 다시 확인해 주세요.');
    else noticeText('지금은 접수 결과를 확인할 수 없습니다. 잠시 뒤 같은 정보로 재시도해 주세요.');
    return;
   }
   milestone('success');form.reset();form.hidden=true;done.hidden=false;
   $('.done h2').id='receiptTitle';dialog.setAttribute('aria-labelledby','receiptTitle');
   $('.done h2').textContent='상담 신청을 접수했어요';
   $('.done p').textContent='요청한 번호로 회원할인가 확인 링크를 보내드립니다.';
   const box=$('.sample');
   box.textContent='접수번호 '+result.receipt;
   const info=document.createElement('div');info.textContent='문자 링크는 발급 후 24시간 동안 한 번 열 수 있어요. 신청한 번호 끝 4자리를 입력해 주세요.';
   box.append(info);dialog.scrollTop=0;$('.done h2').focus();
  }catch{milestone('otherError');noticeText('접수 결과를 확인하지 못했습니다. 문자를 확인한 뒤 같은 정보로 다시 시도해 주세요.')}
  finally{busy=false;submit.innerHTML=submitLabel;controls.forEach(el=>el.disabled=false)}
 };
}
