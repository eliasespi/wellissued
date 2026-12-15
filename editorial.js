
"use strict";
const $ = (selector, parent=document) => parent.querySelector(selector);
const archive = $("#stories");
const reader = $("#reader");
const spread = $("#reader-spread");
const filters = [...document.querySelectorAll("[data-filter]")];
const categories = new Set(["Culture","Style","Places","Living"]);
const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
let stories = JSON.parse($("#seed-posts").textContent);
let activeFilter = "All";
let current = -1;
let reading = [];
let opener = null;
let swipeStart = null;
let observer;

function create(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text != null) e.textContent = text;
  return e;
}
function validPost(p) {
  return p && typeof p.id === "string" && typeof p.title === "string" &&
    typeof p.image === "string" && /^assets\/feed\/[\w.-]+\.(?:jpg|jpeg|png|webp)$/i.test(p.image) &&
    typeof p.alt === "string";
}
function sourceURL(value, platform) {
  try {
    const url = new URL(value);
    const allowed = platform === "Instagram" ? ["instagram.com","www.instagram.com"] : ["tiktok.com","www.tiktok.com","vm.tiktok.com"];
    return url.protocol === "https:" && allowed.includes(url.hostname) ? url.href : null;
  } catch { return null; }
}
function category(p) { return categories.has(p.category) ? p.category : "Culture"; }
function makeCard(p) {
  const article = create("article","story");
  article.dataset.category = category(p);
  const button = create("button","story-button");
  button.type = "button"; button.dataset.open = p.id;
  const photo = create("div","story-image");
  const img = create("img"); img.src=p.image; img.alt=p.alt; img.loading="lazy"; img.decoding="async";
  const arrow = create("span","story-arrow","↗"); arrow.setAttribute("aria-hidden","true");
  photo.append(img,arrow);
  const meta = create("div","story-meta");
  meta.append(create("span","category",category(p)),create("h3",null,p.title));
  button.append(photo,meta); article.append(button); return article;
}
function render() {
  archive.replaceChildren(...stories.map(makeCard));
  applyFilter(activeFilter);
  watchStories();
}
function applyFilter(name) {
  activeFilter = name;
  filters.forEach(b => b.setAttribute("aria-pressed",String(b.dataset.filter === name)));
  let visible = 0;
  for (const el of archive.children) {
    el.hidden = name !== "All" && el.dataset.category !== name;
    if(!el.hidden) visible++;
  }
  $("#empty-state").hidden = visible !== 0;
}
function watchStories() {
  if (!("IntersectionObserver" in window) || reduce.matches) return;
  if(observer) observer.disconnect();
  observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if(entry.isIntersecting) {
        entry.target.classList.add("reveal");
        observer.unobserve(entry.target);
      }
    });
  },{threshold:.12});
  document.querySelectorAll(".story").forEach(story=>observer.observe(story));
}
function socialLink(value, platform, icon) {
  const url = sourceURL(value,platform);
  if(!url) return null;
  const a = create("a",null); a.href=url; a.target="_blank"; a.rel="noopener noreferrer";
  const ns="http://www.w3.org/2000/svg";
  const svg=document.createElementNS(ns,"svg"); svg.setAttribute("viewBox","0 0 24 24"); svg.setAttribute("aria-hidden","true");
  const use=document.createElementNS(ns,"use"); use.setAttribute("href","#"+icon); svg.append(use);
  a.append(svg,document.createTextNode(platform)); return a;
}
function showStory(n, turn=false) {
  if (!reading.length) return;
  current=(n+reading.length)%reading.length;
  const p=reading[current];
  const img=$("#reader-image");
  img.src=p.image; img.alt=p.alt;
  $("#reader-category").textContent=category(p);
  $("#reader-title").textContent=p.title;
  const caption=$("#reader-caption");
  caption.textContent=p.caption || ""; caption.hidden=!p.caption;
  $("#reader-count").textContent=(current+1)+" / "+reading.length;
  $("#reader-progress").style.width=((current+1)/reading.length*100)+"%";
  const links=[socialLink(p.instagram,"Instagram","instagram-mark"),socialLink(p.tiktok,"TikTok","tiktok-mark")].filter(Boolean);
  $("#reader-social").replaceChildren(...links);
  document.querySelectorAll("[data-step]").forEach(b=>b.disabled=reading.length<2);
  if (turn && !reduce.matches) {
    spread.classList.remove("turn");
    void spread.offsetWidth;
    spread.classList.add("turn");
  }
  const next=reading[(current+1)%reading.length];
  if(next && next.image!==p.image) { const preload=new Image(); preload.src=next.image; }
}
function openStory(id, trigger) {
  reading=trigger.closest(".stories") && activeFilter!=="All" ? stories.filter(p=>category(p)===activeFilter) : [...stories];
  const idx=reading.findIndex(p=>p.id===id);
  if(idx===-1) return;
  opener=trigger;
  showStory(idx);
  if(typeof reader.showModal==="function") {
    reader.showModal();
  } else {
    reader.setAttribute("open","");
  }
  document.body.classList.add("reader-open");
}
function closeReader() {
  if (!reader.open) return;
  if(typeof reader.close==="function") reader.close();
  else { reader.removeAttribute("open"); finishClose(); }
}
function finishClose() {
  document.body.classList.remove("reader-open");
  if(opener?.isConnected) opener.focus({preventScroll:true});
  opener=null;
}
document.addEventListener("click",event=>{
  const target=event.target instanceof Element ? event.target : null;
  if(!target) return;
  const open=target.closest("[data-open]");
  if(open){openStory(open.dataset.open,open);return;}
  const step=target.closest("[data-step]");
  if(step&&reader.open){showStory(current+Number(step.dataset.step),true);return;}
  if(target.closest("[data-close]")) closeReader();
});
filters.forEach(b=>b.addEventListener("click",()=>applyFilter(b.dataset.filter)));
reader.addEventListener("close",finishClose);
reader.addEventListener("click",event=>{if(event.target===reader)closeReader();});
reader.addEventListener("keydown",event=>{
  if(event.key==="ArrowLeft"||event.key==="ArrowRight"){
    event.preventDefault();showStory(current+(event.key==="ArrowLeft"?-1:1),true);
  }
});
const figure=$(".reader-figure");
figure.addEventListener("touchstart",e=>{swipeStart=e.changedTouches[0];},{passive:true});
figure.addEventListener("touchend",e=>{
  if(!swipeStart)return;
  const end=e.changedTouches[0],dx=end.clientX-swipeStart.clientX,dy=end.clientY-swipeStart.clientY;
  if(Math.abs(dx)>70&&Math.abs(dx)>Math.abs(dy)*1.4)showStory(current+(dx<0?1:-1),true);
  swipeStart=null;
},{passive:true});
watchStories();
async function refreshFeed() {
  try{
    const response=await fetch("posts.json",{cache:"no-cache"});
    if(!response.ok)return;
    const next=await response.json();
    if(!Array.isArray(next)||!next.length||!next.every(validPost)||new Set(next.map(p=>p.id)).size!==next.length)return;
    if(JSON.stringify(next)===JSON.stringify(stories))return;
    stories=next;render();
  }catch(error){ console.info("Using the last available editorial archive."); }
}
refreshFeed();
