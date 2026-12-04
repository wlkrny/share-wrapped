const utf8 = new TextDecoder('utf-8', {fatal:true});
const latinFix = value => {
  if (typeof value !== 'string') return '';
  if (!/[\u0080-\u00ff]/.test(value) || /[^\u0000-\u00ff]/.test(value)) return value;
  try { return utf8.decode(Uint8Array.from(value, c => c.charCodeAt(0))); } catch { return value; }
};
const DM_PATH = /(?:^|\/)messages\/(?:inbox|archived_threads|message_requests|filtered_threads)\/(.+)\/message_\d+\.json$/i;
const MiB = 1024*1024;

// Read the central directory by slicing the input. Photos and videos are never inflated.
export async function readExport(zip, progress = () => {}) {
  const tailStart = Math.max(0,zip.size-65557);
  const tail = new DataView(await zip.slice(tailStart).arrayBuffer());
  let end = tail.byteLength-22;
  for (;end>=0;end--) {
    if (tail.getUint32(end,true)===0x06054b50 && end+22+tail.getUint16(end+20,true)===tail.byteLength) break;
  }
  if (end<0) throw Error('badZip');
  if (tail.getUint16(end+4,true) || tail.getUint16(end+6,true)) throw Error('splitZip');
  let count=tail.getUint16(end+10,true), size=tail.getUint32(end+12,true), offset=tail.getUint32(end+16,true);
  if (count===65535 || size===0xffffffff || offset===0xffffffff) {
    const absoluteEnd=tailStart+end;
    const locator=new DataView(await zip.slice(absoluteEnd-20,absoluteEnd).arrayBuffer());
    if (locator.byteLength!==20 || locator.getUint32(0,true)!==0x07064b50 || locator.getUint32(16,true)!==1) throw Error('splitZip');
    const offset64=Number(locator.getBigUint64(8,true));
    const record=new DataView(await zip.slice(offset64,offset64+56).arrayBuffer());
    if (record.byteLength!==56 || record.getUint32(0,true)!==0x06064b50 || record.getUint32(16,true) || record.getUint32(20,true)) throw Error('badZip');
    count=Number(record.getBigUint64(32,true)); size=Number(record.getBigUint64(40,true)); offset=Number(record.getBigUint64(48,true));
  }
  if (size>64*MiB || count>1e6 || offset+size>zip.size) throw Error('tooLarge');
  const central=new DataView(await zip.slice(offset,offset+size).arrayBuffer());
  const matched=[];
  let pos=0, budget=0;
  for(let i=0;i<count;i++) {
    if(pos+46>size || central.getUint32(pos,true)!==0x02014b50) throw Error('badZip');
    const n=central.getUint16(pos+28,true), x=central.getUint16(pos+30,true), c=central.getUint16(pos+32,true);
    if(pos+46+n+x+c>size) throw Error('badZip');
    const path=new TextDecoder().decode(new Uint8Array(central.buffer,pos+46,n));
    const pathMatch=path.match(DM_PATH);
    if(pathMatch && !path.startsWith('__MACOSX/')) {
      let packed=central.getUint32(pos+20,true), length=central.getUint32(pos+24,true), local=central.getUint32(pos+42,true);
      if ([packed,length,local].includes(0xffffffff)) {
        let extra=pos+46+n;
        const endExtra=extra+x;
        while(extra+4<=endExtra) {
          const tag=central.getUint16(extra,true), fieldLength=central.getUint16(extra+2,true);
          extra+=4;
          if(extra+fieldLength>endExtra) throw Error('badZip');
          if(tag===1) {
            let field=extra;
            const read64=()=>{if(field+8>extra+fieldLength) throw Error('badZip'); const v=Number(central.getBigUint64(field,true)); field+=8; return v;};
            if(length===0xffffffff) length=read64();
            if(packed===0xffffffff) packed=read64();
            if(local===0xffffffff) local=read64();
            break;
          }
          extra+=fieldLength;
        }
      }
      budget+=length;
      if (budget>256*MiB || length>32*MiB || packed>40*MiB || local+30>zip.size) throw Error('tooLarge');
      matched.push({local,packed,length,flags:central.getUint16(pos+8,true),method:central.getUint16(pos+10,true),thread:pathMatch[1]});
    }
    pos+=46+n+x+c;
  }
  if(!matched.length) throw Error('noFiles');
  const threads=[];
  for(let i=0;i<matched.length;i++) {
    const entry=matched[i];
    const header=new DataView(await zip.slice(entry.local,entry.local+30).arrayBuffer());
    if(header.getUint32(0,true)!==0x04034b50) throw Error('badZip');
    if((entry.flags&1) || ![0,8].includes(entry.method)) throw Error('unsupportedZip');
    const start=entry.local+30+header.getUint16(26,true)+header.getUint16(28,true);
    if(start+entry.packed>zip.size) throw Error('badZip');
    let stream=zip.slice(start,start+entry.packed).stream();
    if(entry.method===8) {
      if (!globalThis.DecompressionStream) throw Error('oldBrowser');
      stream=stream.pipeThrough(new DecompressionStream('deflate-raw'));
    }
    const reader=stream.getReader();
    const bytes=new Uint8Array(entry.length);
    let written=0;
    for(;;) {
      const {done,value}=await reader.read();
      if(done) break;
      if(written+value.length>bytes.length) {await reader.cancel(); throw Error('badZip');}
      bytes.set(value,written); written+=value.length;
    }
    if(written!==bytes.length) throw Error('badZip');
    const thread=JSON.parse(utf8.decode(bytes).replace(/^\uFEFF/,''));
    if(Array.isArray(thread?.messages)) threads.push({...thread,thread_path:thread.thread_path || entry.thread});
    progress(i+1,matched.length);
  }
  if(!threads.length) throw Error('noFiles');
  return threads;
}

export function identifyLink(raw) {
  try {
    const url=new URL(raw);
    if(!['https:','http:'].includes(url.protocol)) return;
    const host=url.hostname.toLowerCase().replace(/^www\./,'');
    const page=url.pathname.match(/^\/(reel|reels|p|tv)\/([\w-]+)\/?$/i);
    const thread=url.pathname.match(/^\/@([\w.]+)\/post\/([\w-]+)\/?$/i);
    if(host==='instagram.com' && page) {
      const kind=page[1].toLowerCase();
      const type=kind.startsWith('reel')?'Reels':'Post';
      return {type,url:`https://www.instagram.com/${type==='Reels'?'reel':kind}/${page[2]}/`};
    }
    if(['threads.com','threads.net'].includes(host) && thread) return {type:'Threads',url:`https://www.threads.com/@${thread[1]}/post/${thread[2]}`};
  } catch { return; }
}

const topicRules = {
 food:/\b(food|restaurant|recipes?|cooking|desserts?|ramen|sushi|foodie)\b|美食|餐[廳厅]|食[譜谱]|咖啡|甜品|蛋糕|火[鍋锅]/i,
 humor:/\b(memes?|funny|comedy|jokes?|trolling|pranks?)\b|搞笑|笑死|笑[話话]|迷因|整[蠱蛊]|好笑/i,
 sports:/\b(football|soccer|champions league|messi|ronaldo|basketball|nba|fifa)\b|足球|英超|[籃篮]球|世界[盃杯]|球[隊队]|球迷/i,
 games:/\b(cs2|csgo|counter.strike|valorant|esports|gaming|gameplay|minecraft|roblox|playstation|nintendo)\b|[電电][競竞]|[遊游][戲戏]|打[機机]/i,
 pets:/\b(cats?|kittens?|dogs?|pupp(?:y|ies)|pets?|animals?)\b|[貓猫][貓猫]|小[貓猫]|狗狗|小狗|[寵宠]物|[動动]物/i,
 culture:/\b(music|concerts?|singers?|albums?|movies?|anime|kpop|netflix)\b|音[樂乐]|演唱[會会]|歌手|[專专][輯辑]|[電电]影|[動漫动漫]{2}|明星/i,
 tech:/\b(ai|chatgpt|software|technology|iphone|android|robots?|programming)\b|人工智[能慧]|科技|機器人|机器人|[編编]程/i,
 news:/\b(news|government|elections?|politics|police|president)\b|新[聞闻]|政府|[選选][舉举]|[議议][員员]|警方/i,
 travel:/\b(travel|hotels?|airports?|flights?|tourism|vacations?)\b|旅行|旅[遊游]|酒店|[機机][場场]|航班|景[點点]/i,
 relationships:/\b(relationships?|dating|boyfriend|girlfriend|marriage|weddings?|breakup)\b|[戀恋][愛爱]|男女朋友|男朋友|女朋友|情[侶侣]|[結结]婚|分手/i,
 work:/\b(students?|schools?|university|exams?|homework|career|workplace|salary)\b|[學学][生校]|大[學学]|考[試试]|功[課课]|上班|[職职][場场]|薪水/i,
};

export function senders(threads) {
 const stats=new Map();
 for(const thread of threads) {
  const seen=new Set();
  for(const message of thread.messages) {
   const name=latinFix(message?.sender_name);
   if(!name || !identifyLink(message?.share?.link) || !Number.isFinite(message.timestamp_ms)) continue;
   const row=stats.get(name) || {name,count:0,conversations:new Set()};
   row.count++;
   if(!seen.has(name)) row.conversations.add(thread.thread_path);
   seen.add(name); stats.set(name,row);
  }
 }
 return [...stats.values()].sort((a,b)=>b.conversations.size-a.conversations.size || b.count-a.count || a.name.localeCompare(b.name));
}

export function collect(threads,sender,zone) {
 const dates=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const output=[];
 for(const thread of threads) {
  const people=[...new Set((Array.isArray(thread.participants)?thread.participants:[]).map(p=>latinFix(p?.name)))].filter(name=>name&&name!==sender);
  const title=latinFix(thread.title);
  const kind=people.length>=2?'group':people.length===1?'person':null;
  const chat=kind?{id:thread.thread_path,label:kind==='person'?people[0]:title||people.join(', '),kind}:null;
  for(const m of thread.messages) {
   if(latinFix(m?.sender_name)!==sender || !Number.isFinite(m.timestamp_ms) || Math.abs(m.timestamp_ms)>8.64e15) continue;
   const link=identifyLink(m.share?.link);
   if(!link) continue;
   const bits=Object.fromEntries(dates.formatToParts(m.timestamp_ms).map(({type,value})=>[type,value]));
   const caption=latinFix(m.share?.share_text).slice(0,6000);
   const topics=Object.entries(topicRules).filter(([,rule])=>rule.test(caption)).map(([topic])=>topic);
   output.push({...link,chat,year:Number(bits.year),month:Number(bits.month),day:`${bits.year}-${bits.month}-${bits.day}`,hour:Number(bits.hour),time:`${bits.hour}:${bits.minute}`,topic:topics.length===1?topics[0]:topics.length?'mixed':'unknown',owner:latinFix(m.share?.original_content_owner),clue:caption.replace(/\s+/g,' ').slice(0,125)});
  }
 }
 return output;
}

export function summarize(entries,year,zone,demo=false) {
 const rows=entries.filter(entry=>entry.year===year);
 if(!rows.length) throw Error('noShares');
 const freq=(get)=>{
  const counts=new Map();
  for(const row of rows) {
   const id=get(row); if(id) counts.set(id,(counts.get(id)||0)+1);
  }
  return [...counts].sort((a,b)=>b[1]-a[1] || String(a[0]).localeCompare(String(b[0])));
 };
 const chats=new Map();
 for(const row of rows) if(row.chat) {
  if(!chats.has(row.chat.id)) chats.set(row.chat.id,{label:row.chat.label,kind:row.chat.kind,count:0});
  chats.get(row.chat.id).count++;
 }
 const latest=rows.filter(row=>row.hour<6).sort((a,b)=>b.time.localeCompare(a.time)||b.day.localeCompare(a.day))[0];
 const unique=new Map();
 for(const row of rows) {
  if(!row.chat) continue;
  if(!unique.has(row.url)) unique.set(row.url,[]);
  unique.get(row.url).push(row);
 }
 const quizPool=[...unique.values()];
 let seed=12791;
 const random=demo?()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}:Math.random;
 for(let i=quizPool.length-1;i>0;i--) { const j=Math.floor(random()*(i+1)); [quizPool[i],quizPool[j]]=[quizPool[j],quizPool[i]]; }
 const quiz=quizPool.slice(0,40).map(copies=>{
  const {type,url,day,time,chat,clue,owner}=copies[Math.floor(random()*copies.length)];
  return {type,url,day,time,recipient:chat.label,kind:chat.kind,clue,owner};
 });
 const topicByType={all:freq(row=>row.topic)};
 for(const type of ['Reels','Threads','Post']) topicByType[type]=freq(row=>row.type===type && row.topic);
 return {year,zone,demo,total:rows.length,types:freq(row=>row.type),months:Object.fromEntries(freq(row=>row.month)),busiest:freq(row=>row.day)[0],late:latest?{time:latest.time,day:latest.day}:null,night:rows.filter(row=>row.hour<6).length,end:rows.map(row=>row.day).sort().at(-1),topics:topicByType,creators:freq(row=>row.owner).slice(0,10),chats:[...chats.values()].sort((a,b)=>b.count-a.count).slice(0,30),quiz};
}
