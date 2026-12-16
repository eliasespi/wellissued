
"use strict";
const $=(selector,parent=document)=>parent.querySelector(selector);
const book=$("#book"),spread=$("#book-spread"),indexGrid=$("#index-grid"),contents=$("#contents"),reader=$("#reader"),volume=$(".volume"),count=$("#page-count");
const motion=window.matchMedia("(prefers-reduced-motion: reduce)");
const portrait=window.matchMedia("(max-width: 820px) and (orientation: portrait)");
let single=portrait.matches;
const pageStep=()=>single?1:2, aligned=n=>single?n:Math.floor(n/2)*2;
let posts=JSON.parse($("#seed-posts").textContent),start=0,current=0,opener=null;
let leafState=null,gesture=null,pendingTurn=0,pendingTarget=null,clickBlockUntil=0,openingTimer=0,contentsAnimation=null,closeTimer=0,readerSerial=0,readerTouch=null,waitingFeed=null;
const cache=new Map();
const element=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
const pad=n=>String(n).padStart(2,"0");
const clamp=(n,min=0,max=1)=>Math.max(min,Math.min(max,n));
function valid(p){return p&&typeof p.id==="string"&&typeof p.alt==="string"&&typeof p.image==="string"&&/^assets\/feed(?:-hd|-restored)?\/[\w.-]+\.(?:jpg|jpeg|png|webp)$/i.test(p.image);}
function warm(p){
  if(!p||!p.image)return Promise.resolve();
  if(cache.has(p.image))return cache.get(p.image).ready;
  const i=new Image();
  const ready=new Promise(resolve=>{
    const done=()=>{if(typeof i.decode==='function')i.decode().catch(()=>{}).then(resolve);else resolve();};
    setTimeout(resolve,1800);
    i.onload=done;i.onerror=resolve;i.src=p.image;if(i.complete)done();
  });
  cache.set(p.image,{image:i,ready});
  if(cache.size>16)cache.delete(cache.keys().next().value);
  return ready;
}
function warmAround(s){for(const p of posts.slice(Math.max(0,s-2),s+6))warm(p);}
function socialLink(value,platform){
  try{
    const url=new URL(value),allowed=platform==="Instagram"?["instagram.com","www.instagram.com"]:["tiktok.com","www.tiktok.com","vm.tiktok.com"];
    if(url.protocol!=="https:"||!allowed.includes(url.hostname))return null;
    const a=element("a");a.href=url.href;a.target="_blank";a.rel="noopener noreferrer";a.setAttribute("aria-label",platform);
    const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg"),use=document.createElementNS(ns,"use");
    svg.setAttribute("viewBox","0 0 24 24");svg.setAttribute("aria-hidden","true");use.setAttribute("href",platform==="Instagram"?"#instagram-mark":"#tiktok-mark");svg.append(use);a.append(svg);return a;
  }catch{return null;}
}
function links(p){return [socialLink(p.instagram,"Instagram"),socialLink(p.tiktok,"TikTok")].filter(Boolean);}
function imageOf(p){const i=element("img");i.src=p.image;i.alt=p.alt;if(p.width>0&&p.height>0){i.width=p.width;i.height=p.height;}i.decoding="async";i.draggable=false;return i;}
function makePage(p,side){
  const article=element("article","book-page page-"+side);
  if(!p){article.classList.add("empty-page");const mark=element("img");mark.src="assets/wordmark.png";mark.alt="WELL ISSUED";article.append(mark);return article;}
  const b=element("button","page-photo");b.type="button";b.dataset.open=p.id;b.setAttribute("aria-label","Open "+p.alt);
  if(p.width>0&&p.height>0)b.style.setProperty("--photo-aspect",p.width+"/"+p.height);
  b.append(imageOf(p));article.append(b);
  const overlay=element("div","page-social");overlay.append(...links(p));article.append(overlay);return article;
}
function syncControls(animate=false){
  const text=pad(start+1)+(!single&&posts[start+1]?"–"+pad(start+2):"")+" / "+pad(posts.length);
  if(count.textContent!==text){count.textContent=text;if(animate&&!motion.matches){count.classList.remove("updated");void count.offsetWidth;count.classList.add("updated");}}
  $("[data-turn='-1']").disabled=start===0;$("[data-turn='1']").disabled=start+pageStep()>=posts.length;
  for(const b of indexGrid.querySelectorAll("[data-jump]"))b.setAttribute("aria-current",String(posts.slice(start,start+pageStep()).some(p=>p.id===b.dataset.jump)));
}
function showBook(animate=false){
  start=clamp(aligned(start),0,Math.max(0,aligned(posts.length-1)));
  spread.classList.toggle("single-page",single);
  spread.replaceChildren(makePage(posts[start],"left"),...(!single?[makePage(posts[start+1],"right")]:[]));
  syncControls(animate);warmAround(start);
}
let introGeneration=0, revealTimer=0;
const introLocked=()=>document.documentElement.classList.contains("intro-lock");
function resetOpening(){
  introGeneration++;
  clearTimeout(openingTimer);clearTimeout(revealTimer);
  const cover=$(".intro-cover");
  if(cover)cover.onanimationend=null;
  book.classList.remove("opening","photos-reveal");
  volume.classList.remove("is-opening","preparing-cover");
}
function endOpening(reveal=false){
  const wasOpening=introLocked()||book.classList.contains("opening");
  resetOpening();
  if(reveal&&!motion.matches){
    book.classList.add("photos-reveal");
    revealTimer=setTimeout(()=>{book.classList.remove("photos-reveal");applyWaitingFeed();},420);
  }
  document.documentElement.classList.remove("intro-pending","intro-lock","intro-managed");
  if(wasOpening&&!leafState)spread.inert=false;
}
function initialImageReady(img){
  return new Promise(resolve=>{
    let done=false;
    const finish=ok=>{
      if(done)return;done=true;clearTimeout(timeout);
      if(!ok)img.classList.add("intro-image-unavailable");
      resolve();
    };
    const timeout=setTimeout(()=>finish(false),12000);
    const decoded=()=>finish(img.naturalWidth>0);
    if(typeof img.decode==="function"){
      try{img.decode().then(decoded,()=>finish(false));}catch{finish(false);}
    }else if(img.complete)decoded();
    else{
      img.addEventListener("load",decoded,{once:true});
      img.addEventListener("error",()=>finish(false),{once:true});
    }
  });
}
async function opening(){
  const root=document.documentElement;
  if(!introLocked())return;
  root.classList.add("intro-managed");
  const generation=++introGeneration,cover=$(".intro-cover");
  spread.inert=true;volume.classList.add("preparing-cover");
  // Never place a duplicate photograph on the turning cover: it is paper.
  // Await the real, visible image elements, not merely prefetch requests.
  const images=[...spread.querySelectorAll("img"),...cover.querySelectorAll("img")];
  await Promise.all([...images.map(initialImageReady),warm({image:"assets/binding-leather.webp"})]);
  if(generation!==introGeneration)return;
  if(!introLocked()||motion.matches){endOpening();applyWaitingFeed();return;}
  // Commit at least one real closed-cover frame before starting the hinge.
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  if(generation!==introGeneration)return;
  if(!introLocked()||motion.matches){endOpening();applyWaitingFeed();return;}
  const finish=e=>{
    if(generation!==introGeneration)return;
    if(e&&(e.target!==cover||!["stable-book-hinge","stable-single-hinge"].includes(e.animationName)))return;
    endOpening(true);
  };
  cover.onanimationend=finish;
  book.classList.add("opening");volume.classList.add("is-opening");
  root.classList.remove("intro-pending"); // Retain intro-lock throughout the entire hinge.
  openingTimer=setTimeout(()=>finish(),1900);
}
function face(name,p){
  const f=element("div",name);if(p){const i=imageOf(p);i.alt="";f.append(i);}return f;
}
function beginTurn(target,direction){
  if(leafState||target<0||target>=posts.length||target===start)return null;
  endOpening();
  const forward=direction>0,old=start,focusInside=spread.contains(document.activeElement)&&document.activeElement.matches(":focus-visible");
  // Preserve the stationary page until the hinged leaf lands.
  if(single)spread.replaceChildren(makePage(posts[target],"left"));
  else spread.replaceChildren(
    makePage(forward?posts[old]:posts[target],"left"),
    makePage(forward?posts[target+1]:posts[old+1],"right")
  );
  const leaf=element("div","turn-leaf"+(forward?"":" reverse"));leaf.setAttribute("aria-hidden","true");
  leaf.append(face("leaf-front",single?posts[old]:forward?posts[old+1]:posts[old]));
  if(!single)leaf.append(face("leaf-back",forward?posts[target]:posts[target+1]));
  const shadow=element("div","book-turn-shadow"+(forward?"":" reverse"));shadow.setAttribute("aria-hidden","true");
  book.append(shadow,leaf);
  book.classList.add("turning");spread.inert=true;
  leafState={leaf,shadow,target,direction,progress:0,frame:0,focusInside,settling:false};
  paint(leafState,0);warmAround(target);return leafState;
}
function paint(state,value){
  const p=clamp(value),arch=Math.sin(Math.PI*p),sign=state.direction>0?-1:1;
  state.progress=p;
  // A slight lift and flex at the midpoint gives the leaf weight without wobble.
  state.leaf.style.transform="rotateY("+(sign*(single?100:180)*p)+"deg) translateZ("+(arch*2.2)+"px) scaleY("+(1+arch*.004)+")";
  if(single)state.leaf.style.opacity=String(1-clamp((p-.80)/.20));
  state.leaf.style.setProperty("--front-light",String(arch*(p<.5?.76:.24)));
  state.leaf.style.setProperty("--back-light",String(arch*(p>.5?.7:.24)));
  state.leaf.style.setProperty("--cast",String(arch*.65));
  state.shadow.style.opacity=String(arch*.64);
}
function finishTurn(state,commit){
  if(leafState!==state)return;
  cancelAnimationFrame(state.frame);
  if(commit)start=state.target;
  state.leaf.remove();state.shadow.remove();book.classList.remove("turning","dragging");spread.inert=false;
  leafState=null;showBook(commit);
  if(state.focusInside&&!reader.open){$(".page-photo",spread)?.focus({preventScroll:true});}
  const queued=pendingTurn,target=pendingTarget;pendingTurn=0;pendingTarget=null;
  if(target!==null)requestAnimationFrame(()=>goTo(target));
  else if(queued!==0)requestAnimationFrame(()=>turn(queued));
  else applyWaitingFeed();
}
function settle(state,commit){
  if(leafState!==state||state.settling)return;
  state.settling=true;state.commit=commit;
  const from=state.progress,to=commit?1:0,distance=Math.abs(to-from);
  if(motion.matches||distance<.002){finishTurn(state,commit);return;}
  const duration=commit?Math.max(260,780*distance):Math.max(170,520*distance),begin=performance.now();
  const ease=t=>commit?(.5-.5*Math.cos(Math.PI*t)):(1-Math.pow(1-t,3));
  function tick(now){
    if(leafState!==state)return;
    const t=clamp((now-begin)/duration);
    paint(state,from+(to-from)*ease(t));
    if(t<1)state.frame=requestAnimationFrame(tick);else finishTurn(state,commit);
  }
  state.frame=requestAnimationFrame(tick);
}
function goTo(target,direction=Math.sign(target-start)){
  if(introLocked()||target<0||target>=posts.length)return;
  if(leafState){pendingTarget=target;pendingTurn=0;return;}
  if(target===start){applyWaitingFeed();return;}
  if(motion.matches){endOpening();start=target;showBook();return;}
  const state=beginTurn(target,direction);if(state)settle(state,true);
}
function turn(delta){
  if(![-1,1].includes(delta))return;
  if(leafState){if(leafState.settling){pendingTurn=delta;pendingTarget=null;}return;}
  goTo(start+delta*pageStep(),delta);
}
function renderIndex(){
  indexGrid.replaceChildren(...posts.map(p=>{const b=element("button","index-entry");b.type="button";b.dataset.jump=p.id;b.setAttribute("aria-label","Turn to "+p.alt);const i=imageOf(p);i.loading="lazy";b.append(i);return b;}));
}
function indexPosition(open){
  if(open){
    contents.scrollIntoView({block:"nearest",behavior:motion.matches?"auto":"smooth"});
  }else if(window.scrollY>0){
    window.scrollTo({top:0,behavior:motion.matches?"auto":"smooth"});
  }
}
function setIndex(open,instant=false){
  if(introLocked())return;
  const toggle=$("#index-toggle"),wasHidden=contents.hidden;
  const displayedHeight=wasHidden?0:contents.getBoundingClientRect().height;
  const displayedStyle=wasHidden?null:getComputedStyle(contents);
  const displayedOpacity=wasHidden?0:Number(displayedStyle.opacity);
  const displayedPaddingTop=wasHidden?"0px":displayedStyle.paddingTop,displayedPaddingBottom=wasHidden?"0px":displayedStyle.paddingBottom,displayedMargin=wasHidden?"0px":displayedStyle.marginTop,displayedBorder=wasHidden?"0px":displayedStyle.borderTopWidth;
  if(contentsAnimation){contentsAnimation.cancel();contentsAnimation=null;}
  toggle.setAttribute("aria-expanded",String(open));contents.inert=!open;
  if(instant||motion.matches||typeof contents.animate!=="function"){
    contents.hidden=!open;contents.classList.remove("is-animating");indexPosition(open);return;
  }
  if(open)contents.hidden=false;
  if(wasHidden&&!open)return;
  const naturalHeight=contents.getBoundingClientRect().height;
  const to=open?naturalHeight:0;
  const naturalStyle=getComputedStyle(contents);
  const topPadding=naturalStyle.paddingTop,bottomPadding=naturalStyle.paddingBottom,margin=naturalStyle.marginTop,border=naturalStyle.borderTopWidth;
  contents.classList.add("is-animating");
  const animation=contents.animate([{height:displayedHeight+"px",opacity:displayedOpacity,paddingTop:displayedPaddingTop,paddingBottom:displayedPaddingBottom,marginTop:displayedMargin,borderTopWidth:displayedBorder},{height:to+"px",opacity:open?1:0,paddingTop:open?topPadding:"0px",paddingBottom:open?bottomPadding:"0px",marginTop:open?margin:"0px",borderTopWidth:open?border:"0px"}],{duration:open?430:320,easing:"cubic-bezier(.22,1,.36,1)",fill:"both"});
  contentsAnimation=animation;
  animation.finished.then(()=>{
    if(contentsAnimation!==animation)return;
    animation.cancel();contentsAnimation=null;contents.hidden=!open;contents.classList.remove("is-animating");indexPosition(open);
  }).catch(()=>{});
}
function openPost(id,trigger){
  if(introLocked()||leafState)return;
  const n=posts.findIndex(p=>p.id===id);if(n<0)return;
  endOpening();opener=trigger;showReader(n,false);
  if(typeof reader.showModal==="function")reader.showModal();else reader.setAttribute("open","");
  document.body.classList.add("reader-open");
}
function updateReader(n){
  const p=posts[n];if(!p)return;
  const image=$("#reader-image");image.src=p.image;image.alt=p.alt;
  $("#reader-title").textContent=p.alt;$("#reader-count").textContent=pad(n+1)+" / "+pad(posts.length);
  $("#reader-social").replaceChildren(...links(p));
}
async function showReader(n,animate=true){
  current=(n+posts.length)%posts.length;
  const target=current,serial=++readerSerial,p=posts[target];
  warm(posts[(target+1)%posts.length]);warm(posts[(target+posts.length-1)%posts.length]);
  if(!animate||motion.matches){updateReader(target);return;}
  await warm(p);
  if(serial!==readerSerial||!reader.open||reader.classList.contains("is-closing"))return;
  const figure=$(".reader-figure"),image=$("#reader-image");
  figure.querySelector(".reader-ghost")?.remove();
  const ghost=image.cloneNode(false);ghost.removeAttribute("id");ghost.className="reader-ghost";ghost.alt="";ghost.setAttribute("aria-hidden","true");
  figure.append(ghost);updateReader(target);
  image.classList.remove("incoming");void image.offsetWidth;image.classList.add("incoming");
  ghost.addEventListener("animationend",()=>ghost.remove(),{once:true});setTimeout(()=>ghost.remove(),600);
}
function finishClose(){
  clearTimeout(closeTimer);readerSerial++;
  reader.classList.remove("is-closing");document.body.classList.remove("reader-open");
  $(".reader-ghost",reader)?.remove();$("#reader-image").classList.remove("incoming");
  if(opener?.isConnected)opener.focus({preventScroll:true});
  else $(".page-photo",spread)?.focus({preventScroll:true});
  opener=null;
  applyWaitingFeed();
}
function closeReader(){
  if(!reader.open||reader.classList.contains("is-closing"))return;
  function close(){if(typeof reader.close==="function")reader.close();else{reader.removeAttribute("open");finishClose();}}
  if(motion.matches){close();return;}
  reader.classList.add("is-closing");closeTimer=setTimeout(close,250);
}
document.addEventListener("click",e=>{
  if(performance.now()<clickBlockUntil&&spread.contains(e.target)){e.preventDefault();e.stopImmediatePropagation();}
},true);
document.addEventListener("click",e=>{
  const t=e.target instanceof Element?e.target:null;if(!t)return;
  const p=t.closest("[data-open]"),button=t.closest("[data-turn]"),jump=t.closest("[data-jump]"),step=t.closest("[data-step]");
  if(p){openPost(p.dataset.open,p);return;}if(button){turn(Number(button.dataset.turn));return;}
  if(jump){
    const n=posts.findIndex(p=>p.id===jump.dataset.jump);if(n<0)return;
    setIndex(false);goTo(aligned(n));$("#index-toggle").focus({preventScroll:true});
    return;
  }
  if(step&&reader.open){showReader(current+Number(step.dataset.step));return;}if(t.closest("[data-close]"))closeReader();
});
$("#index-toggle").addEventListener("click",()=>setIndex($("#index-toggle").getAttribute("aria-expanded")!=="true"));
reader.addEventListener("close",finishClose);
reader.addEventListener("cancel",e=>{e.preventDefault();closeReader();});
reader.addEventListener("click",e=>{if(e.target===reader)closeReader();});
document.addEventListener("keydown",e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||!["ArrowLeft","ArrowRight"].includes(e.key))return;
  e.preventDefault();const d=e.key==="ArrowRight"?1:-1;if(reader.open)showReader(current+d);else turn(d);
});
/* One pointer model for mouse, pen and touch. Vertical movement remains normal scrolling. */
spread.addEventListener("pointerdown",e=>{
  if(introLocked()||leafState||!e.isPrimary||e.button!==0||(e.target instanceof Element&&e.target.closest("a")))return;
  gesture={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastT:performance.now(),velocity:0,active:false,delta:0,blocked:false};
});
window.addEventListener("pointermove",e=>{
  const g=gesture;if(!g||e.pointerId!==g.id||g.blocked)return;
  const dx=e.clientX-g.x,dy=e.clientY-g.y;
  const now=performance.now(),dt=Math.max(1,now-g.lastT);
  g.velocity=.65*g.velocity+.35*(e.clientX-g.lastX)/dt;g.lastX=e.clientX;g.lastT=now;
  if(!g.active){
    if(Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)){g.blocked=true;return;}
    if(Math.abs(dx)<12||Math.abs(dx)<Math.abs(dy)*1.35)return;
    const delta=dx<0?1:-1,next=start+delta*pageStep();
    if(next<0||next>=posts.length){g.blocked=true;return;}
    g.delta=delta;g.active=true;
    if(!motion.matches){
      const state=beginTurn(next,delta);if(!state){g.blocked=true;return;}
      book.classList.add("dragging");
      try{spread.setPointerCapture(e.pointerId);}catch{}
    }
  }
  e.preventDefault();
  if(leafState&&!leafState.settling){
    const pageWidth=Math.max(1,spread.getBoundingClientRect().width/pageStep());
    paint(leafState,clamp(-g.delta*dx/pageWidth));
  }
},{passive:false});
function endGesture(e,cancel=false){
  const g=gesture;if(!g||e.pointerId!==g.id)return;gesture=null;
  if(!g.active)return;
  const dx=e.clientX-g.x,progress=leafState?.progress??Math.abs(dx)/Math.max(1,spread.clientWidth/pageStep());
  const forwardSpeed=-g.delta*g.velocity,stillMoving=performance.now()-g.lastT<110;
  const commit=!cancel&&(progress>.38||(-g.delta*dx>38&&forwardSpeed>.42&&stillMoving));
  clickBlockUntil=performance.now()+380;
  if(leafState){book.classList.remove("dragging");settle(leafState,commit);}
  else if(commit)turn(g.delta);
  try{if(spread.hasPointerCapture(e.pointerId))spread.releasePointerCapture(e.pointerId);}catch{}
}
window.addEventListener("pointerup",e=>endGesture(e));
window.addEventListener("pointercancel",e=>endGesture(e,true));
spread.addEventListener("dragstart",e=>e.preventDefault());
$(".reader-figure").addEventListener("touchstart",e=>{readerTouch=e.changedTouches[0];},{passive:true});
$(".reader-figure").addEventListener("touchend",e=>{
  if(!readerTouch)return;const end=e.changedTouches[0],dx=end.clientX-readerTouch.clientX,dy=end.clientY-readerTouch.clientY;
  readerTouch=null;if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.4)showReader(current+(dx<0?1:-1));
},{passive:true});
$(".reader-figure").addEventListener("touchcancel",()=>{readerTouch=null;},{passive:true});
motion.addEventListener?.("change",e=>{
  if(!e.matches)return;
  if(introLocked()){
    resetOpening();document.documentElement.classList.add("intro-pending");opening();
  }else if(leafState)finishTurn(leafState,Boolean(leafState.commit));
});
portrait.addEventListener?.("change",e=>{
  const locked=introLocked();
  if(locked){resetOpening();document.documentElement.classList.add("intro-pending");}
  else endOpening();
  gesture=null;pendingTurn=0;pendingTarget=null;
  if(leafState)finishTurn(leafState,false);
  single=e.matches;start=aligned(start);showBook();
  if(locked)opening();else applyWaitingFeed();
});
function applyWaitingFeed(){
  if(!waitingFeed||leafState||reader.open||introLocked()||book.classList.contains("opening")||book.classList.contains("photos-reveal"))return;
  const oldId=start===0?null:posts[start]?.id;
  posts=waitingFeed;waitingFeed=null;
  const i=oldId?posts.findIndex(p=>p.id===oldId):-1;start=i>=0?aligned(i):0;
  renderIndex();showBook();
}
renderIndex();showBook();opening();
async function refresh(){
  try{
    const r=await fetch("posts.json",{cache:"no-cache"});if(!r.ok)return;
    const next=await r.json();
    if(!Array.isArray(next)||!next.length||!next.every(valid)||new Set(next.map(p=>p.id)).size!==next.length)return;
    if(JSON.stringify(next)===JSON.stringify(posts))return;
    waitingFeed=next;applyWaitingFeed();
  }catch{console.info("Showing the last available magazine.");}
}
refresh();

