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

document.addEventListener('pointerdown',()=>{ try{ if(synth && !synth.speaking){ const u=new SpeechSynthesisUtterance(' '); u.volume=0; synth.speak(u); } }catch(e){} },{once:true,passive:true});

function tone(freq, start, dur, vol, type){
  const o=ctx.createOscillator(), g=ctx.createGain();
  o.type=type||'square'; o.frequency.value=freq;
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
function thaiVoice(){
  if(!synth) return null;
  const vs = synth.getVoices();
  return vs.find(v=>/^th/i.test(v.lang)) || null;
}
if(synth){ try{ synth.getVoices(); synth.onvoiceschanged=()=>synth.getVoices(); }catch(e){} }
export function hasThaiVoice(){ return !!thaiVoice(); }
function speak(text, times){
  const v=thaiVoice(); if(!v) return false;
  try{
    synth.cancel();
    for(let i=0;i<times;i++){
      const u=new SpeechSynthesisUtterance(text);
      u.voice=v; u.lang=v.lang||'th-TH'; u.volume=1; u.rate=0.95; u.pitch=1.1;
      synth.speak(u);
    }
    return true;
  }catch(e){ return false; }
}
function speakOrBeep(text, times, beeps){
  if(!soundOn()) return;
  try{ navigator.vibrate && navigator.vibrate([200,100,200]); }catch(e){}
  unlockAudio();
  // ติ๊งนำสั้นๆ ให้สะดุ้ง แล้วตามด้วยเสียงพูด
  try{ if(ctx){ tone(1319,0,.18,.8); tone(1760,.2,.18,.8); } }catch(e){}
  setTimeout(()=>{ if(!speak(text,times)) beeps(); }, 450);
}
// ออเดอร์ใหม่
export function playOrderSound(){
  speakOrBeep('มีออเดอร์เข้าค่ะ', 2, ()=>play(()=>{ for(let i=0;i<3;i++){ tone(988,i*1.0,.22,.9); tone(1319,i*1.0+.24,.22,.9); tone(988,i*1.0+.48,.22,.9); tone(1319,i*1.0+.72,.22,.9); } }));
}
// ลูกค้าเรียกเก็บเงิน (table = เลขโต๊ะ ถ้ามี จะพูดชื่อโต๊ะด้วย)
export function playCallSound(table){
  const t = String(table||'').replace(/[^0-9]/g,'');
  speakOrBeep((t?`โต๊ะ ${t} `:'')+'เช็คบิลด้วยค่ะ', 2, ()=>play(()=>{ for(let i=0;i<4;i++){ tone(1568,i*.7,.3,.9,'triangle'); tone(1175,i*.7+.32,.3,.9,'triangle'); } }));
}

// ปุ่มเปิดเสียง/ทดสอบ (มุมล่างซ้าย)
export function mountSoundButton(){
  const b=document.createElement('button');
  b.style.cssText='border:1.5px solid #111;background:#fff;color:#111;border-radius:99px;padding:6px 14px;font:600 .76rem "Noto Sans Thai",sans-serif;cursor:pointer;';
  const st=document.createElement('style'); st.textContent='@media print{.sound-bar{display:none!important;}}'; document.head.appendChild(st);
  const bar=document.createElement('div'); bar.className='sound-bar';
  bar.style.cssText='display:flex;justify-content:flex-end;padding:8px 16px 0;';
  bar.appendChild(b);
  const paint=()=>{ b.textContent = soundOn() ? '🔔 เสียง: เปิด (แตะเพื่อทดสอบ)' : '🔕 เสียง: ปิด'; };
  b.onclick=()=>{ unlockAudio(); if(soundOn() && b.dataset.tested==='1'){ setSoundOn(false); b.dataset.tested=''; } else { setSoundOn(true); b.dataset.tested='1'; playOrderSound(); setTimeout(()=>{ if(!hasThaiVoice()) alert('เครื่องนี้ไม่มีเสียงพูดภาษาไทย จึงใช้เสียงติ๊งแทน\n(ติดตั้งเสียงไทยได้ในตั้งค่าเครื่อง > การช่วยการเข้าถึง/ข้อความเป็นเสียงพูด)'); },1500); } paint(); };
  paint();
  const hdr=document.querySelector('.hdr');
  if(hdr && hdr.parentNode) hdr.parentNode.insertBefore(bar,hdr.nextSibling); else document.body.prepend(bar);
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
