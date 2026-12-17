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
// ออเดอร์ใหม่: ติ๊งต่อง 3 รอบ ดังชัด (~3 วินาที)
export function playOrderSound(){
  play(()=>{ for(let i=0;i<3;i++){ tone(988,i*1.0,.22,.9); tone(1319,i*1.0+.24,.22,.9); tone(988,i*1.0+.48,.22,.9); tone(1319,i*1.0+.72,.22,.9); } });
}
// เรียกพนักงาน: เสียงแหลมต่างจากออเดอร์ ให้แยกออก
export function playCallSound(){
  play(()=>{ for(let i=0;i<4;i++){ tone(1568,i*.7,.3,.9,'triangle'); tone(1175,i*.7+.32,.3,.9,'triangle'); } });
}

// ปุ่มเปิดเสียง/ทดสอบ (มุมล่างซ้าย)
export function mountSoundButton(){
  const b=document.createElement('button');
  b.style.cssText='position:fixed;left:12px;bottom:12px;z-index:9000;border:1.5px solid #111;background:#fff;color:#111;border-radius:99px;padding:8px 14px;font:600 .78rem "Noto Sans Thai",sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.15);';
  const paint=()=>{ b.textContent = soundOn() ? '🔔 เสียง: เปิด (แตะเพื่อทดสอบ)' : '🔕 เสียง: ปิด'; };
  b.onclick=()=>{ unlockAudio(); if(soundOn() && b.dataset.tested==='1'){ setSoundOn(false); b.dataset.tested=''; } else { setSoundOn(true); b.dataset.tested='1'; playOrderSound(); } paint(); };
  paint(); document.body.appendChild(b);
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
    if(known && keys.some(k=>!known.has(k))) playCallSound();
    known=new Set(keys);
    bar.style.display=keys.length?'flex':'none';
    bar.innerHTML=keys.map(k=>`<div style="display:flex;align-items:center;gap:10px;background:#111;color:#f6f4ee;border-radius:14px;padding:12px 14px;box-shadow:0 4px 16px rgba(0,0,0,.35);font-family:'Noto Sans Thai',sans-serif;"><span style="font-size:1.4rem;">🔔</span><span style="flex:1;font-weight:700;">โต๊ะ ${esc(k)} เรียกเก็บเงิน</span><button data-k="${esc(k)}" style="border:none;border-radius:10px;background:#f6f4ee;color:#111;font-weight:700;padding:8px 14px;cursor:pointer;font-family:inherit;">รับทราบ</button></div>`).join('');
  });
  bar.addEventListener('click',e=>{ const b=e.target.closest('button[data-k]'); if(b) remove(ref(db,'calls/'+b.dataset.k)); });
}
