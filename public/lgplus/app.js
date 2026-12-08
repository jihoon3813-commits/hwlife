'use strict';

const icons = {
  chat:'<path d="M20.5 11.5a8.4 8.4 0 0 1-8.7 8 10 10 0 0 1-3.1-.5l-4.6 1.5.9-4.4a7.5 7.5 0 0 1-1.6-4.6 8.5 8.5 0 0 1 8.6-8.1 8.3 8.3 0 0 1 8.5 8.1Z"/><path d="M8 11h.15m3.85 0h.15m3.85 0h.15" stroke-width="2.8"/>',
  grid:'<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
  flower:'<path d="M12 15.5c-4.2-3.4-4.3-8.2 0-12.5 4.4 4.1 4.4 9 0 12.5Z"/><path d="M12 17C5.6 17 3 13 3 8c4.1-.1 7.1 2.1 9 6.3C14 10 17 7.8 21 8c0 5.2-2.8 9-9 9Z"/><path d="M12 17.5V21m-5 0h10"/>',
  fridge:'<rect x="5.5" y="2.3" width="13" height="19" rx="2.2"/><path d="M6 11.4h12M8.4 5.8v2.8m0 5.6v3.1M8 21.5v.7m8-.7v.7"/>',
  card:'<rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M3 9h18M6 15h4m4 0h1"/>',
  refund:'<path d="M4 8a8.6 8.6 0 1 1-.4 7M3.4 3.9v4.6h4.7"/><path d="M9 9.3 10.3 15l1.7-4.7 1.8 4.7L15 9.3m-6.9 2.5h7.8"/>',
  heart:'<path d="M20.2 4.8c-2.4-2.2-5.7-1.3-8.2 1.7C9.7 3.5 6.2 2.6 3.8 4.8c-2.6 2.6-1.6 6.3.8 8.7l7.4 7 7.4-7c2.4-2.4 3.4-6.1.8-8.7Z"/>',
  clipboard:'<rect x="5" y="4.5" width="14" height="17" rx="2"/><rect x="9" y="2.3" width="6" height="4" rx="1" fill="currentColor"/><path d="M8.5 11h7m-7 4h5"/>',
  stethoscope:'<path d="M5 3v5a4.5 4.5 0 0 0 9 0V3m-9 0h2m7 0h-2m-2.5 10v3.2a4.3 4.3 0 0 0 8.6 0v-2.3"/><circle cx="18" cy="11" r="2.5"/>',
  menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',left:'<path d="m14.5 5-7 7 7 7"/>',right:'<path d="m9.5 5 7 7-7 7"/>',up:'<path d="m5 14.5 7-7 7 7"/>',down:'<path d="m5 9.5 7 7 7-7"/>',
  pause:'<path d="M8 4v16m8-16v16" stroke-width="3"/>',play:'<path d="m7 4 12 8-12 8Z" fill="currentColor" stroke="none"/>',close:'<path d="m5 5 14 14M19 5 5 19"/>',plus:'<path d="M12 4v16M4 12h16"/>',search:'<circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 4.8 4.8"/>',
  phone:'<path d="m5 3 3-.4 2.4 5.2-2.6 2.1a14.5 14.5 0 0 0 6.1 6.1l2.2-2.6 5.1 2.4-.3 2.8c-.5 3-3.4 3.5-6.7 2.1A25.4 25.4 0 0 1 3.3 9.5C1.8 6 2.2 3.6 5 3Z"/>'
};
const svg = name => '<svg class="ico" viewBox="0 0 24 24" focusable="false" aria-hidden="true">'+(icons[name] || '')+'</svg>';
document.querySelectorAll('[data-icon]').forEach(node => {node.innerHTML=svg(node.dataset.icon);});
const $ = (selector, parent=document) => parent.querySelector(selector);
const money = value => Number(value).toLocaleString('ko-KR')+'원';
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
function assetUrl(value) {
  if (!value) return '';
  try {
    const url=new URL(value,document.baseURI);
    return ['https:','http:'].includes(url.protocol)?url.href:'';
  } catch {return '';}
}
const menu=$('.mobile-menu'), toggle=$('.menu-toggle');
function closeMenu(){menu.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','메뉴 열기');toggle.innerHTML=svg('menu');}
toggle.addEventListener('click',()=>{if(!menu.hidden){closeMenu();return;} menu.hidden=false;toggle.setAttribute('aria-expanded','true');toggle.setAttribute('aria-label','메뉴 닫기');toggle.innerHTML=svg('close');});
menu.addEventListener('click',event=>{if(event.target.closest('a'))closeMenu();});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!menu.hidden){closeMenu();toggle.focus();}});
document.addEventListener('click',event=>{if(!menu.hidden&&!event.composedPath().includes($('.site-head')))closeMenu();});
document.querySelector('a[href="#card-info"]').addEventListener('click',()=>{$('#card-info').open=true;});
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
const hero=$('.hero'), slides=[...document.querySelectorAll('.slide')], backgrounds=[...document.querySelectorAll('.hero-bg')];
let slideIndex=0, playing=!motionPreference.matches, timer, visibleHero=true;
function setSlide(next){
  slideIndex=(next+slides.length)%slides.length;
  slides.forEach((item,i)=>{item.hidden=i!==slideIndex;item.classList.toggle('active',i===slideIndex);backgrounds[i].classList.toggle('active',i===slideIndex);});
  $('#slide-num').textContent=String(slideIndex+1).padStart(2,'0');
  $('.slide-meter i').style.width=((slideIndex+1)/slides.length*100)+'%';
}
function schedule(){
  clearTimeout(timer);
  if (playing&&visibleHero&&!document.hidden&&!document.body.classList.contains('dialog-open')) timer=setTimeout(()=>{setSlide(slideIndex+1);schedule();},7500);
}
function setPlayback(value){
  playing=value;$('#play').innerHTML=svg(value?'pause':'play');$('#play').setAttribute('aria-label',value?'배너 자동 재생 일시 정지':'배너 자동 재생');schedule();
}
function manualMove(offset){setPlayback(false);setSlide(slideIndex+offset);}
$('#prev').addEventListener('click',()=>manualMove(-1));$('#next').addEventListener('click',()=>manualMove(1));$('#play').addEventListener('click',()=>setPlayback(!playing));
$('.slides').addEventListener('focusin',()=>setPlayback(false));
let touchStart;hero.addEventListener('touchstart',e=>{touchStart=[e.changedTouches[0].clientX,e.changedTouches[0].clientY];},{passive:true});
hero.addEventListener('touchend',e=>{if(!touchStart)return;const dx=e.changedTouches[0].clientX-touchStart[0],dy=e.changedTouches[0].clientY-touchStart[1];if(Math.abs(dx)>60&&Math.abs(dx)>1.6*Math.abs(dy))manualMove(dx>0?-1:1);touchStart=null;},{passive:true});
new IntersectionObserver(entries=>{visibleHero=entries[0].isIntersecting;schedule();}).observe(hero);
motionPreference.addEventListener('change',e=>{if(e.matches)setPlayback(false);});document.addEventListener('visibilitychange',schedule);setPlayback(playing);
const navLinks=[...document.querySelectorAll('.desktop-nav a')];
const navSections=navLinks.map(link=>$(link.hash));
const navObserver=new IntersectionObserver(entries=>{for(const {target,isIntersecting} of entries){if(isIntersecting)navLinks.forEach(link=>link.classList.toggle('current',link.hash==='#'+target.id));}},{rootMargin:'-10% 0px -62%'});
navSections.forEach(section=>navObserver.observe(section));

const modal=$('#product-modal'), consult=$('#consult-modal');
let activeTrigger=null;
function showDialog(dialog){
  closeMenu();document.body.classList.add('dialog-open');schedule();dialog.showModal();
  $('.modal-scroll',dialog)?.scrollTo(0,0);
}
function closeDialog(dialog){dialog.close();}
document.querySelectorAll('dialog').forEach(dialog=>{
  dialog.querySelector('[data-close]').addEventListener('click',()=>closeDialog(dialog));
  dialog.addEventListener('click',e=>{if(e.target!==dialog)return;const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeDialog(dialog);});
  dialog.addEventListener('close',()=>{if(!document.querySelector('dialog[open]')){document.body.classList.remove('dialog-open');schedule();if(activeTrigger?.isConnected)activeTrigger.focus({preventScroll:true});}});
});
function openConsult(trigger,text=''){
  const prior=document.querySelector('dialog[open]');
  if(!prior)activeTrigger=trigger;
  if(prior)prior.close();
  if(window.parent&&window.parent!==window){
    window.parent.postMessage({type:'LGPLUS_OPEN_CONSULT',interest:text||''},'*');
    return;
  }
  const box=$('#interest');box.replaceChildren();
  if(text){
    box.innerHTML='<div class="interest-wrap"><small>상담할 제품</small><p>'+esc(text)+'</p><button type="button">제품 정보 복사</button><span class="copy-message" role="status"></span></div>';
    $('button',box).addEventListener('click',async()=>{
      const status=$('.copy-message',box);
      try{await navigator.clipboard.writeText(text);status.textContent='복사했습니다. 상담 신청서나 채팅창에 붙여넣으세요.';}catch{const selection=window.getSelection(),range=document.createRange();range.selectNodeContents($('p',box));selection.removeAllRanges();selection.addRange(range);status.textContent='제품 정보를 선택했습니다. 복사해 상담사에게 전달하세요.';}
    });
  }
  showDialog(consult);
}
document.querySelectorAll('[data-consult]').forEach(btn=>btn.addEventListener('click',()=>openConsult(btn)));

const normal=value=>String(value||'').toLowerCase().replace(/\s+/g,'');
const catalogs={};
const lgGroups={'세탁·건조':['워시타워','세탁기','워시콤보','의류건조기'],'냉장고':['냉장고','김치냉장고'],'TV':['올레드 / QNED TV','스탠바이미'],'주방가전':['정수기','식기세척기','전기레인지','광파오븐']};
function lowestOption(product){return (product.options||[]).reduce((best,o)=>!best||o.discount<best.discount?o:best,null);}
function describeOption(option){return [option.term+'개월',...new Set([option.type,option.cycle].filter(text=>text&&text!=='-'))].join(' · ');}
const safeSource=src=>esc(assetUrl(src));
function imagePlaceholder(image){let fallback=document.createElement('span');fallback.className='photo-unavailable';fallback.textContent='제품 사진 준비 중';image.replaceWith(fallback);}
function bindImage(image,fallback){image.addEventListener('error',()=>{if(fallback&&image.src!==assetUrl(fallback))image.src=assetUrl(fallback);else imagePlaceholder(image);},{once:true});}
const pkgMeta={
  1:{label:'1구좌 (싱글)',badge:'1구좌(싱글) 전용',full:'1구좌 패키지 (싱글)',monthly:29900,rental:26910,dues:2990,total:5980000},
  2:{label:'2구좌 (더블·인기)',badge:'2구좌(더블) 전용',full:'2구좌 패키지 (더블)',monthly:59800,rental:53820,dues:5980,total:11960000},
  3:{label:'3구좌 (트리플)',badge:'3구좌(트리플) 전용',full:'3구좌 패키지 (트리플)',monthly:89700,rental:80730,dues:8970,total:17940000},
  4:{label:'4구좌 (쿼드)',badge:'4구좌(쿼드) 전용',full:'4구좌 패키지 (쿼드)',monthly:119600,rental:107640,dues:11960,total:23920000}
};
function cardHtml(p,type){
  if(type==='package'){
    const meta=pkgMeta[p.accounts]||pkgMeta[1];
    return '<button type="button" class="pkg-card" data-id="'+esc(p.id)+'" aria-label="'+esc(p.name+' '+p.model+' 상세 보기')+'">'+
      '<div class="pkg-card-img"><span class="pkg-cat-badge">'+esc(p.category)+'</span><span class="pkg-acc-badge">'+esc(meta.badge)+'</span><img loading="lazy" decoding="async" src="'+safeSource(p.image)+'" alt=""></div>'+
      '<div class="pkg-card-body"><span class="pkg-brand-model">'+esc(p.brand)+' '+esc(p.model)+'</span><h3>'+esc(p.name)+'</h3>'+
      '<div class="pkg-card-price"><div class="pkg-price-top"><span>월 납입금</span><strong>월 '+money(p.monthly)+' <small>(60회)</small></strong></div>'+
      '<div class="pkg-price-split"><div><small>가전 렌탈료</small><b>'+money(p.rental)+'</b></div><div><small>상조 부금</small><b>'+money(p.dues)+'</b></div></div></div></div></button>';
  }
  const low=lowestOption(p);
  const price=low?'월 <b>'+money(low.discount)+'</b>부터':'요금 상담';
  return '<button type="button" class="catalog-card" data-id="'+esc(p.id)+'" aria-label="'+esc(p.name+' '+p.model+' 상세 보기')+'"><span class="product-art"><img loading="lazy" decoding="async" src="'+safeSource(p.image)+'" alt=""><span class="product-tag">구독 10% 할인</span><span class="product-member-badge">효원회원 전용</span><span class="plus-dot">'+svg('plus')+'</span></span><span class="product-meta">'+esc(p.brand)+' · '+esc(p.category)+'</span><h3>'+esc(p.name)+'</h3><span class="model-no">'+esc(p.model)+'</span><span class="card-price">'+price+'</span></button>';
}
async function mountPackageCatalog(){
  const node=$('#package-catalog');
  node.innerHTML='<p class="result-info" role="status">가전 목록을 불러오는 중입니다.</p>';
  let list;
  try{const response=await fetch('catalog/package.json');if(!response.ok)throw new Error('catalog');list=await response.json();}
  catch{node.innerHTML='<div class="empty-results"><p>가전 목록을 불러오지 못했습니다.</p><button>다시 불러오기</button></div>';$('button',node).onclick=mountPackageCatalog;return;}
  catalogs.package=list;prepareBundle();
  const idx=new Map(list.map(p=>[p.id,p]));
  const searchTerms=new Map(list.map(p=>[p.id,normal([p.name,p.brand,p.model,p.category].join(' '))]));
  const counts={1:0,2:0,3:0,4:0};list.forEach(p=>{if(counts[p.accounts]!==undefined)counts[p.accounts]++;});
  let selectedAccount=2, selectedCat='전체', visible=8, filtered=[];
  node.innerHTML='<div class="pkg-selector-box">'+
    '<div class="pkg-selector-head"><div><small>SELECT YOUR PACKAGE</small><h3>원하시는 구좌 패키지를 선택하세요</h3></div>'+
    '<button type="button" class="pkg-all-btn" aria-pressed="false">전체 구좌 한번에 보기 ('+list.length+')</button></div>'+
    '<div class="pkg-tabs" role="group" aria-label="구좌 패키지 선택">'+
    [1,2,3,4].map(acc=>{const m=pkgMeta[acc];return '<button type="button" class="pkg-tab" data-acc="'+acc+'" aria-pressed="'+(acc===selectedAccount)+'">'+
      '<span class="pkg-tab-selected">선택됨</span>'+
      '<div class="pkg-tab-top"><span>'+esc(m.label)+'</span><span class="pkg-tab-count">'+counts[acc]+'종</span></div>'+
      '<div class="pkg-tab-price">월 '+money(m.monthly)+'</div>'+
      '<div class="pkg-tab-foot"><span>가전소유+상조부금 60회 포함</span><span>60회 납입</span></div></button>';}).join('')+
    '</div>'+
    '<div class="pkg-detail-bar"><div class="pkg-detail-info"></div><a href="#rental-diff" class="pkg-cond-btn">구좌별 납입 조건 더보기 ↓</a></div>'+
  '</div>'+
  '<div class="pkg-filter-bar"><div class="pkg-cats" role="group" aria-label="카테고리 필터"></div>'+
  '<label class="search-wrap pkg-search">'+svg('search')+'<input type="search" aria-label="결합 모델명 또는 제품명 검색" placeholder="제품명·모델명·브랜드 검색"></label></div>'+
  '<div class="pkg-result-bar"><div class="pkg-result-count"></div><span class="pkg-result-hint">제품 선택 시 실시간 세부 스펙과 구좌별 납입 조건을 확인하실 수 있습니다.</span></div>'+
  '<div class="pkg-grid"></div><div class="more-wrap"><button type="button" class="more-btn"></button></div>';

  const allBtn=$('.pkg-all-btn',node), tabs=[...node.querySelectorAll('.pkg-tab')], detailInfo=$('.pkg-detail-info',node);
  const catsWrap=$('.pkg-cats',node), search=$('input',node), countEl=$('.pkg-result-count',node), grid=$('.pkg-grid',node), more=$('.more-btn',node);

  function renderDetailBar(){
    if(selectedAccount==='all'){
      detailInfo.innerHTML='<div class="pkg-detail-top"><span class="pkg-detail-pill">전체 구좌 패키지 보기</span><strong>1구좌~4구좌 총 '+list.length+'종</strong></div><p>각 제품 카드에서 해당 구좌의 월 납입금(가전 렌탈료 + 상조 부금)을 바로 확인하실 수 있습니다.</p>';
    }else{
      const m=pkgMeta[selectedAccount];
      detailInfo.innerHTML='<div class="pkg-detail-top"><span class="pkg-detail-pill">'+esc(m.full)+' 가격 상세 구성</span><strong>월 '+money(m.monthly)+' × 60회</strong></div><p>가전렌탈료 <b>'+money(m.rental)+'</b> + 상조부금 <b>'+money(m.dues)+'</b> (1~60회) | 상조 61~200회차 유지 시 월 '+money(m.monthly)+' (총 200회 만기 시 100% 환급)</p>';
    }
  }
  function renderCats(){
    const base=selectedAccount==='all'?list:list.filter(p=>p.accounts===selectedAccount);
    const cats=['전체',...new Set(base.map(p=>p.category))];
    if(!cats.includes(selectedCat))selectedCat='전체';
    catsWrap.innerHTML=cats.map(c=>'<button type="button" data-cat="'+esc(c)+'" aria-pressed="'+(c===selectedCat)+'">'+esc(c)+'</button>').join('');
  }
  function filterList(){
    const query=normal(search.value);
    filtered=list.filter(p=>{
      const accMatch=selectedAccount==='all'||p.accounts===selectedAccount;
      const catMatch=selectedCat==='전체'||p.category===selectedCat;
      return accMatch&&catMatch&&(!query||searchTerms.get(p.id).includes(query));
    });
    draw();
  }
  function draw(){
    const prefix=selectedAccount==='all'?'전체 구좌 가전':pkgMeta[selectedAccount].label+' 가전';
    countEl.innerHTML=esc(prefix)+' <strong>'+filtered.length+'가지</strong>';
    grid.innerHTML=filtered.slice(0,visible).map(p=>cardHtml(p,'package')).join('');
    grid.querySelectorAll('.pkg-card').forEach(button=>{const p=idx.get(button.dataset.id);bindImage($('img',button),p.remoteImage);});
    if(!filtered.length){grid.innerHTML='<div class="empty-results"><p>조건에 맞는 제품이 없습니다.</p><button type="button" data-reset>검색 조건 초기화</button></div>';}
    more.parentElement.hidden=visible>=filtered.length;
    more.innerHTML=svg('plus')+'제품 더 보기 <span>('+Math.min(visible,filtered.length)+'/'+filtered.length+')</span>';
  }
  function setAccount(acc){
    selectedAccount=acc;
    selectedCat='전체';
    visible=8;
    allBtn.setAttribute('aria-pressed',String(acc==='all'));
    allBtn.textContent=acc==='all'?'2구좌 패키지로 보기':'전체 구좌 한번에 보기 ('+list.length+')';
    tabs.forEach(t=>t.setAttribute('aria-pressed',String(Number(t.dataset.acc)===acc)));
    renderDetailBar();renderCats();filterList();
  }
  allBtn.onclick=()=>setAccount(selectedAccount==='all'?2:'all');
  tabs.forEach(t=>t.onclick=()=>setAccount(Number(t.dataset.acc)));
  const condBtn=$('.pkg-cond-btn',node);
  if(condBtn)condBtn.onclick=e=>{
    const diff=$('#rental-diff');if(!diff)return;
    e.preventDefault();
    diff.open=true;
    if(selectedAccount!=='all'){const accTab=diff.querySelector('[data-diff-acc="'+selectedAccount+'"]');if(accTab)accTab.click();}
    diff.scrollIntoView({behavior:'smooth',block:'start'});
  };
  catsWrap.addEventListener('click',e=>{const b=e.target.closest('[data-cat]');if(!b)return;selectedCat=b.dataset.cat;visible=8;renderCats();filterList();});
  search.oninput=()=>{visible=8;filterList();};
  more.onclick=()=>{const prior=visible;visible+=12;draw();const firstNew=grid.children[prior];firstNew?.focus({preventScroll:true});firstNew?.scrollIntoView({block:'nearest'});};
  grid.addEventListener('click',e=>{
    if(e.target.closest('[data-reset]')){search.value='';selectedCat='전체';visible=8;renderCats();filterList();search.focus();return;}
    const button=e.target.closest('.pkg-card');if(button){activeTrigger=button;openProduct(idx.get(button.dataset.id),'package');}
  });
  setAccount(2);
}
async function mountCatalog(type){
  if(type==='package')return mountPackageCatalog();
  const node=$('#'+type+'-catalog');
  node.innerHTML='<p class="result-info" role="status">가전 목록을 불러오는 중입니다.</p>';
  let list;
  try{const response=await fetch('catalog/'+type+'.json');if(!response.ok)throw new Error('catalog');list=await response.json();}
  catch{node.innerHTML='<div class="empty-results"><p>가전 목록을 불러오지 못했습니다.</p><button>다시 불러오기</button></div>';$('button',node).onclick=()=>mountCatalog(type);return;}
  catalogs[type]=list;prepareBundle();

  const lgFinderCats=[
    {key:'냉장고',cats:['냉장고','김치냉장고'],svg:'<rect x="38" y="10" width="64" height="110" rx="5" fill="#d9d6cb"/><path d="M70 10V120M38 72H102" stroke="#8e9588"/><path d="M65 31V52M75 31V52" stroke="#899080" stroke-width="2"/>'},
    {key:'세탁·건조기',cats:['워시타워','세탁기','워시콤보','의류건조기'],svg:'<rect x="43" y="6" width="54" height="117" rx="5" fill="#839482"/><circle cx="70" cy="38" r="20" fill="#263c34"/><circle cx="70" cy="92" r="20" fill="#263c34"/><path d="M43 63H97" stroke="#b6c1ad" stroke-width="5"/>'},
    {key:'정수기',cats:['정수기'],svg:'<rect x="42" y="30" width="56" height="83" rx="7" fill="#d3d7ca"/><rect x="49" y="58" width="43" height="44" rx="5" fill="#657666"/><path d="M65 56H79V66" fill="none" stroke="#243c32" stroke-width="5"/><rect x="63" y="82" width="18" height="20" rx="3" fill="#f3f3ea"/>'},
    {key:'주방가전',cats:['식기세척기','전기레인지','광파오븐'],svg:'<rect x="28" y="37" width="84" height="76" rx="4" fill="#d5d8cb"/><rect x="28" y="37" width="84" height="13" fill="#66735d"/><path d="M40 57H100" stroke="#77846a" stroke-width="3"/><circle cx="101" cy="43" r="2" fill="#e9edde"/>'},
    {key:'스타일러',cats:['스타일러','슈케어'],svg:'<rect x="44" y="9" width="53" height="113" rx="3" fill="#b4bba9"/><rect x="48" y="13" width="45" height="105" fill="#cdd4c5"/><path d="M83 51V75" stroke="#79886e" stroke-width="3"/>'},
    {key:'공기·냉방가전',cats:['에어컨','공기청정기','정수가습기','제습기','바스에어시스템'],svg:'<rect x="45" y="36" width="51" height="77" rx="21" fill="#e2e3d6"/><ellipse cx="70" cy="40" rx="25" ry="8" fill="#92a180"/><ellipse cx="70" cy="40" rx="18" ry="4" fill="#4c6247"/><path d="M56 62V99M63 62V104M70 62V105M77 62V104M84 62V99" stroke="#b5c0a7"/>'}
  ];

  const categories=[...new Set(list.map(p=>p.category))].sort((a,b)=>a.localeCompare(b,'ko'));
  const idx=new Map(list.map(p=>[p.id,p]));
  const byModel=new Map();
  list.forEach(p=>{if(p.model)byModel.set(String(p.model).trim().toUpperCase(),p);});
  const searchTerms=new Map(list.map(p=>[p.id,normal([p.name,p.brand,p.model,p.category].join(' '))]));

  let mode='rec'; // 'rec' | 'all'
  let activeCatKey='냉장고';
  let fullCat='전체', visible=8, filtered=[];
  let adminRecs={};

  node.innerHTML=
    '<div class="lg-finder-grid" role="tablist" aria-label="LG 가전 추천 카테고리">'+
      lgFinderCats.map(c=>'<button type="button" class="lg-finder-card" role="tab" data-fcat="'+esc(c.key)+'" aria-selected="'+(c.key===activeCatKey)+'">'+
        '<svg viewBox="0 0 140 130" aria-hidden="true"><ellipse cx="70" cy="122" rx="43" ry="5" fill="#e6e9df"/>'+c.svg+'</svg>'+
        '<div><strong>'+esc(c.key)+'</strong><span>인기 모델 보기 ↗</span></div></button>').join('')+
    '</div>'+
    '<div class="lg-finder-all-wrap"><button type="button" class="lg-finder-all-btn">전체 카테고리 인기 가전 구독 모델 한번에 보기 <span>›</span></button></div>'+
    '<p class="lg-finder-note">※ 가전 아이콘을 누르면 LG 공식 가전구독 라인업과 10% 할인가, 세부 스펙을 상세하게 확인하실 수 있습니다.</p>'+
    '<div class="lg-all-tools" hidden><div class="catalog-tools"><div class="tab-list" role="group" aria-label="대표 구독 품목">'+
      ['전체',...lgFinderCats.map(c=>c.key)].map((t,i)=>'<button type="button" data-tab="'+esc(t)+'" aria-pressed="'+(i===0)+'">'+esc(t)+'</button>').join('')+
    '</div><div class="filter"><select aria-label="모든 품목"><option value="">모든 품목</option>'+categories.map(c=>'<option value="'+esc(c)+'">'+esc(c)+'</option>').join('')+'</select><label class="search-wrap">'+svg('search')+'<input type="search" aria-label="LG 구독 모델명 또는 제품명 검색" placeholder="제품명·모델명 검색"></label></div></div></div>'+
    '<div class="lg-rec-head"><p class="result-info" role="status"></p><div class="lg-rec-actions"><button type="button" class="card-guide-pill" data-open-lg-card>제휴카드 안내 · 신청</button><span class="lg-rec-badge">추천 8선 · 월 구독료 10% 할인</span></div></div>'+
    '<div class="product-grid"></div>'+
    '<div class="more-wrap"><button type="button" class="more-btn"></button></div>';

  const finderCards=[...node.querySelectorAll('.lg-finder-card')];
  const allToggleBtn=$('.lg-finder-all-btn',node);
  const allTools=$('.lg-all-tools',node);
  const recBadge=$('.lg-rec-badge',node);
  const grid=$('.product-grid',node), search=$('input',node), select=$('select',node), more=$('.more-btn',node), chips=[...node.querySelectorAll('[data-tab]')];

  function getRecommendedFor(key){
    const conf=lgFinderCats.find(c=>c.key===key)||lgFinderCats[0];
    const configured=(Array.isArray(adminRecs[key])?adminRecs[key]:[])
      .map(m=>byModel.get(String(m||'').trim().toUpperCase())||idx.get(m))
      .filter(Boolean)
      .slice(0,8);
    const used=new Set(configured.map(p=>p.id));
    const fallback=list.filter(p=>conf.cats.includes(p.category)&&!used.has(p.id));
    return [...configured,...fallback];
  }

  function renderView(){
    finderCards.forEach(b=>b.setAttribute('aria-selected',String(mode==='rec'&&b.dataset.fcat===activeCatKey)));
    allTools.hidden=mode!=='all';
    allToggleBtn.classList.toggle('active',mode==='all');
    allToggleBtn.innerHTML=mode==='all'
      ?'추천 카테고리별 8선 보기 <span>‹</span>'
      :'전체 카테고리 인기 가전 구독 모델 한번에 보기 ('+list.length.toLocaleString('ko-KR')+'개) <span>›</span>';

    if(mode==='rec'){
      const recList=getRecommendedFor(activeCatKey);
      recBadge.hidden=false;
      $('.result-info',node).innerHTML='<strong>'+esc(activeCatKey)+'</strong> 구독 모델 총 <strong>'+recList.length.toLocaleString('ko-KR')+'</strong>개';
      grid.innerHTML=recList.slice(0,visible).map(p=>cardHtml(p,type)).join('');
      grid.querySelectorAll('.catalog-card').forEach(button=>{const p=idx.get(button.dataset.id);bindImage($('img',button),p.remoteImage);});
      more.parentElement.hidden=visible>=recList.length;
      more.innerHTML=svg('plus')+esc(activeCatKey)+' 더 보기 <span>('+Math.min(visible,recList.length)+'/'+recList.length+')</span>';
    }else{
      recBadge.hidden=true;
      const query=normal(search.value);
      const groupObj=lgFinderCats.find(c=>c.key===fullCat);
      filtered=list.filter(p=>{
        const chipMatch=fullCat==='전체'||(groupObj&&groupObj.cats.includes(p.category));
        return chipMatch&&(!select.value||p.category===select.value)&&(!query||searchTerms.get(p.id).includes(query));
      });
      $('.result-info',node).innerHTML='전체 모델 총 <strong>'+filtered.length.toLocaleString('ko-KR')+'</strong>개';
      grid.innerHTML=filtered.slice(0,visible).map(p=>cardHtml(p,type)).join('');
      grid.querySelectorAll('.catalog-card').forEach(button=>{const p=idx.get(button.dataset.id);bindImage($('img',button),p.remoteImage);});
      if(!filtered.length){grid.innerHTML='<div class="empty-results"><p>조건에 맞는 제품이 없습니다.</p><button type="button" data-reset>검색 조건 초기화</button></div>';}
      more.parentElement.hidden=visible>=filtered.length;
      more.innerHTML=svg('plus')+'제품 더 보기 <span>('+Math.min(visible,filtered.length)+'/'+filtered.length+')</span>';
    }
  }

  finderCards.forEach(btn=>btn.onclick=()=>{
    mode='rec';
    activeCatKey=btn.dataset.fcat;
    visible=8;
    renderView();
  });
  allToggleBtn.onclick=()=>{
    mode=mode==='all'?'rec':'all';
    visible=8;
    renderView();
  };
  chips.forEach(btn=>btn.onclick=()=>{
    fullCat=btn.dataset.tab;
    chips.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===fullCat)));
    select.value='';visible=8;renderView();
  });
  select.onchange=()=>{fullCat='전체';chips.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab==='전체')));visible=8;renderView();};
  search.oninput=()=>{visible=8;renderView();};
  more.onclick=()=>{const prior=visible;visible+=12;renderView();const firstNew=grid.children[prior];firstNew?.focus({preventScroll:true});firstNew?.scrollIntoView({block:'nearest'});};
  grid.addEventListener('click',e=>{
    if(e.target.closest('[data-reset]')){search.value='';select.value='';fullCat='전체';chips.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab==='전체')));visible=8;renderView();search.focus();return;}
    const button=e.target.closest('.catalog-card');if(button){activeTrigger=button;openProduct(idx.get(button.dataset.id),type);}
  });

  const recCardBtn=$('[data-open-lg-card]',node);
  if(recCardBtn)recCardBtn.onclick=()=>openLgCardGuide(null,null);
  window.addEventListener('message',e=>{
    if(e.data&&e.data.type==='LGPLUS_RECOMMENDATIONS'&&e.data.recommendations&&typeof e.data.recommendations==='object'){
      adminRecs=e.data.recommendations;
      renderView();
    }
  });
  if(window.parent&&window.parent!==window){
    window.parent.postMessage({type:'LGPLUS_REQUEST_RECOMMENDATIONS'},'*');
  }
  renderView();
}
function openProduct(p,type){
  const content=$('#product-content'),isPackage=type==='package';
  const images=[...new Set([p.image,...(p.images||[])].filter(Boolean))];
  if(isPackage){
    modal.classList.add('drawer-modal');
    const m=pkgMeta[p.accounts]||pkgMeta[1];
    const baseRows=[{name:'제품명',value:p.name},{name:'모델명',value:p.model},{name:'제조사/브랜드',value:p.brand},{name:'카테고리',value:p.category}];
    const specRows=[...baseRows,...(p.specs||[])];
    content.innerHTML='<div class="drawer-top-bar"><span>SPECIAL 299 COLLECTION · 60패키지</span><button type="button" class="icon-button" data-drawer-close aria-label="제품 상세 닫기">'+svg('close')+'</button></div>'+
      '<div class="drawer-badges"><span class="drawer-acc-badge">'+esc(m.full)+'</span><span class="drawer-cat-badge">'+esc(p.category)+'</span></div>'+
      '<h2 id="product-title" class="drawer-title">'+esc(p.name)+'</h2>'+
      '<div class="drawer-sub">'+esc(p.brand)+' · 모델명: '+esc(p.model)+'</div>'+
      '<div class="drawer-gallery"><div class="drawer-main-img"></div>'+
      '<div class="drawer-thumbs-wrap"'+(images.length<2?' hidden':'')+'><button type="button" class="thumb-nav" data-prev aria-label="이전 사진">'+svg('left')+'</button><div class="drawer-thumbs">'+images.map((src,i)=>'<button type="button" class="drawer-thumb" data-idx="'+i+'" aria-pressed="'+(i===0)+'"><img loading="lazy" src="'+safeSource(src)+'" alt=""></button>').join('')+'</div><button type="button" class="thumb-nav" data-next aria-label="다음 사진">'+svg('right')+'</button></div></div>'+
      '<div class="drawer-price-card"><div class="drawer-price-head"><span>'+esc(m.full)+' 월 납입금</span><strong>월 '+money(p.monthly)+' <small>(1~60회)</small></strong></div>'+
      '<div class="drawer-price-grid">'+
      '<div><small>1~60회 가전 렌탈료</small><b>월 '+money(p.rental)+'</b></div>'+
      '<div><small>1~60회 상조 부금</small><b>월 '+money(p.dues)+'</b></div>'+
      '<div><small>61~200회 상조 부금</small><b>월 '+money(p.monthly)+'</b></div>'+
      '<div><small>200회 총 납입금 (만기 100% 환급)</small><b>'+money(p.total)+'</b></div>'+
      '</div><ul class="drawer-price-notes"><li>60회 납입 완료 시 가전제품 완전 소유권 이전</li><li>200회 만기 완납 및 상조 미사용 시 가전 렌탈료 포함 납입금 100% 환급</li></ul></div>'+
      '<div class="drawer-specs"><div class="drawer-specs-head"><h3>'+svg('clipboard')+'세부 스펙 정보</h3><span class="spec-count-pill">총 '+specRows.length+'개 항목</span></div>'+
      '<table class="spec-table"><tbody>'+specRows.map(s=>'<tr><th>'+esc(s.name)+'</th><td>'+esc(s.value)+'</td></tr>').join('')+'</tbody></table></div>'+
      '<div class="drawer-cta"><button type="button" class="primary-btn">이 제품으로 상담하기</button></div>';

    $('[data-drawer-close]',content).onclick=()=>closeDialog(modal);
    const mainBox=$('.drawer-main-img',content), thumbBtns=[...content.querySelectorAll('.drawer-thumb')], thumbsEl=$('.drawer-thumbs',content);
    let picture=0;
    function showDrawerImg(n){
      picture=images.length?(n+images.length)%images.length:0;
      mainBox.replaceChildren();
      const im=new Image();im.alt=p.name+' 제품 사진 '+(picture+1);im.referrerPolicy='no-referrer';mainBox.append(im);
      im.onerror=()=>{im.onerror=null;if(picture===0&&p.remoteImage&&im.src!==assetUrl(p.remoteImage)){im.onerror=()=>imagePlaceholder(im);im.src=assetUrl(p.remoteImage);}else imagePlaceholder(im);};
      if(images[picture])im.src=assetUrl(images[picture]);else imagePlaceholder(im);
      thumbBtns.forEach((b,i)=>{b.setAttribute('aria-pressed',String(i===picture));if(i===picture)b.scrollIntoView({block:'nearest',inline:'nearest',behavior:'smooth'});});
    }
    thumbBtns.forEach(b=>b.onclick=()=>showDrawerImg(Number(b.dataset.idx)));
    const prevBtn=$('[data-prev]',content), nextBtn=$('[data-next]',content);
    if(prevBtn)prevBtn.onclick=()=>showDrawerImg(picture-1);
    if(nextBtn)nextBtn.onclick=()=>showDrawerImg(picture+1);
    showDrawerImg(0);
    $('.primary-btn',content).onclick=()=>openConsult(null,'효원 결합 가전 · '+p.name+' ('+p.model+') · '+p.accounts+'구좌 · 월 '+money(p.monthly));
    showDialog(modal);
    return;
  }

  modal.classList.add('drawer-modal');
  const options=p.options||[];let currentOption=lowestOption(p);
  const baseRows=[{name:'제조사',value:p.brand},{name:'제품 분류',value:p.category},{name:'모델명',value:p.model}];
  const specs=p.specs?.length?[...baseRows,...p.specs]:baseRows;
  content.innerHTML='<div class="drawer-top-bar"><span>LG전자 추가 구독 · 효원회원 10% 할인</span><button type="button" class="icon-button" data-drawer-close aria-label="제품 상세 닫기">'+svg('close')+'</button></div>'+
    '<div class="drawer-badges"><span class="drawer-acc-badge">효원회원 전용</span><span class="drawer-cat-badge">'+esc(p.category)+'</span></div>'+
    '<h2 id="product-title" class="drawer-title">'+esc(p.name)+'</h2>'+
    '<div class="drawer-sub">'+esc(p.brand)+' · 모델명: '+esc(p.model)+'</div>'+
    '<div class="drawer-gallery"><div class="drawer-main-img"></div>'+
    '<div class="drawer-thumbs-wrap"'+(images.length<2?' hidden':'')+'><button type="button" class="thumb-nav" data-prev aria-label="이전 사진">'+svg('left')+'</button><div class="drawer-thumbs">'+images.map((src,i)=>'<button type="button" class="drawer-thumb" data-idx="'+i+'" aria-pressed="'+(i===0)+'"><img loading="lazy" src="'+safeSource(src)+'" alt=""></button>').join('')+'</div><button type="button" class="thumb-nav" data-next aria-label="다음 사진">'+svg('right')+'</button></div></div>'+
    '<div class="product-options"></div><div class="price-box"></div><div class="sub-note"></div>'+
    '<div class="drawer-specs" style="margin-top:22px"><div class="drawer-specs-head"><h3>'+svg('clipboard')+'제품 사양</h3><span class="spec-count-pill">총 '+specs.length+'개 항목</span></div>'+
    '<table class="spec-table"><tbody>'+specs.map(s=>'<tr><th>'+esc(s.name)+'</th><td>'+esc(s.value)+'</td></tr>').join('')+'</tbody></table></div>'+
    '<div class="drawer-cta drawer-cta-stack"><button type="button" class="primary-btn">이 제품으로 상담하기</button><button type="button" class="secondary-btn card-open-btn">제휴카드 안내 · 신청하기</button></div>';
  if(assetUrl(p.url)){const source=document.createElement('a');source.className='source-link';source.target='_blank';source.rel='noopener';source.href=assetUrl(p.url);source.textContent='LG전자 제품 정보 보기';$('.drawer-specs',content).append(source);}

  $('[data-drawer-close]',content).onclick=()=>closeDialog(modal);
  const mainBox=$('.drawer-main-img',content), thumbBtns=[...content.querySelectorAll('.drawer-thumb')];
  let picture=0;
  function showDrawerImg(n){
    picture=images.length?(n+images.length)%images.length:0;
    mainBox.replaceChildren();
    const im=new Image();im.alt=p.name+' 제품 사진 '+(picture+1);im.referrerPolicy='no-referrer';mainBox.append(im);
    im.onerror=()=>{im.onerror=null;if(picture===0&&p.remoteImage&&im.src!==assetUrl(p.remoteImage)){im.onerror=()=>imagePlaceholder(im);im.src=assetUrl(p.remoteImage);}else imagePlaceholder(im);};
    if(images[picture])im.src=assetUrl(images[picture]);else imagePlaceholder(im);
    thumbBtns.forEach((b,i)=>{b.setAttribute('aria-pressed',String(i===picture));if(i===picture)b.scrollIntoView({block:'nearest',inline:'nearest',behavior:'smooth'});});
  }
  thumbBtns.forEach(b=>b.onclick=()=>showDrawerImg(Number(b.dataset.idx)));
  const prevBtn=$('[data-prev]',content), nextBtn=$('[data-next]',content);
  if(prevBtn)prevBtn.onclick=()=>showDrawerImg(picture-1);
  if(nextBtn)nextBtn.onclick=()=>showDrawerImg(picture+1);
  showDrawerImg(0);

  const priceBox=$('.price-box',content),note=$('.sub-note',content);
  const priceLine=(a,b)=>'<div class="price-line"><span>'+a+'</span><span>'+b+'</span></div>';
  const selector=$('.product-options',content);
  selector.innerHTML='<label class="option-label">약정 기간 · 관리 옵션<select class="option-select">'+options.map((o,i)=>'<option value="'+i+'" '+(o===currentOption?'selected':'')+'>'+esc(describeOption(o))+'</option>').join('')+'</select></label>';
  const update=()=>{
    if(!currentOption){priceBox.textContent='구독료 상담';return;}
    const cardBasic=Math.max(0,currentOption.discount-20000);
    const cardMax=Math.max(0,currentOption.discount-42000);
    priceBox.innerHTML=
      priceLine('일반 월 구독료','<del>'+money(currentOption.base)+'</del>')+
      priceLine('효원회원 월 구독료','<b>'+money(currentOption.discount)+'</b>')+
      priceLine('한 달 절약 금액',money(currentOption.base-currentOption.discount))+
      '<div class="price-card-sep"></div>'+
      priceLine('제휴카드 할인 <button type="button" class="card-inline-btn">카드 안내</button>','<span class="card-disc-amt">월 -20,000원 ~ -42,000원</span>')+
      '<div class="price-line price-card-final"><span>제휴카드 적용 시 <small>(40만원 실적 기준)</small></span><b>월 '+money(cardBasic)+'</b></div>'+
      '<div class="price-card-sub">※ 최대 42,000원 할인 카드 적용 시 <strong>월 '+money(cardMax)+'</strong></div>';
    const inlineBtn=$('.card-inline-btn',priceBox);
    if(inlineBtn)inlineBtn.onclick=()=>openLgCardGuide(p,currentOption);
  };
  $('select',selector).onchange=e=>{currentOption=options[Number(e.target.value)];update();};update();
  note.textContent='선택한 약정·관리 옵션 기준입니다. 추가 구독료는 효원 납입금과 별도이며 대상 제품 최대 2대까지 할인을 적용합니다.';
  $('.primary-btn',content).onclick=()=>{
    const info='LG 추가 구독 · '+p.name+' ('+p.model+') · '+(currentOption?describeOption(currentOption)+' · 할인 월 '+money(currentOption.discount):'요금 상담');
    openConsult(null,info);
  };
  $('.card-open-btn',content).onclick=()=>openLgCardGuide(p,currentOption);
  showDialog(modal);
}
function openLgCardGuide(product,option){
  const cardModal=$('#lg-card-modal'), body=$('#lg-card-content');
  if(!cardModal||!body)return;
  const cardData={
    7:[
      {company:'롯데',name:'LG구독엔로카',applyType:'간편신청',url:'https://www.lge.co.kr/care-solutions/rentalService-benefits?rental-scrvice=lottecard',features:['아파트 관리비 실적 인정','LG 구독료 실적 인정'],tiers:[['40만원 이상','월 20,000원 할인'],['80만원 이상','월 23,000원 할인'],['160만원 이상','월 26,000원 할인']],period:'72개월',fee:'20,000원',feeNote:'아멕스로 발급 필수',ars:'구독 계약 시 발급 가능',tel:''},
      {company:'우리',name:'LG전자 우리카드',applyType:'개별신청',url:'https://www.lge.co.kr/care-solutions/rentalService-benefits?rental-scrvice=wooricard',features:['아파트 관리비 실적 인정','LG 구독료 실적 인정'],tiers:[['30만원 이상','월 16,000원 할인'],['70만원 이상','월 21,000원 할인'],['120만원 이상','월 22,000원 할인']],period:'72개월',fee:'15,000원',feeNote:'',ars:'1800-4137',tel:'18004137'},
      {company:'신한',name:'LG전자 더구독케어',applyType:'간편신청',url:'https://www.lge.co.kr/care-solutions/rentalService-benefits?rental-scrvice=shinhancard',features:['아파트 관리비 실적 인정','LG 구독료 실적 인정'],tiers:[['30만원 이상','월 16,000원 할인']],period:'72개월',fee:'25,000원',feeNote:'해외 겸용 카드 필수',ars:'구독 계약 시 발급 가능',tel:''},
      {company:'국민',name:'LG전자 KB국민',applyType:'개별신청',url:'https://www.lge.co.kr/care-solutions/rentalService-benefits?rental-scrvice=kbcard',features:['아파트 관리비 실적 인정','LG 구독료 실적 인정'],tiers:[['30만원 이상','월 15,000원 할인'],['80만원 이상','월 20,000원 할인']],period:'72개월',fee:'15,000원',feeNote:'단, 37개월~72개월은 기본할인 1만원 적용',ars:'1644-8639',tel:'16448639'},
      {company:'우리',name:'LG전자 우리 Platinum',applyType:'개별신청',url:'https://www.lge.co.kr/care-solutions/rentalService-benefits?rental-scrvice=wooricard-platinum',features:['아파트 관리비 실적 인정','LG 구독료 실적 인정'],tiers:[['100만원 이상','월 35,000원 할인'],['150만원 이상','월 39,000원 할인'],['200만원 이상','월 42,000원 할인']],period:'72개월',fee:'25,000원',feeNote:'',ars:'1800-0864',tel:'18000864'}
    ],
    5:[
      {company:'하나',name:'LG전자 플러스',applyType:'간편신청',url:'https://www.lge.co.kr/care-solutions/rentalService-benefits?rental-scrvice=hanacard',features:['아파트 관리비 실적 인정','LG 구독료 실적 인정'],tiers:[['30만원 이상','월 15,000원 할인'],['70만원 이상','월 20,000원 할인']],period:'60개월',fee:'20,000원',feeNote:'',ars:'구독 계약 시 발급 가능',tel:''},
      {company:'NH',name:'올원 LG전자 BEST',applyType:'개별신청',url:'https://www.lge.co.kr/care-solutions/rentalService-benefits?rental-scrvice=nhcard',features:['아파트 관리비 실적 인정','LG 구독료 실적 인정'],tiers:[['30만원 이상','월 13,000원 할인'],['70만원 이상','월 17,000원 할인'],['100만원 이상','월 23,000원 할인']],period:'60개월',fee:'15,000원',feeNote:'',ars:'1644-2866',tel:'16442866'},
      {company:'현대',name:'LG전자 현대카드',applyType:'개별신청',url:'https://www.lge.co.kr/care-solutions/rentalService-benefits?rental-scrvice=hyundaicard',features:['아파트 관리비 실적 인정','LG 구독료 실적 인정'],tiers:[['30만원 이상','월 13,000원 할인'],['70만원 이상','월 17,000원 할인']],period:'60개월',fee:'20,000원',feeNote:'',ars:'1670-0442',tel:'16700442'}
    ]
  };
  let term=7;
  function render(){
    const list=cardData[term];
    body.innerHTML=
      '<div class="cg-tabs" role="tablist" aria-label="카드 유효기간 선택">'+
        '<button type="button" role="tab" data-term="7" aria-selected="'+(term===7)+'">카드 유효기간 7년 (72개월)</button>'+
        '<button type="button" role="tab" data-term="5" aria-selected="'+(term===5)+'">카드 유효기간 5년 (60개월)</button>'+
      '</div>'+
      '<div class="cg-table-wrap"><table class="cg-table"><thead><tr><th>제휴카드</th>'+
      list.map((c,i)=>'<th><span class="cg-badge '+(c.applyType==='간편신청'?'is-easy':'')+'">'+esc(c.applyType)+'</span><a class="cg-card-art" href="'+esc(c.url)+'" target="_blank" rel="noopener"><small>'+esc(c.company)+'</small><strong>'+esc(c.name)+' ›</strong></a><div class="cg-card-btns"><a class="cg-link-btn" href="'+esc(c.url)+'" target="_blank" rel="noopener">공홈 안내 · 신청 ↗</a><button type="button" class="cg-apply-btn" data-card-idx="'+i+'">상담으로 신청</button></div></th>').join('')+
      '</tr></thead><tbody>'+
      '<tr><th>주요 특징</th>'+list.map(c=>'<td>'+c.features.map(f=>'<div>'+esc(f)+'</div>').join('')+'</td>').join('')+'</tr>'+
      '<tr><th>전월실적별<br>최대 할인혜택</th>'+list.map(c=>'<td>'+c.tiers.map(([t,v])=>'<div class="cg-tier"><small>'+esc(t)+'</small><strong>'+esc(v)+'</strong></div>').join('')+'</td>').join('')+'</tr>'+
      '<tr><th>할인 기간<br><small>(최소 실적)</small></th>'+list.map(c=>'<td><strong>'+esc(c.period)+'</strong></td>').join('')+'</tr>'+
      '<tr><th>연회비</th>'+list.map(c=>'<td><strong>'+esc(c.fee)+'</strong>'+(c.feeNote?'<div class="cg-note">'+esc(c.feeNote)+'</div>':'')+'</td>').join('')+'</tr>'+
      '<tr><th>발급 ARS</th>'+list.map(c=>'<td>'+(c.tel?'<a class="cg-ars-link" href="tel:'+c.tel+'">'+esc(c.ars)+'</a>':'<span>'+esc(c.ars)+'</span>')+'</td>').join('')+'</tr>'+
      '</tbody></table></div>'+
      '<p class="cg-footnote">※ 제휴카드 청구요금 할인은 전월 이용실적 및 자동납부 등록 조건 충족 시 카드사 청구서에서 자동 차감됩니다. 간편신청 카드는 구독 상담 신청 시 함께 발급 안내를 도와드립니다.</p>';

    body.querySelectorAll('[data-term]').forEach(b=>b.onclick=()=>{term=Number(b.dataset.term);render();});
    body.querySelectorAll('.cg-apply-btn').forEach(b=>b.onclick=()=>{
      const c=list[Number(b.dataset.cardIdx)];
      const prodPart=product?' · 관심 제품: '+product.name+' ('+product.model+')'+(option?' / '+describeOption(option):''):'';
      openConsult(null,'LG 제휴카드 신청 · ['+c.company+'] '+c.name+' ('+term+'년)'+prodPart);
    });
  }
  render();
  showDialog(cardModal);
}
function prepareBundle(){
  if(!catalogs.package||!catalogs.lg)return;
  const fridge=catalogs.package.find(p=>p.model==='RS80F64J3F');
  const tower=catalogs.lg.find(p=>p.model==='WA2525TAP6Z');
  const launch=$('#bundle-open'),dialog=$('#bundle-modal'),area=$('#bundle-content');
  if(!launch||!fridge||!tower?.options?.length)return;
  launch.hidden=false;
  launch.onclick=()=>{
    activeTrigger=launch;
    const products=[[fridge,'효원 결합 · '+fridge.accounts+'구좌','삼성 양문형 냉장고 623L'],[tower,'LG 추가 구독','LG 트롬 워시타워']];
    const initial=lowestOption(tower);
    area.innerHTML='<div class="bundle-pair">'+products.map(([product,label,name])=>'<div><div class="bundle-art"><img src="'+safeSource(product.image)+'" alt="'+esc(name)+'"></div><small>'+esc(label)+'</small><h3>'+esc(name)+'</h3><span class="model-no">'+esc(product.model)+'</span></div>').join('')+'</div><label class="option-label">워시타워 약정 기간 · 관리 옵션<select class="option-select">'+tower.options.map((o,i)=>'<option value="'+i+'" '+(o===initial?'selected':'')+'>'+esc(describeOption(o))+'</option>').join('')+'</select></label><div class="bundle-lines"></div><p class="sub-note">두 계약을 함께 납부하는 기간의 월 합계입니다. 제휴카드 할인 적용 전이며, 효원 납입은 총 200회입니다. 별도 LG 구독료는 효원 만기 환급금에서 제외됩니다.</p><button type="button" class="primary-btn">이 조합으로 상담하기</button>';
    const select=$('select',area);
    const render=()=>{const o=tower.options[Number(select.value)];$('.bundle-lines',area).innerHTML='<div class="price-line"><span>효원 '+fridge.accounts+'구좌 월 납입액</span><strong>'+money(fridge.monthly)+'</strong></div><div class="price-line"><span>LG 월 구독료 <small>10% 할인</small></span><span><del>'+money(o.base)+'</del> <strong>'+money(o.discount)+'</strong></span></div><div class="price-line bundle-total"><span>한 달 납입 합계</span><b>'+money(fridge.monthly+o.discount)+'</b></div>';};
    select.onchange=render;render();
    $('.primary-btn',area).onclick=()=>{const o=tower.options[Number(select.value)];openConsult(null,'결합 냉장고 '+fridge.model+' ('+fridge.accounts+'구좌, 월 '+money(fridge.monthly)+') + 추가 구독 워시타워 '+tower.model+' ('+describeOption(o)+', 월 '+money(o.discount)+') · 월 합계 '+money(fridge.monthly+o.discount));};
    showDialog(dialog);
  };
}
mountCatalog('package');mountCatalog('lg');

(function initRentalDiff(){
  const diff=$('#rental-diff');if(!diff)return;
  const pill=$('.diff-toggle-pill',diff);
  diff.addEventListener('toggle',()=>{if(pill)pill.textContent=diff.open?'접기':'펼쳐보기';});
  let currentAcc=1;
  const tabs=[...diff.querySelectorAll('[data-diff-acc]')];
  function updateDiff(acc){
    currentAcc=acc;
    const m=pkgMeta[acc]||pkgMeta[1];
    tabs.forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.diffAcc)===acc)));
    $('#diff-monthly',diff).innerHTML=m.monthly.toLocaleString('ko-KR')+'<span>원</span>';
    $('#diff-total',diff).textContent=money(m.total);
    $('#diff-rental',diff).textContent=money(m.rental);
    $('#diff-dues',diff).textContent=money(m.dues);
    $('#diff-extend',diff).textContent=money(m.monthly);
  }
  tabs.forEach(b=>b.onclick=()=>updateDiff(Number(b.dataset.diffAcc)));
  const consultBtn=$('#diff-consult',diff);
  if(consultBtn)consultBtn.onclick=()=>{const m=pkgMeta[currentAcc]||pkgMeta[1];openConsult(consultBtn,'해피효원라이프 스페셜299 · '+currentAcc+'구좌 · 월 '+money(m.monthly)+' (가전렌탈료+상조부금 포함)');};
})();

(function initScenarios(){
  const sec=$('#scenarios');if(!sec)return;
  const data=[
    {kicker:'01 / 새로운 시작',title:'살림을 채우는 설렘,\n준비는 조금 더 가볍게.',description:'냉장고부터 세탁기까지, 한 번에 준비할 가전이 많은 시기. 필요한 제품과 전체 납입 조건을 함께 살펴보세요.',image:'https://res.cloudinary.com/lyjyvy54/image/upload/f_auto,q_auto,w_960/v1796734934/%EC%8B%A0%ED%98%BC%EC%A7%91%EC%9D%84_%EC%B1%84%EC%9A%B0%EB%8A%94_%EC%B4%88%EB%A1%9D_%EB%A8%B8%EA%B7%B8%EC%9E%94_xzdpfg.png',alt:'새로운 생활공간의 가전',caption:'A NEW BEGINNING',interest:'신혼·입주 가전 상담',points:['우리 집 공간에 맞는 가전 구성 상담','선택 가전에 따른 구좌별 납입금 확인','가족의 미래를 위한 상조서비스 준비']},
    {kicker:'02 / 일상의 변화',title:'매일 쓰는 가전,\n바꾸고 싶었던 그 순간.',description:'오래된 가전의 교체를 고민하고 있다면 원하는 성능, 디자인과 함께 계약 전체의 납입금도 비교해 보세요.',image:'https://res.cloudinary.com/lyjyvy54/image/upload/f_auto,q_auto,w_960/v1796734939/%EC%83%88_%EC%84%B8%ED%83%81%EA%B8%B0%EC%97%90_%EC%9D%B4%EB%B6%88%EC%9D%84_%EB%84%A3%EB%8A%94_%EC%88%9C%EA%B0%84_jllahr.png',alt:'가전이 놓인 거실과 주방',caption:'A REFRESHED EVERYDAY',interest:'노후 가전 교체 상담',points:['교체하려는 제품의 모델·규격 확인','노트북·TV 등 희망 디지털 기기 문의','월 납입금과 총 납입금 함께 확인']},
    {kicker:'03 / 부모님을 위한 마음',title:'부모님의 편안한 하루,\n마음까지 전하는 선물.',description:'매일의 휴식을 위한 안마의자부터 생활을 편리하게 하는 가전까지. 부모님께 필요한 구성을 함께 찾아드립니다.',image:'https://res.cloudinary.com/lyjyvy54/image/upload/f_auto,q_auto,w_960/v1796734937/%EB%94%B8%EC%9D%B4_%EC%84%A0%EB%AC%BC%ED%95%9C_%EC%95%84%EB%B2%84%EC%A7%80%EC%9D%98_%EC%95%88%EB%A7%88%EC%9D%98%EC%9E%90_rqegwz.png',alt:'부모님 선물로 상담할 수 있는 안마의자 예시',caption:'A THOUGHTFUL GIFT',interest:'부모님 선물 가전 상담',points:['사용 환경에 맞춘 제품 종류 상담','부모님 댁 배송·설치 가능 조건 확인','계약자·납입자·이용 대상 조건 확인']},
    {kicker:'04 / 새로운 도전',title:'시작하는 공간에,\n꼭 필요한 가전부터.',description:'매장이나 개인 사무실을 준비할 때 필요한 가전을 확인하세요. 사업장 설치와 이용 가능 조건을 개별적으로 안내합니다.',image:'https://res.cloudinary.com/lyjyvy54/image/upload/f_auto,q_auto,w_960/v1796734935/%EC%9E%91%EC%9D%80_%EC%8A%A4%ED%8A%9C%EB%94%94%EC%98%A4_%EC%B2%AB_%EC%95%84%EC%B9%A8%EC%9D%98_%EC%A4%80%EB%B9%84_impqqh.png',alt:'밝고 편안한 사무실 공간 예시',caption:'A SPACE FOR YOUR NEXT CHAPTER',interest:'매장·사무실 가전 상담',points:['TV·공기청정기 등 희망 제품 문의','사업장 설치·사용 가능 여부 확인','계약 대상과 납입 조건 함께 확인']},
    {kicker:'05 / 가족의 특별한 날',title:'익숙한 일상을 넘어,\n함께할 추억을 준비해요.',description:'오늘은 필요한 가전으로, 미래에는 가족을 위한 라이프서비스로. 전환 가능 서비스와 이용 조건을 미리 확인해 보세요.',image:'https://res.cloudinary.com/lyjyvy54/image/upload/f_auto,q_auto,w_960/v1796734936/%EC%84%AC%EC%9D%84_%EB%B0%94%EB%9D%BC%EB%B3%B4%EB%8A%94_%EA%B0%80%EC%A1%B1%EC%9D%98_%ED%81%AC%EB%A3%A8%EC%A6%88_%EC%98%A4%ED%9B%84_qwazau.png',alt:'바다를 항해하는 크루즈 연출 이미지',caption:'MEMORIES TO SHARE',interest:'가족 라이프서비스 상담',points:['크루즈·웨딩 전환서비스 상담','전환 시 납입금 정산·추가 비용 확인','가전 혜택과 서비스 이용 조건 구분']}
  ];
  data.forEach(s=>{const im=new Image();im.src=s.image;});
  const tabs=[...sec.querySelectorAll('[data-scenario]')], panel=$('#scenario-panel',sec);
  function render(idx){
    const s=data[idx]||data[0];
    tabs.forEach((b,i)=>b.setAttribute('aria-selected',String(i===idx)));
    panel.innerHTML='<div class="scenario-art'+(s.contain?' is-contain':'')+'"><img src="'+esc(s.image)+'" alt="'+esc(s.alt)+'" decoding="async"><span>'+esc(s.caption)+'</span></div>'+
      '<div class="scenario-copy"><span class="scenario-kicker">'+esc(s.kicker)+'</span><h3>'+esc(s.title).replace(/\n/g,'<br>')+'</h3><p>'+esc(s.description)+'</p><ul>'+s.points.map(pt=>'<li>'+esc(pt)+'</li>').join('')+'</ul>'+
      '<button type="button" class="scenario-consult-btn">우리 가족 맞춤 상담 <span>↗</span></button></div>';
    $('.scenario-consult-btn',panel).onclick=()=>openConsult(null,s.interest);
  }
  tabs.forEach(b=>b.onclick=()=>render(Number(b.dataset.scenario)));
  render(0);
})();

(function initTextWave(){
  const el=$('#hl-member');if(!el)return;
  const text=el.textContent||'';
  el.innerHTML=[...text].map((ch,i)=>ch===' '?' ':'<span class="hl-char" style="--i:'+i+'">'+esc(ch)+'</span>').join('');
  new IntersectionObserver(entries=>{
    entries.forEach(entry=>{
      if(entry.isIntersecting){
        el.classList.remove('is-waving');
        void el.offsetWidth;
        el.classList.add('is-waving');
      }
    });
  },{threshold:0.35}).observe(el);
})();

(function initScrollReveal(){
  const singles=[
    '.benefits .section-head','.benefits .benefit-row','.benefits .benefit-group-head',
    '.appliances .section-head','.appliances #rental-diff',
    '.scenarios-section .section-head','.scenarios-section .scenario-tabs','.scenarios-section .scenario-panel',
    '.life .section-head',
    '.feature-cover .wrap',
    '.lg-products .lg-finder-head',
    '.care .care-feature',
    '.terms .terms-layout>div:first-child',
    '.contact-section .wrap'
  ];
  const staggers=[
    '.benefits .special-row',
    '.life .life-grid',
    '.care .care-services',
    '.terms .terms-body'
  ];
  const targets=[];
  singles.forEach(sel=>{document.querySelectorAll(sel).forEach(el=>{el.classList.add('reveal');if(sel.includes('care-feature'))el.classList.add('reveal-scale');targets.push(el);});});
  staggers.forEach(sel=>{document.querySelectorAll(sel).forEach(el=>{el.classList.add('reveal-stagger');[...el.children].forEach((c,i)=>c.style.setProperty('--i',String(i)));targets.push(el);});});

  const lgFinderObserver=new MutationObserver(()=>{
    const fg=document.querySelector('.lg-finder-grid');
    if(fg&&!fg.dataset.revealBound){
      fg.dataset.revealBound='1';
      fg.classList.add('reveal-stagger');
      [...fg.children].forEach((c,i)=>c.style.setProperty('--i',String(i)));
      if(io)io.observe(fg);else fg.classList.add('is-in');
    }
  });
  const lgCat=document.getElementById('lg-catalog');
  if(lgCat)lgFinderObserver.observe(lgCat,{childList:true});

  if(!('IntersectionObserver' in window)){
    targets.forEach(el=>el.classList.add('is-in'));
    return;
  }
  const io=new IntersectionObserver(entries=>{
    entries.forEach(entry=>{
      if(!entry.isIntersecting)return;
      entry.target.classList.add('is-in');
      io.unobserve(entry.target);
    });
  },{threshold:0.12,rootMargin:'0px 0px -36px 0px'});
  targets.forEach(el=>io.observe(el));
})();

document.querySelectorAll('[data-open-privacy]').forEach(btn=>{
  btn.addEventListener('click',()=>{
    if(window.parent&&window.parent!==window){
      window.parent.postMessage({type:'LGPLUS_OPEN_PRIVACY'},'*');
    }else{
      alert('개인정보 수집·이용 안내는 상담 신청 화면에서 확인하실 수 있습니다.');
    }
  });
});
