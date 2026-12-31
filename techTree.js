// ═══════════════════════════════════════════
//  TECH TREE MODULE
// ═══════════════════════════════════════════

import { TECHS, NEW_TIER, NEW_COL } from './engine/techData.js';
import { flatBuffOf } from './engine/techMechanics.js';
import { drawTechIcon, techIconSvg } from './techIcons.js';
import { translateText } from './i18n.js';

// Module-level vars set by initTechTree.
// research: adapter to the simulation engine —
//   isResearched(techId), currentProject() → { techId, progress, cost } | null, costFor(techId) → number | null,
//   start(techId) → boolean, cancel(), drivenEvents(techId) → [{ name, probability }], mechanicsSummary(techId) → string,
//   pointsPerSeason() → number (optional: the research done in one season, for "seasons left"),
//   bannedReasonOf(techId) → string | null (optional: why the player may not research it for now, e.g. a treaty)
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

// Why a technology is closed to the player, or null when it is open: not open to its kind of power, or banned for now.
function tcClosedReasonOf(node){
  if(node.access[tcCP]===false)return 'Not open to your kind of power';
  return research.bannedReasonOf?research.bannedReasonOf(node.id):null;
}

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
// The technologies each technology opens (the reverse of `pre`).
const TC_CHILDREN_BY_ID={};
TECHS.forEach(function(node){TC_CHILDREN_BY_ID[node.id]=[];});
TECHS.forEach(function(node){node.pre.forEach(function(parentId){if(TC_CHILDREN_BY_ID[parentId])TC_CHILDREN_BY_ID[parentId].push(node);});});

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
// A box is large enough to be read at a glance: the icon of what the technology is about on the left, its name on up to
// two lines beside it. The tree is wider than the screen; it is moved sideways rather than shrunk.
const TC_TIER_COUNT=Math.max(...TECHS.map(function(node){return node.tier;}))+1;
const TC_ROW_COUNT=Math.max(...TECHS.map(function(node){return node.col;}))+1;
const TC_BOX_WIDTH=224,TC_BOX_HEIGHT=52,TC_COLUMN_GAP=44,TC_ROW_GAP=8,TC_PADDING=16,TC_HEADER_HEIGHT=24;
const TC_COLUMN_STEP=TC_BOX_WIDTH+TC_COLUMN_GAP,TC_ROW_STEP=TC_BOX_HEIGHT+TC_ROW_GAP;
const TC_TREE_WIDTH=2*TC_PADDING+TC_TIER_COUNT*TC_COLUMN_STEP-TC_COLUMN_GAP;
const TC_TREE_HEIGHT=TC_HEADER_HEIGHT+2*TC_PADDING+TC_ROW_COUNT*TC_ROW_STEP-TC_ROW_GAP;
// The icon in a box: its size, and where it and the name begin, from the left edge of the box.
const TC_BOX_ICON_PIXELS=26,TC_BOX_ICON_INSET=12,TC_BOX_TEXT_INSET=TC_BOX_ICON_INSET+TC_BOX_ICON_PIXELS+9,TC_BOX_TEXT_RIGHT_MARGIN=8;
// A researched technology carries a tick in its top right corner; its name keeps clear of it.
const TC_DONE_MARK_PIXELS=14,TC_DONE_MARK_MARGIN=18;
// A box that cannot be begun yet draws its icon fainter than its name.
const TC_UNREACHABLE_ICON_OPACITY=0.55;
// When a technology is pinned, what is not on its chain fades to this.
const TC_OFF_CHAIN_OPACITY=0.2;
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
    // The states read as in the focus trees: gold can be begun now, bright is under way, solid is held, grey is not yet.
    ready:tcTokenColor('--color-accent'),       // can be researched now
    thread:tcTokenColor('--color-text-secondary'), // still to be researched on the way to the technology in view
    researching:tcTokenColor('--color-text'),   // in research now
    walked:tcTokenColor('--color-good'),        // the way already researched
    opens:tcTokenColor('--color-text-secondary'),
    upstream:tcTokenColor('--color-text'),      // a pinned technology: everything it needs (solid)
    downstream:tcTokenColor('--color-good'),    // a pinned technology: everything it opens (dashed)
    text:tcTokenColor('--color-text'),
    muted:tcTokenColor('--color-text-muted'),
    space:tcTokenColor('--color-space'),
    font:tcTokenColor('--font-display'),
  };
}
// The dash of the lines and borders of what a pinned technology opens.
const TC_DOWNSTREAM_DASH=[7,5];
// How many technologies the status line names before it says "and more".
const TC_STATUS_CHIP_COUNT=5;
// The size of an icon in the page: on a chip of the top bar, and on the card.
const TC_CHIP_ICON_PIXELS=18,TC_CARD_ICON_PIXELS=52;
// Every label of the tree is drawn at this size in the display face of the console (condensed, so that a name still fits
// its box), and no text on screen is smaller than the smallest readable size.
const TC_LABEL_FONT_PIXELS=16,TC_SMALLEST_READABLE_PIXELS=12,TC_LABEL_LINE_PIXELS=18;
// The display face is drawn in its own cut, never made bold; a box is square, as every frame of the console.
const TC_LABEL_FONT_WEIGHT='400',TC_BOX_CORNER_RADIUS=0;
// The tree is never shrunk below this: a smaller scale would draw its labels under the readable size, so it is moved instead.
// FIT fits the height of the tree to the view, but never below TC_SMALLEST_FIT_SCALE (the names stay large; the tree is
// moved sideways and, on a short screen, up and down) nor above TC_LARGEST_FIT_SCALE; zooming stops at TC_MAXIMUM_SCALE.
const TC_MINIMUM_SCALE=TC_SMALLEST_READABLE_PIXELS/TC_LABEL_FONT_PIXELS,TC_SMALLEST_FIT_SCALE=0.85,TC_LARGEST_FIT_SCALE=1.25,TC_MAXIMUM_SCALE=2;
const TC_TIER_NUMERALS=['I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII','XIII','XIV','XV','XVI'];
// The card opens when the pointer has rested on a box this long, and closes this long after it has left box and card.
const TC_HOVER_OPEN_MILLISECONDS=250,TC_HOVER_CLOSE_MILLISECONDS=220;
// The card keeps this distance from the box it points at and from the edges of the board.
const TC_CARD_GAP_PIXELS=16,TC_CARD_EDGE_PIXELS=8,TC_CARD_POINTER_HALF_PIXELS=9;
// The card names at most this many technologies in a row of links, and counts the rest.
const TC_CARD_LINK_COUNT=4;

let speakUtter=null;
// The recorded voice of each technology: voice/tech/<id>.mp3, the same voice as the browser's live speech, made as loud as
// the game wants it (the live voice cannot be made louder from a page). Live speech reads a technology without a file.
const TC_VOICE_FILE_FOLDER='voice/tech/';
// On once the recorded files are in the folder; until then every technology is read by the live voice.
const TC_HAS_VOICE_FILES=true;
let speakAudio=null;
let tcCV=null,tcCtx=null,tcWrap=null,tcDetail=null,tcMain=null,tcCardPointer=null;
let tcCP='dem';
// The technology pinned by a click (its card stays open, its whole chain is lit), and the one the pointer rests on.
let tcSelNode=null,tcHoverNode=null;
let tcHoverCandidateId=null,tcHoverTimer=null,tcIsPointerOnCard=false;
let tcT={x:0,y:0,s:1},tcDrag=false,tcDS={x:0,y:0},tcTS={x:0,y:0},tcInited=false;
// The height of the view the tree was last fitted to: when the rows above the tree grow or shrink, it is fitted again.
let tcFittedViewHeight=0;

function tcBoxOf(node){return{x:TC_PADDING+node.tier*TC_COLUMN_STEP,y:TC_HEADER_HEIGHT+TC_PADDING+node.col*TC_ROW_STEP,w:TC_BOX_WIDTH,h:TC_BOX_HEIGHT};}
function tcAncestorsOf(techId){
  const found=new Set();
  function walk(id){if(found.has(id))return;found.add(id);(TC_NM[id]?TC_NM[id].pre:[]).forEach(walk);}
  walk(techId);found.delete(techId);return found;
}
function tcDescendantsOf(techId){
  const found=new Set();
  function walk(id){if(found.has(id))return;found.add(id);(TC_CHILDREN_BY_ID[id]||[]).forEach(function(child){walk(child.id);});}
  walk(techId);found.delete(techId);return found;
}
function tcChildrenOf(techId){return TC_CHILDREN_BY_ID[techId]||[];}
function tcRoundedRect(x,y,w,h,r){tcCtx.beginPath();tcCtx.moveTo(x+r,y);tcCtx.lineTo(x+w-r,y);tcCtx.quadraticCurveTo(x+w,y,x+w,y+r);tcCtx.lineTo(x+w,y+h-r);tcCtx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);tcCtx.lineTo(x+r,y+h);tcCtx.quadraticCurveTo(x,y+h,x,y+h-r);tcCtx.lineTo(x,y+r);tcCtx.quadraticCurveTo(x,y,x+r,y);tcCtx.closePath();}

// The technology the tree is read from: the one pinned, else the one under the pointer, else the one in research, else
// the cheapest that could be begun.
function tcFocusNode(){
  if(tcSelNode)return tcSelNode;
  if(tcHoverNode)return tcHoverNode;
  const project=research.currentProject();
  if(project&&TC_NM[project.techId])return TC_NM[project.techId];
  return tcReadyTechs()[0]||null;
}
// The technology whose card is open: the one pinned, else the one under the pointer.
function tcCardNode(){return tcSelNode||tcHoverNode;}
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
  tcCtx.setLineDash([]);
  tcCtx.beginPath();tcCtx.moveTo(endX-7,endY-4);tcCtx.lineTo(endX,endY);tcCtx.lineTo(endX-7,endY+4);tcCtx.closePath();tcCtx.fill();
}
function tcStrokeEdge(parent,child,color,lineWidth,dash){
  tcCtx.strokeStyle=color;tcCtx.fillStyle=color;tcCtx.lineWidth=lineWidth;tcCtx.lineJoin='round';
  tcCtx.setLineDash(dash||[]);
  tcTraceEdge(parent,child);
}
// The name of a technology on at most two lines of the box.
function tcNameLines(name,widthLimit){
  const lines=[];let line='';
  // a name without spaces (Chinese, Japanese) breaks between any two characters
  const wordSeparator=/\s/.test(name)?' ':'';
  (wordSeparator?name.split(' '):Array.from(name)).forEach(function(word){
    const candidate=line?line+wordSeparator+word:word;
    if(tcCtx.measureText(candidate).width<=widthLimit)line=candidate;else{if(line)lines.push(line);line=word;}
  });
  if(line)lines.push(line);
  if(lines.length>2){
    let last=lines.slice(1).join(wordSeparator);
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
  // A pinned technology lights its whole chain: all it needs, back to the roots, and all it opens, to the end.
  const isChainShown=Boolean(tcSelNode);
  const descendants=isChainShown?tcDescendantsOf(tcSelNode.id):new Set();
  function isOnThread(techId){return Boolean(focusNode)&&(techId===focusNode.id||ancestors.has(techId));}
  function isOnChain(techId){return !isChainShown||isOnThread(techId)||descendants.has(techId);}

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
    if(isChainShown&&descendants.has(node.id)&&(descendants.has(parentId)||parentId===focusNode.id))return;
    tcStrokeEdge(parent,node,colors.muted+(isChainShown?'26':'44'),1);
  });});
  if(focusNode&&isChainShown){
    // Everything it opens, dashed in the colour of what can be done; then everything it needs, solid and cool, on top.
    TECHS.forEach(function(node){
      if(!descendants.has(node.id))return;
      node.pre.forEach(function(parentId){
        if(parentId!==focusNode.id&&!descendants.has(parentId))return;
        tcStrokeEdge(TC_NM[parentId],node,colors.downstream,2,TC_DOWNSTREAM_DASH);
      });
    });
    TECHS.forEach(function(node){
      if(!isOnThread(node.id))return;
      node.pre.forEach(function(parentId){const parent=TC_NM[parentId];if(parent)tcStrokeEdge(parent,node,colors.upstream,2.5);});
    });
  }else if(focusNode){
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
  tcCtx.setLineDash([]);

  // Boxes.
  TECHS.forEach(function(node){
    const box=tcBoxOf(node),domain=TC_DOM_META[node.domain];
    const isFocus=Boolean(focusNode)&&focusNode.id===node.id,isThread=isOnThread(node.id),isOpened=childIds.has(node.id);
    const isDownstream=descendants.has(node.id);
    const isClosed=tcClosedReasonOf(node)!==null;
    const isDone=research.isResearched(node.id),isResearching=tcIsResearching(node.id);
    const isReady=!isDone&&!isResearching&&!isClosed&&node.pre.every(research.isResearched);
    const isUnreachable=isClosed||(!isDone&&!isResearching&&!isReady);
    let fill,border,borderWidth,textColor,borderDash=[];
    // Held: a solid box in the colour of its line of work, dark letters. In research: bright edge, glow and the work done
    // as a bright fill. Can be begun: gold. Not yet: dark, a faint edge, muted letters.
    if(isClosed){fill=colors.space+'b3';border=colors.muted+'55';borderWidth=1;textColor=colors.muted;}
    else if(isDone){fill=domain.bg+'e6';border=domain.bg;borderWidth=1;textColor=domain.textDark;}
    else if(isResearching){fill=colors.space+'f5';border=colors.researching;borderWidth=3;textColor=colors.text;}
    else if(isReady){fill=colors.ready+'1f';border=colors.ready;borderWidth=2;textColor=colors.text;}
    else{fill=colors.space+'f2';border=colors.muted+'77';borderWidth=1;textColor=colors.muted;}
    if(isChainShown){
      if(isThread&&!isFocus&&!isDone&&!isResearching&&!isReady&&!isClosed){border=colors.upstream;borderWidth=2;textColor=colors.text;}
      if(isDownstream&&!isDone&&!isResearching&&!isReady&&!isClosed){border=colors.downstream;borderWidth=1.5;borderDash=TC_DOWNSTREAM_DASH;textColor=colors.text;}
    }else{
      if(isThread&&!isDone&&!isResearching&&!isReady&&!isClosed){border=colors.thread;borderWidth=2;textColor=colors.text;}
      if(isOpened&&!isDone&&!isReady&&!isClosed){border=colors.opens;borderWidth=1.5;}
    }
    tcCtx.globalAlpha=isOnChain(node.id)?1:TC_OFF_CHAIN_OPACITY;
    tcRoundedRect(box.x,box.y,box.w,box.h,TC_BOX_CORNER_RADIUS);tcCtx.fillStyle=fill;tcCtx.fill();
    if(isResearching){
      const project=tcGetResearch(node.id),projectCost=research.costFor(node.id)||node.cost;
      const doneShare=projectCost>0?Math.min(1,project.progress/projectCost):1;
      tcCtx.save();tcRoundedRect(box.x,box.y,box.w,box.h,TC_BOX_CORNER_RADIUS);tcCtx.clip();
      tcCtx.fillStyle=colors.researching+'33';tcCtx.fillRect(box.x,box.y,box.w*doneShare,box.h);tcCtx.restore();
    }
    tcRoundedRect(box.x,box.y,box.w,box.h,TC_BOX_CORNER_RADIUS);
    if(isReady){tcCtx.shadowColor=colors.ready;tcCtx.shadowBlur=10;}
    if(isResearching){tcCtx.shadowColor=colors.researching;tcCtx.shadowBlur=14;}
    tcCtx.setLineDash(borderDash);tcCtx.strokeStyle=border;tcCtx.lineWidth=borderWidth;tcCtx.stroke();tcCtx.shadowBlur=0;tcCtx.setLineDash([]);
    if(isFocus){tcRoundedRect(box.x-4,box.y-4,box.w+8,box.h+8,TC_BOX_CORNER_RADIUS);tcCtx.strokeStyle=colors.text;tcCtx.lineWidth=2;tcCtx.stroke();}
    // A strip of the colour of its line of work, so that a box says what kind it is whatever its state.
    tcCtx.fillStyle=isClosed?colors.muted+'99':domain.bg;tcCtx.fillRect(box.x+1,box.y+4,3,box.h-8);
    // The icon of what it is about, then its name beside it.
    const iconAlpha=tcCtx.globalAlpha;
    if(isUnreachable&&!(isChainShown&&isOnChain(node.id)))tcCtx.globalAlpha=iconAlpha*TC_UNREACHABLE_ICON_OPACITY;
    drawTechIcon(tcCtx,node.id,box.x+TC_BOX_ICON_INSET,box.y+(box.h-TC_BOX_ICON_PIXELS)/2,TC_BOX_ICON_PIXELS,textColor);
    tcCtx.globalAlpha=iconAlpha;
    tcCtx.textAlign='left';tcCtx.font=TC_LABEL_FONT_WEIGHT+' '+TC_LABEL_FONT_PIXELS+'px '+colors.font;tcCtx.fillStyle=textColor;
    const lines=tcNameLines(translateText(node.name),box.w-TC_BOX_TEXT_INSET-(isDone?TC_DONE_MARK_MARGIN:TC_BOX_TEXT_RIGHT_MARGIN)),lineHeight=TC_LABEL_LINE_PIXELS;
    const firstBaseline=box.y+box.h/2-(lines.length-1)*lineHeight/2+5.5;
    lines.forEach(function(line,index){tcCtx.fillText(line,box.x+TC_BOX_TEXT_INSET,firstBaseline+index*lineHeight);});
    if(isDone){
      tcCtx.textAlign='right';tcCtx.font=TC_LABEL_FONT_WEIGHT+' '+TC_DONE_MARK_PIXELS+'px '+colors.font;tcCtx.fillStyle=domain.textDark;
      tcCtx.fillText('\u2713',box.x+box.w-5,box.y+TC_DONE_MARK_PIXELS+2);
    }
    tcCtx.globalAlpha=1;
  });
  tcUpdateStatus();
}
// The technologies that can be started now: every prerequisite held, open to the polity, not yet researched, not in progress.
function tcReadyTechs(){
  return TECHS.filter(function(node){
    return tcClosedReasonOf(node)===null&&!research.isResearched(node.id)&&!tcIsResearching(node.id)&&node.pre.every(research.isResearched);
  }).sort(function(first,second){return (research.costFor(first.id)||first.cost)-(research.costFor(second.id)||second.cost);});
}
// The seasons the project still needs, or null when the game does not say how much research a season brings.
function tcSeasonsLeftOf(project){
  const pointsPerSeason=research.pointsPerSeason?research.pointsPerSeason():0;
  if(!(pointsPerSeason>0))return null;
  const projectCost=research.costFor(project.techId)||project.cost||0;
  return Math.max(1,Math.ceil(Math.max(0,projectCost-project.progress)/pointsPerSeason));
}
// A button naming a technology, with its icon: it opens that technology's card.
function tcTechChip(node,className){
  const chip=tcEl('button',className);
  chip.innerHTML=techIconSvg(node.id,TC_CHIP_ICON_PIXELS);
  const name=tcEl('span');name.textContent=(research.isResearched(node.id)?'\u2713 ':'')+node.name;chip.appendChild(name);
  chip.dataset.tech=node.id;
  return chip;
}
// The line above the tree: the project in research, large (its icon, its name, a bar, the seasons left), or that there is
// none; then what could be begun. Each name is a button that opens that technology.
function tcUpdateStatus(){
  const status=document.getElementById('tc-status');if(!status)return;
  status.innerHTML='';
  const project=research.currentProject(),readyTechs=tcReadyTechs();
  if(project&&TC_NM[project.techId]){
    const projectNode=TC_NM[project.techId],projectCost=research.costFor(project.techId)||project.cost||1;
    const donePercent=Math.min(100,Math.round(100*project.progress/projectCost)),seasonsLeft=tcSeasonsLeftOf(project);
    const block=tcEl('div','tc-status-project');block.dataset.tech=project.techId;
    block.title='Open the card of the technology in research';
    const word=tcEl('span','label');word.textContent='In research';block.appendChild(word);
    block.insertAdjacentHTML('beforeend',techIconSvg(project.techId,24));
    const name=tcEl('span','tc-status-now tc-status-link');name.textContent=projectNode.name;block.appendChild(name);
    const bar=tcEl('div','tc-nc-progbar'),barFill=tcEl('div','tc-nc-progfill');barFill.style.width=donePercent+'%';bar.appendChild(barFill);block.appendChild(bar);
    const time=tcEl('span','tc-status-time');
    time.textContent=donePercent+'%'+(seasonsLeft===null?'':' \u00B7 '+seasonsLeft+(seasonsLeft===1?' season left':' seasons left'));
    block.appendChild(time);
    status.appendChild(block);
  }else{
    const word=tcEl('span','label');word.textContent='Nothing in research';status.appendChild(word);
    const lead=tcEl('span','tc-status-warn');lead.textContent=readyTechs.length?'Choose one: a green box, or one of these':'Nothing is left to research';status.appendChild(lead);
  }
  if(project&&readyTechs.length){const next=tcEl('span','label');next.textContent='Ready';status.appendChild(next);}
  const chips=readyTechs.slice(0,TC_STATUS_CHIP_COUNT).map(function(node){
    const chip=tcTechChip(node,'tc-chip'+(project?'':' urgent'));
    chip.title=(research.costFor(node.id)||node.cost)+' research points';
    status.appendChild(chip);
    return chip;
  });
  const more=tcEl('span','muted');status.appendChild(more);
  // Only whole chips: those that do not fit on the line give way to the count of the rest.
  function showMoreCount(){const hiddenCount=readyTechs.length-chips.length;more.textContent=hiddenCount>0?'+'+hiddenCount+' more in green':'';}
  showMoreCount();
  while(chips.length>1&&status.scrollWidth>status.clientWidth+1){chips.pop().remove();showMoreCount();}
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
  tcPlaceCard();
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
// A row of technology names, each a button that pins that technology and brings it into view.
function tcTechLinks(nodes){
  const row=tcEl('div','tc-nc-links');
  nodes.slice(0,TC_CARD_LINK_COUNT).forEach(function(node){
    const link=tcTechChip(node,'tc-chip'+(research.isResearched(node.id)?' held':''));
    link.onclick=function(clickEvent){clickEvent.stopPropagation();tcSelectTech(node.id);};
    row.appendChild(link);
  });
  if(nodes.length>TC_CARD_LINK_COUNT){const more=tcEl('span','muted tc-nc-more');more.textContent='+ '+(nodes.length-TC_CARD_LINK_COUNT)+' more';row.appendChild(more);}
  return row;
}

// The card of a technology, beside its box: open while the pointer rests on the box (or on the card), kept open by a
// click. It leads with what can be done: its icon and name, its price and the button (BEGIN RESEARCH is the screen's
// primary button when nothing is in research); then what it needs, what it is, what it gives and what it leads to.
// Its line of work keeps its own colour on the tag (data); the rest is in the system.
function tcUpdateCard(){
  if(!tcDetail)return;
  const selectedNode=tcCardNode();
  if(!selectedNode){tcDetail.innerHTML='';tcDetail.classList.add('off');tcCardPointer.classList.add('off');return;}
  const scrollTop=tcDetail.dataset.tech===selectedNode.id?tcDetail.scrollTop:0;
  tcDetail.innerHTML='';tcDetail.dataset.tech=selectedNode.id;
  tcDetail.classList.remove('off');tcDetail.classList.toggle('pinned',Boolean(tcSelNode));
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

  // The head: its line of work and tier, and its price; then the large icon beside its name.
  const topRow=tcEl('div','tc-nc-toprow'),tag=tcEl('span','tc-nc-tag'),cost=tcEl('span','muted');
  tag.textContent=domain.label+' \u00B7 tier '+(TC_TIER_NUMERALS[selectedNode.tier]||selectedNode.tier+1);tag.style.borderColor=domain.bg+'66';tag.style.color=domain.bg;
  cost.textContent=researchCost+' research points';
  topRow.appendChild(tag);topRow.appendChild(cost);inner.appendChild(topRow);
  const head=tcEl('div','tc-nc-head');
  head.insertAdjacentHTML('beforeend',techIconSvg(selectedNode.id,TC_CARD_ICON_PIXELS));
  head.appendChild(tcTextLine(selectedNode.name,'title tc-nc-title'));
  inner.appendChild(head);
  const catchUpText=research.catchUpText?research.catchUpText(selectedNode.id):'';
  if(catchUpText)inner.appendChild(tcTextLine(catchUpText,'secondary'));

  // What can be done about it, first, so that it is never below the fold.
  const missing=tcMissingBefore(selectedNode.id);
  if(isDone||activeProject){
    const bar=tcEl('div','tc-nc-progbar'),fill=tcEl('div','tc-nc-progfill'+(isDone?' done':''));
    fill.style.width=(isDone?100:progressPercent)+'%';
    bar.appendChild(fill);inner.appendChild(bar);
  }
  if(isDone)inner.appendChild(tcTextLine('\u2713 Researched','good'));
  else if(activeProject){
    const seasonsLeft=tcSeasonsLeftOf(activeProject);
    inner.appendChild(tcTextLine('In research \u00B7 '+progressPercent+'% done \u00B7 '+Math.round(progressPoints)+' of '+researchCost+' points'+(seasonsLeft===null?'':' \u00B7 '+seasonsLeft+(seasonsLeft===1?' season left':' seasons left')),'secondary'));
    const stopButton=tcEl('button','button tc-nc-stop');stopButton.textContent='Stop this research';
    stopButton.onclick=function(clickEvent){clickEvent.stopPropagation();tcCancelResearch(selectedNode.id);};
    inner.appendChild(stopButton);
  }else if(tcClosedReasonOf(selectedNode)!==null)inner.appendChild(tcTextLine(tcClosedReasonOf(selectedNode),'bad'));
  else if(!hasAllPrerequisites)inner.appendChild(tcTextLine(missing.length+(missing.length===1?' technology':' technologies')+' to research first','bad'));
  else{
    // Nothing in research: this is the thing to do, the screen's one primary button. Something in research: a quiet switch.
    const researchButton=tcEl('button','button tc-nc-research can'+(currentProject?'':' button-primary'));
    researchButton.textContent=currentProject?'Research this instead':'Begin research';
    researchButton.onclick=function(clickEvent){clickEvent.stopPropagation();tcResearch(selectedNode.id,researchCost);};
    inner.appendChild(researchButton);
    if(currentProject)inner.appendChild(tcTextLine('Switching abandons the progress on '+TC_NM[currentProject.techId].name+'.','accent'));
  }

  // Its place in the tree: how much stands before it and how much it opens (the lit lines, when it is pinned).
  const ancestorCount=tcAncestorsOf(selectedNode.id).size,descendantCount=tcDescendantsOf(selectedNode.id).size;
  const chain=tcEl('div','tc-nc-chain');
  const needs=tcEl('span','tc-nc-chain-part'),opens=tcEl('span','tc-nc-chain-part');
  if(tcSelNode){needs.appendChild(tcEl('i','tc-nc-swatch tc-nc-swatch-needs'));opens.appendChild(tcEl('i','tc-nc-swatch tc-nc-swatch-opens'));}
  needs.appendChild(document.createTextNode('Needs '+ancestorCount+(missing.length&&!isDone?' ('+missing.length+' to research)':'')));
  opens.appendChild(document.createTextNode('Opens '+descendantCount));
  chain.appendChild(needs);chain.appendChild(opens);inner.appendChild(chain);

  // The thread: what stands between you and this technology, earliest first. The first of them can be begun now.
  if(!isDone&&missing.length){
    inner.appendChild(tcSectionLabel('The way there, in this order'));
    inner.appendChild(tcTechLinks(missing));
  }else if(selectedNode.pre.length){
    inner.appendChild(tcSectionLabel('Built on'));
    inner.appendChild(tcTechLinks(selectedNode.pre.map(function(id){return TC_NM[id];}).filter(Boolean)));
  }

  inner.appendChild(tcTextLine(selectedNode.desc,'tc-nc-desc'));

  // What it gives you: two large numbers, as they work in the game (research speed and economic growth).
  inner.appendChild(tcSectionLabel('Gives you, as '+TC_PL[tcCP]));
  const statRow=tcEl('div','tc-nc-nums');
  const statCaptions={tech_buff:'Research',gdp_buff:'Economy'};
  ['tech_buff','gdp_buff'].forEach(function(statKey){
    const statPercent=Math.round(10*flatBuffOf(selectedNode.id,tcCP,statKey))/10;
    statRow.appendChild(tcNumberTile((statPercent>0?'+':'')+statPercent+'%',statCaptions[statKey],statPercent>0?'good':statPercent<0?'bad':'muted'));
  });
  inner.appendChild(statRow);

  // Its effects, as a strategy game lists them: one modifier a row, its name and its signed value, green when good for
  // you, red when bad; then the rules of the game that name it; then the technologies it opens.
  const leads=research.leadsTo?research.leadsTo(selectedNode.id):null;
  const opened=tcChildrenOf(selectedNode.id);
  if(leads&&(leads.capabilityText||leads.modifiers.length||leads.lines.length)){
    inner.appendChild(tcSectionLabel('Effects'));
    function addModifier(labelText,valueText,toneClass){
      const row=tcEl('div','stat'),label=tcEl('span','stat-k'),value=tcEl('span','stat-v'+(toneClass?' '+toneClass:''));
      label.textContent=labelText;value.textContent=valueText;row.appendChild(label);row.appendChild(value);inner.appendChild(row);
    }
    if(leads.capabilityText)addModifier('Your progress to the Threshold',leads.capabilityText,'machine');
    leads.modifiers.forEach(function(row){addModifier(row.label,row.valueText,row.isGood===true?'good':row.isGood===false?'bad':'');});
    leads.lines.forEach(function(line){inner.appendChild(tcTextLine('\u2192 '+line,'tc-nc-desc'));});
  }
  // What it changes in the player's actions: cheaper, stronger, likelier, possible.
  if(leads&&leads.actionRows&&leads.actionRows.length){
    inner.appendChild(tcSectionLabel('Your actions'));
    leads.actionRows.forEach(function(row){
      const line=tcEl('div','stat'),label=tcEl('span','stat-k'),value=tcEl('span','stat-v '+(row.isGood?'good':'bad'));
      label.textContent=row.label;value.textContent=row.valueText;line.appendChild(label);line.appendChild(value);inner.appendChild(line);
    });
  }
  if(opened.length){inner.appendChild(tcSectionLabel('Opens the way to'));inner.appendChild(tcTechLinks(opened));}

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
  inner.appendChild(tcTextLine(tcSelNode?'Esc, or a click outside, closes this card.':'Click the box to keep this card open and light its whole chain.','tc-nc-hint muted'));
  tcDetail.appendChild(card);
  tcPlaceCard();
  tcDetail.scrollTop=scrollTop;
}
// Puts the card beside the box it is about, on the side with room, inside the board, with its pointer at the box.
function tcPlaceCard(){
  if(!tcDetail||!tcMain||tcDetail.classList.contains('off'))return;
  const node=tcCardNode();if(!node)return;
  const box=tcBoxOf(node),mainBounds=tcMain.getBoundingClientRect(),wrapBounds=tcWrap.getBoundingClientRect();
  const boxLeft=wrapBounds.left-mainBounds.left+tcT.x+box.x*tcT.s,boxTop=wrapBounds.top-mainBounds.top+tcT.y+box.y*tcT.s;
  const boxRight=boxLeft+box.w*tcT.s,boxBottom=boxTop+box.h*tcT.s,boxMiddleY=(boxTop+boxBottom)/2;
  const cardWidth=tcDetail.offsetWidth,cardHeight=tcDetail.offsetHeight,boardWidth=tcMain.clientWidth,boardHeight=tcMain.clientHeight;
  // A pinned card goes on the side of its shorter chain (what it needs lies to the left, what it opens to the right), so
  // that the longer one stays in view; a card on hover goes to the right, where the reading continues.
  const fitsRight=boxRight+TC_CARD_GAP_PIXELS+cardWidth<=boardWidth-TC_CARD_EDGE_PIXELS,fitsLeft=boxLeft-TC_CARD_GAP_PIXELS-cardWidth>=TC_CARD_EDGE_PIXELS;
  const prefersLeft=Boolean(tcSelNode)&&tcDescendantsOf(node.id).size>tcAncestorsOf(node.id).size;
  let cardLeft,pointsLeft;
  if(fitsRight&&!(prefersLeft&&fitsLeft)){cardLeft=boxRight+TC_CARD_GAP_PIXELS;pointsLeft=true;}
  else if(fitsLeft){cardLeft=boxLeft-TC_CARD_GAP_PIXELS-cardWidth;pointsLeft=false;}
  else{cardLeft=Math.max(TC_CARD_EDGE_PIXELS,boardWidth-TC_CARD_EDGE_PIXELS-cardWidth);pointsLeft=null;}
  const cardTop=Math.max(TC_CARD_EDGE_PIXELS,Math.min(boardHeight-TC_CARD_EDGE_PIXELS-cardHeight,boxMiddleY-60));
  tcDetail.style.left=Math.round(cardLeft)+'px';tcDetail.style.top=Math.round(cardTop)+'px';
  // The pointer: a small square turned on its corner, half under the card's edge facing the box.
  const isBoxBesideCard=pointsLeft!==null&&boxMiddleY>cardTop+2*TC_CARD_POINTER_HALF_PIXELS&&boxMiddleY<cardTop+cardHeight-2*TC_CARD_POINTER_HALF_PIXELS;
  tcCardPointer.classList.toggle('off',!isBoxBesideCard);
  if(isBoxBesideCard){
    tcCardPointer.classList.toggle('points-right',!pointsLeft);
    tcCardPointer.style.left=Math.round((pointsLeft?cardLeft:cardLeft+cardWidth)-TC_CARD_POINTER_HALF_PIXELS)+'px';
    tcCardPointer.style.top=Math.round(boxMiddleY-TC_CARD_POINTER_HALF_PIXELS)+'px';
  }
}
// Pins a technology (its card stays open, its whole chain is lit), or with null lets it go.
function tcPin(node){
  tcSelNode=node;
  if(!node){tcHoverNode=null;tcHoverCandidateId=null;clearTimeout(tcHoverTimer);}
  tcDraw();tcUpdateCard();
}
// The pointer has rested on a box (or left every box): after a short wait, its card opens (or the open one closes).
function tcHoverOver(node){
  const candidateId=node?node.id:null;
  if(candidateId===tcHoverCandidateId)return;
  tcHoverCandidateId=candidateId;
  clearTimeout(tcHoverTimer);
  tcHoverTimer=setTimeout(function(){
    if(!node&&tcIsPointerOnCard)return;
    if((tcHoverNode?tcHoverNode.id:null)===candidateId)return;
    tcHoverNode=node;
    if(!tcSelNode){tcDraw();tcUpdateCard();}
  },node?TC_HOVER_OPEN_MILLISECONDS:TC_HOVER_CLOSE_MILLISECONDS);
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
// The tree at a readable size: its whole height where the screen allows (else as much as TC_SMALLEST_FIT_SCALE shows),
// moved sideways so that the technology in view is in the middle.
function tcFitView(){
  if(!tcWrap)return;
  tcFittedViewHeight=tcWrap.clientHeight;
  const wholeHeightScale=tcWrap.clientHeight/TC_TREE_HEIGHT;
  tcT.s=Math.min(TC_LARGEST_FIT_SCALE,Math.max(TC_SMALLEST_FIT_SCALE,wholeHeightScale));
  const focusNode=tcFocusNode();
  if(focusNode)tcCenterOn(focusNode.id);else{tcT.x=0;tcT.y=0;tcApplyT();}
  tcSharpenSoon();
}
const tcSetPolity = window.tcSetPolity = function(p){
  tcCP=p;document.querySelectorAll('#tc-polity-pills .tc-ppill').forEach(function(pill){pill.classList.toggle('active',pill.dataset.p===p);});
  tcDraw();tcUpdateCard();
};
function tcInitLegend(){
  const leg=document.getElementById('tc-legend');if(!leg||leg.children.length)return;
  // First what the states look like, then the lines of work.
  const colors=tcColors();
  [['Researched',TC_DOM_META.found.bg,TC_DOM_META.found.textDark,TC_DOM_META.found.bg],['In research','transparent',colors.text,colors.text],
   ['Can start now',colors.ready+'1f',colors.text,colors.ready],['Not yet','transparent',colors.muted,colors.muted+'77']].forEach(function(state){
    const el=document.createElement('div');el.className='tc-ll';el.textContent=state[0];
    el.style.background=state[1];el.style.color=state[2];el.style.borderColor=state[3];leg.appendChild(el);
  });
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
  tcWrap=document.getElementById('tc-wrap');tcDetail=document.getElementById('tc-detail');tcMain=document.getElementById('tc-main');
  tcCardPointer=tcEl('div','tc-card-pointer off');tcMain.appendChild(tcCardPointer);
  tcInitLegend();
  const statusLine=document.getElementById('tc-status');
  if(statusLine)statusLine.addEventListener('click',function(clickEvent){
    const techElement=clickEvent.target.closest?clickEvent.target.closest('[data-tech]'):null;
    if(!techElement)return;
    tcSelectTech(techElement.dataset.tech);
  });
  // The card: the pointer on it keeps it open, so that its buttons can be pressed.
  tcDetail.addEventListener('mouseenter',function(){tcIsPointerOnCard=true;clearTimeout(tcHoverTimer);tcHoverCandidateId=tcHoverNode?tcHoverNode.id:null;});
  tcDetail.addEventListener('mouseleave',function(){tcIsPointerOnCard=false;if(!tcSelNode)tcHoverOver(null);});
  // A press anywhere outside the card, the tree and the top bar lets the pinned card go.
  document.addEventListener('pointerdown',function(pointerEvent){
    const target=pointerEvent.target;
    if(!target.closest||document.getElementById('tech-overlay').classList.contains('off'))return;
    if(tcSelNode&&!target.closest('#tc-detail')&&!target.closest('#tc-wrap')&&!target.closest('#tc-status'))tcPin(null);
  });
  // Esc closes the pinned card first; only a second Esc leaves the board (the game's own key, on the window, which this
  // one keeps the first press from reaching).
  document.addEventListener('keydown',function(keyEvent){
    if(keyEvent.key!=='Escape'||document.getElementById('tech-overlay').classList.contains('off'))return;
    if(!tcSelNode)return;
    tcPin(null);
    keyEvent.stopPropagation();
  });
  tcWrap.addEventListener('mousedown',function(e){if(e.button!==0)return;tcDrag=true;tcDS={x:e.clientX,y:e.clientY};tcTS={x:tcT.x,y:tcT.y};tcWrap.classList.add('grabbing');});
  window.addEventListener('mousemove',function(e){if(!tcDrag)return;tcT.x=tcTS.x+(e.clientX-tcDS.x);tcT.y=tcTS.y+(e.clientY-tcDS.y);tcApplyT();});
  window.addEventListener('mouseup',function(){tcDrag=false;tcWrap.classList.remove('grabbing');});
  // The pointer resting on a box opens its card; a box shows a hand, as it can be clicked.
  tcWrap.addEventListener('mousemove',function(e){
    if(tcDrag)return;
    const hit=tcNodeAt(e.clientX,e.clientY);
    tcWrap.classList.toggle('over-box',Boolean(hit));
    tcHoverOver(hit);
  });
  tcWrap.addEventListener('mouseleave',function(){tcWrap.classList.remove('over-box');tcHoverOver(null);});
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
  // A click (or a tap) on a box pins it; on the pinned box, or on the empty board, lets it go.
  tcWrap.addEventListener('click',function(e){
    if(Math.abs(e.clientX-tcDS.x)>5||Math.abs(e.clientY-tcDS.y)>5)return;
    const hit=tcNodeAt(e.clientX,e.clientY);
    clearTimeout(tcHoverTimer);
    // The card stays shut while the pointer stays on that box.
    if(hit&&tcSelNode&&hit.id===tcSelNode.id){tcPin(null);tcHoverCandidateId=hit.id;return;}
    tcHoverNode=hit;tcHoverCandidateId=hit?hit.id:null;
    tcPin(hit);
  });
  // A double click on a technology that can be begun begins it.
  tcWrap.addEventListener('dblclick',function(e){
    const hit=tcNodeAt(e.clientX,e.clientY);
    if(!hit||research.isResearched(hit.id)||tcIsResearching(hit.id)||tcClosedReasonOf(hit)!==null||!hit.pre.every(research.isResearched))return;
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

    // The recorded file first; the live voice if there is none or it cannot play.
    if (!TC_HAS_VOICE_FILES) { speakLive(); return; }
    const audio = new Audio(TC_VOICE_FILE_FOLDER + id + '.mp3');
    speakAudio = audio;
    audio.volume = 1.0;
    function onAudioEnded() { if (speakAudio === audio) { speakAudio = null; if (btnEl) btnEl.classList.remove('active'); if (speechHooks.speechEnded) speechHooks.speechEnded(); } }
    function speakLiveInstead() { if (speakAudio !== audio) return; speakAudio = null; speakLive(); }
    audio.addEventListener('ended', onAudioEnded);
    audio.addEventListener('error', speakLiveInstead);
    if (btnEl) btnEl.classList.add('active');
    audio.play().catch(speakLiveInstead);

    function speakLive() {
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
}

function stopSpeech() {
    if (speakAudio) { const audio = speakAudio; speakAudio = null; audio.pause(); }
    if (window.speechSynthesis) speechSynthesis.cancel();
    speakUtter = null;
}

window.confirmResearch = function(id, cost) {
    const tech = TC_NM[id];
    if (!tech) return;
    if (tcClosedReasonOf(tech)!==null) { addLog(tcClosedReasonOf(tech) + '.'); return; }
    if (!tech.pre.every(research.isResearched)) { addLog('Prerequisites not met: ' + tech.pre.join(', ')); return; }
    tcResearch(id, cost);
};

// The size on screen of the smallest label the tree draws now, in pixels (for checks: never under 11).
export function tcSmallestLabelPixels() { return TC_LABEL_FONT_PIXELS * tcT.s; }
// Closes the card and lets the pinned technology go (when the player leaves the tree).
export function clearTcSelection() {
    tcSelNode = null;
    tcHoverNode = null;
    tcHoverCandidateId = null;
    clearTimeout(tcHoverTimer);
    if (tcDetail) tcUpdateCard();
}
// Pins one technology, as a click on its box would, and brings its box to the middle of the view.
export function tcSelectTech(techId) {
    tcSelNode = TECHS.find(function (tech) { return tech.id === techId; }) || null;
    if (tcSelNode) tcCenterOn(tcSelNode.id);
    tcDraw();
    tcUpdateCard();
}

export { TECHS, TC_NM, TC_DOM_META, TC_PL, NEW_TIER, NEW_COL, DOMAIN_META, EVENTS, EVENT_STATE, getTriggeredEvents, getAvailableEvents, resetEventState, getPolityKey, canAccess, prereqsMet, tcInit, tcDraw, tcUpdateCard, tcSetPolity, tcFitView, stopSpeech, speakTech, tcResearch, tcCancelResearch, tcCompleteResearch, applyTechEffects };
