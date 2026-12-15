'use strict';
const $ = (q, node=document) => node.querySelector(q);
const $$ = (q, node=document) => [...node.querySelectorAll(q)];
const icon = id => '<svg aria-hidden="true" class="icon"><use href="#'+id+'"/></svg>';
const service = '<a href="tel:1588-8873">1588-8873</a>';
const data = {
 special:{
  name:'스페셜299', url:'https://hyowon-life.com/special',
  mall:'https://www.premiummall.co.kr/rental/list-view.html?uid=1450',
  title:'상조와 매트리스 렌탈을<br>한 번에 준비하세요',
  line:'카드 한도와 관계없이 BSON 렌탈 심사로 가입해요.',
  cost:'월 59,800원', period:'2구좌 · 총 200회', gift:'퀸 매트리스', extra:'몰 사은품 택 1',
  total:'11,960,000원',
  eligibility:'프리미엄몰 회원 중 <strong>만 25~75세</strong>라면 카드 한도와 관계없이 신청할 수 있어요. BSON 렌탈 심사 결과에 따라 가입이 제한될 수 있어요.',
  details:'<strong>효원상조 라이프서비스 2회</strong>와 BSON 렌탈로 이용하는 <strong>슬립앤비 퀸 매트리스</strong>가 한 상품에 들어 있어요. 첫 60회 납입금에 렌탈료가 포함됩니다.',
  fees:[['1~60회','월 59,800원','상조부금 5,980원 + BSON 렌탈료 53,820원'],['61~200회','월 59,800원','전액 상조부금']],
  feeNote:'매달 내는 금액은 같고, 61회부터 납입금 전액이 상조부금으로 쌓여요.',
  discount:'첫 60회에 포함된 <strong>BS렌탈 요금</strong>을 제휴카드로 자동납부하면 전월 실적에 따라 청구할인을 받을 수 있어요. 상조부금에는 적용되지 않아요.<div class="example"><b>BS렌탈 플러스 하나카드 예시</b><dl><dt>전월 30만 원 이상~120만 원 미만</dt><dd>월 최대 13,000원</dd><dt>전월 120만 원 이상</dt><dd>월 최대 23,000원</dd></dl><small>연회비 15,000~20,000원. 승인된 렌탈료 한도 내에서 할인되며 세금·공과금 등은 실적에서 제외돼요. 가입 상담 시 해당 렌탈 계약의 자동납부 가능 여부를 확인하세요.</small></div>',
  refund:'상조부금과 BSON 렌탈료를 합한',
  closeNote:'중도해지 시 상조 해약환급금과 남은 렌탈 대금을 각각 확인하세요.',
  method:'BSON 렌탈 심사와 본인 인증을 거쳐 모바일로 계약해요.'
 },
 living:{
  name:'리빙144', url:'https://hyowon-life.com/living',
  mall:'https://www.premiummall.co.kr/rental/list-view.html?uid=1446',
  title:'신한카드로 상조를 준비하고<br>리빙 제품을 골라보세요',
  line:'48개월 할부에 신한카드 한도 336만 원이 필요해요.',
  cost:'월 70,000원', period:'2구좌 · 1~48회', gift:'리빙 제품 택 1', extra:'몰 사은품 택 1',
  total:'11,872,000원',
  eligibility:'<strong>신한카드 48개월 슬림할부</strong>를 이용할 수 있는 프리미엄몰 회원이 신청할 수 있어요. 2구좌 기준으로 <strong>336만 원의 결제 가능 한도</strong>가 필요해요. 신한카드가 없다면 상담 시 발급 안내를 받을 수 있어요.',
  details:'<strong>효원상조 라이프서비스 2회</strong>와 함께 리빙 제품 한 가지를 선택해요. LG 퓨리케어 공기청정기, 슬립앤비 퀸 매트리스, 복부마사지기·족욕기 세트, 블리스 파크골프채 세트 등이 있어요.',
  fees:[['1~48회','월 70,000원','상조부금 10,000원 + 멤버십 대금 60,000원'],['49~200회','월 56,000원','전액 상조부금']],
  feeNote:'첫 48회분 336만 원은 신한카드 48pay로 결제해요. 1~5회차에는 할부 이자가 더해지고, 6~48회차에는 원금만 청구돼요. 아래 합계는 카드 이자와 캐시백을 제외한 금액이에요.',
  discount:'<strong>신한카드 48pay 결제 시 일회성 캐시백</strong>을 받을 수 있어요. 매월 상조부금은 그대로예요.<div class="example"><b>2구좌 · 신한카드 48개월 슬림할부</b><dl><dt>48회분 결제 금액</dt><dd>3,360,000원</dd><dt>조건 충족 시 8% 캐시백</dt><dd>268,800원</dd></dl><small>결제 다음 달 15일 신한카드가 지급해요. 1~5회차에는 이자가 발생하며, 실제 이자와 캐시백 금액에는 차이가 있을 수 있어요. 결제 전 대상 카드와 행사 적용 여부를 확인하세요.</small></div>',
  refund:'상조부금과 멤버십 대금을 합한',
  closeNote:'카드 할부 이자는 만기 환급금에 포함되지 않아요. 중도해지 시 상조 해약환급금과 남은 카드 할부금을 각각 확인하세요.',
  method:'신한카드 이용 한도와 할부 조건을 확인하고 본인 인증 후 계약해요.'
 }
};
const questionList = [
 ['person','누가 가입할 수 있나요?', p=>p.eligibility],
 ['gift','가입하면 어떤 혜택을 받나요?',p=>p.details+'<p>프리미엄몰에서 2구좌 가입 시 <strong>바비리스 드라이어와 필립스 전기주전자 중 한 가지</strong>를 추가로 고를 수 있어요. 제품 구성은 재고와 공급 상황에 따라 달라질 수 있어요.</p><p><mark class="hl hl-2">가입 시 <strong>프리미엄몰에서 사용 가능한 포인트</strong>까지 받을 수 있어요.</mark> (포인트 금액은 프리미엄몰 로그인 후 제품 페이지에서 확인 가능)</p><p><button type="button" class="inline-detail" aria-haspopup="dialog">'+p.name+' 상세보기'+icon('expand')+'</button></p>'],
 ['cost','매달 얼마를 납입하나요?',p=>'<div class="fees">'+p.fees.map(row=>'<div><b>'+row[0]+'</b><strong>'+row[1]+'</strong><small>'+row[2]+'</small></div>').join('')+'</div><p>'+p.feeNote+'</p><div class="total"><span>2구좌 · 200회 납입 합계</span><strong>'+p.total+'</strong></div>'],
 ['card','월 회비를 할인받을 수 있나요?',p=>p.discount],
 ['join','가입은 어떻게 하나요?',p=>'<ol><li><strong>상세페이지</strong>에서 ‘상담 신청’을 누르고 프리미엄몰에 로그인해 사은품과 기간을 선택한 뒤 접수해요.</li><li>접수 후 1~2일 내 해피콜에서 상품과 납입 조건을 확인해요.</li><li>'+p.method+'</li><li>가입이 확정되면 결합 제품과 사은품 배송 일정을 안내받아요.</li></ol>'],
 ['headset','장례나 크루즈는 어떻게 이용하나요?',()=>'<strong>장례가 필요할 때</strong>는 효원상조 24시간 장례 접수 <a href="tel:1577-8873">1577-8873</a>으로 바로 전화하세요.<p><strong>크루즈 등 다른 서비스로 전환</strong>하려면 희망 일정 전에 고객센터 '+service+'으로 연락하세요. 구좌당 1회 이용할 수 있으며, 서비스에 따라 이용 조건과 추가 비용이 달라질 수 있어요.</p>'],
 ['refund','만기 환급은 어떻게 받나요?',p=>'<strong>라이프서비스를 이용하지 않고 200회를 모두 납입했다면</strong> 효원상조 고객센터 '+service+'으로 만기 환급을 신청하세요. 본인 확인과 필요 서류 안내를 받은 뒤 약관에 따라 환급받아요.<p>2구좌 모두 미사용 시 '+p.refund+' <strong>'+p.total+'(100%)</strong>이 기준이에요. 중도해지에는 만기 환급률이 적용되지 않아요. '+p.closeNote+'</p>']
];
const panel = $('#panel'), viewer=$('#viewer'), sheet=$('#sheet'), switcher=$('#switchView'), toggle=$('#toggle');
const tabs=$$('[role="tab"]');
let active = 'special', opener, loadTimer, restoreAt=0,closing=false;
const faqContent = p => questionList.map(([sym,q,fn])=>'<details'+(sym==='gift'?' class="is-gift"':'')+'><summary>'+icon(sym)+'<span>'+(sym==='gift'?'<mark class="hl hl-3">'+q+'</mark>':q)+'</span><i aria-hidden="true"></i></summary><div class="answer">'+fn(p)+'</div></details>').join('');
const tabsData=['special','living'];
function selectProduct(key, goToTop=false){
 if (!tabsData.includes(key)) return;
 active=key;
 const p=data[key], living=key==='living';
 document.body.dataset.product=key;
 tabs.forEach((tab,i)=>{const on = key===tabsData[i];tab.setAttribute('aria-selected',String(on));tab.tabIndex=on?0:-1;});
 $('#product').setAttribute('aria-labelledby','tab-'+key);
 $('#eyebrow').textContent='해피효원라이프 '+p.name;
 $('#headline').innerHTML=p.title;
 $('#subline').textContent=p.line;
 $$('.cta span').forEach(t=>t.textContent=p.name+' 상세보기');
 const values=[['calendar',p.cost,p.period],['presents',p.gift,p.extra],['coin','100% 환급','완납·미이용 후 신청']];
 $('#highlights').innerHTML=values.map(([type,label,meta])=>'<li><img alt="" width="52" height="52" src="/premium/assets/'+type+'.svg"><div><strong>'+label+'</strong><small>'+meta+'</small></div></li>').join('')+(living?'<li class="notice">49~200회는 월 56,000원이며, 1~5회는 카드 할부 이자가 별도예요.</li>':'');
 $('#questions').innerHTML=faqContent(p);
 toggle.textContent='모두 펼치기';
 if(goToTop){
   window.scrollTo({top:0,behavior:'instant'});
   if (matchMedia('(prefers-reduced-motion: no-preference)').matches) {
    for (const el of $$('.copy,.art,.highlights')) el.animate([{opacity:.2,transform:'translateY(7px)'},{opacity:1,transform:'translateY(0)'}],{duration:350,easing:'ease-out'});
   }
 }
}
tabs.forEach((tab,i)=>{
 tab.addEventListener('click',()=>{if(active!==tabsData[i])selectProduct(tabsData[i],true)});
 tab.addEventListener('keydown',e=>{
   if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
    e.preventDefault();const j=e.key==='Home'?0:e.key==='End'?1:1-i;
    selectProduct(tabsData[j],true);tabs[j].focus({preventScroll:true});
   }
 });
});
const questions=()=>$$('#questions details');
const allOpen=()=>questions().every(d=>d.open);
$('#questions').addEventListener('toggle',()=>{toggle.textContent=allOpen()?'모두 접기':'모두 펼치기'},true);
toggle.addEventListener('click',()=>{const on=!allOpen();questions().forEach(d=>d.open=on)});
function compareTable(){
 const rows=[
  ['가입 기준','만 25~75세<br>BSON 렌탈 심사<br>카드 한도 무관','신한카드 48pay<br>결제 가능 한도<br>336만 원 필요'],
  ['월 납입금','1~200회<br><b>59,800원</b>','1~48회 <b>70,000원</b><br>49~200회 <b>56,000원</b>'],
  ['초기 구성','60회까지<br>상조부금 5,980원<br>렌탈료 53,820원','48회까지<br>상조부금 10,000원<br>멤버십 60,000원'],
  ['결합 제품','슬립앤비<br>퀸 매트리스 렌탈','공기청정기 등<br>리빙 제품 중 택 1'],
  ['카드 혜택','BS렌탈 제휴카드<br>자동납부·실적별<br>렌탈료 청구할인','48pay 조건 충족 시<br>결제액 8% 캐시백<br>1~5회 이자 별도'],
  ['총 납입금',data.special.total,data.living.total]
 ];
 return '<p class="intro">프리미엄몰 회원 전용 · 두 상품 모두 2구좌 기준</p><table><thead><tr><th scope="col">구분</th><th scope="col">스페셜299</th><th scope="col">리빙144<br><small>(신한카드)</small></th></tr></thead><tbody>'+rows.map(r=>'<tr><th scope="row">'+r[0]+'</th><td>'+r[1]+'</td><td>'+r[2]+'</td></tr>').join('')+'</tbody></table><div class="common"><b>두 상품의 공통 혜택</b><p>장례나 크루즈로 이용할 수 있는 라이프서비스 2회와 프리미엄몰 사은품 1종을 제공해요. 서비스 미이용 상태로 200회 모두 납입한 뒤 신청하면 약관에 따라 총 납입금의 100%를 환급받을 수 있어요.</p><small>리빙144 총 납입금에서 신한카드 할부 이자와 캐시백은 제외했어요.</small></div><div class="choose"><button data-select="special">스페셜299 보기</button><button data-select="living">리빙144 보기</button></div>';
}
function showGuide(){
 clearTimeout(loadTimer);viewer.hidden=true;sheet.hidden=false;switcher.textContent='원본 보기';
 if(!sheet.childElementCount){
  const p=data[active];
  sheet.innerHTML='<div class="summary-head"><b>'+p.name+' · 프리미엄몰 2구좌</b><p>'+p.title.replace('<br>',' ')+'</p></div>'+faqContent(p)+'<a class="go" href="'+p.mall+'">프리미엄몰 접수 페이지로 이동</a>';
  sheet.querySelectorAll('details').forEach(d=>d.open=true);
 }
 sheet.scrollTop=0;
}
function showOriginal(){
 sheet.hidden=true;viewer.hidden=false;switcher.textContent='요약 보기';
 const p=data[active];
 if (viewer.querySelector('iframe')) return;
 viewer.innerHTML='<div class="waiting" role="status"><i></i>상품 상세페이지를 불러오고 있어요.</div>';
 const frame=document.createElement('iframe');
 frame.title='해피효원라이프 '+p.name+' 상세 안내';
 frame.referrerPolicy='strict-origin-when-cross-origin';
 frame.onload=()=>{clearTimeout(loadTimer);viewer.querySelector('.waiting')?.remove()};
 frame.onerror=showGuide;
 frame.src=p.url;
 viewer.append(frame);
 loadTimer=setTimeout(()=>{
  const status=viewer.querySelector('.waiting');
  if(status){status.innerHTML='<span>연결이 지연되고 있어요.</span><button>상품 요약 먼저 보기</button>';status.querySelector('button').onclick=showGuide}
 },7000);
}
function openPanel(type,origin){
 if(panel.open)return;
 opener=origin;restoreAt=window.scrollY;
 panel.className=type;
 const compare=type==='comparison';
 $('#panelTitle').textContent=compare?'두 상품 비교하기':data[active].name+(active==='living'?'(신한카드)':'')+' 상세보기';
 switcher.hidden=compare;
 if(compare){sheet.hidden=false;viewer.hidden=true;sheet.innerHTML=compareTable()}
 else showOriginal();
 document.body.classList.add('blocked');
 document.body.style.top='-'+restoreAt+'px';
 history.pushState({detail:type},'');
 panel.showModal();sheet.scrollTop=0;
}
function hidePanel(){
 if(!panel.open)return;
 clearTimeout(loadTimer);panel.close();viewer.replaceChildren();sheet.replaceChildren();
 document.body.classList.remove('blocked');document.body.style.top='';
 window.scrollTo({top:restoreAt,behavior:'instant'});opener?.focus({preventScroll:true});
}
function dismiss(){
 if(!panel.open||closing)return;
 hidePanel();
 if(history.state?.detail){closing=true;history.back()}
}
window.addEventListener('popstate',e=>{closing=false;if(panel.open) hidePanel();else if(e.state?.detail) history.replaceState(null,'')});
panel.addEventListener('cancel',e=>{e.preventDefault();dismiss()});
panel.addEventListener('click',e=>{if(e.target===panel){const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dismiss()}});
$('#dismiss').onclick=dismiss;
switcher.onclick=()=>viewer.hidden?showOriginal():showGuide();
sheet.addEventListener('click',e=>{const key=e.target.closest('[data-select]')?.dataset.select;if(key){dismiss();selectProduct(key,true);$('#tab-'+key).focus({preventScroll:true})}});
$('#compare').onclick=e=>openPanel('comparison',e.currentTarget);
$$('.cta').forEach(btn=>btn.addEventListener('click',()=>openPanel('detail',btn)));
$('#questions').addEventListener('click',e=>{const btn=e.target.closest('.inline-detail');if(btn)openPanel('detail',btn)});
if('scrollRestoration' in history)history.scrollRestoration='manual';
selectProduct(location.hash==='#living'?'living':'special');
