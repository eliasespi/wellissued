
"use strict";
const $=(selector,parent=document)=>parent.querySelector(selector);
const book=$("#book"),spread=$("#book-spread"),indexGrid=$("#index-grid"),contents=$("#contents"),reader=$("#reader");
const motion=window.matchMedia("(prefers-reduced-motion: reduce)");
let posts=JSON.parse($("#seed-posts").textContent),start=0,current=0,opener=null,swipe=null,readerSwipe=null;
const element=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
const pad=n=>String(n).padStart(2,"0");
function valid(p){return p&&typeof p.id==="string"&&typeof p.alt==="string"&&typeof p.image==="string"&&/^assets\/feed\/[\w.-]+\.(?:jpg|jpeg|png|webp)$/i.test(p.image);}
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
function makePage(p,side){
  const article=element("article","book-page page-"+side);
  if(!p){article.classList.add("empty-page");const mark=element("img");mark.src="assets/wordmark.png";mark.alt="WELL ISSUED";article.append(mark);return article;}
  const b=element("button","page-photo");b.type="button";b.dataset.open=p.id;b.setAttribute("aria-label","Open "+p.alt);
  const img=element("img");img.src=p.image;img.alt=p.alt;img.decoding="async";b.append(img);article.append(b);
  const overlay=element("div","page-social");overlay.append(...links(p));article.append(overlay);return article;
}
function showBook(direction=0){
  start=Math.max(0,Math.min(start,Math.max(0,Math.floor((posts.length-1)/2)*2)));
  spread.replaceChildren(makePage(posts[start],"left"),makePage(posts[start+1],"right"));
  if(direction&&!motion.matches){spread.classList.remove("turn-next","turn-prev");void spread.offsetWidth;spread.classList.add(direction>0?"turn-next":"turn-prev");}
  $("#page-count").textContent=pad(start+1)+(posts[start+1]?"–"+pad(start+2):"")+" / "+pad(posts.length);
  $("[data-turn='-1']").disabled=start===0;$("[data-turn='1']").disabled=start+2>=posts.length;
  for(const button of indexGrid.querySelectorAll("[data-jump]")){button.setAttribute("aria-current",String(posts.slice(start,start+2).some(p=>p.id===button.dataset.jump)));}
  for(const p of posts.slice(start+2,start+4)){const preload=new Image();preload.src=p.image;}
}
function turn(delta){
  const next=start+delta*2;
  if(next<0||next>=posts.length||book.classList.contains("turning"))return;
  const oldStart=start;
  start=next;
  if(motion.matches){showBook();return;}
  book.classList.remove("opening");
  showBook();
  const stationarySide=delta>0?"left":"right";
  const stationary=delta>0?posts[oldStart]:posts[oldStart+1];
  const front=delta>0?posts[oldStart+1]:posts[oldStart];
  const back=delta>0?posts[start]:posts[start+1];
  const original=$(".page-"+stationarySide,spread);
  original.replaceWith(makePage(stationary,stationarySide));
  const leaf=element("div","turn-leaf"+(delta<0?" reverse":""));leaf.setAttribute("aria-hidden","true");
  for(const [className,p] of [["leaf-front",front],["leaf-back",back]]){
    const face=element("div",className);
    if(p){const i=element("img");i.src=p.image;i.alt="";face.append(i);}
    leaf.append(face);
  }
  book.classList.add("turning");book.append(leaf);
  const finish=()=>{if(!leaf.isConnected)return;leaf.remove();book.classList.remove("turning");showBook();};
  leaf.addEventListener("animationend",finish,{once:true});setTimeout(finish,760);
}
function renderIndex(){
  indexGrid.replaceChildren(...posts.map(p=>{const b=element("button","index-entry");b.type="button";b.dataset.jump=p.id;b.setAttribute("aria-label","Turn to "+p.alt);const i=element("img");i.src=p.image;i.alt=p.alt;i.loading="lazy";i.decoding="async";b.append(i);return b;}));
}
function setIndex(open){contents.hidden=!open;$("#index-toggle").setAttribute("aria-expanded",String(open));}
function openPost(id,trigger){
  const n=posts.findIndex(p=>p.id===id);if(n<0)return;
  opener=trigger;showReader(n);
  if(typeof reader.showModal==="function")reader.showModal();else reader.setAttribute("open","");
  document.body.classList.add("reader-open");
}
function showReader(n){
  current=(n+posts.length)%posts.length;const p=posts[current];
  $("#reader-image").src=p.image;$("#reader-image").alt=p.alt;$("#reader-title").textContent=p.alt;
  $("#reader-count").textContent=pad(current+1)+" / "+pad(posts.length);
  $("#reader-social").replaceChildren(...links(p));
  const preload=new Image();preload.src=posts[(current+1)%posts.length].image;
}
function finishClose(){document.body.classList.remove("reader-open");if(opener?.isConnected)opener.focus({preventScroll:true});opener=null;}
function closeReader(){if(!reader.open)return;if(typeof reader.close==="function")reader.close();else{reader.removeAttribute("open");finishClose();}}
document.addEventListener("click",e=>{
  const t=e.target instanceof Element?e.target:null;if(!t)return;
  const p=t.closest("[data-open]"),button=t.closest("[data-turn]"),jump=t.closest("[data-jump]"),step=t.closest("[data-step]");
  if(p){openPost(p.dataset.open,p);return;}if(button){turn(Number(button.dataset.turn));return;}
  if(jump){const n=posts.findIndex(p=>p.id===jump.dataset.jump);if(n<0)return;const next=Math.floor(n/2)*2,delta=Math.sign(next-start);start=next;showBook(delta);setIndex(false);book.scrollIntoView({block:"center",behavior:motion.matches?"instant":"smooth"});return;}
  if(step&&reader.open){showReader(current+Number(step.dataset.step));return;}if(t.closest("[data-close]"))closeReader();
});
$("#index-toggle").addEventListener("click",()=>setIndex(contents.hidden));
reader.addEventListener("close",finishClose);reader.addEventListener("click",e=>{if(e.target===reader)closeReader();});
document.addEventListener("keydown",e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||!["ArrowLeft","ArrowRight"].includes(e.key))return;
  e.preventDefault();const d=e.key==="ArrowRight"?1:-1;if(reader.open)showReader(current+d);else turn(d);
});
function onSwipe(el,read,write,move){
  el.addEventListener("touchstart",e=>write(e.changedTouches[0]),{passive:true});
  el.addEventListener("touchend",e=>{const s=read();if(!s)return;const touch=e.changedTouches[0],dx=touch.clientX-s.clientX,dy=touch.clientY-s.clientY;if(Math.abs(dx)>60&&Math.abs(dx)>Math.abs(dy)*1.4)move(dx<0?1:-1);write(null);},{passive:true});
}
onSwipe(spread,()=>swipe,s=>{swipe=s;},turn);
onSwipe($(".reader-figure"),()=>readerSwipe,s=>{readerSwipe=s;},d=>showReader(current+d));
renderIndex();showBook();
if(!motion.matches){book.classList.add("opening");const finish=()=>book.classList.remove("opening");$(".intro-cover").addEventListener("animationend",finish,{once:true});setTimeout(finish,1500);}
async function refresh(){
  try{const r=await fetch("posts.json",{cache:"no-cache"});if(!r.ok)return;const next=await r.json();if(!Array.isArray(next)||!next.length||!next.every(valid)||new Set(next.map(p=>p.id)).size!==next.length)return;if(JSON.stringify(next)===JSON.stringify(posts))return;posts=next;start=0;renderIndex();showBook();}catch{console.info("Showing the last available magazine.");}
}
refresh();
