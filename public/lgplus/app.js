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
  phone:'<path d="m5 3 3-.4 2.4 5.2-2.6 2.1a14.5 14.5 0 0 0 6.1 6.1l2.2-2.6 5.1 2.4-.3 2.8c-.5 3-3.4 3.5-6.7 2.1A25.4 25.4 0 0 1 3.3 9.5C1.8 6 2.2 3.6 5 3Z"/>',
  help:'<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><circle cx="12" cy="17" r=".5" fill="currentColor"/>',
  info:'<circle cx="12" cy="12" r="10"/><path d="M12 16v-4m0-4h.01" stroke-width="2"/>'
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
document.querySelector('a[href="#card-info"]')?.addEventListener('click',()=>{const el=$('#card-info');if(el)el.open=true;});
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
const hero=$('.hero'), slides=[...document.querySelectorAll('.slide')], backgrounds=[...document.querySelectorAll('.hero-bg')];
let slideIndex=0, playing=!motionPreference.matches, timer, visibleHero=true;
function setSlide(next){
  if(!slides.length)return;
  slideIndex=(next+slides.length)%slides.length;
  slides.forEach((item,i)=>{item.hidden=i!==slideIndex;item.classList.toggle('active',i===slideIndex);if(backgrounds[i])backgrounds[i].classList.toggle('active',i===slideIndex);});
  const slideNum=$('#slide-num'), meterBar=$('.slide-meter i');
  if(slideNum)slideNum.textContent=String(slideIndex+1).padStart(2,'0');
  if(meterBar)meterBar.style.width=((slideIndex+1)/slides.length*100)+'%';
}
function schedule(){
  clearTimeout(timer);
  if (slides.length>1&&playing&&visibleHero&&!document.hidden&&!document.body.classList.contains('dialog-open')) timer=setTimeout(()=>{setSlide(slideIndex+1);schedule();},7500);
}
function setPlayback(value){
  playing=value;
  const playBtn=$('#play');
  if(playBtn){playBtn.innerHTML=svg(value?'pause':'play');playBtn.setAttribute('aria-label',value?'배너 자동 재생 일시 정지':'배너 자동 재생');}
  schedule();
}
function manualMove(offset){setPlayback(false);setSlide(slideIndex+offset);}
if(slides.length>1){
  $('#prev')?.addEventListener('click',()=>manualMove(-1));
  $('#next')?.addEventListener('click',()=>manualMove(1));
  $('#play')?.addEventListener('click',()=>setPlayback(!playing));
  $('.slides')?.addEventListener('focusin',()=>setPlayback(false));
  let touchStart;
  hero?.addEventListener('touchstart',e=>{touchStart=[e.changedTouches[0].clientX,e.changedTouches[0].clientY];},{passive:true});
  hero?.addEventListener('touchend',e=>{if(!touchStart)return;const dx=e.changedTouches[0].clientX-touchStart[0],dy=e.changedTouches[0].clientY-touchStart[1];if(Math.abs(dx)>60&&Math.abs(dx)>1.6*Math.abs(dy))manualMove(dx>0?-1:1);touchStart=null;},{passive:true});
  if(hero)new IntersectionObserver(entries=>{visibleHero=entries[0].isIntersecting;schedule();}).observe(hero);
  motionPreference.addEventListener('change',e=>{if(e.matches)setPlayback(false);});
  document.addEventListener('visibilitychange',schedule);
  setPlayback(playing);
}
const navLinks=[...document.querySelectorAll('.desktop-nav a')];
const navSections=navLinks.map(link=>$(link.hash)).filter(Boolean);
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
    const labelBadge=p.tag?'<span class="pkg-label-badge">'+esc(p.tag)+'</span>':'';
    return '<button type="button" class="pkg-card" data-id="'+esc(p.id)+'" aria-label="'+esc(p.name+' '+p.model+' 상세 보기')+'">'+
      '<div class="pkg-card-img"><div class="pkg-card-badges"><span class="pkg-cat-badge">'+esc(p.category)+'</span><span class="pkg-acc-badge">'+esc(meta.badge)+'</span></div>'+labelBadge+'<img loading="lazy" decoding="async" src="'+safeSource(p.image)+'" alt=""></div>'+
      '<div class="pkg-card-body"><span class="pkg-brand-model">'+esc(p.brand)+' '+esc(p.model)+'</span><h3>'+esc(p.name)+'</h3>'+
      '<div class="pkg-card-price"><div class="pkg-price-top"><span class="pkg-price-label">월 납입금 <small class="pkg-price-term">(60회)</small></span><strong>월 '+money(p.monthly)+'</strong></div>'+
      '<div class="pkg-price-split"><div><small>가전 렌탈료</small><b>'+money(p.rental)+'</b></div><div><small>상조 부금</small><b>'+money(p.dues)+'</b></div></div></div></div></button>';
  }
  const low=lowestOption(p);
  const price=low?'<del>월 '+money(low.base)+'</del> <b>특별할인가</b>':'요금 상담';
  return '<button type="button" class="catalog-card" data-id="'+esc(p.id)+'" aria-label="'+esc(p.name+' '+p.model+' 상세 보기')+'"><span class="product-art"><img loading="lazy" decoding="async" src="'+safeSource(p.image)+'" alt=""><span class="product-tag">특별할인가</span><span class="product-member-badge">효원회원 전용</span><span class="plus-dot">'+svg('plus')+'</span></span><span class="product-meta">'+esc(p.brand)+' · '+esc(p.category)+'</span><h3>'+esc(p.name)+'</h3><span class="model-no">'+esc(p.model)+'</span><span class="card-price">'+price+'</span></button>';
}
async function mountPackageCatalog(){
  const node=$('#package-catalog');
  if(!node)return;
  node.innerHTML='<p class="result-info" role="status">가전 목록을 불러오는 중입니다.</p>';

  const isEmbedded=window.parent&&window.parent!==window;
  let staticList=null;
  let staticMap=new Map();
  let list=[];
  let idx=new Map();
  let searchTerms=new Map();
  let counts={1:0,2:0,3:0,4:0};
  let selectedAccount=2, selectedCat='전체', visible=8, filtered=[];
  let mounted=false;
  let hasLiveData=false;

  let allBtn, tabs, detailInfo, catsWrap, search, countEl, grid, more;

  function mergeWithStaticImages(items){
    if(!staticMap.size)return items;
    return items.map(p=>{
      const st=staticMap.get(p.id);
      if(!st)return p;
      const sameMain=Boolean(p.image)&&Boolean(st.remoteImage)&&p.image===st.remoteImage;
      const mergedImages=sameMain&&Array.isArray(st.images)&&st.images.length?st.images:p.images;
      return {...p,image:sameMain?st.image:p.image,images:mergedImages};
    });
  }

  function updateDerivedData(nextList){
    list=mergeWithStaticImages(nextList);
    catalogs.package=list;
    prepareBundle();
    idx=new Map(list.map(p=>[p.id,p]));
    searchTerms=new Map(list.map(p=>[p.id,normal([p.name,p.brand,p.model,p.category,p.tag].join(' '))]));
    counts={1:0,2:0,3:0,4:0};
    list.forEach(p=>{if(counts[p.accounts]!==undefined)counts[p.accounts]++;});
  }

  function renderTabCounts(){
    if(!tabs)return;
    tabs.forEach(t=>{
      const acc=Number(t.dataset.acc);
      const countSpan=t.querySelector('.pkg-tab-count');
      if(countSpan)countSpan.textContent=(counts[acc]||0)+'종';
      t.setAttribute('aria-pressed',String(acc===selectedAccount));
    });
    if(allBtn){
      allBtn.setAttribute('aria-pressed',String(selectedAccount==='all'));
      allBtn.textContent=selectedAccount==='all'?'2구좌 패키지로 보기':'전체 구좌 한번에 보기 ('+list.length+')';
    }
  }

  function renderDetailBar(){
    if(!detailInfo)return;
    if(selectedAccount==='all'){
      detailInfo.innerHTML='<div class="pkg-detail-top"><span class="pkg-detail-pill">전체 구좌 패키지 보기</span><strong>1구좌~4구좌 총 '+list.length+'종</strong></div><p>각 제품 카드에서 해당 구좌의 월 납입금(가전 렌탈료 + 상조 부금)을 바로 확인하실 수 있습니다.</p>';
    }else{
      const m=pkgMeta[selectedAccount];
      detailInfo.innerHTML='<div class="pkg-detail-top"><span class="pkg-detail-pill">'+esc(m.full)+' 가격 상세 구성</span><strong>월 '+money(m.monthly)+' × 60회</strong></div><p>가전렌탈료 <b>'+money(m.rental)+'</b> + 상조부금 <b>'+money(m.dues)+'</b> (1~60회) | 상조 61~200회차 유지 시 월 '+money(m.monthly)+' (총 200회 만기 시 100% 환급)</p>';
    }
  }
  function renderCats(){
    if(!catsWrap)return;
    const base=selectedAccount==='all'?list:list.filter(p=>p.accounts===selectedAccount);
    const cats=['전체',...new Set(base.map(p=>p.category))];
    if(!cats.includes(selectedCat))selectedCat='전체';
    catsWrap.innerHTML=cats.map(c=>'<button type="button" data-cat="'+esc(c)+'" aria-pressed="'+(c===selectedCat)+'">'+esc(c)+'</button>').join('');
  }
  function filterList(){
    const query=normal(search?search.value:'');
    filtered=list.filter(p=>{
      const accMatch=selectedAccount==='all'||p.accounts===selectedAccount;
      const catMatch=selectedCat==='전체'||p.category===selectedCat;
      return accMatch&&catMatch&&(!query||searchTerms.get(p.id).includes(query));
    });
    draw();
  }
  function draw(){
    if(!countEl||!grid||!more)return;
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
    renderTabCounts();
    renderDetailBar();renderCats();filterList();
  }

  function ensureMounted(){
    if(mounted)return;
    mounted=true;
    node.innerHTML='<div class="pkg-selector-box">'+
      '<div class="pkg-selector-head"><div><small>SELECT YOUR PACKAGE</small><h3>원하시는 구좌 패키지를 선택하세요</h3></div>'+
      '<button type="button" class="pkg-all-btn" aria-pressed="false">전체 구좌 한번에 보기 ('+list.length+')</button></div>'+
      '<div class="pkg-tabs" role="group" aria-label="구좌 패키지 선택">'+
      [1,2,3,4].map(acc=>{const m=pkgMeta[acc];const sp=m.label.indexOf(' ');const mainLbl=sp>0?m.label.slice(0,sp):m.label;const subLbl=sp>0?m.label.slice(sp+1):'';return '<button type="button" class="pkg-tab" data-acc="'+acc+'" aria-pressed="'+(acc===selectedAccount)+'">'+
        '<span class="pkg-tab-selected">선택됨</span>'+
        '<div class="pkg-tab-top"><span class="pkg-tab-label"><b>'+esc(mainLbl)+'</b>'+(subLbl?' <span class="pkg-tab-sub">'+esc(subLbl)+'</span>':'')+'</span><span class="pkg-tab-count">'+(counts[acc]||0)+'종</span></div>'+
        '<div class="pkg-tab-price">월 '+money(m.monthly)+'</div>'+
        '<div class="pkg-tab-foot"><span>가전소유+상조부금 포함</span><span>60회 납입</span></div></button>';}).join('')+
      '</div>'+
      '<div class="pkg-detail-bar"><div class="pkg-detail-info"></div><a href="#rental-diff" class="pkg-cond-btn">구좌별 납입 조건 더보기 ↓</a></div>'+
    '</div>'+
    '<div class="pkg-filter-bar"><div class="pkg-cats" role="group" aria-label="카테고리 필터"></div>'+
    '<label class="search-wrap pkg-search">'+svg('search')+'<input type="search" aria-label="결합 모델명 또는 제품명 검색" placeholder="제품명·모델명·브랜드 검색"></label></div>'+
    '<div class="pkg-result-bar"><div class="pkg-result-count"></div><span class="pkg-result-hint">제품 선택 시 실시간 세부 스펙과 구좌별 납입 조건을 확인하실 수 있습니다.</span></div>'+
    '<div class="pkg-grid"></div><div class="more-wrap"><button type="button" class="more-btn"></button></div>';

    allBtn=$('.pkg-all-btn',node);
    tabs=[...node.querySelectorAll('.pkg-tab')];
    detailInfo=$('.pkg-detail-info',node);
    catsWrap=$('.pkg-cats',node);
    search=$('input',node);
    countEl=$('.pkg-result-count',node);
    grid=$('.pkg-grid',node);
    more=$('.more-btn',node);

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
  }

  function applyCatalog(nextList, resetAccount){
    updateDerivedData(nextList);
    if(!mounted){
      ensureMounted();
      setAccount(2);
      return;
    }
    if(resetAccount){
      setAccount(2);
      return;
    }
    renderTabCounts();
    renderDetailBar();
    renderCats();
    filterList();
  }

  if(isEmbedded){
    window.addEventListener('message',e=>{
      if(!e.data||typeof e.data!=='object')return;
      if(e.data.type==='LGPLUS_PACKAGE_CATALOG'&&Array.isArray(e.data.products)){
        hasLiveData=true;
        applyCatalog(e.data.products,false);
      }
    });
    window.parent.postMessage({type:'LGPLUS_REQUEST_PACKAGE_CATALOG'},'*');
  }

  try{
    const response=await fetch('catalog/package.json');
    if(!response.ok)throw new Error('catalog');
    staticList=await response.json();
    if(Array.isArray(staticList)){
      staticMap=new Map(staticList.map(p=>[p.id,p]));
      if(hasLiveData){
        applyCatalog(list,false);
      }else if(!isEmbedded){
        applyCatalog(staticList,true);
      }else{
        setTimeout(()=>{
          if(!hasLiveData&&staticList&&!mounted){
            applyCatalog(staticList,true);
          }
        },2500);
      }
    }
  }catch{
    if(!hasLiveData&&!isEmbedded){
      node.innerHTML='<div class="empty-results"><p>가전 목록을 불러오지 못했습니다.</p><button>다시 불러오기</button></div>';
      $('button',node).onclick=mountPackageCatalog;
    }
  }
}
const OFFICIAL_CARD_IMAGE_MAP={
  'shinhan-morecare':'https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list01.png',
  'kb-lg':'https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list02.png',
  'woori-lg':'https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list03.png',
  'woori-platinum':'https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list04.png',
  'nh-allone-best':'https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list05.png',
  'hana-plus':'https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list06.png',
  'hyundai-lg':'https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list07.png',
  'lotte-enloca':'https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list10.png',
  'bc-privilege':'https://www.lge.co.kr/kr/home_app_subscribe/src/images/card-list11.png'
};
function cleanLgLabel(val){
  const s=String(val??'').trim();
  if(!s||s==='$undefined'||/^\$[A-Za-z0-9]+$/.test(s))return '';
  return s;
}
function formatCycleLabel(cyc){
  const c=cleanLgLabel(cyc);
  if(!c||c==='-')return '기본';
  if(c==='자가관리'||c.includes('방문없음'))return '자가관리';
  if(c.endsWith('마다'))return c;
  return c+'마다';
}
function getDefaultOfficialOption(options){
  if(!Array.isArray(options)||options.length===0)return null;
  const preferred=options.find(o=>o.isDefault);
  if(preferred)return preferred;
  return options.find(o=>o.months===72)||options[0];
}
function isInteriorImageUrl(url,kind){
  if(kind==='interior')return true;
  if(!url)return false;
  return /interior|scene|lifestyle|_interior|_mo\./i.test(url);
}
function toStaticLgImageUrl(url){
  if(!url)return '';
  return String(url).replace(/^https?:\/\/www\.lge\.co\.kr\/(kr\/images\/)/i,'https://static.lge.co.kr/$1');
}
function getOptimizedLgImageUrl(url,size='thumb'){
  if(!url)return '';
  let clean=String(url).trim();
  if(clean.startsWith('//'))clean='https:'+clean;
  if(clean.includes('lge.co.kr')){
    const rawTarget=clean.replace(/^https?:\/\//i,'').replace(/^www\.lge\.co\.kr/i,'static.lge.co.kr');
    const width=size==='thumb'?260:size==='modal'?420:640;
    const quality=size==='thumb'?75:85;
    return 'https://images.weserv.nl/?url='+encodeURIComponent(rawTarget)+'&w='+width+'&h='+width+'&fit=contain&output=webp&q='+quality;
  }
  return clean;
}
function bindLgImgFallback(img,originalUrl,onFail){
  if(!img)return;
  img.addEventListener('error',function handleErr(){
    if(!originalUrl){if(onFail)onFail();else imagePlaceholder(img);return;}
    const step=img.dataset.fallbackStep||'0';
    if(step==='0'&&img.src.includes('images.weserv.nl')){
      img.dataset.fallbackStep='1';
      img.src=toStaticLgImageUrl(originalUrl);
    }else if(step==='1'&&img.src.includes('static.lge.co.kr')){
      img.dataset.fallbackStep='2';
      img.src=String(originalUrl).replace(/^https?:\/\/static\.lge\.co\.kr\//i,'https://www.lge.co.kr/');
    }else{
      img.removeEventListener('error',handleErr);
      if(onFail)onFail();else imagePlaceholder(img);
    }
  });
}
function getOfficialCardImageUrl(card){
  if(!card)return '';
  return card.resolvedImageUrl||card.imageUrl||(card.cardKey?OFFICIAL_CARD_IMAGE_MAP[card.cardKey]:'')||'';
}
function todayKstLabel(){
  const now=new Date(Date.now()+9*60*60*1000);
  const y=now.getUTCFullYear();
  const m=String(now.getUTCMonth()+1).padStart(2,'0');
  const d=String(now.getUTCDate()).padStart(2,'0');
  return y+'.'+m+'.'+d+' 기준';
}
function formatOfficialOptSummary(def){
  if(!def)return '';
  const term=def.months===60?'5년':'6년';
  const cyc=cleanLgLabel(def.careCycle)||'-';
  const tp=cleanLgLabel(def.careType);
  return [term,cyc!=='-'?cyc:'',tp].filter(Boolean).join(' · ');
}
function calcOfficialHyowonMonthly(opt){
  if(!opt)return 0;
  if(typeof opt.hyowonMonthly==='number'&&opt.hyowonMonthly>0)return opt.hyowonMonthly;
  return Math.floor((Number(opt.normalMonthly||0)*0.9)/100)*100;
}

let officialCatalogState=null;
let officialDetailCache=new Map();
let activeDetailContext=null;

async function mountCatalog(type){
  if(type==='package')return mountPackageCatalog();
  const node=$('#'+type+'-catalog');
  if(!node)return;

  let categoryKey='all';
  let search='';
  let sortBy='recommend';
  let visibleCount=24;
  let basisTooltipOpen=false;

  node.innerHTML=
    '<div class="lgm-cat-wrap">'+
      '<div class="lgm-cat-fade is-left" hidden></div>'+
      '<button type="button" class="lgm-cat-arrow is-left" aria-label="이전 카테고리 보기" hidden>'+svg('left')+'</button>'+
      '<div class="lgm-cat-scroll" role="tablist" aria-label="LG 공식 베스트 가전 카테고리"></div>'+
      '<div class="lgm-cat-fade is-right" hidden></div>'+
      '<button type="button" class="lgm-cat-arrow is-right" aria-label="다음 카테고리 보기" hidden>'+svg('right')+'</button>'+
    '</div>'+
    '<div class="lgm-section-head">'+
      '<div class="lgm-title-wrap"><h3 class="lgm-title">가전구독 제품</h3><span class="lgm-count">불러오는 중...</span></div>'+
      '<div class="lgm-tools">'+
        '<label class="lgm-search"><input type="search" aria-label="제품명 또는 모델명 검색" placeholder="제품명 또는 모델명 검색">'+svg('search')+'</label>'+
        '<select class="lgm-sort" aria-label="정렬 기준">'+
          '<option value="recommend">추천순</option>'+
          '<option value="price_asc">낮은 가격순</option>'+
          '<option value="price_desc">높은 가격순</option>'+
          '<option value="latest">최신 출시순</option>'+
        '</select>'+
      '</div>'+
    '</div>'+
    '<div class="lgm-info-row">'+
      '<div class="lgm-info-left">'+
        '<span class="lgm-date-wrap"><span>'+esc(todayKstLabel())+'</span>'+
          '<button type="button" class="lgm-help-btn" aria-label="가격 산출 기준 안내">'+svg('help')+'</button>'+
          '<div class="lgm-tooltip" hidden>효원상조 회원에게는 동일 옵션의 공홈 정가 대비 구독기간 내내 특별할인가가 적용됩니다. 제휴카드 청구할인은 별도 조건 충족 시 추가 할인 가능합니다.</div>'+
        '</span>'+
        '<span class="lgm-info-sep" aria-hidden="true">|</span>'+
        '<p class="lgm-best-note">'+svg('info')+'<span>조회되는 제품은 LG전자 공식 홈페이지 기준 <strong>베스트 구독 제품</strong>이며, 이 외 모델도 신청 가능합니다. 자세한 내용은 상담 시 안내해 드립니다.</span></p>'+
      '</div>'+
      '<button type="button" class="card-guide-pill" data-open-lg-card>제휴카드 안내</button>'+
    '</div>'+
    '<div class="lgm-grid" aria-live="polite"></div>'+
    '<div class="lgm-more-wrap" hidden>'+
      '<button type="button" class="lgm-more-btn"></button>'+
      '<button type="button" class="lgm-all-btn">전체 보기</button>'+
    '</div>'+
    '<div class="lgm-quick-banner">'+
      '<div>'+
        '<small>원하시는 모델이 목록에 없으신가요?</small>'+
        '<h3>제품 선택은 상담 시 편하게 진행해 드립니다</h3>'+
        '<p>조회되는 베스트 구독 제품 외 LG전자 공식 홈페이지 모델도 신청 가능하며, 자세한 조건과 혜택은 상담 시 안내해 드립니다.</p>'+
      '</div>'+
      '<button type="button" class="lgm-quick-btn" data-lgm-quick-consult>'+svg('phone')+'<span>빠른 상담 신청하기</span></button>'+
    '</div>';

  const catScroll=$('.lgm-cat-scroll',node);
  const arrowL=$('.lgm-cat-arrow.is-left',node), arrowR=$('.lgm-cat-arrow.is-right',node);
  const fadeL=$('.lgm-cat-fade.is-left',node), fadeR=$('.lgm-cat-fade.is-right',node);
  const titleEl=$('.lgm-title',node), countEl=$('.lgm-count',node);
  const searchInput=$('.lgm-search input',node), sortSelect=$('.lgm-sort',node);
  const helpBtn=$('.lgm-help-btn',node), tooltipEl=$('.lgm-tooltip',node);
  const grid=$('.lgm-grid',node), moreWrap=$('.lgm-more-wrap',node);
  const moreBtn=$('.lgm-more-btn',node), allBtn=$('.lgm-all-btn',node);

  function renderSkeletons(){
    grid.innerHTML=Array.from({length:8}).map(()=>
      '<div class="lgm-card is-skeleton"><div class="lgm-skel-img"></div><div class="lgm-skel-line is-w75"></div><div class="lgm-skel-line is-w35"></div><div class="lgm-skel-line is-w55"></div></div>'
    ).join('');
  }
  renderSkeletons();

  function updateCatArrows(){
    const maxScroll=Math.max(0,catScroll.scrollWidth-catScroll.clientWidth);
    const showL=catScroll.scrollLeft>4;
    const showR=catScroll.scrollLeft<maxScroll-4;
    arrowL.hidden=!showL; fadeL.hidden=!showL;
    arrowR.hidden=!showR; fadeR.hidden=!showR;
  }
  catScroll.addEventListener('scroll',updateCatArrows,{passive:true});
  window.addEventListener('resize',updateCatArrows);
  arrowL.onclick=()=>catScroll.scrollBy({left:-420,behavior:'smooth'});
  arrowR.onclick=()=>catScroll.scrollBy({left:420,behavior:'smooth'});

  function getCategoryThumbs(groups){
    const map={};
    for(const g of groups){
      const ck=g.primary?.categoryKey;
      const img=g.primary?.image||'';
      if(ck&&img&&!map[ck])map[ck]=img;
    }
    return map;
  }

  function renderCategories(){
    const data=officialCatalogState;
    if(!data)return;
    const cats=data.categories||[];
    const thumbs=getCategoryThumbs(data.groups||[]);
    const allActive=categoryKey==='all';
    catScroll.innerHTML=
      '<button type="button" class="lgm-cat-item" role="tab" data-ck="all" aria-selected="'+allActive+'">'+
        '<span class="lgm-cat-circle is-all'+(allActive?' is-active':'')+'">'+svg('grid')+'</span>'+
        '<span class="lgm-cat-name'+(allActive?' is-active':'')+'">전체</span>'+
      '</button>'+
      cats.map((c,i)=>{
        const active=categoryKey===c.key;
        const raw=thumbs[c.key]||'';
        const opt=raw?getOptimizedLgImageUrl(raw,'thumb'):'';
        return '<button type="button" class="lgm-cat-item" role="tab" data-ck="'+esc(c.key)+'" aria-selected="'+active+'">'+
          '<span class="lgm-cat-circle'+(active?' is-active':'')+'">'+
            (opt?'<img src="'+esc(opt)+'" alt="'+esc(c.name)+'" width="80" height="80" referrerpolicy="no-referrer" loading="'+(i<8?'eager':'lazy')+'" decoding="'+(i<8?'sync':'async')+'" data-raw="'+esc(raw)+'" data-fallback-icon="'+esc(c.icon||'📦')+'">':'<span class="lgm-cat-emoji">'+esc(c.icon||'📦')+'</span>')+
          '</span>'+
          '<span class="lgm-cat-name'+(active?' is-active':'')+'">'+esc(c.name)+'</span>'+
        '</button>';
      }).join('');
    catScroll.querySelectorAll('img[data-raw]').forEach(im=>{
      bindLgImgFallback(im,im.dataset.raw,()=>{
        const sp=document.createElement('span');sp.className='lgm-cat-emoji';sp.textContent=im.dataset.fallbackIcon||'📦';im.replaceWith(sp);
      });
    });
    requestAnimationFrame(updateCatArrows);
  }

  function getFilteredGroups(){
    if(!officialCatalogState)return [];
    const q=search.trim().toLowerCase();
    let list=(officialCatalogState.groups||[]).filter(g=>{
      const p=g.primary;
      if(categoryKey!=='all'&&p?.categoryKey!==categoryKey)return false;
      if(q){
        const hit=(g.variants||[]).some(v=>
          [v.name,v.sku,v.colorName,v.categoryName,v.meta].join(' ').toLowerCase().includes(q)
        );
        if(!hit)return false;
      }
      return true;
    });
    if(sortBy==='price_asc'){
      list=[...list].sort((a,b)=>{
        const da=Number(getDefaultOfficialOption(a.primary?.options)?.normalMonthly||9999999);
        const db=Number(getDefaultOfficialOption(b.primary?.options)?.normalMonthly||9999999);
        return da-db;
      });
    }else if(sortBy==='price_desc'){
      list=[...list].sort((a,b)=>{
        const da=Number(getDefaultOfficialOption(a.primary?.options)?.normalMonthly||0);
        const db=Number(getDefaultOfficialOption(b.primary?.options)?.normalMonthly||0);
        return db-da;
      });
    }else if(sortBy==='latest'){
      list=[...list].sort((a,b)=>(b.primary?.releaseYear||0)-(a.primary?.releaseYear||0));
    }
    return list;
  }

  function renderGrid(){
    if(!officialCatalogState){renderSkeletons();return;}
    const cats=officialCatalogState.categories||[];
    titleEl.textContent=categoryKey==='all'?'가전구독 제품':(cats.find(c=>c.key===categoryKey)?.name||'가전구독 제품');
    const filtered=getFilteredGroups();
    countEl.textContent=filtered.length.toLocaleString('ko-KR')+'개';

    if(!filtered.length){
      grid.innerHTML='<div class="lgm-empty"><p><strong>조건에 맞는 제품이 없습니다.</strong></p><p>검색어나 카테고리를 변경해 다시 확인해 보세요.</p><button type="button" class="lgm-reset-btn">검색 조건 초기화</button></div>';
      moreWrap.hidden=true;
      return;
    }

    const visible=filtered.slice(0,visibleCount);
    grid.innerHTML=visible.map((g,idx)=>{
      const p=g.primary;
      const def=getDefaultOfficialOption(p.options);
      const normalFee=def?Number(def.normalMonthly||0):0;
      const rawImg=p.image||'';
      const optImg=rawImg?getOptimizedLgImageUrl(rawImg,'thumb'):'';
      const swatches=(g.variants||[]).slice(0,4).map(v=>
        '<span class="lgm-swatch" style="background:'+esc(v.colorHex||'#d1d5db')+'" title="'+esc(v.colorName||'')+'"></span>'
      ).join('');
      const optSummary=formatOfficialOptSummary(def);

      return '<article class="lgm-card" role="button" tabindex="0" data-gid="'+esc(g.groupId)+'">'+
        '<span class="lgm-rank">'+(idx+1)+'</span>'+
        '<div class="lgm-img-col">'+
          '<div class="lgm-thumb-box">'+
            (optImg?'<img src="'+esc(optImg)+'" alt="'+esc(p.name)+'" width="260" height="260" referrerpolicy="no-referrer" loading="'+(idx<10?'eager':'lazy')+'" decoding="'+(idx<10?'sync':'async')+'" data-raw="'+esc(rawImg)+'">':'<span class="photo-unavailable">이미지</span>')+
          '</div>'+
          (def?'<button type="button" class="lgm-cta-mobile" data-quick-consult="'+esc(g.groupId)+'">구독 상담하기</button>':'')+
        '</div>'+
        '<div class="lgm-body">'+
          '<div class="lgm-meta-top">'+
            '<span class="lgm-year">'+(p.releaseYear?esc(p.releaseYear)+'년 출시':'')+'</span>'+
            (swatches?'<span class="lgm-swatches">'+swatches+'</span>':'')+
          '</div>'+
          '<h4 class="lgm-name">'+esc(p.name)+'</h4>'+
          '<div class="lgm-sku">'+esc(p.sku)+'</div>'+
          (optSummary?'<div class="lgm-opt-meta">'+esc(optSummary)+'</div>':'')+
          (def?
            '<div class="lgm-price-wrap">'+
              '<div class="lgm-price-normal"><span>정가</span><del>월 '+money(normalFee)+'</del></div>'+
              '<div class="lgm-price-special"><span class="lgm-special-label">특별할인가</span></div>'+
              '<button type="button" class="lgm-card-benefit" data-open-lg-card-inline>'+svg('card')+'<span>제휴카드 추가할인 가능</span></button>'+
              '<button type="button" class="lgm-cta-desktop" data-quick-consult="'+esc(g.groupId)+'">구독 상담하기</button>'+
            '</div>'
          :'<div class="lgm-price-wrap"><div class="lgm-price-special"><strong>요금 상담</strong></div></div>')+
        '</div>'+
      '</article>';
    }).join('');

    grid.querySelectorAll('img[data-raw]').forEach(im=>{
      bindLgImgFallback(im,im.dataset.raw);
    });

    if(filtered.length>visibleCount){
      moreWrap.hidden=false;
      moreBtn.textContent='제품 더보기 ('+visible.length+' / '+filtered.length+')';
    }else{
      moreWrap.hidden=true;
    }
  }

  function openConsultForGroup(group){
    const p=group.primary;
    const def=getDefaultOfficialOption(p.options);
    const info='LG 구독 특별할인 · '+p.name+' ('+p.sku+')'+(def?' · '+formatOfficialOptSummary(def)+' · 특별할인가':'');
    openConsult(null,info);
  }

  catScroll.addEventListener('click',e=>{
    const btn=e.target.closest('[data-ck]');
    if(!btn)return;
    categoryKey=btn.dataset.ck;
    visibleCount=24;
    renderCategories();
    renderGrid();
  });
  searchInput.addEventListener('input',()=>{
    search=searchInput.value;
    visibleCount=24;
    renderGrid();
  });
  sortSelect.addEventListener('change',()=>{
    sortBy=sortSelect.value;
    visibleCount=24;
    renderGrid();
  });
  helpBtn.addEventListener('click',e=>{
    e.stopPropagation();
    basisTooltipOpen=!basisTooltipOpen;
    tooltipEl.hidden=!basisTooltipOpen;
  });
  document.addEventListener('click',e=>{
    if(basisTooltipOpen&&!e.target.closest('.lgm-date-wrap')){
      basisTooltipOpen=false;
      tooltipEl.hidden=true;
    }
  });
  moreBtn.onclick=()=>{visibleCount+=24;renderGrid();};
  allBtn.onclick=()=>{visibleCount=99999;renderGrid();};
  $('[data-open-lg-card]',node).onclick=()=>openLgCardGuide(null,null);
  $('[data-lgm-quick-consult]',node).onclick=()=>openConsult(null,'LG가전 구독료 매월 특별할인(구독기간 내내) · 빠른 상담 신청 (제품 상담 시 선택)');

  grid.addEventListener('click',e=>{
    if(e.target.closest('.lgm-reset-btn')){
      search='';searchInput.value='';categoryKey='all';sortBy='recommend';sortSelect.value='recommend';visibleCount=24;
      renderCategories();renderGrid();searchInput.focus();return;
    }
    if(e.target.closest('[data-open-lg-card-inline]')){
      e.stopPropagation();
      openLgCardGuide(null,null);
      return;
    }
    const quickBtn=e.target.closest('[data-quick-consult]');
    if(quickBtn){
      e.stopPropagation();
      const g=(officialCatalogState?.groups||[]).find(x=>x.groupId===quickBtn.dataset.quickConsult);
      if(g)openConsultForGroup(g);
      return;
    }
    const card=e.target.closest('.lgm-card[data-gid]');
    if(card){
      const g=(officialCatalogState?.groups||[]).find(x=>x.groupId===card.dataset.gid);
      if(g){activeTrigger=card;openOfficialProduct(g);}
    }
  });
  grid.addEventListener('keydown',e=>{
    if(e.key!=='Enter'&&e.key!==' ')return;
    const card=e.target.closest('.lgm-card[data-gid]');
    if(!card||e.target!==card)return;
    e.preventDefault();
    const g=(officialCatalogState?.groups||[]).find(x=>x.groupId===card.dataset.gid);
    if(g){activeTrigger=card;openOfficialProduct(g);}
  });

  window.addEventListener('message',e=>{
    if(!e.data||typeof e.data!=='object')return;
    if(e.data.type==='LGPLUS_LG_CATALOG'&&e.data.catalog){
      officialCatalogState=e.data.catalog;
      renderCategories();
      renderGrid();
    }else if(e.data.type==='LGPLUS_LG_DETAIL'&&e.data.groupId&&Array.isArray(e.data.detailRows)){
      officialDetailCache.set(e.data.groupId,e.data.detailRows);
      if(activeDetailContext&&activeDetailContext.groupId===e.data.groupId){
        activeDetailContext.applyDetail(e.data.detailRows);
      }
    }
  });

  if(window.parent&&window.parent!==window){
    window.parent.postMessage({type:'LGPLUS_REQUEST_LG_CATALOG'},'*');
  }
}

function toProxiedLgDetailUrl(url){
  if(!url)return '';
  let clean=String(url).trim();
  if(clean.startsWith('//'))clean='https:'+clean;
  if(!clean.includes('lge.co.kr'))return clean;
  const rawTarget=clean.replace(/^https?:\/\//i,'').replace(/^www\.lge\.co\.kr/i,'static.lge.co.kr');
  return 'https://images.weserv.nl/?url='+encodeURIComponent(rawTarget)+'&w=960&output=webp&q=82';
}
function renderDetailSectionHtml(sec){
  if(!sec||!sec.url)return '';
  const isVideo=sec.kind==='video'||/\.(?:mp4|webm)(?:\?|$)/i.test(String(sec.url||''));
  const titleStr=String(sec.title||'').trim();
  const isGeneric=!titleStr||/^(?:제품\s*)?상세\s*안내\s*\d+$/.test(titleStr);
  const headHtml=(!isGeneric||sec.text)
    ?'<figcaption class="lgmd-det-cap">'+
      (!isGeneric?'<h4>'+esc(titleStr)+'</h4>':'')+
      (sec.text?'<p>'+esc(sec.text)+'</p>':'')+
    '</figcaption>'
    :'';
  const mediaHtml=isVideo
    ?'<video src="'+safeSource(sec.url)+'"'+(sec.poster?' poster="'+safeSource(sec.poster)+'"':'')+' controls playsinline muted preload="metadata" data-detail-video></video>'
    :'<img src="'+esc(toProxiedLgDetailUrl(sec.url))+'" alt="'+esc(titleStr||'제품 상세 안내')+'" loading="lazy" decoding="async" referrerpolicy="no-referrer" data-detail-raw="'+esc(sec.url)+'">';
  return '<figure class="lgmd-det-card">'+headHtml+'<div class="lgmd-det-media">'+mediaHtml+'</div>'+(sec.notice?'<p class="lgmd-det-notice">'+esc(sec.notice)+'</p>':'')+'</figure>';
}

function openOfficialProduct(group){
  const content=$('#product-content');
  modal.classList.remove('drawer-modal');
  modal.classList.add('lgm-detail-modal');
  let activeSku=group.primary.sku;
  let defOpt=getDefaultOfficialOption(group.primary.options);
  let selectedMonths=defOpt?defOpt.months:72;
  let selectedCycle=defOpt?(cleanLgLabel(defOpt.careCycle)||'-'):'-';
  let selectedType=defOpt?cleanLgLabel(defOpt.careType):'';
  let detailRows=officialDetailCache.get(group.groupId)||null;
  let picture=0;
  let careInfoOpen=false;
  let showAllDetails=false;

  function getVariant(){
    const summary=(group.variants||[]).find(v=>v.sku===activeSku)||group.primary;
    const detail=detailRows?detailRows.find(d=>d.sku===summary.sku):null;
    return detail?{...summary,...detail}:summary;
  }
  function getGallery(v){
    const raw=(Array.isArray(v.galleryImages)&&v.galleryImages.length>0)
      ?v.galleryImages.filter(g=>g?.url&&g.kind!=='poster').map(g=>({url:g.url,alt:g.alt||v.name,kind:g.kind}))
      :(v.image?[{url:v.image,alt:v.name,kind:'photo'}]:[]);
    return raw;
  }
  function getActiveOption(v){
    const opts=v.options||[];
    const availTypes=[...new Set(opts.filter(o=>o.months===selectedMonths&&(cleanLgLabel(o.careCycle)||'-')===selectedCycle).map(o=>cleanLgLabel(o.careType)).filter(Boolean))];
    return opts.find(o=>o.months===selectedMonths&&(cleanLgLabel(o.careCycle)||'-')===selectedCycle&&(availTypes.length===0||cleanLgLabel(o.careType)===selectedType))||getDefaultOfficialOption(opts);
  }
  function isMonthPopular(v,m){
    return Boolean((v.options||[]).some(o=>o.months===m&&o.isPopular));
  }
  function isCyclePopular(v,cyc){
    return Boolean((v.options||[]).some(o=>o.months===selectedMonths&&(cleanLgLabel(o.careCycle)||'-')===cyc&&o.isPopular));
  }
  function isTypePopular(v,tp){
    return Boolean((v.options||[]).some(o=>o.months===selectedMonths&&(cleanLgLabel(o.careCycle)||'-')===selectedCycle&&cleanLgLabel(o.careType)===tp&&o.isPopular));
  }

  function renderDrawer(resetScroll=false){
    const prevScrollEl=$('.lgmd-scroll',content);
    const savedScrollTop=resetScroll?0:(prevScrollEl?prevScrollEl.scrollTop:0);
    const v=getVariant();
    const gallery=getGallery(v);
    if(picture>=gallery.length)picture=0;
    const opts=v.options||[];
    const availMonths=[60,72].filter(m=>opts.some(o=>o.months===m));
    if(availMonths.length&&!availMonths.includes(selectedMonths))selectedMonths=availMonths[0];
    const availCycles=[...new Set(opts.filter(o=>o.months===selectedMonths).map(o=>cleanLgLabel(o.careCycle)||'-'))];
    if(availCycles.length&&!availCycles.includes(selectedCycle))selectedCycle=availCycles[0];
    const availTypes=[...new Set(opts.filter(o=>o.months===selectedMonths&&(cleanLgLabel(o.careCycle)||'-')===selectedCycle).map(o=>cleanLgLabel(o.careType)).filter(Boolean))];
    if(availTypes.length&&!availTypes.includes(selectedType))selectedType=availTypes[0];

    const curOpt=getActiveOption(v);
    const normalFee=curOpt?Number(curOpt.normalMonthly||0):0;
    const termMonths=curOpt?Number(curOpt.months||selectedMonths):selectedMonths;
    const termYears=termMonths/12;
    const normalTotal=normalFee*termMonths;
    const allSpecs=[
      {name:'모델명',value:v.sku},
      {name:'제품 분류',value:v.categoryName||'-'},
      ...(v.colorName&&v.colorName!=='기본'?[{name:'색상',value:v.colorName}]:[]),
      ...(Array.isArray(v.specifications)?v.specifications:[])
    ];
    const allDetailSections=Array.isArray(v.detailSections)?v.detailSections:[];
    const visibleDetailSections=showAllDetails?allDetailSections:allDetailSections.slice(0,4);
    const officialDetailUrl=assetUrl(v.overviewUrl||v.officialUrl||'');

    const curImg=gallery[picture];
    const curIsScene=Boolean(curImg&&isInteriorImageUrl(curImg.url,curImg.kind));
    const mainSrc=curImg?getOptimizedLgImageUrl(curImg.url,'full'):'';

    content.innerHTML=
      '<div class="lgmd-topbar">'+
        '<span class="lgmd-topbar-label">LG전자 공식 베스트 구독 · 매월 특별할인(구독기간 내내)</span>'+
        '<button type="button" class="lgmd-close" data-drawer-close aria-label="제품 상세 닫기">'+svg('close')+'</button>'+
      '</div>'+
      '<div class="lgmd-scroll">'+
        '<div class="lgmd-grid">'+
          '<div class="lgmd-gallery-col">'+
            '<div class="lgmd-stage'+(curIsScene?' is-scene':'')+'">'+
              (mainSrc?'<img src="'+esc(mainSrc)+'" alt="'+esc(curImg.alt||v.name)+'" referrerpolicy="no-referrer" data-raw="'+esc(curImg.url)+'">':'<span class="photo-unavailable">제품 사진 준비 중</span>')+
              (gallery.length>1?
                '<button type="button" class="lgmd-nav is-prev" data-prev aria-label="이전 사진">'+svg('left')+'</button>'+
                '<button type="button" class="lgmd-nav is-next" data-next aria-label="다음 사진">'+svg('right')+'</button>'
              :'')+
              (gallery.length>0?'<span class="lgmd-counter">'+(detailRows?(picture+1)+' / '+gallery.length:'이미지 확인 중...')+'</span>':'')+
            '</div>'+
            (gallery.length>1?
              '<div class="lgmd-thumbs">'+gallery.slice(0,8).map((g,i)=>{
                const isSc=isInteriorImageUrl(g.url,g.kind);
                return '<button type="button" class="lgmd-thumb'+(i===picture?' is-active':'')+(isSc?' is-scene':'')+'" data-idx="'+i+'" aria-label="사진 '+(i+1)+'"><img loading="lazy" referrerpolicy="no-referrer" src="'+esc(getOptimizedLgImageUrl(g.url,'thumb'))+'" data-raw="'+esc(g.url)+'" alt=""></button>';
              }).join('')+'</div>'
            :'')+
          '</div>'+
          '<div class="lgmd-info-col">'+
            '<div class="lgmd-header">'+
              '<div class="lgmd-eyebrow">'+(v.releaseYear?esc(v.releaseYear)+'년 출시 · ':'')+esc(v.categoryName||'베스트 구독')+'</div>'+
              '<h2 id="product-title" class="lgmd-title">'+esc(v.name)+'</h2>'+
              '<p class="lgmd-sku-line">'+(v.meta?esc(v.meta)+' / ':'')+esc(v.sku)+'</p>'+
            '</div>'+

            '<section class="lgmd-card">'+
              '<div class="lgmd-card-head"><h3>옵션 선택</h3><button type="button" class="lgmd-info-ico" data-toggle-care aria-label="옵션 안내">'+svg('info')+'</button></div>'+
              '<div class="lgmd-opt-rows">'+
                ((group.variants||[]).length>1?
                  '<div class="lgmd-opt-row"><span class="lgmd-opt-key">색상</span><div class="lgmd-color-list">'+
                    group.variants.map(cv=>'<button type="button" class="lgmd-color-btn'+(cv.sku===activeSku?' is-active':'')+'" data-vsku="'+esc(cv.sku)+'"><span class="lgm-swatch" style="background:'+esc(cv.colorHex||'#d1d5db')+'"></span>'+esc(cv.colorName||cv.sku)+'</button>').join('')+
                  '</div></div>'
                :(v.colorName&&v.colorName!=='기본'?
                  '<div class="lgmd-opt-row"><span class="lgmd-opt-key">색상</span><span class="lgmd-color-static"><span class="lgm-swatch" style="background:'+esc(v.colorHex||'#d1d5db')+'"></span>'+esc(v.colorName)+'</span></div>'
                :''))+
                (availMonths.length?
                  '<div class="lgmd-opt-row"><span class="lgmd-opt-key">계약 기간</span><div class="lgmd-seg">'+
                    availMonths.map(m=>'<button type="button" class="lgmd-seg-btn'+(m===selectedMonths?' is-active':'')+'" data-months="'+m+'"><span>'+(m/12)+'년</span>'+(isMonthPopular(v,m)?'<em>인기</em>':'')+'</button>').join('')+
                  '</div></div>'
                :'')+
                (availCycles.length&&!(availCycles.length===1&&availCycles[0]==='-')?
                  '<div class="lgmd-opt-row"><span class="lgmd-opt-key">케어 주기</span><div class="lgmd-seg is-wrap">'+
                    availCycles.map(cyc=>'<button type="button" class="lgmd-seg-btn'+(cyc===selectedCycle?' is-active':'')+'" data-cycle="'+esc(cyc)+'"><span>'+esc(formatCycleLabel(cyc))+'</span>'+(isCyclePopular(v,cyc)?'<em>인기</em>':'')+'</button>').join('')+
                  '</div></div>'
                :'')+
                (availTypes.length?
                  '<div class="lgmd-opt-row"><span class="lgmd-opt-key">케어 유형</span><div class="lgmd-seg is-wrap">'+
                    availTypes.map(tp=>'<button type="button" class="lgmd-seg-btn'+(tp===selectedType?' is-active':'')+'" data-type="'+esc(tp)+'"><span>'+esc(tp)+'</span>'+(isTypePopular(v,tp)?'<em>인기</em>':'')+'</button>').join('')+
                  '</div></div>'
                :'')+
              '</div>'+
              '<div class="lgmd-care-link-row"><button type="button" class="lgmd-care-link" data-toggle-care>케어서비스 상세 안내 '+svg('info')+'</button></div>'+
              (careInfoOpen?
                '<div class="lgmd-care-box"><strong>방문/자가관리 케어서비스 안내</strong><p>방문관리는 LG전자 본사 공인 케어 매니저가 주기별로 방문해 점검·세척·소모품 교체를 진행합니다. 자가관리는 정기적으로 필터·소모품을 배송받아 간편하게 관리하는 방식입니다.</p></div>'
              :'')+
            '</section>'+

            '<section class="lgmd-card">'+
              '<div class="lgmd-card-head"><h3>월 구독료</h3></div>'+
              (curOpt?
                '<div class="lgmd-fee-list">'+
                  '<div class="lgmd-fee-normal"><span>정가 (일반회원가)</span><del>월 '+money(normalFee)+'</del></div>'+
                  '<div class="lgmd-fee-special"><span class="lgmd-fee-special-l">효원 회원 혜택<span class="lgmd-pill-pink">구독기간 내내</span></span><strong>특별할인가</strong></div>'+
                '</div>'+
                '<div class="lgmd-benefit-panel">'+
                  '<div class="lgmd-benefit-top"><strong>제휴카드 추가할인 가능</strong><span>실적 조건 충족 시</span></div>'+
                  '<p class="lgmd-benefit-desc">전월 이용실적 및 자동납부 조건 충족 시 카드사 청구서에서 추가 할인됩니다. (연회비 별도)</p>'+
                  '<button type="button" class="lgmd-card-guide-btn" data-card-inline>'+svg('card')+'<span>제휴카드 안내</span></button>'+
                '</div>'
              :'<div class="lgmd-fee-special"><span>월 구독료</span><strong>상담 안내</strong></div>')+
            '</section>'+

            (curOpt?
              '<section class="lgmd-card">'+
                '<div class="lgmd-card-head"><h3>총 금액 안내</h3><span class="lgmd-term-sub">'+termYears+'년 계약 ('+termMonths+'회)</span></div>'+
                '<div class="lgmd-total-dark">'+
                  '<div class="lgmd-bar-group">'+
                    '<div class="lgmd-bar-row"><span>정가 구독 총 요금</span><strong>'+money(normalTotal)+'</strong></div>'+
                    '<div class="lgmd-bar-track"><div class="lgmd-bar-fill is-gray"></div></div>'+
                  '</div>'+
                  '<div class="lgmd-bar-group">'+
                    '<div class="lgmd-bar-row is-gold"><span>효원 회원 특별혜택 적용</span><strong>특별할인가</strong></div>'+
                    '<div class="lgmd-bar-track"><div class="lgmd-bar-fill is-gold"></div></div>'+
                  '</div>'+
                  '<p class="lgmd-total-note">※ 제휴카드 추가할인 가능 · 추가 구독료는 효원 납입금과 별도이며 대상 제품 최대 2대까지 적용됩니다.</p>'+
                '</div>'+
              '</section>'
            :'')+
          '</div>'+
        '</div>'+

        '<div class="lgmd-full-sections">'+
          '<section class="lgmd-card lgmd-specs-section">'+
            '<div class="lgmd-card-head"><h3>제품 스펙</h3><span class="lgmd-spec-pill">'+(detailRows?'총 '+allSpecs.length+'개 항목':'스펙 불러오는 중...')+'</span></div>'+
            '<div class="lgmd-spec-grid">'+
              allSpecs.map(sp=>'<div class="lgmd-spec-row"><span class="lgmd-spec-k">'+esc(sp.name)+'</span><span class="lgmd-spec-v">'+esc(sp.value)+'</span></div>').join('')+
            '</div>'+
          '</section>'+

          '<section class="lgmd-card lgmd-detail-section">'+
            '<div class="lgmd-detail-head">'+
              '<div><h3>제품 상세 안내'+(allDetailSections.length?' ('+allDetailSections.length+'개)':'')+'</h3><p>LG전자 · '+esc(v.sku)+' | 연출 이미지의 색상과 세부 구성은 선택한 모델과 다를 수 있습니다.</p></div>'+
              (officialDetailUrl?'<a class="lgmd-official-link" href="'+esc(officialDetailUrl)+'" target="_blank" rel="noopener noreferrer">LG 공식 원문 보기 ↗</a>':'')+
            '</div>'+
            (!detailRows
              ?'<div class="lgmd-det-loading"><div class="lgmd-det-skel-title"></div><div class="lgmd-det-skel-box"></div><p>제품 상세 안내를 불러오는 중입니다...</p></div>'
              :(allDetailSections.length>0
                ?'<div class="lgmd-det-list">'+visibleDetailSections.map(renderDetailSectionHtml).join('')+'</div>'+
                  (allDetailSections.length>4
                    ?'<div class="lgmd-det-more-wrap"><button type="button" class="lgmd-det-more-btn" data-toggle-details>'+(showAllDetails?'제품 상세 접기 ▲':'제품 상세 더보기 (+'+(allDetailSections.length-4)+'개) ▼')+'</button></div>'
                    :'')
                :'<div class="lgmd-det-empty"><p>이 모델의 상세 이미지가 아직 준비되지 않았습니다.</p>'+(officialDetailUrl?'<a class="lgmd-det-empty-btn" href="'+esc(officialDetailUrl)+'" target="_blank" rel="noopener noreferrer">LG 공식 상세페이지 보기 ↗</a>':'')+'</div>'))+
          '</section>'+
        '</div>'+
      '</div>'+
      '<div class="lgmd-sticky-bar">'+
        '<div class="lgmd-sticky-price">'+
          (curOpt?'<span class="lgmd-st-normal">정가 <del>월 '+money(normalFee)+'</del></span><strong class="lgmd-st-special">특별할인가</strong>':'<strong class="lgmd-st-special">상담 안내</strong>')+
        '</div>'+
        '<button type="button" class="lgmd-sticky-cta" data-drawer-consult>이 제품으로 상담하기</button>'+
      '</div>';

    content.querySelectorAll('img[data-raw]').forEach(im=>bindLgImgFallback(im,im.dataset.raw));
    content.querySelectorAll('img[data-detail-raw]').forEach(im=>{
      const raw=im.dataset.detailRaw;
      im.addEventListener('error',function onDetErr(){
        if(im.src.includes('images.weserv.nl')&&raw){
          im.src=toStaticLgImageUrl(raw);
        }else{
          im.removeEventListener('error',onDetErr);
          const fig=im.closest('.lgmd-det-card');
          if(fig)fig.remove();
        }
      });
    });
    content.querySelectorAll('video[data-detail-video]').forEach(vd=>{
      vd.addEventListener('error',()=>{
        const fig=vd.closest('.lgmd-det-card');
        if(fig)fig.remove();
      },{once:true});
    });
    const toggleDetBtn=$('[data-toggle-details]',content);
    if(toggleDetBtn)toggleDetBtn.onclick=()=>{showAllDetails=!showAllDetails;renderDrawer(false);};
    const nextScrollEl=$('.lgmd-scroll',content);
    if(nextScrollEl&&savedScrollTop>0)nextScrollEl.scrollTop=savedScrollTop;
    $('[data-drawer-close]',content).onclick=()=>closeDialog(modal);
    const prevBtn=$('[data-prev]',content), nextBtn=$('[data-next]',content);
    if(prevBtn)prevBtn.onclick=()=>{picture=(picture-1+gallery.length)%gallery.length;renderDrawer(false);};
    if(nextBtn)nextBtn.onclick=()=>{picture=(picture+1)%gallery.length;renderDrawer(false);};
    content.querySelectorAll('.lgmd-thumb').forEach(b=>b.onclick=()=>{picture=Number(b.dataset.idx);renderDrawer(false);});
    content.querySelectorAll('[data-toggle-care]').forEach(b=>b.onclick=()=>{careInfoOpen=!careInfoOpen;renderDrawer(false);});
    content.querySelectorAll('[data-vsku]').forEach(b=>b.onclick=()=>{
      activeSku=b.dataset.vsku;picture=0;showAllDetails=false;
      const nv=getVariant();const nd=getDefaultOfficialOption(nv.options);
      if(nd){selectedMonths=nd.months;selectedCycle=cleanLgLabel(nd.careCycle)||'-';selectedType=cleanLgLabel(nd.careType);}
      renderDrawer(true);
    });
    content.querySelectorAll('[data-months]').forEach(b=>b.onclick=()=>{selectedMonths=Number(b.dataset.months);renderDrawer(false);});
    content.querySelectorAll('[data-cycle]').forEach(b=>b.onclick=()=>{selectedCycle=b.dataset.cycle;renderDrawer(false);});
    content.querySelectorAll('[data-type]').forEach(b=>b.onclick=()=>{selectedType=b.dataset.type;renderDrawer(false);});
    const inlineCard=$('[data-card-inline]',content);
    if(inlineCard)inlineCard.onclick=()=>openLgCardGuide(v,curOpt);
    $('[data-drawer-consult]',content).onclick=()=>{
      const summaryOpt=curOpt?formatOfficialOptSummary(curOpt)+' · 특별할인가':'요금 상담';
      openConsult(null,'LG 구독 특별할인 · '+v.name+' ('+v.sku+')'+(v.colorName?' · '+v.colorName:'')+' · '+summaryOpt);
    };
  }

  activeDetailContext={
    groupId:group.groupId,
    applyDetail(rows){
      detailRows=rows;
      renderDrawer(false);
    }
  };
  modal.addEventListener('close',()=>{
    modal.classList.remove('lgm-detail-modal');
    if(activeDetailContext?.groupId===group.groupId)activeDetailContext=null;
  },{once:true});

  renderDrawer(true);
  showDialog(modal);

  if(!detailRows&&window.parent&&window.parent!==window){
    window.parent.postMessage({type:'LGPLUS_REQUEST_LG_DETAIL',groupId:group.groupId,fallbackSku:group.primary.sku},'*');
  }
}
function openProduct(p,type){
  const content=$('#product-content'),isPackage=type==='package';
  modal.classList.remove('lgm-detail-modal');
  const images=[...new Set([p.image,...(p.images||[])].filter(Boolean))];
  if(isPackage){
    modal.classList.add('drawer-modal');
    const m=pkgMeta[p.accounts]||pkgMeta[1];
    const baseRows=[{name:'제품명',value:p.name},{name:'모델명',value:p.model},{name:'제조사/브랜드',value:p.brand},{name:'카테고리',value:p.category}];
    const specRows=[...baseRows,...(p.specs||[])];
    content.innerHTML='<div class="drawer-top-bar"><span>SPECIAL 299 COLLECTION · 60패키지</span><button type="button" class="icon-button" data-drawer-close aria-label="제품 상세 닫기">'+svg('close')+'</button></div>'+
      '<div class="drawer-badges"><span class="drawer-acc-badge">'+esc(m.full)+'</span><span class="drawer-cat-badge">'+esc(p.category)+'</span>'+(p.tag?'<span class="drawer-label-badge">'+esc(p.tag)+'</span>':'')+'</div>'+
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
  content.innerHTML='<div class="drawer-top-bar"><span>LG전자 추가 구독 · 매월 특별할인(구독기간 내내)</span><button type="button" class="icon-button" data-drawer-close aria-label="제품 상세 닫기">'+svg('close')+'</button></div>'+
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
    priceBox.innerHTML=
      priceLine('정가 (일반 월 구독료)','<del>'+money(currentOption.base)+'</del>')+
      priceLine('효원회원 혜택 (구독기간 내내)','<b>특별할인가</b>')+
      '<div class="price-card-sep"></div>'+
      priceLine('제휴카드 추가할인 가능 <button type="button" class="card-inline-btn">카드 안내</button>','<span class="card-disc-amt">실적 조건 충족 시</span>');
    const inlineBtn=$('.card-inline-btn',priceBox);
    if(inlineBtn)inlineBtn.onclick=()=>openLgCardGuide(p,currentOption);
  };
  $('select',selector).onchange=e=>{currentOption=options[Number(e.target.value)];update();};update();
  note.textContent='선택한 약정·관리 옵션 기준입니다. 추가 구독료는 효원 납입금과 별도이며 대상 제품 최대 2대까지 구독기간 내내 특별할인이 적용됩니다.';
  $('.primary-btn',content).onclick=()=>{
    const info='LG 추가 구독 · '+p.name+' ('+p.model+') · '+(currentOption?describeOption(currentOption)+' · 특별할인가':'요금 상담');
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
  const render=()=>{
    const liveCards=(officialCatalogState&&Array.isArray(officialCatalogState.cards))
      ?officialCatalogState.cards.filter(c=>c.validityYears===term)
      :[];
    const list=liveCards.length
      ?liveCards.map(c=>({
          company:c.cardCompany,
          name:c.cardName,
          applyType:c.issuanceType||'상담신청',
          url:c.officialUrl||'',
          img:getOfficialCardImageUrl(c),
          features:Array.isArray(c.spendIncluded)&&c.spendIncluded.length?c.spendIncluded.slice(0,2):['전월 실적 조건 충족 시 청구할인'],
          tiers:(c.tiers||[]).map(t=>[(t.minSpend/10000)+'만원 이상','월 '+money(t.totalDiscount)+' 할인']),
          period:c.validityYears+'년',
          fee:c.annualFeeText||'-',
          feeNote:c.brandNote||'',
          ars:'구독 상담 시 안내',
          tel:''
        }))
      :cardData[term];
    body.innerHTML=
      '<div class="cg-tabs" role="tablist" aria-label="카드 유효기간 선택">'+
        '<button type="button" role="tab" data-term="7" aria-selected="'+(term===7)+'">카드 유효기간 7년 (72개월)</button>'+
        '<button type="button" role="tab" data-term="5" aria-selected="'+(term===5)+'">카드 유효기간 5년 (60개월)</button>'+
      '</div>'+
      '<div class="cg-table-wrap"><table class="cg-table"><thead><tr><th>제휴카드</th>'+
      list.map((c,i)=>'<th><span class="cg-badge '+(String(c.applyType).includes('간편')?'is-easy':'')+'">'+esc(c.applyType)+'</span>'+
        (c.img
          ?'<a class="cg-card-img-wrap" href="'+esc(c.url||'#')+'" target="_blank" rel="noopener"><img src="'+esc(c.img)+'" alt="'+esc(c.company+' '+c.name)+'" referrerpolicy="no-referrer"><small>'+esc(c.company)+'</small><strong>'+esc(c.name)+'</strong></a>'
          :'<a class="cg-card-art" href="'+esc(c.url||'#')+'" target="_blank" rel="noopener"><small>'+esc(c.company)+'</small><strong>'+esc(c.name)+' ›</strong></a>')+
        '<div class="cg-card-btns">'+(c.url?'<a class="cg-link-btn" href="'+esc(c.url)+'" target="_blank" rel="noopener">공홈 안내 · 신청 ↗</a>':'')+'<button type="button" class="cg-apply-btn" data-card-idx="'+i+'">상담으로 신청</button></div></th>').join('')+
      '</tr></thead><tbody>'+
      '<tr><th>주요 특징</th>'+list.map(c=>'<td>'+c.features.map(f=>'<div>'+esc(f)+'</div>').join('')+'</td>').join('')+'</tr>'+
      '<tr><th>전월실적별<br>최대 할인혜택</th>'+list.map(c=>'<td>'+c.tiers.map(([t,v])=>'<div class="cg-tier"><small>'+esc(t)+'</small><strong>'+esc(v)+'</strong></div>').join('')+'</td>').join('')+'</tr>'+
      '<tr><th>할인 기간<br><small>(최소 실적)</small></th>'+list.map(c=>'<td><strong>'+esc(c.period)+'</strong></td>').join('')+'</tr>'+
      '<tr><th>연회비</th>'+list.map(c=>'<td><strong>'+esc(c.fee)+'</strong>'+(c.feeNote?'<div class="cg-note">'+esc(c.feeNote)+'</div>':'')+'</td>').join('')+'</tr>'+
      '<tr><th>발급 안내</th>'+list.map(c=>'<td>'+(c.tel?'<a class="cg-ars-link" href="tel:'+c.tel+'">'+esc(c.ars)+'</a>':'<span>'+esc(c.ars)+'</span>')+'</td>').join('')+'</tr>'+
      '</tbody></table></div>'+
      '<p class="cg-footnote">※ 제휴카드 청구요금 할인은 전월 이용실적 및 자동납부 등록 조건 충족 시 카드사 청구서에서 자동 차감됩니다. 간편신청 카드는 구독 상담 신청 시 함께 발급 안내를 도와드립니다.</p>';

    body.querySelectorAll('[data-term]').forEach(b=>b.onclick=()=>{term=Number(b.dataset.term);render();});
    body.querySelectorAll('.cg-apply-btn').forEach(b=>b.onclick=()=>{
      const c=list[Number(b.dataset.cardIdx)];
      const prodPart=product?' · 관심 제품: '+product.name+' ('+(product.sku||product.model||'')+')':'';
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
    const render=()=>{const o=tower.options[Number(select.value)];$('.bundle-lines',area).innerHTML='<div class="price-line"><span>효원 '+fridge.accounts+'구좌 월 납입액</span><strong>'+money(fridge.monthly)+'</strong></div><div class="price-line"><span>LG 월 구독료</span><span><del>'+money(o.base)+'</del> <strong>특별할인가</strong></span></div>';};
    select.onchange=render;render();
    $('.primary-btn',area).onclick=()=>{const o=tower.options[Number(select.value)];openConsult(null,'결합 냉장고 '+fridge.model+' ('+fridge.accounts+'구좌, 월 '+money(fridge.monthly)+') + 추가 구독 워시타워 '+tower.model+' ('+describeOption(o)+', 특별할인가)');};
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
