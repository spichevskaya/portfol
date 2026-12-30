const main=document.querySelector('main')
const d=await fetch('content.json',{cache:'no-cache'}).then(r=>r.json())
function add(parent,tag,txt='',cls=''){
 const e=document.createElement(tag);e.className=cls;e.textContent=txt;parent.append(e);return e
}
function pic(parent,url,alt,cls=''){
 const i=add(parent,'img','',cls);i.src=url;i.alt=alt;i.loading='lazy';return i
}
function link(parent,label,url){
 const a=add(parent,'a',label);if(/^(https:\/\/|img\/|mailto:|mailto:|#)/.test(url))a.href=url;return a
}
function slider(a,c){
 const box=add(a,'div','','slider'),urls=[...c.images.slice(2),...c.images.slice(0,2)]
 box.tabIndex=0;box.setAttribute('aria-label',c.title+' slides')
 let n=0,x,y
 const i=pic(box,urls[0],c.title)
 function show(j){
 n=(j+urls.length)%urls.length;i.src=urls[n];i.alt=c.title+' '+(n+1)+' / '+urls.length
 dots.forEach((b,k)=>b.classList.toggle('active',n===k))
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)i.animate({opacity:[.55,1]},220)
 }
 add(box,'button','←').onclick=()=>show(n-1)
 const dots=urls.map((_,j)=>{const b=add(box,'button','•','dot');b.ariaLabel='Slide '+(j+1);b.onclick=()=>show(j);return b})
 add(box,'button','→').onclick=()=>show(n+1);show(0)
 box.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();show(n+(e.key==='ArrowRight'?1:-1))}}
 i.ontouchstart=e=>{x=e.touches[0].clientX;y=e.touches[0].clientY}
 i.ontouchend=e=>{let dx=e.changedTouches[0].clientX-x;if(Math.abs(dx)>Math.max(40,Math.abs(e.changedTouches[0].clientY-y)))show(n-Math.sign(dx))}
}
function render(){
 const page=['works','rd','about'].includes(location.hash.slice(1))?location.hash.slice(1):'home'
 main.replaceChildren();main.className=page;window.scrollTo(0,0)
 document.querySelectorAll('header a').forEach(a=>a.toggleAttribute('aria-current',a.hash==='#'+page))
 if(page==='home')pic(link(main,'','#works'),d.home||'img/home.webp','View works')
 else if(page==='about'){
 add(main,'h1',d.name);add(main,'small',d.title)
 const bio=add(main,'p',d.intro,'bio')
 if(d.cv){add(bio,'br');add(bio,'br');link(bio,'download cv',d.cv).className='cv'}
 const social=add(main,'div','','social')
 for(const [k,v] of Object.entries({instagram:'s.pichevskaya',behance:'sonya pichevskaya',linkedin:'sofia pichevskaya',telegram:'s_pichevskaya',mail:d.contact})){
 const url=k==='mail'&&v?'https:\/\/|img\/|mailto:'+v:d[k]
 if(v||url)add(link(social,k,url||''),'small',v)
 }
 pic(main,d.bird||'img/bird.webp','','bird')
 }else for(const c of d.cases.filter(c=>!c.draft&&!!c.rd===(page==='rd'))){
 const a=add(main,'article','',c.rd?'experiment':'work')
 add(a,'h2',c.title);add(a,'small',[c.year&&'/ '+c.year,c.category].filter(Boolean).join('\n'));add(a,'p',c.text,'lead')
 if(c.rd){
 const g=c.images.length>1?add(a,'div','','gallery'):a
 c.images.forEach(u=>pic(g,u,c.title));if(c.detail)add(a,'p',c.detail,'bio');continue
 }
 if(c.images[0])pic(a,c.images[0],c.title)
 if(c.images[1]||c.detail){
 const m=add(a,'section','','middle');if(c.images[1])pic(m,c.images[1],c.title)
 const desc=add(m,'div'),lines=(c.detail||'').split('\n')
 for(let j=0;j<lines.length;j+=2)add(add(desc,'p',lines[j]),'small',lines[j+1])
 }
 if(c.images.length>2)slider(a,c)
 }
}
window.onhashchange=render;render()
