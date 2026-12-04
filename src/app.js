(() => {
  const byId=id=>document.getElementById(id);
  const app=byId('app'), nav=byId('deck-nav'), homeNav=byId('home-nav');
  const params=new URLSearchParams(location.search);
  const saved=JSON.parse(byId('report-data').textContent);
  const demo=JSON.parse(byId('demo-data').textContent);
  let lang=params.get('lang')==='en'||(!params.has('lang')&&saved?.lang==='en')?'en':'zh';
  let model=saved?.model || (params.get('demo')==='1'?demo:null);
  let threads, candidates, page=0, reverse=false, filter='all', quiz=[], question=0, hiddenName=saved?.hiddenName ?? Boolean(model && !model.demo), busy=false;
  let selectedSender='', selectedYear='', zone=Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', status='';
  const text=()=>strings[lang];
  const number=n=>n.toLocaleString(text().html);
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const formatType=type=>type==='Post'?(lang==='zh'?'Instagram 貼文':'Instagram Post'):type;
  const typeOrder=['Reels','Threads','Post'];
  const countLabel=n=>`${number(n)} ${text().times}`;
  const header=(title,body='')=>`<h2 tabindex="-1">${title}</h2>${body?`<p class="sub">${body}</p>`:''}`;
  const setPage=(layout,content)=>{app.innerHTML=`<section class="page ${layout}${reverse?' reverse':''}">${content}</section>`;app.scrollTop=0;};
  const planet=content=>`<div class="planet"><div class="planet-ball">${content}</div></div>`;
  const errorLabel=error=>text()[error?.message] || text().error;
  const button=(id,label,primary=false)=>`<button type="button" id="${id}"${primary?' class="primary"':''}>${label}</button>`;
  const fire=(id,fn)=>byId(id)?.addEventListener('click',fn);
  const option=(value,label,selected)=>`<option value="${escape(value)}"${selected?' selected':''}>${escape(label)}</option>`;

  function setLanguage() {
    const t=text();
    document.documentElement.lang=t.html;
    byId('switch-language').textContent=t.menu;
    byId('prompt-link').href=location.protocol==='file:'?`https://wlkrny.github.io/share-wrapped/prompt/?lang=${lang}`:`./prompt/?lang=${lang}`;
    if(location.protocol!=='file:') {
      const current=new URL(location.href);
      current.searchParams.set('lang',lang);
      history.replaceState(null,'',current);
    }
  }
  function home() {
    const t=text();
    setPage('hero landing',`<div><div class="eyebrow">INSTAGRAM · DM WRAPPED</div><h1>${t.title}</h1>
      <div class="actions"><label class="button primary" for="archive">${t.start}</label><input id="archive" type="file" accept=".zip,application/zip" class="file-input" aria-label="${t.start}" ${busy?'disabled':''}>${button('demo',t.demo)}<a href="${location.protocol==='file:'?'https://wlkrny.github.io/share-wrapped/demo.zip':'./demo.zip'}" download>${t.sample}</a></div>
      <p class="caption privacy">${t.privacy}</p><p class="caption">${t.format}</p>${renderExportGuide(lang)}<p id="load-progress" class="caption ${busy?'':'error'}" role="status">${escape(status)}</p></div>${planet('<span class="spark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>')}`);
    byId('archive').addEventListener('change',event=>{const file=event.target.files[0]; if(file) load(file);});
    fire('demo',()=>open(demo));
  }
  async function load(file) {
    busy=true; status=text().reading; render();
    let archive;
    try {
      archive=await readExport(file,(read,total)=>{status=`${text().reading} ${read}/${total}`; if(byId('load-progress')) byId('load-progress').textContent=status;});
      if(model) return;
      candidates=senders(archive);
      if(!candidates.length) throw Error('noShares');
      threads=archive;
      selectedSender=candidates[0].name;
      selectedYear=''; status='';
    } catch(error) { if(!model) status=errorLabel(error); }
    finally {busy=false; render();}
  }
  function setup() {
    const t=text();
    let years=[];
    try { years=[...new Set(collect(threads,selectedSender,zone.trim()).map(row=>row.year))].sort((a,b)=>b-a); }
    catch { status=t.invalidZone; }
    if(!years.includes(Number(selectedYear))) selectedYear=years[0];
    setPage('',`${header(t.choose,t.who)}<div class="setup"><label><select id="sender" aria-label="${t.choose}">${candidates.map(entry=>option(entry.name,`${entry.name} · ${countLabel(entry.count)}`,entry.name===selectedSender)).join('')}</select></label>
      <label>${t.tz} <input id="zone" value="${escape(zone)}" autocapitalize="off" spellcheck="false"></label><label>${t.year} <select id="year">${years.map(y=>option(y,y,y===selectedYear)).join('')}</select></label>
      <div class="actions">${button('generate',t.generate,true)}${button('cancel',t.cancel)}</div><p class="error" role="status">${escape(status)}</p></div>`);
    byId('sender').addEventListener('change',event=>{selectedSender=event.target.value;selectedYear='';status='';render();byId('sender').focus();});
    byId('zone').addEventListener('change',event=>{
      zone=event.target.value;status='';
      try {
        const available=[...new Set(collect(threads,selectedSender,zone.trim()).map(row=>row.year))].sort((a,b)=>b-a);
        if(!available.includes(Number(selectedYear))) selectedYear=available[0];
        byId('year').innerHTML=available.map(y=>option(y,y,y===selectedYear)).join('');
        app.querySelector('.error').textContent='';
      } catch { app.querySelector('.error').textContent=t.invalidZone; }
    });
    byId('year').addEventListener('change',event=>{selectedYear=Number(event.target.value);});
    fire('cancel',reset);
    fire('generate',()=>{
      const pickedZone=byId('zone').value.trim();
      try { open(summarize(collect(threads,selectedSender,pickedZone),Number(selectedYear),pickedZone)); }
      catch(error){status=error instanceof RangeError?t.invalidZone:errorLabel(error);setup();}
    });
  }
  function open(report) {
    model=report; threads=null; candidates=null; page=0; filter='all'; reverse=false; hiddenName=!report.demo; shuffle(); render(); focusHeading();
  }
  function reset() {
    model=null; threads=null; candidates=null; status=''; page=0; reverse=false;
    if(location.protocol!=='file:') {const url=new URL(location.href); url.searchParams.delete('demo'); history.replaceState(null,'',url);}
    render();focusHeading();
  }
  function shuffle() {
    quiz=[...model.quiz];
    for(let i=quiz.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [quiz[i],quiz[j]]=[quiz[j],quiz[i]]; }
    quiz=quiz.slice(0,10);question=0;
  }
  function focusHeading(){app.querySelector('h1,h2')?.focus({preventScroll:true});}
  function go(index){ if(index<0||index>8||index===page) return; reverse=index<page;page=index;render();focusHeading(); }
  function render() {
    setLanguage();
    homeNav.hidden=Boolean(threads||model);
    nav.hidden=!model;
    app.toggleAttribute('data-report',Boolean(model));
    if(!model){ if(threads) setup(); else home(); return; }
    const t=text();
    nav.setAttribute('aria-label',t.pageNav);
    const views=[cover,mix,rhythm,night,topics,creators,people,memory,card];
    views[page]();
    byId('back').textContent=page===0?t.home:t.prev;
    byId('forward').textContent=page===8?t.done:t.next;
    byId('progress-text').textContent=`${page+1} / ${views.length} · ${t.chapters[page]}`;
    if(model.demo) app.querySelector('section')?.setAttribute('data-demo','');
  }
  function cover(){
    const t=text();
    setPage('hero',`<div><div class="eyebrow">INSTAGRAM · ${model.year}${model.demo?' · '+t.demoBadge:''}</div><h1 tabindex="-1">${model.year}<br><span>${t.opening}</span></h1><p class="sub">${t.openText}</p><button type="button" class="gesture-hint" id="start-report"><i class="hint-chevron" aria-hidden="true"></i><span class="hint-touch">${t.swipe}</span><span class="hint-pointer">${t.drag}</span></button><p class="caption">${t.until} ${escape(model.end)} · ${escape(model.zone)}</p></div>${planet(`<strong id="animated-total">${number(model.total)}</strong><small>${t.total}</small>`)}`);
    fire('start-report',()=>go(1));
    if(matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    const el=byId('animated-total'), total=model.total, start=performance.now();
    function tick(now){if(!el.isConnected)return;const p=Math.min(1,(now-start)/980);el.textContent=number(Math.round(total*(1-(1-p)**3)));if(p<1)requestAnimationFrame(tick);}
    requestAnimationFrame(tick);
  }
  function mix(){
    const t=text(), counts=Object.fromEntries(model.types);
    setPage('',`${header(t.mix)}<div class="cards">${typeOrder.map((type,i)=>{const n=counts[type]||0; return `<div class="metric" style="--i:${i}"><label>${formatType(type)}</label><div><strong>${number(n)}</strong><br><small>${Math.round(n/model.total*100)}%</small></div></div>`;}).join('')}</div>`);
  }
  function rhythm(){
    const t=text(), vals=Array.from({length:12},(_,i)=>model.months[i+1]||0), max=Math.max(...vals,1);
    const compact=new Intl.NumberFormat(t.html,{notation:'compact',maximumFractionDigits:1});
    const monthLabel=i=>`${i+1}${lang==='zh'?'月':''}`;
    const bars=vals.map((n,i)=>`<div class="month${n===max?' peak':''}" role="img" aria-label="${monthLabel(i)} · ${number(n)}" title="${monthLabel(i)} · ${number(n)}"><span class="month-count" aria-hidden="true">${number(n)}</span><span class="month-compact" aria-hidden="true">${compact.format(n)}</span><b aria-hidden="true" style="--i:${i};height:${Math.max(1,n/max*81)}%"></b><span class="month-label" aria-hidden="true">${monthLabel(i)}</span></div>`).join('');
    setPage('',`${header(t.rhythm)}<div class="months">${bars}</div>`);
  }
  function night(){
    const t=text();
    const items=[[number(model.night),t.night,'00:00–05:59'],[model.late?.time??'—',t.latest,model.late?.day??''],[model.busiest?.[0]?.slice(5)??'—',t.busiest,model.busiest?countLabel(model.busiest[1]):'']];
    setPage('',`${header(t.moments)}<div class="night-grid">${items.map(([v,label,note],i)=>`<div class="night-stat" style="--i:${i}"><span>${label}</span><strong>${escape(v)}</strong><small>${escape(note)}</small></div>`).join('')}</div>`);
  }
  function topics(){
    const t=text(), rows=model.topics[filter]||[], max=Math.max(...rows.map(row=>row[1]),1);
    setPage('',`${header(t.chapters[4])}<div class="actions filters">${['all',...typeOrder].map(type=>`<button type="button" data-filter="${type}" aria-pressed="${type===filter}" class="${type===filter?'primary':''}">${type==='all'?t.all:formatType(type)}</button>`).join('')}</div><div class="topics">${rows.map(([topic,n])=>`<div class="topic-row"><span>${t.topics[topic]||escape(topic)}</span><div class="track ${['unknown','mixed'].includes(topic)?'gray':''}"><b style="width:${n/max*100}%"></b></div><span>${number(n)}</span></div>`).join('')||`<span class="empty">${t.empty}</span>`}</div>`);
    app.querySelectorAll('[data-filter]').forEach(el=>el.addEventListener('click',()=>{filter=el.dataset.filter;topics();app.querySelector(`[data-filter="${filter}"]`).focus();}));
  }
  function rank(rows,title='') {
    return `<div class="ranking">${title?`<h3>${title}</h3>`:''}${rows.length?`<ol>${rows.map(([name,n])=>`<li><span>${escape(name)}</span><strong>${number(n)}</strong></li>`).join('')}</ol>`:`<p class="empty">${text().empty}</p>`}</div>`;
  }
  function creators(){const t=text();setPage('',`${header(t.creator)}<div class="rank-grid">${rank(model.creators.slice(0,5))}${model.creators.length>5?rank(model.creators.slice(5)):''}</div>`);}
  function people(){const t=text();const rows=kind=>model.chats.filter(chat=>chat.kind===kind).slice(0,5).map(chat=>[chat.label,chat.count]);setPage('',`${header(t.people)}<div class="rank-grid">${rank(rows('person'),t.person)}${rank(rows('group'),t.group)}</div>`);}
  function memory(){
    const t=text(), row=quiz[question];
    const link=row&&identifyLink(row.url);
    setPage('',`${header(t.guess,t.guessNote)}${row?`<article class="memory"><small>${escape(row.day)} · ${escape(row.time)}</small><h3>${escape(formatType(row.type))}${row.owner?' · @'+escape(row.owner):''}</h3>${row.clue?`<p>${escape(row.clue)}</p>`:''}${model.demo?`<small>${t.fictional}</small>`:link?`<a href="${escape(link.url)}" target="_blank" rel="noreferrer noopener">${t.original}</a>`:''}<details><summary>${t.reveal}</summary><p>${escape(row.recipient)}</p></details></article><div class="actions quiz-nav">${button('prev-question',t.dq)}<span aria-live="polite">${question+1} / ${quiz.length}</span>${button('next-question',t.nq)}${button('shuffle',t.redraw)}</div>`:`<p class="empty">${t.empty}</p>`}`);
    if(!row)return;
    byId('prev-question').disabled=question===0; byId('next-question').disabled=question===quiz.length-1;
    function change(delta){question+=delta;memory();const btn=byId(delta>0?'next-question':'prev-question');(btn.disabled?byId('shuffle'):btn).focus();}
    fire('prev-question',()=>change(-1));fire('next-question',()=>change(1));fire('shuffle',()=>{shuffle();memory();byId('shuffle').focus();});
  }
  function download(blob,name) {
    const url=URL.createObjectURL(blob), link=document.createElement('a');
    link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),12000);
  }
  function saveOffline() {
    const clone=document.documentElement.cloneNode(true);
    clone.querySelector('#app').textContent='';clone.querySelector('#deck-nav').hidden=true;
    clone.querySelector('#report-data').textContent=JSON.stringify({model,lang,hiddenName}).replaceAll('<','\\u003c');
    download(new Blob(['<!doctype html>\n',clone.outerHTML],{type:'text/html;charset=utf-8'}),`${model.year}-share-wrapped.html`);
  }
  function card(){
    const t=text();
    setPage('card-page',`<div><div class="eyebrow">${model.year} · ${model.demo?t.demoBadge:'SHARE WRAPPED'}</div>${header(t.card,t.cardNote)}<div class="actions">${button('share-img',t.share,true)}${button('save-img',t.png)}${button('save-html',t.htmlDownload)}</div><div class="card-privacy"><button type="button" id="hide-recipient" aria-pressed="${hiddenName}">${t.hide}</button><p class="caption">${t.hideNote}</p></div><p class="caption" id="feedback" role="status"></p></div><canvas width="1080" height="1920" id="canvas" role="img"></canvas>`);
    const canvas=byId('canvas'), share=byId('share-img'), save=byId('save-img');
    let blob=null, generation=0;
    function paint(){
      const build=++generation;
      blob=null;
      share.disabled=save.disabled=true;
      const [type,n]=model.types[0], recipient=model.chats[0];
      const top=model.topics.all.find(([id])=>!['mixed','unknown'].includes(id));
      const rows=[[t.total,number(model.total),'Reels · Threads · Instagram'],[t.type,formatType(type),`${countLabel(n)} · ${Math.round(n/model.total*100)}%`],[t.to,recipient?(hiddenName?t.hidden:recipient.label):'—',recipient?countLabel(recipient.count):'',Boolean(recipient&&hiddenName)],[t.topic,top?t.topics[top[0]]:'—',top?countLabel(top[1]):'']];
      canvas.setAttribute('aria-label',`${t.card}. ${rows.map(([k,v])=>`${k}: ${v}`).join('. ')}`);
      drawCard(canvas.getContext('2d'),rows,t);
      canvas.toBlob(result=>{if(build!==generation)return;blob=result;share.disabled=save.disabled=!result;},'image/png');
    }
    function drawCard(ctx,rows,t){
      const paintText=(value,x,y,size,color='#f4f4ec',weight=720,max=930)=>{
        ctx.font=`${weight} ${size}px system-ui, sans-serif`;
        if(ctx.measureText(value).width>max)ctx.font=`${weight} ${Math.floor(size*max/ctx.measureText(value).width)}px system-ui, sans-serif`;
        ctx.fillStyle=color;ctx.fillText(value,x,y,max);
      };
      const gradient=ctx.createLinearGradient(0,0,1080,1920);gradient.addColorStop(0,'#202613');gradient.addColorStop(1,'#171523');ctx.fillStyle=gradient;ctx.fillRect(0,0,1080,1920);
      ctx.strokeStyle='#ffffff60';ctx.lineWidth=2;ctx.strokeRect(43,43,994,1834);
      paintText(`${model.year} · SHARE WRAPPED${model.demo?' · '+t.demoBadge:''}`,77,130,31,'#ddff47');
      paintText(t.card,71,280,94,'#f5f2eb',800,840);
      const x=908,y=210;ctx.save();ctx.translate(x,y);ctx.rotate(-.48);ctx.lineWidth=3;ctx.strokeStyle='#ddff4790';ctx.beginPath();ctx.ellipse(0,0,91,25,0,0,2*Math.PI);ctx.stroke();ctx.beginPath();ctx.arc(0,0,40,0,2*Math.PI);ctx.fillStyle='#ddff47';ctx.fill();ctx.restore();
      rows.forEach(([key,value,note,obscured],i)=>{
        const y=364+i*342;ctx.beginPath();ctx.moveTo(76,y);ctx.lineTo(1004,y);ctx.strokeStyle='#ffffff52';ctx.stroke();
        paintText(key,77,y+63,39);
        if(obscured) {
          // The blurred shape is fixed. The actual name is never drawn into these pixels.
          ctx.save();
          ctx.filter='blur(11px)';
          [0,1,2,3,4].forEach((block)=>{
            ctx.fillStyle=block%2?'#a09dd9':'#c6c4fa';
            ctx.fillRect(82+block*61,y+109,48,68);
          });
          ctx.restore();
          paintText(value,405,y+159,33,'#d6d6c8',600);
        } else {
          paintText(value,72,y+199,i===0?128:95,['#ddff47','#f0ace5','#bcbcfb','#ddff47'][i],830);
        }
        paintText(note,77,y+258,31,'#d6d6c8',600);
      });
      paintText(`${t.until} ${model.end} · ${model.zone}`,77,1817,30,'#d6d6c8');
    }
    const feedback=byId('feedback');
    const png=()=>`${model.year}-share-wrapped${model.demo?'-demo':''}.png`;
    fire('save-html',()=>{saveOffline();feedback.textContent=t.copied;});
    fire('save-img',()=>{if(blob){download(blob,png());feedback.textContent=t.copied;}});
    fire('share-img',async()=>{
      if(!blob)return;
      try { const files=[new File([blob],png(),{type:'image/png'})]; if(navigator.share&&navigator.canShare?.({files})){await navigator.share({files,title:t.card});return;} }
      catch(error){if(error.name==='AbortError')return;}
      download(blob,png());feedback.textContent=t.shareFallback;
    });
    const mask=byId('hide-recipient');
    mask.disabled=!model.chats.length;
    mask.addEventListener('click',()=>{
      hiddenName=!hiddenName;
      mask.setAttribute('aria-pressed',String(hiddenName));
      feedback.textContent=hiddenName?t.masked:t.unmasked;
      paint();
    });
    paint();
  }
  fire('switch-language',()=>{lang=lang==='zh'?'en':'zh';render();});
  fire('back',()=>page===0?reset():go(page-1));fire('forward',()=>page===8?reset():go(page+1));
  let swipeStart;
  const interactive='button,a,input,textarea,select,label,summary,[contenteditable],[role="button"]';
  app.addEventListener('pointerdown',event=>{
    swipeStart=undefined;
    if(!model || !event.isPrimary || event.button!==0 || event.shiftKey || event.target.closest?.(interactive)) return;
    swipeStart={id:event.pointerId,x:event.clientX,y:event.clientY,page};
  });
  app.addEventListener('pointermove',event=>{
    if(!swipeStart || event.pointerId!==swipeStart.id || event.pointerType!=='mouse') return;
    const dx=event.clientX-swipeStart.x, dy=event.clientY-swipeStart.y;
    if(Math.abs(dx)>12 && Math.abs(dx)>Math.abs(dy)*1.35) {
      event.preventDefault();
      app.classList.add('swiping');
    }
  });
  function clearSwipe() {
    swipeStart=undefined;
    app.classList.remove('swiping');
  }
  window.addEventListener('pointercancel',event=>{if(event.pointerId===swipeStart?.id) clearSwipe();});
  window.addEventListener('pointerup',event=>{
    if(!swipeStart || event.pointerId!==swipeStart.id) return;
    const {x,y,page:startedOn}=swipeStart;
    clearSwipe();
    if(!model || startedOn!==page) return;
    const dx=event.clientX-x, dy=event.clientY-y;
    if(Math.abs(dx)<45 || Math.abs(dx)<Math.abs(dy)*1.35) return;
    go(page+(dx<0?1:-1));
  });
  document.addEventListener('keydown',event=>{
    if(!model||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||event.target.closest?.('input,textarea,select'))return;
    if(event.key==='ArrowRight'||event.key==='ArrowLeft'){event.preventDefault();go(page+(event.key==='ArrowRight'?1:-1));}
  });
  if(model)shuffle();
  render();
})();
