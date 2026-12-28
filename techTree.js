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

// ── The tree runs from left to right: a column for each tier, a row for each line of work ──
const TC_TIER_COUNT=Math.max(...TECHS.map(function(node){return node.tier;}))+1;
const TC_ROW_COUNT=Math.max(...TECHS.map(function(node){return node.col;}))+1;
const TC_BOX_WIDTH=138,TC_BOX_HEIGHT=36,TC_COLUMN_GAP=38,TC_ROW_GAP=7,TC_PADDING=14,TC_HEADER_HEIGHT=20;
const TC_COLUMN_STEP=TC_BOX_WIDTH+TC_COLUMN_GAP,TC_ROW_STEP=TC_BOX_HEIGHT+TC_ROW_GAP;
const TC_TREE_WIDTH=2*TC_PADDING+TC_TIER_COUNT*TC_COLUMN_STEP-TC_COLUMN_GAP;
const TC_TREE_HEIGHT=TC_HEADER_HEIGHT+2*TC_PADDING+TC_ROW_COUNT*TC_ROW_STEP-TC_ROW_GAP;
const TC_DPR=window.devicePixelRatio||1;
// The tree is enlarged by a CSS transform, so it is drawn at the zoom it is shown at: pixels of the canvas per pixel of
// the tree = screen pixels × zoom. Bounded, so the canvas stays within what browsers draw.
const TC_LARGEST_CANVAS_SIDE=16000,TC_LARGEST_CANVAS_AREA=120e6;
let tcDrawnPixelsPerTreePixel=0;
function tcPixelsPerTreePixelNow(){
  const wanted=TC_DPR*Math.max(1,tcT.s);
  const bySide=TC_LARGEST_CANVAS_SIDE/Math.max(TC_TREE_WIDTH,TC_TREE_HEIGHT);
  const byArea=Math.sqrt(TC_LARGEST_CANVAS_AREA/(TC_TREE_WIDTH*TC_TREE_HEIGHT));
  return Math.min(wanted,bySide,byArea);
}
// After a zoom has settled, draw again at the new sharpness.
let tcSharpenTimer=null;
function tcSharpenSoon(){
  clearTimeout(tcSharpenTimer);
  tcSharpenTimer=setTimeout(function(){if(Math.abs(tcPixelsPerTreePixelNow()-tcDrawnPixelsPerTreePixel)>0.01)tcDraw();},150);
}
// The tree draws its interface in the colours of the design system (style.css): read from the tokens at every drawing, so
// that the age of the world, which changes the accent, changes the tree too. Only the colours of the lines of work
// (TC_DOM_META) are the tree's own: they carry data. Every token colour is a six-digit hex, so that an alpha can be added.
function tcTokenColor(tokenName){return getComputedStyle(document.body).getPropertyValue(tokenName).trim();}
function tcColors(){
  return {
    ready:tcTokenColor('--color-good'),         // can be researched now
    thread:tcTokenColor('--color-accent'),      // still to be researched on the way to the technology in view
    researching:tcTokenColor('--color-accent'), // in research now
    walked:tcTokenColor('--color-good'),        // the way already researched
    opens:tcTokenColor('--color-text-secondary'),
    text:tcTokenColor('--color-text'),
    muted:tcTokenColor('--color-text-muted'),
    space:tcTokenColor('--color-space'),
    font:tcTokenColor('--font-display'),
  };
}
// How many technologies the status line names before it says "and more".
const TC_STATUS_CHIP_COUNT=6;
// Every label of the tree is drawn at this size in the display face of the console (condensed, so that a name still fits
// its box), and no text on screen is smaller than the smallest readable size.
const TC_LABEL_FONT_PIXELS=13,TC_SMALLEST_READABLE_PIXELS=12,TC_LABEL_LINE_PIXELS=14;
// The display face is drawn in its own cut, never made bold; a box is square, as every frame of the console.
const TC_LABEL_FONT_WEIGHT='400',TC_BOX_CORNER_RADIUS=0;
// The tree is never shrunk below this: a smaller scale would draw its labels under the readable size, so it is moved instead.
// FIT shows as much of the tree as this allows; it is never enlarged beyond TC_LARGEST_FIT_SCALE by FIT, nor beyond TC_MAXIMUM_SCALE by zooming.
const TC_MINIMUM_SCALE=TC_SMALLEST_READABLE_PIXELS/TC_LABEL_FONT_PIXELS,TC_LARGEST_FIT_SCALE=1.25,TC_MAXIMUM_SCALE=2;
const TC_TIER_NUMERALS=['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV','XVI'];

let speakUtter=null;
let tcCV=null,tcCtx=null,tcWrap=null,tcDetail=null;
let tcCP='dem',tcSelNode=null;
let tcT={x:0,y:0,s:1},tcDrag=false,tcDS={x:0,y:0},tcTS={x:0,y:0},tcInited=false;
// The technology the view was last centred on, so that it moves only when the thread changes.
let tcCentredTechId=null;
// The height of the view the tree was last fitted to: when the rows above the tree grow or shrink, it is fitted again.
let tcFittedViewHeight=0;

function tcBoxOf(node){return{x:TC_PADDING+node.tier*TC_COLUMN_STEP,y:TC_HEADER_HEIGHT+TC_PADDING+node.col*TC_ROW_STEP,w:TC_BOX_WIDTH,h:TC_BOX_HEIGHT};}
function tcAncestorsOf(techId){
  const found=new Set();
  function walk(id){if(found.has(id))return;found.add(id);(TC_NM[id]?TC_NM[id].pre:[]).forEach(walk);}
  walk(techId);found.delete(techId);return found;
}
function tcChildrenOf(techId){return TECHS.filter(function(node){return node.pre.includes(techId);});}
function tcRoundedRect(x,y,w,h,r){tcCtx.beginPath();tcCtx.moveTo(x+r,y);tcCtx.lineTo(x+w-r,y);tcCtx.quadraticCurveTo(x+w,y,x+w,y+r);tcCtx.lineTo(x+w,y+h-r);tcCtx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);tcCtx.lineTo(x+r,y+h);tcCtx.quadraticCurveTo(x,y+h,x,y+h-r);tcCtx.lineTo(x,y+r);tcCtx.quadraticCurveTo(x,y,x+r,y);tcCtx.closePath();}

// The technology the tree is read from: the one clicked, else the one in research, else the cheapest that could be begun.
function tcFocusNode(){
  if(tcSelNode)return tcSelNode;
  const project=research.currentProject();
  if(project&&TC_NM[project.techId])return TC_NM[project.techId];
  return tcReadyTechs()[0]||null;
}
// What is still to be researched before the technology, earliest first.
function tcMissingBefore(techId){
  return Array.from(tcAncestorsOf(techId)).map(function(id){return TC_NM[id];})
    .filter(function(node){return node&&!research.isResearched(node.id);})
    .sort(function(first,second){return first.tier-second.tier||first.col-second.col;});
}

// A line from a technology to one it opens: out of the right side, into the left side, with square corners. A line
// that crosses more than one column travels in the gap between two rows, so that it never runs through a box.
function tcTraceEdge(parent,child){
  const from=tcBoxOf(parent),to=tcBoxOf(child);
  const startX=from.x+from.w,startY=from.y+from.h/2,endX=to.x,endY=to.y+to.h/2;
  const channelBeforeChild=endX-TC_COLUMN_GAP/2;
  tcCtx.beginPath();tcCtx.moveTo(startX,startY);
  if(child.tier-parent.tier<=1){
    tcCtx.lineTo(channelBeforeChild,startY);tcCtx.lineTo(channelBeforeChild,endY);
  }else{
    const channelAfterParent=startX+TC_COLUMN_GAP/2;
    const laneY=child.col>=parent.col?to.y-TC_ROW_GAP/2:to.y+to.h+TC_ROW_GAP/2;
    tcCtx.lineTo(channelAfterParent,startY);tcCtx.lineTo(channelAfterParent,laneY);
    tcCtx.lineTo(channelBeforeChild,laneY);tcCtx.lineTo(channelBeforeChild,endY);
  }
  tcCtx.lineTo(endX-1,endY);tcCtx.stroke();
  tcCtx.beginPath();tcCtx.moveTo(endX-6,endY-3.5);tcCtx.lineTo(endX,endY);tcCtx.lineTo(endX-6,endY+3.5);tcCtx.closePath();tcCtx.fill();
}
function tcStrokeEdge(parent,child,color,lineWidth){
  tcCtx.strokeStyle=color;tcCtx.fillStyle=color;tcCtx.lineWidth=lineWidth;tcCtx.lineJoin='round';
  tcTraceEdge(parent,child);
}
// The name of a technology on at most two lines of the box.
function tcNameLines(name,widthLimit){
  const lines=[];let line='';
  name.split(' ').forEach(function(word){
    const candidate=line?line+' '+word:word;
    if(tcCtx.measureText(candidate).width<=widthLimit)line=candidate;else{if(line)lines.push(line);line=word;}
  });
  if(line)lines.push(line);
  if(lines.length>2){
    let last=lines.slice(1).join(' ');
    while(last.length>1&&tcCtx.measureText(last+'\u2026').width>widthLimit)last=last.slice(0,-1);
    return [lines[0],last+'\u2026'];
  }
  return lines;
}

function tcDraw(){
  if(!tcCV)return;
  if(tcWrap.clientHeight&&tcWrap.clientHeight!==tcFittedViewHeight)tcFitView();
  tcDrawnPixelsPerTreePixel=tcPixelsPerTreePixelNow();
  tcCV.width=Math.round(TC_TREE_WIDTH*tcDrawnPixelsPerTreePixel);tcCV.height=Math.round(TC_TREE_HEIGHT*tcDrawnPixelsPerTreePixel);tcCV.style.width=TC_TREE_WIDTH+'px';tcCV.style.height=TC_TREE_HEIGHT+'px';
  tcCtx.setTransform(tcDrawnPixelsPerTreePixel,0,0,tcDrawnPixelsPerTreePixel,0,0);tcCtx.clearRect(0,0,TC_TREE_WIDTH,TC_TREE_HEIGHT);
  const colors=tcColors();
  const focusNode=tcFocusNode();
  const ancestors=focusNode?tcAncestorsOf(focusNode.id):new Set();
  const childIds=new Set(focusNode?tcChildrenOf(focusNode.id).map(function(node){return node.id;}):[]);
  function isOnThread(techId){return Boolean(focusNode)&&(techId===focusNode.id||ancestors.has(techId));}

  // The tiers: a band and a numeral for each.
  for(let tier=0;tier<TC_TIER_COUNT;tier++){
    const bandX=TC_PADDING+tier*TC_COLUMN_STEP-TC_COLUMN_GAP/2;
    tcCtx.fillStyle=colors.text+(tier%2===0?'09':'03');
    tcCtx.fillRect(bandX,0,TC_COLUMN_STEP,TC_TREE_HEIGHT);
    tcCtx.fillStyle=colors.muted;tcCtx.font=TC_LABEL_FONT_WEIGHT+' '+TC_LABEL_FONT_PIXELS+'px '+colors.font;tcCtx.textAlign='center';
    tcCtx.fillText(TC_TIER_NUMERALS[tier]||String(tier+1),bandX+TC_COLUMN_STEP/2,TC_HEADER_HEIGHT-4);
  }

  // Lines. Faint: each step from one tier to the next. On top: the thread to the technology in view, and what it opens.
  TECHS.forEach(function(node){node.pre.forEach(function(parentId){
    const parent=TC_NM[parentId];
    if(!parent||node.tier-parent.tier!==1||(isOnThread(node.id)&&isOnThread(parentId)))return;
    tcStrokeEdge(parent,node,colors.muted+'44',1);
  });});
  if(focusNode){
    tcChildrenOf(focusNode.id).forEach(function(child){tcStrokeEdge(focusNode,child,colors.opens+'aa',1.5);});
    // Walked lines first, the lines still to be walked on top of them.
    [true,false].forEach(function(drawsWalked){
      TECHS.forEach(function(node){
        if(!isOnThread(node.id))return;
        node.pre.forEach(function(parentId){
          const parent=TC_NM[parentId];if(!parent)return;
          const isWalked=research.isResearched(parentId)&&research.isResearched(node.id);
          if(isWalked!==drawsWalked)return;
          if(isWalked)tcStrokeEdge(parent,node,colors.walked+'99',1.5);else tcStrokeEdge(parent,node,colors.thread,2.5);
        });
      });
    });
  }

  // Boxes.
  TECHS.forEach(function(node){
    const box=tcBoxOf(node),domain=TC_DOM_META[node.domain];
    const isFocus=Boolean(focusNode)&&focusNode.id===node.id,isThread=isOnThread(node.id),isOpened=childIds.has(node.id);
    const isClosed=node.access[tcCP]===false;
    const isDone=research.isResearched(node.id),isResearching=tcIsResearching(node.id);
    const isReady=!isDone&&!isResearching&&!isClosed&&node.pre.every(research.isResearched);
    let fill,border,borderWidth,textColor;
    if(isClosed){fill=colors.space+'b3';border=colors.muted+'55';borderWidth=1;textColor=colors.muted;}
    else if(isDone){fill=domain.bg+'40';border=domain.bg+'aa';borderWidth=1;textColor=colors.text;}
    else if(isResearching){fill=colors.space+'f5';border=colors.researching;borderWidth=2.5;textColor=colors.text;}
    else if(isReady){fill=domain.bg+'38';border=colors.ready;borderWidth=2;textColor=colors.text;}
    else{fill=colors.space+'f2';border=domain.bg+'55';borderWidth=1;textColor=domain.bg+'cc';}
    if(isThread&&!isDone&&!isResearching&&!isReady&&!isClosed){border=colors.thread;borderWidth=2;textColor=colors.text;}
    if(isOpened&&!isDone&&!isReady&&!isClosed){border=colors.opens;borderWidth=1.5;}
    tcRoundedRect(box.x,box.y,box.w,box.h,TC_BOX_CORNER_RADIUS);tcCtx.fillStyle=fill;tcCtx.fill();
    if(isResearching){
      const project=tcGetResearch(node.id),projectCost=research.costFor(node.id)||node.cost;
      const doneShare=projectCost>0?Math.min(1,project.progress/projectCost):1;
      tcCtx.save();tcRoundedRect(box.x,box.y,box.w,box.h,TC_BOX_CORNER_RADIUS);tcCtx.clip();
      tcCtx.fillStyle=colors.researching+'55';tcCtx.fillRect(box.x,box.y,box.w*doneShare,box.h);tcCtx.restore();
    }
    tcRoundedRect(box.x,box.y,box.w,box.h,TC_BOX_CORNER_RADIUS);
    if(isReady){tcCtx.shadowColor=colors.ready;tcCtx.shadowBlur=10;}
    tcCtx.strokeStyle=border;tcCtx.lineWidth=borderWidth;tcCtx.stroke();tcCtx.shadowBlur=0;
    if(isFocus){tcRoundedRect(box.x-4,box.y-4,box.w+8,box.h+8,TC_BOX_CORNER_RADIUS);tcCtx.strokeStyle=colors.text;tcCtx.lineWidth=2;tcCtx.stroke();}
    // A strip of the colour of its line of work, so that a box says what kind it is whatever its state.
    tcCtx.fillStyle=isClosed?colors.muted+'99':domain.bg;tcCtx.fillRect(box.x+1,box.y+4,3,box.h-8);
    tcCtx.textAlign='center';tcCtx.font=TC_LABEL_FONT_WEIGHT+' '+TC_LABEL_FONT_PIXELS+'px '+colors.font;tcCtx.fillStyle=textColor;

    const lines=tcNameLines((isDone?'\u2713 ':'')+node.name,box.w-14),lineHeight=TC_LABEL_LINE_PIXELS;
    const firstBaseline=box.y+box.h/2-(lines.length-1)*lineHeight/2+5;
    lines.forEach(function(line,index){tcCtx.fillText(line,box.x+box.w/2+2,firstBaseline+index*lineHeight);});
  });
  tcUpdateStatus();
  // The view follows the thread: when the technology in view changes, it is brought to the middle.
  const focusId=focusNode?focusNode.id:null;
  if(focusId!==tcCentredTechId){tcCentredTechId=focusId;if(focusId)tcCenterOn(focusId);}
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
  // First what is in research (a word, the name, the share done), or that nothing is; then what could be begun.
  const word=tcEl('span','label');word.textContent=project?'In research':'Nothing in research';status.appendChild(word);
  if(project){
    const projectCost=research.costFor(project.techId)||project.cost||1;
    const lead=tcEl('span','tc-status-now tc-status-link');
    lead.textContent=TC_NM[project.techId].name+' \u00B7 '+Math.min(100,Math.round(100*project.progress/projectCost))+'%';
    lead.dataset.tech=project.techId;status.appendChild(lead);
  }else{
    const lead=tcEl('span','tc-status-warn');lead.textContent=readyTechs.length?'Choose one: a green box, or one of these':'Nothing is left to research';status.appendChild(lead);
  }
  if(project&&readyTechs.length){const next=tcEl('span','label');next.textContent='Ready';status.appendChild(next);}
  readyTechs.slice(0,TC_STATUS_CHIP_COUNT).forEach(function(node){
    const chip=tcEl('button','tc-chip'+(project?'':' urgent'));
    chip.textContent=node.name;chip.title=(research.costFor(node.id)||node.cost)+' research points';
    chip.dataset.tech=node.id;status.appendChild(chip);
  });
  if(readyTechs.length>TC_STATUS_CHIP_COUNT){const more=tcEl('span','muted');more.textContent='+'+(readyTechs.length-TC_STATUS_CHIP_COUNT)+' more in green';status.appendChild(more);}

}
// Keeps the tree inside the view: it cannot be dragged away, and a tree smaller than the view sits at its start.
function tcClampView(){
  if(!tcWrap)return;
  const viewWidth=tcWrap.clientWidth,viewHeight=tcWrap.clientHeight;
  const drawnWidth=TC_TREE_WIDTH*tcT.s,drawnHeight=TC_TREE_HEIGHT*tcT.s;
  tcT.x=drawnWidth<=viewWidth?0:Math.min(0,Math.max(viewWidth-drawnWidth,tcT.x));
  tcT.y=drawnHeight<=viewHeight?0:Math.min(0,Math.max(viewHeight-drawnHeight,tcT.y));
}
// Brings one technology to the middle of the view.
function tcCenterOn(techId){
  const node=TC_NM[techId];if(!node||!tcWrap)return;
  const box=tcBoxOf(node);
  tcT.x=tcWrap.clientWidth/2-(box.x+box.w/2)*tcT.s;
  tcT.y=tcWrap.clientHeight/2-(box.y+box.h/2)*tcT.s;
  tcApplyT();
}
function tcApplyT(){
  if(!tcCV)return;
  tcClampView();
  tcCV.style.transform='translate('+tcT.x+'px,'+tcT.y+'px) scale('+tcT.s+')';tcCV.style.transformOrigin='0 0';
}

function tcEl(tag,cls){const e=document.createElement(tag);if(cls)e.className=cls;return e;}
// One pronounced number with its caption under it. toneClass: good, bad or muted (classes of the design system).
function tcNumberTile(valueText, caption, toneClass){
  const tile=tcEl('div','tc-nc-num'),value=tcEl('div','tc-nc-num-val'+(toneClass?' '+toneClass:'')),label=tcEl('div','tc-nc-num-lbl');
  value.textContent=valueText;label.textContent=caption;
  tile.appendChild(value);tile.appendChild(label);return tile;
}
function tcSectionLabel(text){const label=tcEl('div','tc-nc-label');label.textContent=text;return label;}
function tcTextLine(text,cls){const line=tcEl('div',cls);line.textContent=text;return line;}
// A row of technology names, each a button that brings that technology into view.
function tcTechLinks(nodes){
  const row=tcEl('div','tc-nc-links');
  nodes.forEach(function(node){
    const link=tcEl('button','tc-chip'+(research.isResearched(node.id)?' held':''));
    link.textContent=(research.isResearched(node.id)?'\u2713 ':'')+node.name;
    link.onclick=function(clickEvent){clickEvent.stopPropagation();tcSelectTech(node.id);};
    row.appendChild(link);
  });
  return row;
}

// The technology in view, in the panel beside the tree. It leads with what can be done: its name, its price and the
// button (BEGIN RESEARCH is the screen's primary button when nothing is in research); then what it needs, what it is,
// what it leads to and what it gives. Its line of work keeps its own colour on the tag (data); the rest is in the system.
function tcUpdateCard(){
  if(!tcDetail)return;tcDetail.innerHTML='';
  const selectedNode=tcFocusNode();
  if(!selectedNode)return;
  const domain=TC_DOM_META[selectedNode.domain],effects=selectedNode.effects[tcCP];
  const card=tcEl('div','tc-node-card');
  const inner=tcEl('div','tc-nc-inner');card.appendChild(inner);

  const hasAllPrerequisites=selectedNode.pre.every(research.isResearched),isDone=research.isResearched(selectedNode.id),access=selectedNode.access[tcCP];
  const engineCost=research.costFor(selectedNode.id);
  const researchCost=engineCost===null?(access==='partial'?Math.ceil(selectedNode.cost*1.5):selectedNode.cost):engineCost;
  const activeProject=tcGetResearch(selectedNode.id);
  const progressPoints=activeProject?activeProject.progress:0;
  const progressPercent=researchCost>0?Math.min(100,Math.round(progressPoints/researchCost*100)):100;
  const currentProject=research.currentProject();

  const topRow=tcEl('div','tc-nc-toprow'),tag=tcEl('span','tc-nc-tag'),cost=tcEl('span','muted');
  tag.textContent=domain.label+' \u00B7 tier '+(TC_TIER_NUMERALS[selectedNode.tier]||selectedNode.tier+1);tag.style.borderColor=domain.bg+'66';tag.style.color=domain.bg;
  cost.textContent=researchCost+' research points';
  topRow.appendChild(tag);topRow.appendChild(cost);inner.appendChild(topRow);
  inner.appendChild(tcTextLine(selectedNode.name,'title tc-nc-title'));

  // What can be done about it, first, so that it is never below the fold.
  const missing=tcMissingBefore(selectedNode.id);
  if(isDone||activeProject){
    const bar=tcEl('div','tc-nc-progbar'),fill=tcEl('div','tc-nc-progfill'+(isDone?' done':''));
    fill.style.width=(isDone?100:progressPercent)+'%';
    bar.appendChild(fill);inner.appendChild(bar);
  }
  if(isDone)inner.appendChild(tcTextLine('\u2713 Researched','good'));
  else if(activeProject){
    inner.appendChild(tcTextLine(progressPercent+'% done \u00B7 '+Math.round(progressPoints)+' of '+researchCost+' points','secondary'));
    const stopButton=tcEl('button','button tc-nc-stop');stopButton.textContent='Stop this research';
    stopButton.onclick=function(clickEvent){clickEvent.stopPropagation();tcCancelResearch(selectedNode.id);};
    inner.appendChild(stopButton);
  }else if(access===false)inner.appendChild(tcTextLine('Not open to your kind of power','bad'));
  else if(!hasAllPrerequisites)inner.appendChild(tcTextLine(missing.length+(missing.length===1?' technology':' technologies')+' to research first','bad'));
  else{
    // Nothing in research: this is the thing to do, the screen's one primary button. Something in research: a quiet switch.
    const researchButton=tcEl('button','button tc-nc-research can'+(currentProject?'':' button-primary'));
    researchButton.textContent=currentProject?'Research this instead':'Begin research';
    researchButton.onclick=function(clickEvent){clickEvent.stopPropagation();tcResearch(selectedNode.id,researchCost);};
    inner.appendChild(researchButton);
    if(currentProject)inner.appendChild(tcTextLine('Switching abandons the progress on '+TC_NM[currentProject.techId].name+'.','accent'));
  }

  // The thread: what stands between you and this technology, earliest first. The first of them can be begun now.
  if(!isDone&&missing.length){
    inner.appendChild(tcSectionLabel('The way there, in this order'));
    inner.appendChild(tcTechLinks(missing));
  }else if(selectedNode.pre.length){
    inner.appendChild(tcSectionLabel('Built on'));
    inner.appendChild(tcTechLinks(selectedNode.pre.map(function(id){return TC_NM[id];}).filter(Boolean)));
  }

  inner.appendChild(tcTextLine(selectedNode.desc,'tc-nc-desc'));

  // What it gives you: three large numbers.
  inner.appendChild(tcSectionLabel('Gives you, as '+TC_PL[tcCP]));
  const statRow=tcEl('div','tc-nc-nums');
  const statCaptions={tech_buff:'Research',gdp_buff:'Economy',mil_buff:'Military'};
  ['tech_buff','gdp_buff','mil_buff'].forEach(function(statKey){
    const statPercent=effects[statKey];
    statRow.appendChild(tcNumberTile((statPercent>0?'+':'')+statPercent+'%',statCaptions[statKey],statPercent>0?'good':statPercent<0?'bad':'muted'));
  });
  inner.appendChild(statRow);

  // What it leads to: your AI capability with it, the rules of the game that name it, and the technologies it opens.
  const leads=research.leadsTo?research.leadsTo(selectedNode.id):null;
  const opened=tcChildrenOf(selectedNode.id);
  if(opened.length||(leads&&(leads.lines.length||leads.capabilityText))){
    inner.appendChild(tcSectionLabel('Leads to'));
    const leadList=tcEl('div','tc-nc-events');
    function addLead(markText,text,markClass){
      const row=tcEl('div','tc-nc-event'),mark=tcEl('b',markClass),body=tcEl('span','secondary');
      mark.textContent=markText;body.textContent=text;
      row.appendChild(mark);row.appendChild(body);leadList.appendChild(row);
    }
    if(leads&&leads.capabilityText)addLead('AI',leads.capabilityText,'machine');
    if(leads)leads.lines.forEach(function(line){addLead('\u2192',line,'muted');});
    if(leadList.children.length)inner.appendChild(leadList);
    if(opened.length)inner.appendChild(tcTechLinks(opened));
  }

  // What it does to the world: the engine's summary, one number per tile ("AI risk +1.2" -> "+1.2" over "AI risk").
  const worldParts=String(research.mechanicsSummary(selectedNode.id)||'').split(' \u00b7 ').filter(Boolean);
  const hasWorldNumbers=worldParts.some(function(part){return /[0-9%]$/.test(part);});
  if(worldParts.length){
    inner.appendChild(tcSectionLabel('Does to the world'));
    if(!hasWorldNumbers)inner.appendChild(tcTextLine(worldParts.join(' \u00b7 '),'tc-nc-desc'));
    else{
      const worldRow=tcEl('div','tc-nc-nums tc-nc-wrap');
      worldParts.forEach(function(part){
        const lastSpace=part.lastIndexOf(' ');
        const valueText=lastSpace>0?part.slice(lastSpace+1):part,caption=lastSpace>0?part.slice(0,lastSpace):'';
        worldRow.appendChild(tcNumberTile(valueText,caption,''));
      });
      inner.appendChild(worldRow);
    }
  }

  // Events it makes more likely: the three most likely, each with its yearly chance.
  const drivenEvents=research.drivenEvents(selectedNode.id).slice().sort(function(first,second){return second.probability-first.probability;});
  if(drivenEvents.length){
    inner.appendChild(tcSectionLabel('Makes these likelier, chance a year'));
    const eventList=tcEl('div','tc-nc-events');
    const TC_SHOWN_EVENT_COUNT=3;
    drivenEvents.slice(0,TC_SHOWN_EVENT_COUNT).forEach(function(drivenEvent){
      const row=tcEl('div','tc-nc-event'),chance=tcEl('b','bad'),name=tcEl('span','secondary');
      chance.textContent=Math.round(drivenEvent.probability*100)+'%';name.textContent=drivenEvent.name;
      row.appendChild(chance);row.appendChild(name);eventList.appendChild(row);
    });
    if(drivenEvents.length>TC_SHOWN_EVENT_COUNT)eventList.appendChild(tcTextLine('+ '+(drivenEvents.length-TC_SHOWN_EVENT_COUNT)+' more','muted'));
    inner.appendChild(eventList);
  }

  inner.appendChild(tcTextLine(selectedNode.tech,'tc-nc-tech muted'));
  inner.appendChild(tcTextLine('Open to: '+['dem','auth','corp','ns'].map(function(polityKey){const polityAccess=selectedNode.access[polityKey];return TC_PL[polityKey]+' '+(polityAccess===true?'\u2713':polityAccess==='partial'?'(costlier)':'\u2717');}).join(' \u00b7 '),'tc-nc-tech muted'));
  tcDetail.appendChild(card);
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
// The whole tree in view where that leaves its labels readable (else as much of it as the smallest readable scale shows),
// and the technology in view in the middle.
function tcFitView(){
  if(!tcWrap)return;
  tcFittedViewHeight=tcWrap.clientHeight;
  const wholeTreeScale=Math.min(tcWrap.clientWidth/TC_TREE_WIDTH,tcWrap.clientHeight/TC_TREE_HEIGHT);
  tcT.s=Math.min(TC_LARGEST_FIT_SCALE,Math.max(TC_MINIMUM_SCALE,wholeTreeScale));
  const focusNode=tcFocusNode();
  tcCentredTechId=focusNode?focusNode.id:null;
  if(focusNode)tcCenterOn(focusNode.id);else{tcT.x=0;tcT.y=0;tcApplyT();}
}
const tcSetPolity = window.tcSetPolity = function(p){
  tcCP=p;document.querySelectorAll('#tc-polity-pills .tc-ppill').forEach(function(pill){pill.classList.toggle('active',pill.dataset.p===p);});
  tcDraw();tcUpdateCard();
};
function tcInitLegend(){
  const leg=document.getElementById('tc-legend');if(!leg||leg.children.length)return;
  Object.keys(TC_DOM_META).forEach(function(domainKey){const d=TC_DOM_META[domainKey];const el=document.createElement('div');el.className='tc-ll';el.textContent=d.label;el.style.borderColor=d.bg+'66';el.style.color=d.bg;leg.appendChild(el);});
}
function tcZoomAt(viewX,viewY,factor){
  const newScale=Math.min(Math.max(tcT.s*factor,TC_MINIMUM_SCALE),TC_MAXIMUM_SCALE);
  tcT.x=viewX-(viewX-tcT.x)*(newScale/tcT.s);tcT.y=viewY-(viewY-tcT.y)*(newScale/tcT.s);tcT.s=newScale;tcApplyT();tcSharpenSoon();
}
function tcNodeAt(clientX,clientY){
  const bounds=tcWrap.getBoundingClientRect(),treeX=(clientX-bounds.left-tcT.x)/tcT.s,treeY=(clientY-bounds.top-tcT.y)/tcT.s;
  return TECHS.find(function(node){const box=tcBoxOf(node);return treeX>=box.x&&treeX<=box.x+box.w&&treeY>=box.y&&treeY<=box.y+box.h;})||null;
}
function tcInit(){
  if(tcInited)return;tcInited=true;
  tcCV=document.getElementById('tc-canvas');tcCtx=tcCV.getContext('2d');
  tcWrap=document.getElementById('tc-wrap');tcDetail=document.getElementById('tc-detail');
  tcInitLegend();
  const statusLine=document.getElementById('tc-status');
  if(statusLine)statusLine.addEventListener('click',function(clickEvent){
    const techId=clickEvent.target.dataset?clickEvent.target.dataset.tech:null;
    if(!techId)return;
    tcSelectTech(techId);
  });
  tcWrap.addEventListener('mousedown',function(e){if(e.button!==0)return;tcDrag=true;tcDS={x:e.clientX,y:e.clientY};tcTS={x:tcT.x,y:tcT.y};tcWrap.classList.add('grabbing');});
  window.addEventListener('mousemove',function(e){if(!tcDrag)return;tcT.x=tcTS.x+(e.clientX-tcDS.x);tcT.y=tcTS.y+(e.clientY-tcDS.y);tcApplyT();});
  window.addEventListener('mouseup',function(){tcDrag=false;tcWrap.classList.remove('grabbing');});
  // One finger moves the tree on a touch screen.
  tcWrap.addEventListener('touchstart',function(e){if(e.touches.length!==1)return;tcDrag=true;tcDS={x:e.touches[0].clientX,y:e.touches[0].clientY};tcTS={x:tcT.x,y:tcT.y};},{passive:true});
  tcWrap.addEventListener('touchmove',function(e){if(!tcDrag||e.touches.length!==1)return;tcT.x=tcTS.x+(e.touches[0].clientX-tcDS.x);tcT.y=tcTS.y+(e.touches[0].clientY-tcDS.y);tcApplyT();e.preventDefault();},{passive:false});
  tcWrap.addEventListener('touchend',function(){tcDrag=false;});
  // The wheel moves along the tree, as it runs from left to right; with Ctrl (or a pinch) it zooms.
  tcWrap.addEventListener('wheel',function(e){
    e.preventDefault();
    if(e.ctrlKey||e.metaKey){const bounds=tcWrap.getBoundingClientRect();tcZoomAt(e.clientX-bounds.left,e.clientY-bounds.top,e.deltaY>0?0.9:1.1);return;}
    const fitsHeight=TC_TREE_HEIGHT*tcT.s<=tcWrap.clientHeight+1;
    if(fitsHeight||e.shiftKey)tcT.x-=e.deltaX+e.deltaY;else{tcT.x-=e.deltaX;tcT.y-=e.deltaY;}
    tcApplyT();
  },{passive:false});
  document.getElementById('tc-zi').onclick=function(){tcZoomAt(tcWrap.clientWidth/2,tcWrap.clientHeight/2,1.2);};
  document.getElementById('tc-zo').onclick=function(){tcZoomAt(tcWrap.clientWidth/2,tcWrap.clientHeight/2,1/1.2);};
  document.getElementById('tc-zr').onclick=function(){tcFitView();};
  tcWrap.addEventListener('click',function(e){
    if(Math.abs(e.clientX-tcDS.x)>5||Math.abs(e.clientY-tcDS.y)>5)return;
    const hit=tcNodeAt(e.clientX,e.clientY);
    // A second click on the technology in view lets the view go back to the one in research.
    tcSelNode=(hit&&tcSelNode&&hit.id===tcSelNode.id)?null:hit;tcDraw();tcUpdateCard();
  });
  // A double click on a technology that can be begun begins it.
  tcWrap.addEventListener('dblclick',function(e){
    const hit=tcNodeAt(e.clientX,e.clientY);
    if(!hit||research.isResearched(hit.id)||tcIsResearching(hit.id)||hit.access[tcCP]===false||!hit.pre.every(research.isResearched))return;
    tcSelNode=hit;tcResearch(hit.id);
  });
  window.addEventListener('resize',function(){if(tcWrap&&tcWrap.clientHeight)tcFitView();});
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

// The size on screen of the smallest label the tree draws now, in pixels (for checks: never under 11).
export function tcSmallestLabelPixels() { return TC_LABEL_FONT_PIXELS * tcT.s; }
export function clearTcSelection() { tcSelNode = null; tcCentredTechId = null; }
// Opens the card of one technology, as a click on its box would.
export function tcSelectTech(techId) {
    tcSelNode = TECHS.find(function (tech) { return tech.id === techId; }) || null;
    tcDraw();
    tcUpdateCard();
}

export { TECHS, TC_NM, TC_DOM_META, TC_PL, NEW_TIER, NEW_COL, DOMAIN_META, EVENTS, EVENT_STATE, getTriggeredEvents, getAvailableEvents, resetEventState, getPolityKey, canAccess, prereqsMet, tcInit, tcDraw, tcUpdateCard, tcSetPolity, tcFitView, stopSpeech, speakTech, tcResearch, tcCancelResearch, tcCompleteResearch, applyTechEffects };
