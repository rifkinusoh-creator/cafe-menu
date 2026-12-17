// เสียงแจ้งเตือน + แถบ "ลูกค้าเรียกพนักงาน" สำหรับหน้าพนักงาน (ครัว / เช็คบิล)
let ctx = null, unlocked = false;
const LS = 'laecha.sound';
export function soundOn(){ try{ return localStorage.getItem(LS) !== 'off'; }catch(e){ return true; } }
export function setSoundOn(v){ try{ localStorage.setItem(LS, v?'on':'off'); }catch(e){} }

// เบราว์เซอร์ (โดยเฉพาะ iPhone) ไม่ยอมให้เล่นเสียงจนกว่าจะมีการแตะ — เรียกตอนแตะครั้งแรก
export function unlockAudio(){
  try{
    ctx = ctx || new (window.AudioContext||window.webkitAudioContext)();
    if(ctx.state==='suspended') ctx.resume();
    unlocked = ctx.state==='running' || unlocked;
  }catch(e){}
  return unlocked;
}
['pointerdown','keydown','touchend'].forEach(ev=>document.addEventListener(ev,()=>unlockAudio(),{passive:true}));

['pointerdown','touchend'].forEach(ev=>document.addEventListener(ev,()=>{ primeSpeech(); },{once:true,passive:true}));

function tone(freq, start, dur, vol, type){
  const o=ctx.createOscillator(), g=ctx.createGain();
  o.type=type||'triangle'; o.frequency.value=freq;
  o.connect(g); g.connect(ctx.destination);
  const t=ctx.currentTime+start;
  g.gain.setValueAtTime(0.0001,t);
  g.gain.exponentialRampToValueAtTime(vol,t+0.02);
  g.gain.setValueAtTime(vol,t+dur-0.04);
  g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  o.start(t); o.stop(t+dur+0.02);
}
function play(seq){
  if(!soundOn()) return;
  try{ unlockAudio(); if(!ctx) return; seq(); }catch(e){}
  try{ navigator.vibrate && navigator.vibrate([200,100,200]); }catch(e){}
}
// ---- เสียงพูดภาษาไทย (Web Speech) — ถ้าเครื่องไม่มีเสียงไทย จะใช้เสียงติ๊งแทนอัตโนมัติ ----
const synth = window.speechSynthesis;
const VKEY = 'laecha.voice';
function thaiVoices(){
  if(!synth) return [];
  return synth.getVoices().filter(v=>/^th/i.test(v.lang) || /thai|ไทย/i.test(v.name));
}
// เลือกเสียงที่ชัดที่สุด: ที่ผู้ใช้เลือกไว้ > Premium/Enhanced > ชื่อที่รู้จัก > อันแรก
function thaiVoice(){
  const vs = thaiVoices(); if(!vs.length) return null;
  let saved = null; try{ saved = localStorage.getItem(VKEY); }catch(e){}
  const pick = saved && vs.find(v=>v.voiceURI===saved || v.name===saved);
  if(pick) return pick;
  const score = v => (/premium|enhanced|natural|neural/i.test(v.name)?4:0) + (/kanya|narisa|achara|google/i.test(v.name)?2:0) + (v.localService?0:1);
  return vs.slice().sort((a,b)=>score(b)-score(a))[0];
}
if(synth){ try{ synth.getVoices(); synth.onvoiceschanged=()=>{ synth.getVoices(); window.dispatchEvent(new Event('laecha-voices')); }; }catch(e){} }
export function hasThaiVoice(){ return !!thaiVoice(); }
// เลขโต๊ะเป็นคำอ่านไทย — กันเครื่องอ่านตัวเลขเป็นภาษาอังกฤษ
const TH_D = ['ศูนย์','หนึ่ง','สอง','สาม','สี่','ห้า','หก','เจ็ด','แปด','เก้า'];
function thaiNum(n){
  n = Math.floor(Number(n)); if(!(n>=0) || n>999) return String(n);
  if(n===0) return TH_D[0];
  let out='', h=Math.floor(n/100), t=Math.floor(n%100/10), u=n%10;
  if(h) out += TH_D[h]+'ร้อย';
  if(t) out += (t===1?'':(t===2?'ยี่':TH_D[t]))+'สิบ';
  if(u) out += (u===1 && (t||h) ? 'เอ็ด' : TH_D[u]);
  return out;
}
const RKEY='laecha.rate';
function speechRate(){ try{ const r=parseFloat(localStorage.getItem(RKEY)); if(r>=0.4 && r<=1.2) return r; }catch(e){} return 0.65; }
let speakTimer = null, speechState = '';
function setSpeechState(t){ speechState=t; try{ window.dispatchEvent(new Event('laecha-speech')); }catch(e){} }
// iOS ต้องมี "การแตะ" ก่อนถึงจะยอมพูด — เตรียมไว้ตอนแตะครั้งแรก (เสียงเบา 0 ไม่ได้ยิน)
export function primeSpeech(){
  try{
    if(!synth) return;
    const u=new SpeechSynthesisUtterance('ค่ะ'); const v=thaiVoice();
    u.volume=0; u.lang=(v&&v.lang)||'th-TH'; if(v) u.voice=v;
    synth.speak(u);
  }catch(e){}
}
function speak(text, times){
  if(!synth){ setSpeechState('เครื่องนี้ไม่รองรับเสียงพูด'); return false; }
  const v=thaiVoice();
  try{
    synth.cancel(); clearTimeout(speakTimer);
    let i=0, started=false;
    const once=()=>{
      const u=new SpeechSynthesisUtterance(text);
      if(v) u.voice=v;                       // ถ้าไม่พบเสียงไทยในรายการ ก็ยังลองพูดด้วย lang th-TH ให้เครื่องเลือกเอง
      u.lang=(v&&v.lang)||'th-TH'; u.volume=1; u.rate=speechRate(); u.pitch=1;
      u.onstart=()=>{ started=true; setSpeechState('พูดได้ ✓'+(v?' ('+v.name+')':'')); };
      u.onend=()=>{ if(++i<times) speakTimer=setTimeout(once,1200); };   // เว้นจังหวะระหว่างรอบ
      u.onerror=e=>{ setSpeechState('พูดไม่สำเร็จ: '+((e&&e.error)||'ไม่ทราบสาเหตุ')); };
      try{ synth.resume(); }catch(e){}
      synth.speak(u);
      if(i===0) setTimeout(()=>{ if(!started) setSpeechState(v ? 'เครื่องไม่เริ่มพูด — ลองแตะปุ่มเสียงอีกครั้ง' : 'ไม่พบเสียงไทยในเครื่อง — ติดตั้งเสียงไทยในตั้งค่า'); }, 2500);
    };
    setTimeout(once,150);                    // เว้นหลัง cancel() เพราะ iOS บางรุ่นทิ้งเสียงที่สั่งทันที
    return !!v;                              // ไม่พบเสียงไทย → ให้เสียงติ๊งเตือนแทนด้วย
  }catch(e){ return false; }
}
function speakOrBeep(text, times, beeps){
  if(!soundOn()) return;
  try{ navigator.vibrate && navigator.vibrate([200,100,200]); }catch(e){}
  unlockAudio();
  // ติ๊งนำนุ่มๆ (ดิง-ดอง) แล้วหยุดสักครู่ก่อนพูด ไม่ให้เสียงทับกัน
  try{ if(ctx){ chime(); } }catch(e){}
  setTimeout(()=>{ if(!speak(text,times)) beeps(); }, 1100);
}
function chime(){
  const bell=(f,st)=>{ tone(f,st,.8,.9,'sine'); tone(f*2,st,.5,.25,'sine'); };
  bell(988,0); bell(784,.45);
}
// ---- ไฟล์เสียงของร้าน (sounds/*.mp3) — ถ้าโหลดไม่ได้ จะใช้เสียงพูดของเครื่อง/เสียงติ๊งแทนอัตโนมัติ ----
const VOICE_FILES = {order:'new-order.mp3', bill:'call-bill.mp3', table:'table.mp3'};
for(let i=1;i<=10;i++) VOICE_FILES['n'+i] = 'table-'+i+'.mp3';   // เลขโต๊ะ 1-10 (โต๊ะอื่นใช้เสียงไทยของเครื่องอ่านเลข)
const vbuf = {};                       // key -> AudioBuffer | false (โหลดไม่ได้)
const vload = {};
let vout = null, seqId = 0;
const sleep = ms => new Promise(r=>setTimeout(r,ms));
function loadVoice(k){
  if(vload[k]) return vload[k];
  vload[k] = (async()=>{
    try{
      const url = new URL('./sounds/'+VOICE_FILES[k], import.meta.url).href + '?v=1';
      const r = await fetch(url, {cache:'force-cache'}); if(!r.ok) throw new Error('http '+r.status);
      const ab = await r.arrayBuffer();
      ctx = ctx || new (window.AudioContext||window.webkitAudioContext)();
      vbuf[k] = await ctx.decodeAudioData(ab);
    }catch(e){ vbuf[k] = false; }
    if(vbuf.order && vbuf.bill) setSpeechState('ใช้ไฟล์เสียงของร้าน ✓');
    return vbuf[k];
  })();
  return vload[k];
}
function preloadVoices(){ try{ Object.keys(VOICE_FILES).forEach(loadVoice); }catch(e){} }
preloadVoices();
function voiceOut(){                    // ขยายเสียง ~1.5 เท่า + ลิมิตเตอร์กันแตก
  if(!vout){
    const g=ctx.createGain(); g.gain.value=1.5;
    const c=ctx.createDynamicsCompressor(); c.threshold.value=-8; c.knee.value=0; c.ratio.value=20; c.attack.value=.002; c.release.value=.1;
    g.connect(c); c.connect(ctx.destination); vout=g;
  }
  return vout;
}
function playBuf(buf){
  return new Promise(res=>{
    try{ const s=ctx.createBufferSource(); s.buffer=buf; s.connect(voiceOut()); s.onended=()=>res(); s.start(); setTimeout(res, buf.duration*1000+400); }
    catch(e){ res(); }
  });
}
function speakNumber(n){                // เลขโต๊ะพูดด้วยเสียงไทยของเครื่อง (ถ้ามี)
  return new Promise(res=>{
    const v = thaiVoice(); if(!synth || !v) return res();
    try{
      const u=new SpeechSynthesisUtterance(thaiNum(n)); u.voice=v; u.lang=v.lang||'th-TH'; u.volume=1; u.rate=.85; u.pitch=1;
      u.onend=()=>res(); u.onerror=()=>res();
      synth.cancel(); synth.speak(u); setTimeout(res,3000);
    }catch(e){ res(); }
  });
}
// steps: [{k:'order'}] หรือ [{k:'table'},{num:3},{k:'bill'}] — เล่นตามลำดับ วน times รอบ; ไฟล์ไม่พร้อมให้ fallback()
async function playVoiceSeq(steps, times, fallback){
  const my = ++seqId;
  try{ navigator.vibrate && navigator.vibrate([200,100,200]); }catch(e){}
  unlockAudio();
  const keys = [...new Set(steps.filter(x=>x.k).map(x=>x.k))];
  const bufs = await Promise.all(keys.map(loadVoice));
  if(my !== seqId) return;
  if(!ctx || bufs.some(x=>!x)){ fallback(); return; }
  try{ if(ctx.state==='suspended') await ctx.resume(); }catch(e){}
  chime(); await sleep(1000);
  for(let t=0;t<times;t++){
    for(const st of steps){
      if(my !== seqId) return;
      if(st.k) await playBuf(vbuf[st.k]); else await speakNumber(st.num);
      await sleep(60);
    }
    if(t < times-1) await sleep(1100);
  }
}
// ออเดอร์ใหม่
export function playOrderSound(){
  if(!soundOn()) return;
  playVoiceSeq([{k:'order'}], 2, ()=>speakOrBeep('มีออเดอร์ เข้าค่ะ', 2, ()=>play(()=>{ for(let i=0;i<3;i++){ tone(988,i*1.0,.22,.9); tone(1319,i*1.0+.24,.22,.9); tone(988,i*1.0+.48,.22,.9); tone(1319,i*1.0+.72,.22,.9); } })));
}
// ลูกค้าเรียกเก็บเงิน (table = เลขโต๊ะ ถ้ามี จะพูดชื่อโต๊ะด้วย)
export function playCallSound(table){
  if(!soundOn()) return;
  const t = String(table||'').replace(/[^0-9]/g,'');
  const fb = ()=>speakOrBeep((t?`โต๊ะ ${thaiNum(t)} `:'')+'เช็คบิลด้วยค่ะ', 2, ()=>play(()=>{ for(let i=0;i<4;i++){ tone(1568,i*.7,.3,.9,'triangle'); tone(1175,i*.7+.32,.3,.9,'triangle'); } }));
  (async()=>{
    const nk = 'n'+Number(t);
    let steps;
    if(t && VOICE_FILES[nk] && await loadVoice(nk)) steps = [{k:'table'},{k:nk},{k:'bill'}];      // เลขจากไฟล์เสียงของร้าน
    else if(t && thaiVoice())                       steps = [{k:'table'},{num:t},{k:'bill'}];     // เลขจากเสียงไทยของเครื่อง
    else                                            steps = [{k:'bill'}];                          // พูดแค่ "เช็คบิลด้วยค่ะ"
    playVoiceSeq(steps, 2, fb);
  })();
}


// ปุ่มเปิดเสียง/ทดสอบ (มุมล่างซ้าย)
// กันหน้าจอดับ (Screen Wake Lock) — เพื่อให้ออเดอร์และเสียงแจ้งเตือนทำงานต่อเนื่อง
let wakeLock=null, wakeNote=null;
function paintWake(){
  if(!wakeNote) return;
  if(wakeLock && !wakeLock.released){ wakeNote.textContent='🔆 กันจอดับ: เปิด'; wakeNote.style.color='#166534'; }
  else if(!('wakeLock' in navigator)){ wakeNote.textContent='⚠️ เครื่องนี้กันจอดับไม่ได้ — ตั้ง "ล็อคอัตโนมัติ" เป็น "ไม่เคย" ในตั้งค่าเครื่อง'; wakeNote.style.color='#b45309'; }
  else { wakeNote.textContent='💤 กันจอดับ: ยังไม่ทำงาน (แตะหน้าจอ 1 ครั้ง)'; wakeNote.style.color='#b45309'; }
}
async function requestWake(){
  if(!('wakeLock' in navigator) || document.visibilityState!=='visible') { paintWake(); return; }
  if(wakeLock && !wakeLock.released) { paintWake(); return; }
  try{
    wakeLock = await navigator.wakeLock.request('screen');
    wakeLock.addEventListener('release', paintWake);
  }catch(e){ wakeLock=null; }
  paintWake();
}
function initWakeLock(note){
  wakeNote=note;
  requestWake();
  document.addEventListener('visibilitychange', ()=>{ if(document.visibilityState==='visible') requestWake(); });
  ['pointerdown','touchstart','click'].forEach(ev=>document.addEventListener(ev, ()=>{ if(!wakeLock || wakeLock.released) requestWake(); }, {passive:true}));
}

export function mountSoundButton(){
  const b=document.createElement('button');
  b.style.cssText='border:1.5px solid #111;background:#fff;color:#111;border-radius:99px;padding:6px 14px;font:600 .76rem "Noto Sans Thai",sans-serif;cursor:pointer;';
  const st=document.createElement('style'); st.textContent='@media print{.sound-bar{display:none!important;}}'; document.head.appendChild(st);
  const bar=document.createElement('div'); bar.className='sound-bar';
  bar.style.cssText='display:flex;justify-content:flex-end;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 16px 0;';
  const wn=document.createElement('span'); wn.style.cssText='font:500 .72rem "Noto Sans Thai",sans-serif;color:#b45309;';
  const vsel=document.createElement('select');
  vsel.style.cssText='border:1.5px solid #111;background:#fff;color:#111;border-radius:99px;padding:5px 10px;font:500 .72rem "Noto Sans Thai",sans-serif;max-width:190px;display:none;';
  vsel.setAttribute('aria-label','เลือกเสียงพูด');
  const fillVoices=()=>{
    const vs=thaiVoices(); if(vs.length<2){ vsel.style.display='none'; return; }
    const cur=thaiVoice();
    vsel.innerHTML=vs.map(v=>`<option value="${v.voiceURI.replace(/"/g,'&quot;')}">🗣️ ${v.name.replace(/</g,'')}</option>`).join('');
    if(cur) vsel.value=cur.voiceURI;
    vsel.style.display='';
  };
  const rsel=document.createElement('select');
  rsel.style.cssText=vsel.style.cssText.replace('display:none;','');
  rsel.setAttribute('aria-label','ความเร็วเสียงพูด');
  rsel.innerHTML='<option value="0.5">🐢 ช้ามาก</option><option value="0.65">🐢 ช้า</option><option value="0.8">▶️ ปานกลาง</option><option value="0.95">⏩ เร็ว</option>';
  rsel.value=String(speechRate()); if(rsel.value!==String(speechRate())) rsel.value='0.65';
  rsel.onchange=()=>{ primeSpeech(); try{ localStorage.setItem(RKEY, rsel.value); }catch(e){} unlockAudio(); speak('ทดสอบเสียง มีออเดอร์ เข้าค่ะ',1); };
  vsel.onchange=()=>{ primeSpeech(); try{ localStorage.setItem(VKEY, vsel.value); }catch(e){} unlockAudio(); speak('ทดสอบเสียง มีออเดอร์ เข้าค่ะ',1); };
  window.addEventListener('laecha-voices',fillVoices); fillVoices(); setTimeout(fillVoices,1500);
  const sn=document.createElement('span'); sn.style.cssText='font:500 .72rem "Noto Sans Thai",sans-serif;color:#555;';
  const paintSpeech=()=>{ const v=thaiVoice(); sn.textContent='🗣️ เสียงพูด: '+(speechState || (vbuf.order && vbuf.bill ? 'ใช้ไฟล์เสียงของร้าน ✓' : v?'พบเสียงไทย ('+v.name+') — แตะปุ่มเสียงเพื่อทดสอบ':'ยังไม่พบเสียงไทยในเครื่อง')); sn.style.color=/ไม่|ยัง/.test(sn.textContent)?'#b45309':'#166534'; };
  window.addEventListener('laecha-speech',paintSpeech); window.addEventListener('laecha-voices',paintSpeech); paintSpeech(); setTimeout(paintSpeech,1500);
  // แถวบน: ปุ่มเสียง + ตัวเลือก / แถวล่าง: สถานะตัวเล็กๆ ในบรรทัดเดียว (ไม่ให้กินพื้นที่หัวหน้าจอบนมือถือ)
  bar.style.flexDirection='column'; bar.style.alignItems='stretch'; bar.style.gap='6px';
  const row=document.createElement('div'); row.style.cssText='display:flex;justify-content:flex-end;align-items:center;gap:8px;flex-wrap:wrap;';
  row.appendChild(vsel); row.appendChild(rsel); row.appendChild(b);
  const notes=document.createElement('div'); notes.style.cssText='display:flex;justify-content:flex-end;flex-wrap:wrap;gap:2px 12px;line-height:1.4;';
  wn.style.fontSize='.68rem'; sn.style.fontSize='.68rem';
  notes.appendChild(wn); notes.appendChild(sn);
  bar.appendChild(row); bar.appendChild(notes); initWakeLock(wn);
  const paint=()=>{ b.textContent = soundOn() ? '🔔 เสียง: เปิด · แตะทดสอบ' : '🔕 เสียง: ปิด'; };
  b.onclick=()=>{ unlockAudio(); primeSpeech(); if(soundOn() && b.dataset.tested==='1'){ setSoundOn(false); b.dataset.tested=''; } else { setSoundOn(true); b.dataset.tested='1'; playOrderSound();  } paint(); };
  paint();
  const hdr=document.querySelector('.hdr');
  if(hdr && hdr.parentNode) hdr.parentNode.insertBefore(bar,hdr.nextSibling); else document.body.prepend(bar);
}

// แจ้งเตือนออเดอร์ใหม่สำหรับหน้าอื่นๆ (แอดมิน/รายงาน) — ฟังเฉพาะออเดอร์ล่าสุด 1 ใบ จึงไม่โหลดข้อมูลเพิ่ม
export function watchNewOrders(db, {ref,query,orderByChild,limitToLast,onValue}){
  let lastKey = undefined;
  onValue(query(ref(db,'orders'), orderByChild('createdAt'), limitToLast(1)), snap=>{
    const keys = Object.keys(snap.val()||{});
    const k = keys.length ? keys[0] : null;
    if(lastKey !== undefined && k && k !== lastKey) playOrderSound();   // ครั้งแรกแค่จดไว้ ไม่เตือน
    lastKey = k;
  });
}

// แถบแจ้งเตือนเรียกพนักงานจาก calls/ — ใช้ร่วมกันทั้งหน้าครัวและหน้าเช็คบิล
export function watchCalls(db, {ref,onValue,remove}){
  const bar=document.createElement('div');
  bar.style.cssText='position:fixed;left:0;right:0;top:0;z-index:9500;display:none;flex-direction:column;gap:6px;padding:8px;';
  document.body.appendChild(bar);
  const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let known=null;
  onValue(ref(db,'calls'),snap=>{
    const data=snap.val()||{};
    const keys=Object.keys(data);
    const fresh = known ? keys.filter(k=>!known.has(k)) : []; if(fresh.length) playCallSound(fresh[0]);
    known=new Set(keys);
    bar.style.display=keys.length?'flex':'none';
    bar.innerHTML=keys.map(k=>`<div style="display:flex;align-items:center;gap:10px;background:#111;color:#f6f4ee;border-radius:14px;padding:12px 14px;box-shadow:0 4px 16px rgba(0,0,0,.35);font-family:'Noto Sans Thai',sans-serif;"><span style="font-size:1.4rem;">🔔</span><span style="flex:1;font-weight:700;">โต๊ะ ${esc(k)} เรียกเก็บเงิน</span><button data-k="${esc(k)}" style="border:none;border-radius:10px;background:#f6f4ee;color:#111;font-weight:700;padding:8px 14px;cursor:pointer;font-family:inherit;">รับทราบ</button></div>`).join('');
  });
  bar.addEventListener('click',e=>{ const b=e.target.closest('button[data-k]'); if(b) remove(ref(db,'calls/'+b.dataset.k)); });
}
