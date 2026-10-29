// ═══════════════════════════════════════════
//  TECH TREE MODULE
// ═══════════════════════════════════════════

import { TECHS, NEW_TIER, NEW_COL } from './engine/techData.js';

// Module-level vars set by initTechTree
let G, addLog, updateHUD;

export function initTechTree(deps) {
    G = deps.G;
    addLog = deps.addLog;
    updateHUD = deps.updateHUD;
}

// access values: true = full, 'partial' = available at 1.5× cost, false = locked

// TECHS, NEW_TIER, NEW_COL live in engine/techData.js (shared with the simulation engine)

// Group by domain for display
const DOMAIN_META = {
  found: { label:'Foundation',  color:'#4a6a9a' },
  gov:   { label:'Governance',  color:'#4a9a6a' },
  surv:  { label:'Surveillance',color:'#9a4a4a' },
  gdp_buff:  { label:'Economy',     color:'#4a9a7a' },
  mil_buff:   { label:'Military',    color:'#9a7a2a' },
  cult:  { label:'Culture',     color:'#8a4a8a' },
  bio:   { label:'Bio / Neuro', color:'#2a7a9a' },
  cog:   { label:'Cognitive',   color:'#9a6a2a' },
};

function getPolityKey(regime) {
    if (regime === 'democracy' || regime === 'anarcho_liberal') return 'dem';
    if (regime === 'authoritarian' || regime === 'totalitarian') return 'auth';
    if (regime === 'tech')  return 'corp';
    if (regime === 'nsa')   return 'ns';
    return 'dem';
}

function canAccess(node, polityKey) {
    return node.access[polityKey] !== false && node.access[polityKey] !== undefined;
}

function prereqsMet(node, done) {
    return node.pre.every(p => done.has(p));
}

// ═══════════════════════════════════════════
//  TECH TREE — FULL-SCREEN GRAPH
// ═══════════════════════════════════════════


import { EVENTS, EVENT_STATE, getTriggeredEvents, getAvailableEvents, resetEventState } from './events.js';

const TC_NM={};
TECHS.forEach(n=>TC_NM[n.id]=n);

const TC_DOM_META={
  found:{label:'Foundation',  bg:'#dce4f5', textDark:'#2a3f7a'},
  gov:  {label:'Governance',  bg:'#cef0d0', textDark:'#1a6030'},
  surv: {label:'Surveillance',bg:'#fac8c8', textDark:'#7a1a1a'},
  econ: {label:'Economic',    bg:'#c8f0dc', textDark:'#0d5030'},
  mil:  {label:'Military',    bg:'#faecc0', textDark:'#6a4800'},
  cult: {label:'Cultural',    bg:'#f5c8e8', textDark:'#6a1050'},
  bio:  {label:'Bio/Neuro',   bg:'#b8e8f4', textDark:'#0a4860'},
  cog:  {label:'Cognitive',   bg:'#fad8b8', textDark:'#6a3000'},
};
const TC_PL={dem:'Democracy',auth:'Authoritarian',corp:'Corporate',ns:'Non-State'};

const TC_MAX_TIER=Math.max(...TECHS.map(n=>n.tier));
const TC_MAX_COL =Math.max(...TECHS.map(n=>n.col));
const TC_NT=TC_MAX_TIER+1, TC_NC=TC_MAX_COL+1;
const TC_BW=114,TC_BH=62,TC_EW=380,TC_EH=434,TC_GX=12,TC_GY=16,TC_PAD=40;
const TC_DPR=window.devicePixelRatio||1;

let speakUtter=null;
let tcCV=null,tcCtx=null,tcWrap=null,tcCardLayer=null;
let tcCP='dem',tcSelNode=null;
let tcT={x:16,y:16,s:1},tcDrag=false,tcDS={x:0,y:0},tcTS={x:0,y:0},tcInited=false;

function tcLayout(){
  const st=tcSelNode?tcSelNode.tier:-1,sc=tcSelNode?tcSelNode.col:-1;
  const cw=[],th=[];
  for(let c=0;c<TC_NC;c++) cw.push(c===sc?TC_EW:TC_BW);
  for(let t=0;t<TC_NT;t++) th.push(t===st?TC_EH:TC_BH);
  const cx=[TC_PAD]; for(let c=1;c<TC_NC;c++) cx.push(cx[c-1]+cw[c-1]+TC_GX);
  const ty=[TC_PAD]; for(let t=1;t<TC_NT;t++) ty.push(ty[t-1]+th[t-1]+TC_GY);
  return {cw,th,cx,ty,W:cx[TC_NC-1]+cw[TC_NC-1]+TC_PAD,H:ty[TC_NT-1]+th[TC_NT-1]+TC_PAD};
}
function tcR(n,L){return{x:L.cx[n.col],y:L.ty[n.tier],w:L.cw[n.col],h:L.th[n.tier]};}
function tcNX(n,L){const r=tcR(n,L);return r.x+r.w/2;}
function tcAnc(id){const v=new Set();function w(i){if(v.has(i))return;v.add(i);(TC_NM[i]?.pre||[]).forEach(w);}w(id);v.delete(id);return v;}
function tcDes(id){const v=new Set();function w(i){if(v.has(i))return;v.add(i);TECHS.forEach(n=>{if(n.pre.includes(i))w(n.id);});}TECHS.forEach(n=>{if(n.pre.includes(id))w(n.id);});return v;}
function tcRr(x,y,w,h,r){tcCtx.beginPath();tcCtx.moveTo(x+r,y);tcCtx.lineTo(x+w-r,y);tcCtx.quadraticCurveTo(x+w,y,x+w,y+r);tcCtx.lineTo(x+w,y+h-r);tcCtx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);tcCtx.lineTo(x+r,y+h);tcCtx.quadraticCurveTo(x,y+h,x,y+h-r);tcCtx.lineTo(x,y+r);tcCtx.quadraticCurveTo(x,y,x+r,y);tcCtx.closePath();}

function tcDraw(){
  if(!tcCV)return;
  const L=tcLayout(),{W,H,cx,ty,cw,th}=L;
  tcCV.width=W*TC_DPR;tcCV.height=H*TC_DPR;tcCV.style.width=W+'px';tcCV.style.height=H+'px';
  tcCtx.scale(TC_DPR,TC_DPR);tcCtx.clearRect(0,0,W,H);
  const anc=tcSelNode?tcAnc(tcSelNode.id):new Set(),des=tcSelNode?tcDes(tcSelNode.id):new Set();
  for(let t=0;t<TC_NT;t++){tcCtx.fillStyle=t%2===0?'rgba(0,0,0,0.22)':'rgba(0,0,0,0.10)';tcCtx.fillRect(0,ty[t]-TC_GY/2,W,th[t]+TC_GY);}
  TECHS.forEach(node=>{node.pre.forEach(pid=>{
    const par=TC_NM[pid];if(!par)return;
    const x1=tcNX(par,L),y1=tcR(par,L).y+tcR(par,L).h,x2=tcNX(node,L),y2=tcR(node,L).y,lY=y1+(y2-y1)*0.45;
    let ec='rgba(200,200,200,0.2)',lw=0.8;
    if(tcSelNode){const s=tcSelNode.id;
      if(pid===s||node.id===s){ec='rgba(255,255,255,0.9)';lw=2;}
      else if(anc.has(pid)&&anc.has(node.id)){ec='rgba(255,255,255,0.5)';lw=1.5;}
      else if(des.has(pid)&&des.has(node.id)){ec='rgba(255,255,255,0.5)';lw=1.5;}
      else if(anc.has(node.id)||anc.has(pid)||des.has(node.id)||des.has(pid)){ec='rgba(255,255,255,0.28)';lw=1;}
      else{ec='rgba(80,80,80,0.12)';lw=0.5;}}
    tcCtx.strokeStyle=ec;tcCtx.lineWidth=lw;tcCtx.lineJoin='round';
    tcCtx.beginPath();tcCtx.moveTo(x1,y1+1);
    if(Math.abs(x1-x2)<2){tcCtx.lineTo(x2,y2-1);}else{tcCtx.lineTo(x1,lY);tcCtx.lineTo(x2,lY);tcCtx.lineTo(x2,y2-1);}
    tcCtx.stroke();tcCtx.fillStyle=ec;tcCtx.beginPath();tcCtx.moveTo(x2-3.5,y2-1);tcCtx.lineTo(x2+3.5,y2-1);tcCtx.lineTo(x2,y2+6);tcCtx.closePath();tcCtx.fill();
  });});
  TECHS.forEach(node=>{
    const{x,y,w,h}=tcR(node,L);
    const iS=tcSelNode&&tcSelNode.id===node.id,isA=tcSelNode&&anc.has(node.id),isD=tcSelNode&&des.has(node.id),isDm=tcSelNode&&!iS&&!isA&&!isD,isNo=node.access[tcCP]===false;
    const isDone=G.techs.has(node.id);
    const isResearching=tcIsResearching(node.id);
    const canDo=node.pre.every(p=>G.techs.has(p));
    const isReady=canDo&&!isDone&&!isResearching;
    const dom=TC_DOM_META[node.domain];
    let bgF,bC,bW,tC;
    if(iS){bgF='rgba(10,10,10,0.95)';bC=dom.bg;bW=2;tC=dom.bg;}
    else if(isNo){bgF='rgba(30,30,30,0.65)';bC='rgba(80,80,80,0.5)';bW=0.75;tC='rgba(90,90,90,0.9)';}
    else if(isDm){bgF='rgba(20,20,20,0.5)';bC='rgba(60,60,60,0.4)';bW=0.5;tC='rgba(70,70,70,0.9)';}
    else if(isDone){bgF=dom.bg;bC=isA||isD?dom.textDark:dom.textDark+'aa';bW=isA||isD?2:1.5;tC='#000';}
    else if(isResearching){bgF=dom.bg+'88';bC='#4a9eff';bW=2.5;tC='#fff';}
    else if(isReady){bgF=dom.bg+'cc';bC='rgba(255,255,255,0.95)';bW=2;tC='#000';}
    else{bgF=dom.bg+'99';bC=isA||isD?dom.textDark:'rgba(180,180,180,0.55)';bW=isA||isD?1.5:0.8;tC='#222';}
    tcRr(x,y,w,h,5);tcCtx.fillStyle=bgF;tcCtx.fill();if(bW>0){tcCtx.strokeStyle=bC;tcCtx.lineWidth=bW;tcCtx.stroke();}
    if(!iS){tcCtx.textAlign='center';tcCtx.font='400 11px "Space Mono",monospace';tcCtx.fillStyle=tC;
      const lmw=w-12,raw=[node.name],wr=[];
      raw.forEach(r=>{if(tcCtx.measureText(r).width<=lmw){wr.push(r);}else{const words=r.split(' ');let cur='';words.forEach(ww=>{const t2=cur?cur+' '+ww:ww;if(tcCtx.measureText(t2).width<=lmw)cur=t2;else{if(cur)wr.push(cur);cur=ww;}});if(cur)wr.push(cur);}});
      const lh=14,th2=(wr.length-1)*lh,sy=y+h/2-th2/2+4;wr.forEach((ln,i)=>tcCtx.fillText(ln,x+w/2,sy+i*lh));}
  });
}
function tcApplyT(){if(!tcCV)return;const tf=`translate(${tcT.x}px,${tcT.y}px) scale(${tcT.s})`;tcCV.style.transform=tf;tcCV.style.transformOrigin='0 0';tcCardLayer.style.transform=tf;tcCardLayer.style.transformOrigin='0 0';}

function tcEl(tag,cls){const e=document.createElement(tag);if(cls)e.className=cls;return e;}
function tcUpdateCard(){
  if(!tcCardLayer)return;tcCardLayer.innerHTML='';if(!tcSelNode)return;
  const L=tcLayout(),{x,y,w,h}=tcR(tcSelNode,L),dom=TC_DOM_META[tcSelNode.domain],fx=tcSelNode.effects[tcCP],C=dom.bg,Cd=dom.textDark;
  const card=tcEl('div','tc-node-card');card.style.cssText=`left:${x}px;top:${y}px;width:${w}px;height:${h}px;background:rgba(10,10,10,0.96);`;
  const inn=tcEl('div','tc-nc-inner');card.appendChild(inn);
  const tr=tcEl('div','tc-nc-toprow'),tg=tcEl('span','tc-nc-tag'),cs=tcEl('span','tc-nc-cost');
  tg.textContent=dom.label;tg.style.background=C;tg.style.color=Cd;
  cs.textContent=tcSelNode.cost+' PP';cs.style.color=C+'99';
  tr.appendChild(tg);tr.appendChild(cs);inn.appendChild(tr);
  const ti=tcEl('div','tc-nc-title');ti.textContent=tcSelNode.name;ti.style.color=C;inn.appendChild(ti);
  const d1=tcEl('div','tc-nc-divider');d1.style.background=C+'33';inn.appendChild(d1);
  const dl=tcEl('div','tc-nc-label');dl.textContent='Description';dl.style.color=C+'88';inn.appendChild(dl);
  const dt=tcEl('div','tc-nc-desc');dt.textContent=tcSelNode.desc;dt.style.color=C+'dd';inn.appendChild(dt);
  const tl=tcEl('div','tc-nc-label');tl.textContent='Technical Detail';tl.style.color=C+'88';inn.appendChild(tl);
  const tt=tcEl('div','tc-nc-tech');tt.textContent=tcSelNode.tech;tt.style.color=C+'bb';inn.appendChild(tt);
  const d2=tcEl('div','tc-nc-divider');d2.style.background=C+'33';inn.appendChild(d2);
  const stl=tcEl('div','tc-nc-label');stl.textContent='Stat Effects \u2014 '+TC_PL[tcCP];stl.style.color=C+'88';inn.appendChild(stl);
  const sr=tcEl('div','tc-nc-stats');
  ['tech_buff','gdp_buff','mil_buff'].forEach(k=>{const v=fx[k],vc=v>0?Cd:v<0?'#cc4444':'#666';
    const s=tcEl('div','tc-nc-stat'),sl=tcEl('div','tc-nc-stat-lbl'),sv=tcEl('div','tc-nc-stat-val');
    sl.textContent={tech_buff:'Tech Output',gdp_buff:'GDP Buff',mil_buff:'Military'}[k];sl.style.color=C+'77';
    sv.textContent=(v>0?'+':'')+v+'%';sv.style.color=vc;s.appendChild(sl);s.appendChild(sv);sr.appendChild(s);});
  inn.appendChild(sr);
  const al=tcEl('div','tc-nc-label');al.textContent='Polity Access';al.style.color=C+'88';inn.appendChild(al);
  const ar=tcEl('div','tc-nc-access');
  ['dem','auth','corp','ns'].forEach(p=>{const a=tcSelNode.access[p],ac=tcEl('div','tc-nc-acc'),acl=tcEl('div','tc-nc-acc-lbl'),acv=tcEl('div','tc-nc-acc-val');
    acl.textContent=TC_PL[p].substring(0,4).toUpperCase();acl.style.color=C+'77';
    acv.textContent=a===true?'Yes':a==='partial'?'~':'No';acv.style.color=a===true?Cd:a==='partial'?'#aa8800':'#555';
    ac.appendChild(acl);ac.appendChild(acv);ar.appendChild(ac);});
  inn.appendChild(ar);
  const done=G.techs.has(tcSelNode.id),canDo=tcSelNode.pre.every(p=>G.techs.has(p)),acc=tcSelNode.access[tcCP];
  const ec=acc==='partial'?Math.ceil(tcSelNode.cost*1.5):tcSelNode.cost;
  const rEntry = tcGetResearch(tcSelNode.id);
  const isResearching = !!rEntry;
  const progress = isResearching ? rEntry.progress : 0;
  const pct = ec > 0 ? Math.min(100, Math.round(progress / ec * 100)) : 100;
  let rc='cant',rt='';
  if(done){rc='done';rt='\u2713 RESEARCHED';}
  else if(isResearching){rc='progress';rt=`RESEARCHING… ${pct}% (${Math.round(progress)}/${ec})`;}
  else if(acc===false){rc='cant';rt='NO ACCESS';}
  else if(!canDo){rc='cant';rt='PREREQUISITES MISSING';}
  else{rc='can';rt=`START RESEARCH (${ec})`;}
  // Progress bar
  if(isResearching || done) {
    const bar=tcEl('div','tc-nc-progbar');bar.style.cssText='width:100%;height:6px;background:rgba(255,255,255,0.1);border-radius:3px;margin-bottom:6px;overflow:hidden;';
    const fill=tcEl('div','');fill.style.cssText=`width:${done?100:pct}%;height:100%;background:${done?'#4ade80':'#4a9eff'};border-radius:3px;transition:width 0.3s;`;
    bar.appendChild(fill);inn.appendChild(bar);
  }
  if(G.researching.length>1){
    const ql=tcEl('div','tc-nc-label');ql.textContent=`Tech output split across ${G.researching.length} projects (1/${G.researching.length} each)`;ql.style.color='#888';ql.style.fontSize='11px';inn.appendChild(ql);
  }
  const rb=tcEl('button','tc-nc-research '+rc);rb.textContent=rt;
  if(rc==='can')rb.onclick=e=>{e.stopPropagation();tcResearch(tcSelNode.id,ec);}
  else if(rc==='progress')rb.onclick=e=>{e.stopPropagation();tcCancelResearch(tcSelNode.id);}
  else rb.onclick=e=>e.stopPropagation();
  if(rc==='progress')rb.title='Click to cancel research';
  inn.appendChild(rb);
  card.addEventListener('click',e=>e.stopPropagation());
  tcCardLayer.appendChild(card);
}
function applyTechEffects(id) {
  const tech = TC_NM[id];
  if (!tech || !tech.effects) return;
  const fx = tech.effects[tcCP];
  if (!fx) return;
  if (!G.techBuffs) G.techBuffs = { tech_buff:0, gdp_buff:0, mil_buff:0 };
  const STAT_KEYS = ['tech_buff','gdp_buff','mil_buff'];
  const applied = [];
  for (const k of STAT_KEYS) {
    if (fx[k] && fx[k] !== 0) {
      G.techBuffs[k] += fx[k];
      applied.push(`${k.replace('_',' ')} ${fx[k]>0?'+':''}${fx[k]}%`);
    }
  }
  if (applied.length) addLog(`  Effects: ${applied.join(', ')}`);
}
function tcIsResearching(id){
  return G.researching.some(r=>r.id===id);
}
function tcGetResearch(id){
  return G.researching.find(r=>r.id===id);
}
function tcResearch(id,cost){
  if(G.techs.has(id))return;
  if(tcIsResearching(id))return;
  const n=TC_NM[id];
  // Cost 0 techs complete instantly
  if(cost<=0){
    G.techs.add(id);G.agi=Math.min(100,G.agi+2);
    addLog(`TECH UNLOCKED: ${n?n.name:id}`,'hi');
    applyTechEffects(id);
    speakTech(id,null);
    updateHUD();tcDraw();tcUpdateCard();
    return;
  }
  G.researching.push({id, progress:0, cost});
  addLog(`Started research: ${n?n.name:id} (cost ${cost})`);
  updateHUD();tcDraw();tcUpdateCard();
}
function tcCancelResearch(id){
  const idx=G.researching.findIndex(r=>r.id===id);
  if(idx<0)return;
  const n=TC_NM[id];
  addLog(`Cancelled research: ${n?n.name:id}`);
  G.researching.splice(idx,1);
  updateHUD();tcDraw();tcUpdateCard();
}
function tcCompleteResearch(id){
  const idx=G.researching.findIndex(r=>r.id===id);
  if(idx<0)return;
  G.researching.splice(idx,1);
  G.techs.add(id);G.agi=Math.min(100,G.agi+2);
  const n=TC_NM[id];addLog(`TECH UNLOCKED: ${n?n.name:id}`,'hi');
  applyTechEffects(id);
  speakTech(id,null);
  updateHUD();tcDraw();tcUpdateCard();
}
function tcFitView(){
  if(!tcWrap)return;
  const L=tcLayout(),vw=tcWrap.clientWidth,vh=tcWrap.clientHeight;
  tcT.s=Math.min(vw/L.W,vh/L.H)*0.93;tcT.x=(vw-L.W*tcT.s)/2;tcT.y=(vh-L.H*tcT.s)/2;tcApplyT();
}
const tcSetPolity = window.tcSetPolity = function(p){
  tcCP=p;document.querySelectorAll('#tc-polity-pills .tc-ppill').forEach(b=>b.classList.toggle('active',b.dataset.p===p));
  tcDraw();tcUpdateCard();
};
function tcInitLegend(){
  const leg=document.getElementById('tc-legend');if(!leg||leg.children.length)return;
  Object.entries(TC_DOM_META).forEach(([,d])=>{const el=document.createElement('div');el.className='tc-ll';el.textContent=d.label;el.style.background=d.bg;el.style.borderColor=d.textDark+'88';el.style.color=d.textDark;leg.appendChild(el);});
}
function tcInit(){
  if(tcInited)return;tcInited=true;
  tcCV=document.getElementById('tc-canvas');tcCtx=tcCV.getContext('2d');
  tcWrap=document.getElementById('tc-wrap');tcCardLayer=document.getElementById('tc-card-layer');
  tcInitLegend();
  tcWrap.addEventListener('mousedown',e=>{if(e.button!==0)return;tcDrag=true;tcDS={x:e.clientX,y:e.clientY};tcTS={x:tcT.x,y:tcT.y};tcWrap.classList.add('grabbing');});
  window.addEventListener('mousemove',e=>{if(!tcDrag)return;tcT.x=tcTS.x+(e.clientX-tcDS.x);tcT.y=tcTS.y+(e.clientY-tcDS.y);tcApplyT();});
  window.addEventListener('mouseup',()=>{tcDrag=false;tcWrap.classList.remove('grabbing');});
  tcWrap.addEventListener('wheel',e=>{e.preventDefault();const r=tcWrap.getBoundingClientRect(),mx=e.clientX-r.left,my=e.clientY-r.top,d=e.deltaY>0?0.88:1.14,ns=Math.min(Math.max(tcT.s*d,0.12),4);tcT.x=mx-(mx-tcT.x)*(ns/tcT.s);tcT.y=my-(my-tcT.y)*(ns/tcT.s);tcT.s=ns;tcApplyT();},{passive:false});
  document.getElementById('tc-zi').onclick=()=>{tcT.s=Math.min(tcT.s*1.25,4);tcApplyT();};
  document.getElementById('tc-zo').onclick=()=>{tcT.s=Math.max(tcT.s*0.8,0.25);tcApplyT();};
  document.getElementById('tc-zr').onclick=()=>tcFitView();
  tcWrap.addEventListener('click',e=>{
    if(Math.abs(e.clientX-tcDS.x)>5||Math.abs(e.clientY-tcDS.y)>5)return;
    const r=tcWrap.getBoundingClientRect(),wx=(e.clientX-r.left-tcT.x)/tcT.s,wy=(e.clientY-r.top-tcT.y)/tcT.s,L=tcLayout();
    let hit=null;TECHS.forEach(n=>{const{x,y,w,h}=tcR(n,L);if(wx>=x&&wx<=x+w&&wy>=y&&wy<=y+h)hit=n;});
    tcSelNode=(hit&&tcSelNode&&hit.id===tcSelNode.id)?null:hit;tcDraw();tcUpdateCard();
  });
}

// AI-voice descriptions — poetic, chilling, written as the voice of the technology itself


function speakTech(id, btnEl) {
    stopSpeech();
    const text = TC_NM[id]?.voice;
    if (!text || !window.speechSynthesis) return;

    const doSpeak = () => {
        speakUtter = new SpeechSynthesisUtterance(text);
        const voices = speechSynthesis.getVoices();
        speakUtter.voice = voices.find(v => v.name === 'Google UK English Male')
                        || voices.find(v => /google uk/i.test(v.name) && /male/i.test(v.name))
                        || voices.find(v => v.lang === 'en-GB')
                        || voices[0];
        speakUtter.rate   = 1.0;
        speakUtter.pitch  = 0.5;
        speakUtter.volume = 1.0;
        if (btnEl) {
            btnEl.classList.add('active');
            speakUtter.onend  = () => btnEl.classList.remove('active');
            speakUtter.onerror = () => btnEl.classList.remove('active');
        }
        speechSynthesis.speak(speakUtter);
    };

    // Voices may not be loaded yet on first call
    if (speechSynthesis.getVoices().length > 0) {
        doSpeak();
    } else {
        speechSynthesis.addEventListener('voiceschanged', doSpeak, { once: true });
    }
}

function stopSpeech() {
    if (window.speechSynthesis) speechSynthesis.cancel();
    speakUtter = null;
}

window.confirmResearch = function(id, cost) {
    const tech = TC_NM[id];
    if (!tech) return;
    if (tech.access[tcCP]===false) { addLog('Your polity cannot access this technology.'); return; }
    if (!tech.pre.every(p=>G.techs.has(p))) { addLog(`Prerequisites not met: ${tech.pre.join(', ')}`); return; }
    tcResearch(id, cost);
};

export function clearTcSelection() { tcSelNode = null; }

export { TECHS, TC_NM, TC_DOM_META, TC_PL, NEW_TIER, NEW_COL, DOMAIN_META, EVENTS, EVENT_STATE, getTriggeredEvents, getAvailableEvents, resetEventState, getPolityKey, canAccess, prereqsMet, tcInit, tcDraw, tcUpdateCard, tcSetPolity, tcFitView, stopSpeech, speakTech, tcResearch, tcCancelResearch, tcCompleteResearch, applyTechEffects };
