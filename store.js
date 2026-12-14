/* PackList data + state logic. Pure functions, no DOM. Works in the browser (window.PackStore) and Node (require). */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PackStore = api;
})(typeof self !== 'undefined' ? self : this, function () {
'use strict';

/* Storage: one versioned key (pack-list.v2) holding the whole State as JSON. A future schema change bumps the key
   (pack-list.v3), lists the old key in LEGACY_KEYS and adds a MIGRATIONS step; the old key is never deleted. */
var KEY = 'pack-list.v2';
var LEGACY_KEYS = []; // older keys to import from, read-only (none for v2; the v1 prototype key is abandoned)
var SCHEMA = 2;
var MIGRATIONS = {
  // 2: function (s) { ...return v3 shape...; }
};

var TYPES=[['work','Work'],['family','Family'],['cold','Cold weather'],['running','Running'],['driving','Driving']];
var SECS=[['essentials','Essentials'],['electronics','Electronics'],['clothings','Essential Clothings'],['work','Work Items'],['connectivity','Connectivity'],['toiletries','Toiletries'],['optional','Optional'],['cold','Cold Weather'],['misc','Misc'],['leave','Before You Leave']];
// [section, name, trip types (empty = every trip), door]
var SEED=[
['essentials','Work Mobile',[],1],['essentials','Personal Mobile',[],1],['essentials','Passport',[],1],['essentials','Visa (if required)',[],0],['essentials','Print Visa Documents',[],0],['essentials','Print Itinerary',[],0],['essentials','Cash',[],1],['essentials','Wallet',[],1],['essentials','Slippers',[],0],['essentials','Caps x2',[],0],['essentials','Specs',[],0],['essentials','Overseas Notification',[],0],['essentials','Medication',[],1],['essentials','Stationery',[],0],
['electronics','Chargers',[],0],['electronics','Wires',[],0],['electronics','Adapters (Local)',[],0],['electronics','Apple Watch',[],1],['electronics','Apple Watch Charger',[],0],['electronics','Google TV + Remote',['family'],0],
['clothings','Underwear',[],0],['clothings','Sleep Clothes',[],0],['clothings','Inner Shirts',[],0],['clothings','Work Shirts',['work'],0],['clothings','Work Pants',['work'],0],['clothings','Work Belt',['work'],0],['clothings','Work Shoes',['work'],0],['clothings','Work Socks',['work'],0],['clothings','Casual Shirts',[],0],['clothings','Casual Pants',[],0],['clothings','Jeans',[],0],['clothings','Casual Berms',[],0],['clothings','Casual Shoes',[],0],['clothings','Casual Socks',[],0],['clothings','Casual Belt',[],0],
['work','Work Mobile',['work'],0],['work','Meeting Agendas',['work'],0],['work','Out of Office Email',['work'],0],['work','Work Laptop',['work'],0],['work','Work Laptop Charger',['work'],0],['work','Mouse',['work'],0],['work','Name Cards',['work'],0],['work','Suit (if required)',['work'],0],
['connectivity','AU SIM Cards x3',[],0],['connectivity','SIM Card Ejector Tool',[],0],['connectivity','Data Roaming',[],0],['connectivity',"Kyi's Tab (download content)",['family'],0],['connectivity',"Kyen's Tab (download content)",['family'],0],
['toiletries','Face Mask',[],0],['toiletries','Hair Wax',[],0],['toiletries','Hair Spray',[],0],['toiletries','Hair Brush',[],0],['toiletries','Hair Dryer',[],0],['toiletries','Shaver',[],0],['toiletries','Shampoo Gelsun',[],0],['toiletries','Conditioner',[],0],['toiletries','Ashley & Martin',[],0],['toiletries','Cotton Buds',[],0],['toiletries','Lubricant',[],0],['toiletries','Cetaphil (Dry Skin)',[],0],['toiletries','Deodorant',[],0],['toiletries','Toothpaste',[],0],['toiletries','Toothbrush',[],0],
['optional','Personal Laptop',[],0],['optional','Personal Laptop Charger',[],0],['optional','Running Shoes',['running'],0],['optional','Running Gear',['running'],0],['optional','Running Socks',['running'],0],
['cold','Gloves',['cold'],0],['cold','Scarf',['cold'],0],['cold','Long Johns',['cold'],0],['cold','Heat Tech',['cold'],0],['cold','Sweater/Windbreaker',['cold'],0],
['misc','Hair Straightener',[],0],['misc','Siti Specs',['family'],0],['misc','Contact Lenses',[],0],['misc','Kids Slippers',['family'],0],['misc','Car Phone Holder',['driving'],0],
['leave','Clear Citibank',[],0],['leave','Clear Amex Bills',[],0],['leave','Clear Credit Card CBA',[],0],['leave','Clear Credit Card ANZ',[],0]
];

var MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
var FILTERS = ['all','todo','door'];

function pad(n){return (n<10?'0':'')+n}
function iso(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate())}
function isIso(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(pd(s).getTime())}
function pd(s){var p=s.split('-');return new Date(+p[0],+p[1]-1,+p[2])}
function dmy(s){var d=pd(s);return d.getDate()+' '+MON[d.getMonth()]+' '+d.getFullYear()}
function dm(s){var d=pd(s);return d.getDate()+' '+MON[d.getMonth()]}
/* header range (Nora OQ-1): no year unless the trip crosses into a new year, then the return year only */
function range(a,b){var x=pd(a),y=pd(b);if(a===b)return dm(a);if(x.getFullYear()!==y.getFullYear())return dm(a)+' \u2013 '+dm(b)+' '+y.getFullYear();if(x.getMonth()===y.getMonth())return x.getDate()+'\u2013'+y.getDate()+' '+MON[y.getMonth()];return dm(a)+' \u2013 '+dm(b)}
function until(s,now){var t=now?new Date(now):new Date();t=new Date(t.getFullYear(),t.getMonth(),t.getDate());return Math.round((pd(s)-t)/864e5)}
function when(t,now){var d=until(t.leave,now);if(d>1)return 'In '+d+' days';if(d===1)return 'Wheels up tomorrow';if(d===0)return 'Wheels up today';if(until(t.ret,now)>=0)return 'Trip in progress';return 'Trip complete'}
function tlabel(k){for(var i=0;i<TYPES.length;i++)if(TYPES[i][0]===k)return TYPES[i][1];return k}
function slabel(k){for(var i=0;i<SECS.length;i++)if(SECS[i][0]===k)return SECS[i][1];return k}
function isObj(x){return !!x&&typeof x==='object'&&!Array.isArray(x)}
function strArr(a){return Array.isArray(a)?a.filter(function(x){return typeof x==='string'}):[]}

function seed(){
  var counts={},items=SEED.map(function(s){var i=counts[s[0]]||0;counts[s[0]]=i+1;return {id:s[0]+':'+i,name:s[1],sec:s[0],types:s[2].slice(),door:!!s[3]}});
  // production seed (Nora OQ-8): one Seoul trip, Family + Cold weather, nothing ticked
  return {v:SCHEMA,items:items,activeTrip:'seoul',filter:'all',collapsed:{},notOpen:false,
    trips:[{id:'seoul',from:'Singapore',to:'Seoul',leave:'2026-12-29',ret:'2027-01-04',types:['family','cold'],checked:{},forced:{}}]};
}
function placeholderTrip(now){var d=iso(now?new Date(now):new Date());return {id:'t'+(now?+new Date(now):Date.now()),from:'Singapore',to:'New trip',leave:d,ret:d,types:[],checked:{},forced:{}}}

/* Unknown extra fields are kept (forward compatible); known fields are repaired, never dropped wholesale. */
function cleanItem(it,i){
  if(!isObj(it)||typeof it.name!=='string')return null;
  var o={};for(var k in it)o[k]=it[k];
  o.id=(typeof it.id==='string'&&it.id)?it.id:'c-legacy-'+i;
  o.sec=typeof it.sec==='string'&&it.sec?it.sec:'misc';
  o.types=strArr(it.types);o.door=!!it.door;
  return o;
}
function cleanTrip(t,i){
  if(!isObj(t))return null;
  var o={};for(var k in t)o[k]=t[k];
  o.id=(typeof t.id==='string'&&t.id)?t.id:'t-legacy-'+i;
  o.from=typeof t.from==='string'?t.from:'Singapore';
  o.to=typeof t.to==='string'&&t.to?t.to:'New trip';
  o.leave=isIso(t.leave)?t.leave:iso(new Date());
  o.ret=isIso(t.ret)&&t.ret>=o.leave?t.ret:o.leave;
  o.types=strArr(t.types);o.checked=isObj(t.checked)?t.checked:{};o.forced=isObj(t.forced)?t.forced:{};
  return o;
}
/* Returns a valid state, or null when the input is not recognisably PackList data. */
function migrate(raw){
  if(!isObj(raw))return null;
  var s={};for(var k in raw)s[k]=raw[k];
  var v=typeof s.v==='number'?s.v:2; // the prototype stored the v2 shape without a version field
  while(v<SCHEMA&&MIGRATIONS[v]){s=MIGRATIONS[v](s);v++}
  if(!Array.isArray(s.items)||!Array.isArray(s.trips))return null;
  s.items=s.items.map(cleanItem).filter(Boolean);
  s.trips=s.trips.map(cleanTrip).filter(Boolean);
  if(!s.trips.length)return null; // spec PL-03: trips:[] re-seeds
  if(!s.trips.some(function(t){return t.id===s.activeTrip}))s.activeTrip=s.trips[0].id;
  if(FILTERS.indexOf(s.filter)<0)s.filter='all';
  s.collapsed=isObj(s.collapsed)?s.collapsed:{};
  s.notOpen=!!s.notOpen;
  s.v=Math.max(v,SCHEMA);
  return s;
}
/* storage: anything with getItem/setItem (localStorage). Never throws. */
function load(storage){
  var raw=null,source=KEY;
  try{
    raw=storage.getItem(KEY);
    if(raw==null)for(var i=0;i<LEGACY_KEYS.length;i++){raw=storage.getItem(LEGACY_KEYS[i]);if(raw!=null){source=LEGACY_KEYS[i];break}}
  }catch(e){raw=null}
  if(raw==null)return {state:seed(),source:'seed'};
  var parsed;try{parsed=JSON.parse(raw)}catch(e){parsed=undefined}
  var st=migrate(parsed);
  if(!st){try{storage.setItem(KEY+'.unreadable',raw)}catch(e){}return {state:seed(),source:'recovered'}}
  return {state:st,source:source};
}
function save(storage,state){try{storage.setItem(KEY,JSON.stringify(state));return true}catch(e){return false}}

/* ---- queries ---- */
function trip(state){for(var i=0;i<state.trips.length;i++)if(state.trips[i].id===state.activeTrip)return state.trips[i];return state.trips[0]}
function findTrip(state,id){for(var i=0;i<state.trips.length;i++)if(state.trips[i].id===id)return state.trips[i];return null}
function findItem(state,id){for(var i=0;i<state.items.length;i++)if(state.items[i].id===id)return state.items[i];return null}
function active(it,t){if(t.forced[it.id])return true;if(!it.types.length)return true;for(var i=0;i<it.types.length;i++)if(t.types.indexOf(it.types[i])>-1)return true;return false}
function stats(state,t){var tot=0,done=0,off=0;state.items.forEach(function(it){if(active(it,t)){tot++;if(t.checked[it.id])done++}else off++});return {tot:tot,done:done,left:tot-done,off:off}}
function doorItems(state,t){return state.items.filter(function(it){return it.door&&active(it,t)})}
function offItems(state,t){return state.items.filter(function(it){return !active(it,t)})}
function uid(prefix,taken){var n=Date.now(),id=prefix+n;while(taken(id))id=prefix+(++n);return id}

/* ---- mutations (mutate state in place, caller saves) ---- */
function toggle(state,id){var t=trip(state);if(t.checked[id])delete t.checked[id];else t.checked[id]=1;return !!t.checked[id]}
function include(state,id){trip(state).forced[id]=true}
function setFilter(state,f){if(FILTERS.indexOf(f)>-1)state.filter=f}
function toggleCollapsed(state,k){state.collapsed[k]=!state.collapsed[k]}
function addItem(state,d){
  var nm=String(d.name||'').trim();if(!nm)return null;
  var n={id:uid('c',function(id){return !!findItem(state,id)}),name:nm,sec:d.sec||'essentials',types:strArr(d.types),door:!!d.door};
  state.items.push(n);
  var t=trip(state);if(!active(n,t))t.forced[n.id]=true; // a new item is visible on the trip you are packing for
  return n;
}
/* F-1 (confirmed by Nora): saving an item with CHANGED trip types clears its Include override on every trip,
   so the type rule applies again. Unchanged types (same set, any order) keep the overrides. */
var CLEAR_FORCED_ON_TYPE_CHANGE=true;
function sameSet(a,b){if(a.length!==b.length)return false;for(var i=0;i<a.length;i++)if(b.indexOf(a[i])<0)return false;return true}
function updateItem(state,id,d){
  var ex=findItem(state,id),nm=String(d.name||'').trim();if(!ex||!nm)return null;
  var types=strArr(d.types),changed=!sameSet(ex.types,types);
  ex.name=nm;ex.sec=d.sec||ex.sec;ex.types=types;ex.door=!!d.door;
  if(changed&&CLEAR_FORCED_ON_TYPE_CHANGE)state.trips.forEach(function(t){delete t.forced[id]});
  return ex;
}
function deleteItem(state,id){
  var before=state.items.length;state.items=state.items.filter(function(x){return x.id!==id});
  state.trips.forEach(function(t){delete t.checked[id];delete t.forced[id]});
  return state.items.length<before;
}
function newTripDraft(now){var b=now?new Date(now):new Date();return {from:'Singapore',to:'',leave:iso(new Date(b.getFullYear(),b.getMonth(),b.getDate()+14)),ret:iso(new Date(b.getFullYear(),b.getMonth(),b.getDate()+21)),types:[]}}
function addTrip(state,d){
  var to=String(d.to||'').trim();if(!to)return null;
  var leave=d.leave,ret=d.ret<leave?leave:d.ret;
  var n={id:uid('t',function(id){return !!findTrip(state,id)}),from:String(d.from||'').trim()||'Singapore',to:to,leave:leave,ret:ret,types:strArr(d.types),checked:{},forced:{}};
  state.trips.push(n);state.activeTrip=n.id;return n;
}
function updateTrip(state,id,d){
  var ex=findTrip(state,id),to=String(d.to||'').trim();if(!ex||!to)return null;
  ex.from=String(d.from||'').trim()||'Singapore';ex.to=to;ex.leave=d.leave;ex.ret=d.ret<d.leave?d.leave:d.ret;ex.types=strArr(d.types);return ex;
}
function resetTrip(state,id){var t=id?findTrip(state,id):trip(state);if(t)t.checked={}}
function deleteTrip(state,id,now){
  state.trips=state.trips.filter(function(x){return x.id!==id});
  if(!state.trips.length)state.trips.push(placeholderTrip(now));
  if(!findTrip(state,state.activeTrip))state.activeTrip=state.trips[0].id;
}

return {KEY:KEY,LEGACY_KEYS:LEGACY_KEYS,SCHEMA:SCHEMA,MIGRATIONS:MIGRATIONS,TYPES:TYPES,SECS:SECS,SEED:SEED,FILTERS:FILTERS,
  iso:iso,isIso:isIso,dmy:dmy,dm:dm,range:range,until:until,when:when,tlabel:tlabel,slabel:slabel,
  seed:seed,migrate:migrate,load:load,save:save,
  trip:trip,findTrip:findTrip,findItem:findItem,active:active,stats:stats,doorItems:doorItems,offItems:offItems,
  toggle:toggle,include:include,setFilter:setFilter,toggleCollapsed:toggleCollapsed,
  addItem:addItem,updateItem:updateItem,deleteItem:deleteItem,newTripDraft:newTripDraft,addTrip:addTrip,updateTrip:updateTrip,resetTrip:resetTrip,deleteTrip:deleteTrip};
});
