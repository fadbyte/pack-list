/* PackList UI. Rendering and events; all data rules live in store.js (PackStore). */
(function(){
'use strict';
var S=window.PackStore;
var mem={}; // in-memory fallback when localStorage is unavailable
var storage=(function(){try{var ls=window.localStorage;return ls}catch(e){return {getItem:function(k){return k in mem?mem[k]:null},setItem:function(k,v){mem[k]=String(v)}}}})();
var state=S.load(storage).state;
function save(){S.save(storage,state)}
var TYPES=S.TYPES,SECS=S.SECS,dm=S.dm,dmy=S.dmy,tlabel=S.tlabel,slabel=S.slabel;
function trip(){return S.trip(state)}
function active(it,t){return S.active(it,t)}
function stats(t){return S.stats(state,t)}
function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}

var $=function(id){return document.getElementById(id)};
var I={
 plane:'<svg viewBox="0 0 24 24" aria-hidden="true"><path transform="rotate(90 12 12)" d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5z"/></svg>',
 chev:'<svg class="chev" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5"/></svg>',
 check:'<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.3 5 8.8l4.5-5.3"/></svg>',
 more:'<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="4" cy="10" r="1.6"/><circle cx="10" cy="10" r="1.6"/><circle cx="16" cy="10" r="1.6"/></svg>',
 tailUD:'<svg class="tail" viewBox="0 0 10 14" aria-hidden="true"><path d="M2.5 5 5 2.5 7.5 5M2.5 9 5 11.5 7.5 9"/></svg>'
};

/* ---------- render ---------- */
function renderTrips(){
  $('trips').innerHTML=state.trips.map(function(t){return '<button class="tpill" data-trip="'+esc(t.id)+'" aria-pressed="'+(t.id===state.activeTrip)+'">'+esc(t.to)+' \u00b7 '+dm(t.leave)+'</button>'}).join('')+'<button class="tpill add" id="newTrip">+ Trip</button>';
}
function renderPass(){
  var t=trip(),s=stats(t),pct=s.tot?Math.round(s.done/s.tot*100):0;
  var types=t.types.map(tlabel);
  var sum=(types.length?types.join(' \u00b7 ')+' \u00b7 ':'No trip types \u00b7 ')+s.off+' off';
  $('pass').innerHTML=
  '<div class="pass-main"><div class="route"><div class="city">'+esc(t.from)+'</div><div class="line">'+I.plane+'</div><div class="city" style="text-align:right">'+esc(t.to)+'</div></div>'+
  '<div class="meta"><b>'+S.when(t)+'</b><span>'+S.range(t.leave,t.ret)+'</span></div>'+
  '<div class="bar" role="progressbar" aria-label="Packed" aria-valuemin="0" aria-valuemax="'+s.tot+'" aria-valuenow="'+s.done+'"><i style="width:'+pct+'%"></i></div>'+
  '<div class="prog" id="progLabel">'+s.done+' of '+s.tot+' packed \u00b7 '+s.left+' left</div></div>'+
  '<div class="perf"></div>'+
  '<button class="foot" id="editTrip"><span>'+esc(sum)+'</span><span class="edit">Edit trip</span></button>';
  $('miniT').textContent=t.to;$('miniP').textContent=s.done+' of '+s.tot+' packed';$('miniF').style.width=pct+'%';
}
function rowHtml(it,t,showSec){
  var tags='';
  if(it.door&&!showSec)tags+='<span class="tag-door">Door</span>';
  if(showSec)tags+='<span class="sec-name">'+esc(slabel(it.sec))+'</span>';
  else if(t.forced[it.id]&&it.types.length)tags+='<span class="tag-t">Added</span>';
  else if(it.types.length)tags+='<span class="tag-t">'+esc(it.types.map(tlabel).join(' \u00b7 '))+'</span>';
  var on=!!t.checked[it.id];
  return '<div class="row'+(on?' done':'')+'" data-id="'+esc(it.id)+'"><button class="rmain" data-toggle="'+esc(it.id)+'" role="checkbox" aria-checked="'+on+'"><span class="chk"><i>'+I.check+'</i></span><span class="lbl">'+esc(it.name)+'</span>'+(tags?'<span class="tags">'+tags+'</span>':'')+'</button><button class="more" data-edit="'+esc(it.id)+'" aria-label="Edit '+esc(it.name)+'">'+I.more+'</button></div>';
}
function renderList(){
  var t=trip(),f=state.filter,out='';
  if(f==='door'){
    var d=S.doorItems(state,t),sorted=[];
    SECS.forEach(function(sc){d.forEach(function(it){if(it.sec===sc[0])sorted.push(it)})});
    d.forEach(function(it){if(sorted.indexOf(it)<0)sorted.push(it)});
    var got=sorted.filter(function(it){return t.checked[it.id]}).length;
    out='<section class="sec doorcard"><div class="sh" style="cursor:default"><span>Grab on the way out</span><span class="r num">'+got+' of '+sorted.length+'</span></div><div class="doorintro">Last things into the bag before you lock the door.</div><div class="card">'+(sorted.length?sorted.map(function(it){return rowHtml(it,t,true)}).join(''):'<div class="empty">Nothing to grab at the door.</div>')+'</div></section>';
    $('list').innerHTML=out;return;
  }
  SECS.forEach(function(sc){
    var all=state.items.filter(function(it){return it.sec===sc[0]&&active(it,t)});
    if(!all.length)return;
    var left=all.filter(function(it){return !t.checked[it.id]}).length;
    var shown=f==='todo'?all.filter(function(it){return !t.checked[it.id]}):all;
    if(f==='todo'&&!shown.length)return;
    var closed=!!state.collapsed[sc[0]];
    out+='<section class="sec'+(closed?' closed':'')+'" data-sec="'+sc[0]+'"><button class="sh" data-collapse="'+sc[0]+'" aria-expanded="'+(!closed)+'"><span>'+esc(sc[1])+'</span><span class="r num">'+(left?left+' left':'<em>All packed</em>')+I.chev+'</span></button><div class="card">'+shown.map(function(it){return rowHtml(it,t,false)}).join('')+'</div></section>';
  });
  if(f==='todo'&&!out)out='<section class="sec"><div class="card"><div class="empty">Everything is packed.</div></div></section>';
  var off=S.offItems(state,t);
  if(off.length){
    out+='<section class="sec not'+(state.notOpen?'':' closed')+'"><button class="sh nsum" id="notBtn" aria-expanded="'+state.notOpen+'"><span>Not on this trip <span class="tot num">('+off.length+')</span></span><span class="r">'+I.chev+'</span></button><div class="card">'+
    off.map(function(it){var tl=it.types.map(tlabel).join(', ');return '<div class="nrow"><div class="nl"><b>'+esc(it.name)+'</b><small>'+esc(slabel(it.sec)+(it.types.length&&tl!==slabel(it.sec)?' \u00b7 '+tl:''))+'</small></div><button class="inc" data-include="'+esc(it.id)+'" aria-label="Include '+esc(it.name)+'">Include</button></div>'}).join('')+'</div></section>';
  }
  $('list').innerHTML=out;
}
function renderSeg(){
  var idx={all:0,todo:1,door:2}[state.filter];$('seg').dataset.i=idx;
  [].forEach.call($('seg').querySelectorAll('button'),function(b){b.setAttribute('aria-selected',b.dataset.f===state.filter)});
}
function render(){renderTrips();renderPass();renderSeg();renderList();onScroll()}

/* ---------- sticky ---------- */
var tick=false;
function updateSticky(){
    tick=false;
    var mh=$('mini').offsetHeight,top=$('fbar').getBoundingClientRect().top;
    var on=window.scrollY>2&&top<=mh+1;
    $('mini').classList.toggle('on',on);$('mini').setAttribute('aria-hidden',!on);
    $('fbar').classList.toggle('stuck',on);
}
var settleT=0;
function onScroll(){
  if(!tick){tick=true;requestAnimationFrame(updateSticky)}
  clearTimeout(settleT);settleT=setTimeout(updateSticky,90); // final check once scrolling has settled
}
window.addEventListener('scroll',onScroll,{passive:true});window.addEventListener('resize',onScroll);
// WebKit can fire 'scroll' before the new offset is readable; re-check when scrolling settles
if('onscrollend' in window)window.addEventListener('scrollend',updateSticky,{passive:true});

/* ---------- sheets: stacked layers, background inert, focus in/out ---------- */
var stack=[];
function opener(){var a=document.activeElement;if(!a||a===document.body)return null;
  if(a.id)return '#'+a.id;
  var ks=['edit','trip','include','toggle','collapse','f'];for(var i=0;i<ks.length;i++){var k=ks[i];if(a.dataset&&a.dataset[k]!==undefined)return '[data-'+k+'="'+String(a.dataset[k]).replace(/"/g,'\\"')+'"]'}
  return null}
function syncInert(){
  var top=stack.length?$(stack[stack.length-1].id):null;
  [].forEach.call(document.body.children,function(el){if(el.tagName==='SCRIPT')return;el.inert=!!top&&el!==top});
}
/* Android back (Nora OQ-9): each open sheet owns one history entry. System back pops it and closes the
   top-most sheet; closing any other way removes the entry with one batched history.go(-n). */
var backDebt=0,ignorePops=0,backTimer=0;
function payBack(){backTimer=0;if(!backDebt)return;var n=backDebt;backDebt=0;ignorePops++;history.go(-n)}
window.addEventListener('popstate',function(){
  if(ignorePops>0){ignorePops--;return}
  if(stack.length)closeLayer(stack[stack.length-1].id,true);
});
if(history.state&&history.state.packSheet)history.replaceState(null,''); // reload never reopens a sheet
function openLayer(id){
  stack=stack.filter(function(x){return x.id!==id});
  stack.push({id:id,from:opener()});
  try{history.pushState({packSheet:id},'')}catch(e){}
  var ly=$(id),sh=ly.querySelector('.sheet');
  sh.style.transform='';sh.style.transition='';
  ly.classList.add('open');document.body.classList.add('lock');sh.scrollTop=0;syncInert();
  sh.setAttribute('tabindex','-1');try{sh.focus({preventScroll:true})}catch(e){}
}
function closeLayer(id,fromPop){
  var ent=null;stack=stack.filter(function(x){if(x.id===id){ent=x;return false}return true});
  if(!ent)return;
  var sh=$(id).querySelector('.sheet');
  $(id).classList.remove('open');
  sh.style.transition='';sh.style.transform=''; // after a drag: animate on from where the finger left it
  if(!stack.length)document.body.classList.remove('lock');
  syncInert();
  if(!fromPop){backDebt++;if(!backTimer)backTimer=setTimeout(payBack,0)}
  // restore focus after the caller's synchronous re-render, so a re-created opener (e.g. #editTrip) is found
  var from=ent.from;
  Promise.resolve().then(function(){
    var back=from&&document.querySelector(from);
    if(!back&&stack.length)back=$(stack[stack.length-1].id).querySelector('.sheet');
    if(back)try{back.focus({preventScroll:true})}catch(e){}
  });
  if(!stack.length&&pendingReload)pendingReload();
}
/* Drag to dismiss (Nora OQ-12): drag down from the grab handle or nav bar; >80px or a fast flick closes, otherwise springs back. */
(function(){
  var d=null;
  document.addEventListener('pointerdown',function(e){
    if(e.button>0||!stack.length)return;
    var h=e.target.closest('.grab,.snav');if(!h||e.target.closest('button,input,select'))return;
    var sh=h.closest('.sheet');if(!sh||sh.closest('.layer').id!==stack[stack.length-1].id)return;
    d={sh:sh,y0:e.clientY,dy:0,t:e.timeStamp,v:0,lastY:e.clientY,lastT:e.timeStamp,id:e.pointerId};
    sh.style.transition='none';
    try{h.setPointerCapture(e.pointerId)}catch(x){}
  });
  document.addEventListener('pointermove',function(e){
    if(!d||e.pointerId!==d.id)return;
    d.dy=Math.max(0,e.clientY-d.y0);
    var dt=e.timeStamp-d.lastT;if(dt>0){d.v=(e.clientY-d.lastY)/dt;d.lastY=e.clientY;d.lastT=e.timeStamp}
    d.sh.style.transform=d.dy?'translateY('+d.dy+'px)':'';
  });
  function end(e){
    if(!d||e.pointerId!==d.id)return;
    var x=d;d=null;
    if(x.dy>80||(x.v>0.6&&x.dy>12)){closeLayer(x.sh.closest('.layer').id);return}
    x.sh.style.transition='transform .25s cubic-bezier(.2,.8,.2,1)';x.sh.style.transform='';
    setTimeout(function(){if(!x.sh.style.transform)x.sh.style.transition=''},260);
  }
  document.addEventListener('pointerup',end);document.addEventListener('pointercancel',end);
})();
function chipsHtml(sel){return TYPES.map(function(x){return '<button type="button" class="chip" data-chip="'+x[0]+'" aria-pressed="'+(sel.indexOf(x[0])>-1)+'">'+I.check+x[1]+'</button>'}).join('')}
function bindChips(root,arr){
  [].forEach.call(root.querySelectorAll('[data-chip]'),function(b){b.addEventListener('click',function(){
    var k=b.dataset.chip,i=arr.indexOf(k);if(i>-1)arr.splice(i,1);else arr.push(k);b.setAttribute('aria-pressed',i===-1);
  })});
}
function confirmSheet(opts,onYes){
  var s=$('confSheet');
  s.setAttribute('aria-labelledby','cTitle');
  s.innerHTML='<div class="grab"></div><div class="confirm"><div class="group"><div class="msg"><b id="cTitle">'+esc(opts.title)+'</b><span>'+esc(opts.body)+'</span></div><button class="act '+(opts.danger?'dng':'pri')+'" id="cYes">'+esc(opts.yes)+'</button></div><div class="group"><button class="act" id="cNo" style="color:var(--accent)">Cancel</button></div></div>';
  openLayer('confLayer');
  $('cNo').onclick=function(){closeLayer('confLayer')};
  $('cYes').onclick=function(){closeLayer('confLayer');onYes()};
}
/* Native date input over the row. Touch devices open their own picker on tap; mouse/desktop needs showPicker(). */
function bindDate(inp){
  inp.addEventListener('click',function(){if(inp.showPicker&&window.matchMedia&&matchMedia('(pointer:fine)').matches){try{inp.showPicker()}catch(e){}}});
}

var draftT=null;
function tripSheet(id){
  var existing=id?S.findTrip(state,id):null;
  draftT=existing?{from:existing.from,to:existing.to,leave:existing.leave,ret:existing.ret,types:existing.types.slice()}:S.newTripDraft();
  var s=$('tripSheet');
  s.setAttribute('aria-labelledby','tTitle');
  s.innerHTML='<div class="grab"></div><div class="snav"><button class="l" id="tCancel">Cancel</button><h2 id="tTitle">'+(existing?'Edit trip':'New trip')+'</h2><button class="rt" id="tDone">'+(existing?'Done':'Add')+'</button></div>'+
  '<div class="gl">Route</div><div class="group"><label class="field"><span class="fl">From</span><input type="text" id="tFrom" value="'+esc(draftT.from)+'" placeholder="City" autocomplete="off" autocapitalize="words"></label><label class="field"><span class="fl">To</span><input type="text" id="tTo" value="'+esc(draftT.to)+'" placeholder="City" autocomplete="off" autocapitalize="words"></label></div>'+
  '<div class="gl">Dates</div><div class="group"><div class="field"><span class="fl">Leave</span><span class="fv" id="tLeaveV">'+dmy(draftT.leave)+'</span><input class="ov" type="date" id="tLeave" value="'+draftT.leave+'" aria-label="Leave date"></div><div class="field"><span class="fl">Return</span><span class="fv" id="tRetV">'+dmy(draftT.ret)+'</span><input class="ov" type="date" id="tRet" value="'+draftT.ret+'" min="'+draftT.leave+'" aria-label="Return date"></div></div>'+
  '<div class="gl">Trip types</div><div class="group"><div class="chips" id="tChips">'+chipsHtml(draftT.types)+'</div></div><div class="gh">Switch on what this trip involves. Items for other types move to Not on this trip.</div>'+
  (existing?'<div class="group" style="margin-top:20px"><button class="act pri" id="tReset">Reset checklist</button><button class="act dng" id="tDel">Delete trip</button></div>':'');
  bindChips(s,draftT.types);
  var chk=function(){$('tDone').disabled=!draftT.to.trim()};
  $('tFrom').oninput=function(){draftT.from=this.value};
  $('tTo').oninput=function(){draftT.to=this.value;chk()};
  bindDate($('tLeave'));bindDate($('tRet'));
  $('tLeave').onchange=function(){if(!this.value||!S.isIso(this.value)){this.value=draftT.leave;return}draftT.leave=this.value;$('tRet').min=draftT.leave;if(draftT.ret<draftT.leave){draftT.ret=draftT.leave;$('tRet').value=draftT.ret;$('tRetV').textContent=dmy(draftT.ret)}$('tLeaveV').textContent=dmy(draftT.leave)};
  $('tRet').onchange=function(){if(!this.value||!S.isIso(this.value)){this.value=draftT.ret;return}draftT.ret=this.value<draftT.leave?draftT.leave:this.value;this.value=draftT.ret;$('tRetV').textContent=dmy(draftT.ret)};
  $('tCancel').onclick=function(){closeLayer('tripLayer')};
  $('tDone').onclick=function(){
    if(!draftT.to.trim())return;
    if(existing)S.updateTrip(state,existing.id,draftT);else S.addTrip(state,draftT);
    save();closeLayer('tripLayer');render();
  };
  chk();
  if(existing){
    $('tReset').onclick=function(){confirmSheet({title:'Reset checklist?',body:'Untick every item for '+existing.to+'. Your items and trip types stay as they are.',yes:'Reset checklist'},function(){S.resetTrip(state,existing.id);save();closeLayer('tripLayer');render()})};
    $('tDel').onclick=function(){confirmSheet({title:'Delete '+existing.to+'?',body:'This trip and its packing progress will be removed.',yes:'Delete trip',danger:true},function(){
      S.deleteTrip(state,existing.id);save();closeLayer('tripLayer');render()})};
  }
  openLayer('tripLayer');
}

var draftI=null;
function itemSheet(id){
  var ex=id?S.findItem(state,id):null;
  draftI=ex?{name:ex.name,sec:ex.sec,types:ex.types.slice(),door:ex.door}:{name:'',sec:'essentials',types:[],door:false};
  var s=$('itemSheet');
  s.setAttribute('aria-labelledby','iTitle');
  s.innerHTML='<div class="grab"></div><div class="snav"><button class="l" id="iCancel">Cancel</button><h2 id="iTitle">'+(ex?'Edit item':'Add item')+'</h2><span></span></div>'+
  '<div class="group"><label class="field"><span class="fl">Name</span><input type="text" id="iName" value="'+esc(draftI.name)+'" placeholder="Item name" autocomplete="off" autocapitalize="sentences"></label>'+
  '<div class="field"><span class="fl">Section</span><span class="fv" id="iSecV">'+esc(slabel(draftI.sec))+'</span>'+I.tailUD+'<select class="ov" id="iSec" aria-label="Section">'+SECS.map(function(x){return '<option value="'+x[0]+'"'+(x[0]===draftI.sec?' selected':'')+'>'+esc(x[1])+'</option>'}).join('')+'</select></div></div>'+
  '<div class="gl">Trip types</div><div class="group"><div class="chips" id="iChips">'+chipsHtml(draftI.types)+'</div></div><div class="gh">Leave all off to pack on every trip.</div>'+
  '<div class="group" style="margin-top:20px"><button class="switchrow" id="iDoor" role="switch" aria-checked="'+draftI.door+'"><span class="st"><b>Grab at the door</b><small>Can\u2019t pack early. Shows in Door check.</small></span><span class="sw"></span></button></div>'+
  '<button class="btn-pri" id="iSave">'+(ex?'Save':'Add item')+'</button>'+
  (ex?'<div class="group" style="margin-top:16px"><button class="act dng" id="iDel">Delete item</button></div>':'');
  bindChips(s,draftI.types);
  $('iName').oninput=function(){draftI.name=this.value;$('iSave').disabled=!draftI.name.trim()};
  $('iSec').onchange=function(){draftI.sec=this.value;$('iSecV').textContent=slabel(this.value)};
  $('iDoor').onclick=function(){draftI.door=!draftI.door;this.setAttribute('aria-checked',draftI.door)};
  $('iCancel').onclick=function(){closeLayer('itemLayer')};
  $('iSave').disabled=!draftI.name.trim();
  $('iSave').onclick=function(){
    if(!draftI.name.trim())return;
    if(ex)S.updateItem(state,ex.id,draftI);else S.addItem(state,draftI);
    save();closeLayer('itemLayer');render();
  };
  if(ex)$('iDel').onclick=function(){confirmSheet({title:'Delete \u201c'+ex.name+'\u201d?',body:'It will be removed from every trip.',yes:'Delete item',danger:true},function(){
    S.deleteItem(state,ex.id);save();closeLayer('itemLayer');render()})};
  openLayer('itemLayer');
}

/* ---------- events ---------- */
document.addEventListener('click',function(e){
  var el=e.target.closest('button,[data-close]');if(!el)return;
  var t=trip();
  if(el.dataset.close!==undefined){var ly=el.closest('.layer');closeLayer(ly.id);return}
  if(el.dataset.trip){state.activeTrip=el.dataset.trip;save();render();return}
  if(el.id==='newTrip'){tripSheet(null);return}
  if(el.id==='editTrip'){tripSheet(t.id);return}
  if(el.dataset.f){S.setFilter(state,el.dataset.f);save();renderSeg();renderList();window.scrollTo(0,Math.min(window.scrollY,Math.max(0,$('fbar').offsetTop-34)));onScroll();return}
  if(el.dataset.toggle){S.toggle(state,el.dataset.toggle);save();renderPass();renderList();restore(el,'toggle');return}
  if(el.dataset.edit){itemSheet(el.dataset.edit);return}
  if(el.dataset.collapse){S.toggleCollapsed(state,el.dataset.collapse);save();renderList();restore(el,'collapse');return}
  if(el.id==='notBtn'){state.notOpen=!state.notOpen;save();renderList();restore(el,'id');return}
  if(el.dataset.include){S.include(state,el.dataset.include);save();renderPass();renderList();return}
  if(el.id==='addBtn'){itemSheet(null);return}
  if(el.id==='resetBtn'){var s=stats(t);confirmSheet({title:'Reset checklist?',body:'Untick all '+s.tot+' items for '+t.to+'. Nothing is deleted.',yes:'Reset checklist'},function(){S.resetTrip(state,t.id);save();render()});return}
});
/* keep keyboard focus on the control after its list re-renders */
function restore(el,k){if(document.activeElement!==document.body&&document.activeElement)return;var n=k==='id'?$(el.id):document.querySelector('[data-'+k+'="'+el.dataset[k]+'"]');if(n&&n.isConnected)try{n.focus({preventScroll:true})}catch(x){}}
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&stack.length)closeLayer(stack[stack.length-1].id)});

render();
window.__pack={state:function(){return state}};

/* ---------- service worker: offline + clean updates ---------- */
var pendingReload=null;
if('serviceWorker' in navigator&&location.protocol!=='file:'){
  var hadCtrl=!!navigator.serviceWorker.controller,reloading=false;
  navigator.serviceWorker.addEventListener('controllerchange',function(){
    if(!hadCtrl){hadCtrl=true;return} // first install: nothing to refresh
    var go=function(){if(reloading)return;reloading=true;location.reload()};
    if(stack.length)pendingReload=go;else go(); // never yank an open sheet away
  });
  window.addEventListener('load',function(){
    navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(function(reg){
      document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')reg.update().catch(function(){})});
    }).catch(function(){});
  });
}
})();
