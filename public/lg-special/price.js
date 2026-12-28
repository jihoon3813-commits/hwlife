'use strict';
(()=>{
 let token=location.hash.slice(1);
 history.replaceState(null,'',location.pathname);
 const form=document.getElementById('verify'),status=document.getElementById('result');
 const pin=document.getElementById('digits'),offers=document.getElementById('offers'),list=document.getElementById('list');
 const invalid=()=>{token='';list.replaceChildren();offers.hidden=true;form.hidden=true;
   form.parentElement.hidden=false;status.textContent='사용할 수 없는 링크입니다. 받은 문자를 확인하거나 새 안내를 신청해 주세요.'};
 if(!/^[-_a-zA-Z0-9]{32}$/.test(token))return invalid();
 window.addEventListener('pagehide',()=>{pin.value='';invalid()});
 const add=(parent,tag,copy)=>{const e=document.createElement(tag);e.textContent=copy;parent.append(e)};
 const krw=v=>Number(v).toLocaleString('ko-KR')+'원';
 form.onsubmit=async event=>{
   event.preventDefault();
   const btn=form.querySelector('button');if(btn.disabled||!token)return;
   btn.disabled=true;status.textContent='확인 중입니다.';
   try{
    const r=await fetch('/api/lg-special',{method:'POST',cache:'no-store',redirect:'error',
     headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:'price',token,last4:pin.value}),signal:AbortSignal.timeout(15000)});
    if(r.status===410)return invalid();
    if(r.status===403){pin.value='';status.textContent='번호를 다시 확인해 주세요. 다섯 번 틀리면 링크가 잠깁니다.';pin.focus();return}
    if(r.status===409){status.textContent='현재 확인할 수 있는 대표 모델이 없습니다. 상담 시 별도로 안내해 드리겠습니다.';return}
    if(!r.ok)throw Error();
    const data=await r.json();
    if(!Array.isArray(data.rows)||!data.rows.length)throw Error();
    token='';pin.value='';form.parentElement.hidden=true;offers.hidden=false;
    for(const item of data.rows){
      const a=document.createElement('article');
      add(a,'small',item.category+' · '+item.model);
      add(a,'h3',item.name);
      add(a,'small',item.months+'개월'+(item.care?' · '+item.care:''));
      add(a,'p','정상 구독료 월 '+krw(item.regular));
      add(a,'strong','회원할인가 월 '+krw(item.member));list.append(a);
    }
   }catch{status.textContent='결과를 불러오지 못했습니다. 다시 확인해 주세요.'}
   finally{btn.disabled=false}
 };
})();
