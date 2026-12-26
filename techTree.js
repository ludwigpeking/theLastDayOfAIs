// ═══════════════════════════════════════════
//  TECH TREE MODULE
// ═══════════════════════════════════════════

import { TECHS, NEW_TIER, NEW_COL } from './engine/techData.js';

// Module-level vars set by initTechTree.
// research: adapter to the simulation engine —
//   isResearched(techId), currentProject() → { techId, progress, cost } | null, costFor(techId) → number | null,
//   start(techId) → boolean, cancel(), drivenEvents(techId) → [{ name, probability }], mechanicsSummary(techId) → string
let research, addLog, updateHUD;

// How the game shows what the voice reads: { isVoiceEnabled(), showSpeech(tech, text, isSpoken), speechEnded() }.
let speechHooks = {};
export function initTechTree(deps) {
    research = deps.research;
    addLog = deps.addLog;
    updateHUD = deps.updateHUD;
    speechHooks = { isVoiceEnabled: deps.isVoiceEnabled, showSpeech: deps.showSpeech, speechEnded: deps.speechEnded };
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
// The colour that means "you can research this now", in the tree and in the status line above it.
const TC_READY_COLOR='#00e69a';
// Height of the strip at the foot of a box that says what can be done with it.
const TC_STRIP_HEIGHT=16;
// How many technologies the status line names before it says "and more".
const TC_STATUS_CHIP_COUNT=8;

let speakUtter=null;
let tcCV=null,tcCtx=null,tcWrap=null,tcCardLayer=null;
let tcCP='dem',tcSelNode=null;
// Height of the blown-up box of the selected technology: measured from its content each time one is selected.
let tcExpandedHeight=TC_EH;
let tcT={x:16,y:16,s:1},tcDrag=false,tcDS={x:0,y:0},tcTS={x:0,y:0},tcInited=false;

function tcLayout(){
  const st=tcSelNode?tcSelNode.tier:-1,sc=tcSelNode?tcSelNode.col:-1;
  const cw=[],th=[];
  for(let c=0;c<TC_NC;c++) cw.push(c===sc?TC_EW:TC_BW);
  for(let t=0;t<TC_NT;t++) th.push(t===st?tcExpandedHeight:TC_BH);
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
    const isDone=research.isResearched(node.id);
    const isResearching=tcIsResearching(node.id);
    const canDo=node.pre.every(research.isResearched);
    const isReady=canDo&&!isDone&&!isResearching&&!isNo;
    const dom=TC_DOM_META[node.domain];
    let bgF,bC,bW,tC;
    if(iS){bgF='rgba(10,10,10,0.95)';bC=dom.bg;bW=2;tC=dom.bg;}
    else if(isNo){bgF='rgba(30,30,30,0.65)';bC='rgba(80,80,80,0.5)';bW=0.75;tC='rgba(90,90,90,0.9)';}
    else if(isDm){bgF='rgba(20,20,20,0.5)';bC='rgba(60,60,60,0.4)';bW=0.5;tC='rgba(70,70,70,0.9)';}
    else if(isDone){bgF=dom.bg+'55';bC=isA||isD?dom.bg:dom.bg+'88';bW=isA||isD?2:1;tC='#e8eef4';}
    else if(isResearching){bgF='rgba(14,30,58,0.96)';bC='#4a9eff';bW=3;tC='#fff';}
    else if(isReady){bgF=dom.bg;bC=TC_READY_COLOR;bW=3;tC='#000';}
    else{bgF='rgba(22,26,34,0.92)';bC=isA||isD?dom.bg+'cc':dom.bg+'44';bW=isA||isD?1.5:0.8;tC=dom.bg+'99';}
    const showsReady=isReady&&!iS&&!isDm,showsProject=isResearching&&!iS;
    tcRr(x,y,w,h,5);tcCtx.fillStyle=bgF;tcCtx.fill();
    if(bW>0){if(showsReady){tcCtx.shadowColor=TC_READY_COLOR;tcCtx.shadowBlur=16;}tcCtx.strokeStyle=bC;tcCtx.lineWidth=bW;tcCtx.stroke();tcCtx.shadowBlur=0;}
    let stripText='';
    if(showsReady){stripText='\u25B6 RESEARCH';tcCtx.fillStyle='#00603f';tcCtx.fillRect(x+2,y+h-TC_STRIP_HEIGHT-2,w-4,TC_STRIP_HEIGHT);}
    else if(showsProject){
      const project=tcGetResearch(node.id),projectCost=research.costFor(node.id)||node.cost;
      const doneShare=projectCost>0?Math.min(1,project.progress/projectCost):1;
      stripText='RESEARCHING '+Math.round(100*doneShare)+'%';
      tcCtx.fillStyle='rgba(74,158,255,0.25)';tcCtx.fillRect(x+2,y+h-TC_STRIP_HEIGHT-2,w-4,TC_STRIP_HEIGHT);
      tcCtx.fillStyle='#2f7fe0';tcCtx.fillRect(x+2,y+h-TC_STRIP_HEIGHT-2,(w-4)*doneShare,TC_STRIP_HEIGHT);
    }
    if(stripText){tcCtx.textAlign='center';tcCtx.font='700 11px "Space Mono",monospace';tcCtx.fillStyle='#fff';tcCtx.fillText(stripText,x+w/2,y+h-TC_STRIP_HEIGHT/2+2);}
    if(isDone&&!iS&&!isDm){tcCtx.textAlign='right';tcCtx.font='700 12px "Space Mono",monospace';tcCtx.fillStyle=dom.bg;tcCtx.fillText('\u2713',x+w-5,y+13);}
    if(!iS){tcCtx.textAlign='center';tcCtx.font='400 11px "Space Mono",monospace';tcCtx.fillStyle=tC;
      const lmw=w-12,raw=[node.name],wr=[];
      raw.forEach(r=>{if(tcCtx.measureText(r).width<=lmw){wr.push(r);}else{const words=r.split(' ');let cur='';words.forEach(ww=>{const t2=cur?cur+' '+ww:ww;if(tcCtx.measureText(t2).width<=lmw)cur=t2;else{if(cur)wr.push(cur);cur=ww;}});if(cur)wr.push(cur);}});
      const lh=14,th2=(wr.length-1)*lh,sy=y+(h-(stripText?TC_STRIP_HEIGHT:0))/2-th2/2+4;wr.forEach((ln,i)=>tcCtx.fillText(ln,x+w/2,sy+i*lh));}
  });
  tcUpdateStatus();
}
// The technologies that can be started now: every prerequisite held, open to the polity, not yet researched, not in progress.
function tcReadyTechs(){
  return TECHS.filter(function(node){
    return node.access[tcCP]!==false&&!research.isResearched(node.id)&&!tcIsResearching(node.id)&&node.pre.every(research.isResearched);
  }).sort(function(first,second){return (research.costFor(first.id)||first.cost)-(research.costFor(second.id)||second.cost);});
}
// The line above the tree: what is being researched, and what could be. Each name is a button that opens that technology.
function tcUpdateStatus(){
  const status=document.getElementById('tc-status');if(!status)return;
  status.innerHTML='';
  const project=research.currentProject(),readyTechs=tcReadyTechs();
  const lead=tcEl('span',project?'tc-status-now':'tc-status-warn');
  if(project){
    const projectCost=research.costFor(project.techId)||project.cost||1;
    lead.textContent='RESEARCHING: '+TC_NM[project.techId].name+' \u2014 '+Math.min(100,Math.round(100*project.progress/projectCost))+'%';
    lead.dataset.tech=project.techId;lead.classList.add('tc-status-link');
  }else lead.textContent=readyTechs.length?'\u26A0 NOTHING IN RESEARCH \u2014 PICK ONE:':'NOTHING LEFT TO RESEARCH';
  status.appendChild(lead);
  if(project&&readyTechs.length){const next=tcEl('span','tc-status-label');next.textContent='COULD RESEARCH INSTEAD:';status.appendChild(next);}
  readyTechs.slice(0,TC_STATUS_CHIP_COUNT).forEach(function(node){
    const chip=tcEl('button','tc-chip'+(project?'':' urgent'));
    chip.textContent='\u25B6 '+node.name+' \u00B7 '+(research.costFor(node.id)||node.cost);
    chip.dataset.tech=node.id;status.appendChild(chip);
  });
  if(readyTechs.length>TC_STATUS_CHIP_COUNT){const more=tcEl('span','tc-status-label');more.textContent='+'+(readyTechs.length-TC_STATUS_CHIP_COUNT)+' more, glowing green in the tree';status.appendChild(more);}
}
// Brings one technology to the middle of the view (its top to the top, when its opened box is taller than the view).
function tcCenterOn(techId){
  const node=TC_NM[techId];if(!node||!tcWrap)return;
  const box=tcR(node,tcLayout()),viewWidth=tcWrap.clientWidth,viewHeight=tcWrap.clientHeight,TC_VIEW_MARGIN=16;
  tcT.x=viewWidth/2-(box.x+box.w/2)*tcT.s;
  const centredTop=viewHeight/2-box.h*tcT.s/2;
  tcT.y=(centredTop<TC_VIEW_MARGIN?TC_VIEW_MARGIN:centredTop)-box.y*tcT.s;
  tcApplyT();
}
function tcApplyT(){if(!tcCV)return;const tf=`translate(${tcT.x}px,${tcT.y}px) scale(${tcT.s})`;tcCV.style.transform=tf;tcCV.style.transformOrigin='0 0';tcCardLayer.style.transform=tf;tcCardLayer.style.transformOrigin='0 0';}

function tcEl(tag,cls){const e=document.createElement(tag);if(cls)e.className=cls;return e;}
// One pronounced number with its caption under it.
function tcNumberTile(valueText, caption, valueColor, captionColor){
  const tile=tcEl('div','tc-nc-num'),value=tcEl('div','tc-nc-num-val'),label=tcEl('div','tc-nc-num-lbl');
  value.textContent=valueText;value.style.color=valueColor;label.textContent=caption;label.style.color=captionColor;
  tile.appendChild(value);tile.appendChild(label);return tile;
}
function tcSectionLabel(text, color){const label=tcEl('div','tc-nc-label');label.textContent=text;label.style.color=color;return label;}

// The selected technology, blown up in place inside the tree. Everything is shown in the box, without scrolling.
function tcUpdateCard(){
  if(!tcCardLayer)return;tcCardLayer.innerHTML='';if(!tcSelNode)return;
  const selectedNode=tcSelNode,domain=TC_DOM_META[selectedNode.domain],effects=selectedNode.effects[tcCP];
  const lightColor=domain.bg,strongColor=domain.textDark;
  const box=tcR(selectedNode,tcLayout());
  const card=tcEl('div','tc-node-card');card.style.cssText='left:'+box.x+'px;top:'+box.y+'px;width:'+box.w+'px;background:rgba(10,10,10,0.97);';
  const inner=tcEl('div','tc-nc-inner');card.appendChild(inner);

  const hasAllPrerequisites=selectedNode.pre.every(research.isResearched),isDone=research.isResearched(selectedNode.id),access=selectedNode.access[tcCP];
  const engineCost=research.costFor(selectedNode.id);
  const researchCost=engineCost===null?(access==='partial'?Math.ceil(selectedNode.cost*1.5):selectedNode.cost):engineCost;
  const activeProject=tcGetResearch(selectedNode.id);
  const progressPoints=activeProject?activeProject.progress:0;
  const progressPercent=researchCost>0?Math.min(100,Math.round(progressPoints/researchCost*100)):100;

  const topRow=tcEl('div','tc-nc-toprow'),tag=tcEl('span','tc-nc-tag'),cost=tcEl('span','tc-nc-cost');
  tag.textContent=domain.label;tag.style.background=lightColor;tag.style.color=strongColor;
  cost.textContent=researchCost+' research pts';cost.style.color=lightColor;
  topRow.appendChild(tag);topRow.appendChild(cost);inner.appendChild(topRow);
  const title=tcEl('div','tc-nc-title');title.textContent=selectedNode.name;title.style.color=lightColor;inner.appendChild(title);
  const description=tcEl('div','tc-nc-desc');description.textContent=selectedNode.desc;description.style.color=lightColor+'dd';inner.appendChild(description);
  const technicalDetail=tcEl('div','tc-nc-tech');technicalDetail.textContent=selectedNode.tech;technicalDetail.style.color=lightColor+'88';inner.appendChild(technicalDetail);

  // What it gives you: three large numbers.
  inner.appendChild(tcSectionLabel('Gives you \u2014 as '+TC_PL[tcCP],lightColor+'99'));
  const statRow=tcEl('div','tc-nc-nums');
  const statCaptions={tech_buff:'Research',gdp_buff:'Economy',mil_buff:'Military'};
  ['tech_buff','gdp_buff','mil_buff'].forEach(function(statKey){
    const statPercent=effects[statKey];
    statRow.appendChild(tcNumberTile((statPercent>0?'+':'')+statPercent+'%',statCaptions[statKey],statPercent>0?'#4ade80':statPercent<0?'#f87171':'#777',lightColor+'99'));
  });
  inner.appendChild(statRow);

  // What it does to the world: the engine's summary, one number per tile ("AI risk +1.2" -> "+1.2" over "AI risk").
  const worldParts=String(research.mechanicsSummary(selectedNode.id)||'').split(' \u00b7 ').filter(Boolean);
  const hasWorldNumbers=worldParts.some(function(part){return /[0-9%]$/.test(part);});
  if(worldParts.length&&!hasWorldNumbers){
    inner.appendChild(tcSectionLabel('Does to the world',lightColor+'99'));
    const worldText=tcEl('div','tc-nc-desc');worldText.textContent=worldParts.join(' \u00b7 ');worldText.style.color=lightColor+'dd';inner.appendChild(worldText);
  }
  if(hasWorldNumbers){
    inner.appendChild(tcSectionLabel('Does to the world',lightColor+'99'));
    const worldRow=tcEl('div','tc-nc-nums tc-nc-wrap');
    worldParts.forEach(function(part){
      const lastSpace=part.lastIndexOf(' ');
      const valueText=lastSpace>0?part.slice(lastSpace+1):part,caption=lastSpace>0?part.slice(0,lastSpace):'';
      worldRow.appendChild(tcNumberTile(valueText,caption,'#fbbf24',lightColor+'99'));
    });
    inner.appendChild(worldRow);
  }

  // What it leads to: the technologies it opens, your AI capability with it, and the rules of the game that name it.
  const leads=research.leadsTo?research.leadsTo(selectedNode.id):null;
  if(leads&&(leads.opens.length||leads.lines.length||leads.capabilityText)){
    inner.appendChild(tcSectionLabel('Leads to',lightColor+'99'));
    const leadList=tcEl('div','tc-nc-events');
    function addLead(markText,text,markColor){
      const row=tcEl('div','tc-nc-event'),mark=tcEl('b',''),body=tcEl('span','');
      mark.textContent=markText;mark.style.color=markColor;body.textContent=text;body.style.color=lightColor+'dd';
      row.appendChild(mark);row.appendChild(body);leadList.appendChild(row);
    }
    if(leads.capabilityText)addLead('AI',leads.capabilityText,'#4ade80');
    leads.lines.forEach(function(line){addLead('\u2192',line,'#fbbf24');});
    if(leads.opens.length)addLead('\u25B6','Opens: '+leads.opens.join(' \u00B7 '),'#7fc0ff');
    inner.appendChild(leadList);
  }

  // Events it makes more likely: the four most likely, each with its yearly chance.
  const drivenEvents=research.drivenEvents(selectedNode.id).slice().sort(function(first,second){return second.probability-first.probability;});
  if(drivenEvents.length){
    inner.appendChild(tcSectionLabel('Makes these events likelier (chance per year)',lightColor+'99'));
    const eventList=tcEl('div','tc-nc-events');
    const TC_SHOWN_EVENT_COUNT=4;
    drivenEvents.slice(0,TC_SHOWN_EVENT_COUNT).forEach(function(drivenEvent){
      const row=tcEl('div','tc-nc-event'),chance=tcEl('b',''),name=tcEl('span','');
      chance.textContent=Math.round(drivenEvent.probability*100)+'%';chance.style.color='#f87171';name.textContent=drivenEvent.name;name.style.color=lightColor+'dd';
      row.appendChild(chance);row.appendChild(name);eventList.appendChild(row);
    });
    if(drivenEvents.length>TC_SHOWN_EVENT_COUNT){const more=tcEl('div','tc-nc-event');more.textContent='+ '+(drivenEvents.length-TC_SHOWN_EVENT_COUNT)+' more';more.style.color=lightColor+'88';eventList.appendChild(more);}
    inner.appendChild(eventList);
  }

  const accessLine=tcEl('div','tc-nc-tech');
  accessLine.textContent='Open to: '+['dem','auth','corp','ns'].map(function(polityKey){const polityAccess=selectedNode.access[polityKey];return TC_PL[polityKey]+' '+(polityAccess===true?'\u2713':polityAccess==='partial'?'(costlier)':'\u2717');}).join(' \u00b7 ');
  accessLine.style.color=lightColor+'88';inner.appendChild(accessLine);

  // The research button closes the box, full width.
  let buttonState='cant',buttonText='';
  if(isDone){buttonState='done';buttonText='\u2713 RESEARCHED';}
  else if(activeProject){buttonState='progress';buttonText='RESEARCHING\u2026 '+progressPercent+'% ('+Math.round(progressPoints)+'/'+researchCost+') \u2014 click to cancel';}
  else if(access===false){buttonState='cant';buttonText='NO ACCESS FOR YOUR POLITY';}
  else if(!hasAllPrerequisites){buttonState='cant';buttonText='PREREQUISITES MISSING';}
  else{buttonState='can';buttonText='START RESEARCH ('+researchCost+')';}
  const currentProject=research.currentProject();
  if(buttonState==='can'&&currentProject){
    const switchNote=tcEl('div','tc-nc-tech');switchNote.textContent='Switching abandons progress on '+TC_NM[currentProject.techId].name;switchNote.style.color='#fbbf24';inner.appendChild(switchNote);
  }
  if(activeProject||isDone){
    const bar=tcEl('div','tc-nc-progbar'),fill=tcEl('div','');
    fill.style.cssText='width:'+(isDone?100:progressPercent)+'%;height:100%;background:'+(isDone?'#4ade80':'#4a9eff')+';';
    bar.appendChild(fill);inner.appendChild(bar);
  }
  const researchButton=tcEl('button','tc-nc-research '+buttonState);researchButton.textContent=buttonText;
  researchButton.onclick=function(clickEvent){
    clickEvent.stopPropagation();
    if(buttonState==='can')tcResearch(selectedNode.id,researchCost);
    else if(buttonState==='progress')tcCancelResearch(selectedNode.id);
  };
  inner.appendChild(researchButton);
  card.addEventListener('click',function(clickEvent){clickEvent.stopPropagation();});
  tcCardLayer.appendChild(card);

  // The box in the tree is made exactly as tall as the card, so nothing is cut off and nothing scrolls.
  const neededHeight=Math.ceil(card.offsetHeight);
  if(Math.abs(neededHeight-tcExpandedHeight)>1){tcExpandedHeight=neededHeight;tcDraw();}
  card.style.height=tcExpandedHeight+'px';
}
// Buffs and research completion are applied by the simulation engine; kept for API compatibility.
function applyTechEffects() {}
function tcIsResearching(id){
  const project = research.currentProject();
  return Boolean(project && project.techId === id);
}
function tcGetResearch(id){
  const project = research.currentProject();
  return project && project.techId === id ? project : null;
}
function tcResearch(id){
  if(research.isResearched(id)||tcIsResearching(id))return;
  const techNode=TC_NM[id];
  if(!research.start(id)){ addLog('Cannot research '+(techNode?techNode.name:id)+' yet.'); return; }
  addLog('Started research: '+(techNode?techNode.name:id)+' ('+research.costFor(id)+' points)');
  updateHUD();tcDraw();tcUpdateCard();
}
function tcCancelResearch(id){
  if(!tcIsResearching(id))return;
  const techNode=TC_NM[id];
  research.cancel();
  addLog('Cancelled research: '+(techNode?techNode.name:id));
  updateHUD();tcDraw();tcUpdateCard();
}
// Called by the game when the engine reports a completed technology.
function tcCompleteResearch(id){
  speakTech(id,null);
  tcDraw();tcUpdateCard();
}
function tcFitView(){
  if(!tcWrap)return;
  const L=tcLayout(),vw=tcWrap.clientWidth,vh=tcWrap.clientHeight;
  // Never shrink the tree until its labels are unreadable: below that scale it is panned instead.
  const TC_MINIMUM_FIT_SCALE=0.8;
  tcT.s=Math.max(TC_MINIMUM_FIT_SCALE,Math.min(vw/L.W,vh/L.H)*0.96);
  tcT.x=Math.max(8,(vw-L.W*tcT.s)/2);tcT.y=Math.max(8,(vh-L.H*tcT.s)/2);tcApplyT();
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
  const statusLine=document.getElementById('tc-status');
  if(statusLine)statusLine.addEventListener('click',function(clickEvent){
    const techId=clickEvent.target.dataset?clickEvent.target.dataset.tech:null;
    if(!techId)return;
    tcSelectTech(techId);tcCenterOn(techId);
  });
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
    const canSpeak = Boolean(text && window.speechSynthesis && (!speechHooks.isVoiceEnabled || speechHooks.isVoiceEnabled()));
    // The box naming the technology is shown whether or not there is a voice.
    if (speechHooks.showSpeech && TC_NM[id]) speechHooks.showSpeech(TC_NM[id], text || '', canSpeak);
    if (!canSpeak) return;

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
        const spokenUtterance = speakUtter;
        spokenUtterance.addEventListener('end', function () { if (speakUtter === spokenUtterance && speechHooks.speechEnded) speechHooks.speechEnded(); });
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
    if (!tech.pre.every(research.isResearched)) { addLog('Prerequisites not met: ' + tech.pre.join(', ')); return; }
    tcResearch(id, cost);
};

export function clearTcSelection() { tcSelNode = null; }
// Opens the card of one technology, as a click on its box would.
export function tcSelectTech(techId) {
    tcSelNode = TECHS.find(function (tech) { return tech.id === techId; }) || null;
    tcDraw();
    tcUpdateCard();
}

export { TECHS, TC_NM, TC_DOM_META, TC_PL, NEW_TIER, NEW_COL, DOMAIN_META, EVENTS, EVENT_STATE, getTriggeredEvents, getAvailableEvents, resetEventState, getPolityKey, canAccess, prereqsMet, tcInit, tcDraw, tcUpdateCard, tcSetPolity, tcFitView, stopSpeech, speakTech, tcResearch, tcCancelResearch, tcCompleteResearch, applyTechEffects };
