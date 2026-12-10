// staff-auth.js — ล็อกอินพนักงานด้วย Firebase Authentication (อีเมล/รหัสผ่าน)
// ใช้ร่วมกันในหน้า kitchen / bill / admin / report
//
// หน้าพนักงานเรียก:  await requireStaff(app);
// โค้ดหลังบรรทัดนั้นจะทำงานต่อเมื่อล็อกอินสำเร็จแล้วเท่านั้น
// (จึงไม่มีการอ่านข้อมูลจาก Firebase ก่อนล็อกอิน)
//
// ⚠️ อีเมลนี้ต้องตรงกับบัญชีที่สร้างใน Firebase Console และตรงกับ database.rules.json
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut
} from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";

export const STAFF_EMAIL = 'staff@baan-cafe.app';

// ---------- รายชื่อโต๊ะ (เก็บที่ settings/tables) ----------
export const DEFAULT_TABLES = [1,2,3,4,5,6,7,8];
// รับค่าดิบจาก Firebase -> [เลขโต๊ะ ...] เรียงน้อยไปมาก
//  - null (ยังไม่เคยตั้งค่า) = ใช้ค่าเริ่มต้น 8 โต๊ะ
//  - มีโหนดแล้ว (มี _set:true เสมอ) = ใช้ตามนั้น แม้จะว่างเปล่า
//  - Firebase อาจคืนค่าเป็น array ถ้าเลขโต๊ะเรียงติดกัน จึงรองรับทั้งสองแบบ
export function normalizeTables(val){
  if(val == null) return [...DEFAULT_TABLES];
  const keys = Array.isArray(val)
    ? Array.from(val, (v,i) => v ? i : null)
    : Object.keys(val).filter(k => val[k]);
  return keys
    .filter(k => k != null && /^[0-9]{1,3}$/.test(String(k)))
    .map(Number).filter(n => n >= 1)
    .sort((a,b) => a-b);
}

// ---------- เมนูนำทางระหว่างหน้าพนักงาน ----------
const PAGES = [
  {href:'admin.html',   icon:'🏠', label:'Admin (จัดการ)'},
  {href:'kitchen.html', icon:'🍳', label:'หน้าครัว'},
  {href:'bill.html',    icon:'🧾', label:'เช็คบิล'},
  {href:'report.html',  icon:'📊', label:'รายงานยอดขาย'},
  {href:'index.html',   icon:'📱', label:'หน้าลูกค้า', blank:true}
];

const CSS = `
#sa-overlay{position:fixed;inset:0;z-index:100000;background:#f9f8f6;display:none;align-items:center;justify-content:center;padding:20px;font-family:'Noto Sans Thai',sans-serif;color:#18120a;}
#sa-overlay.show{display:flex;}
#sa-box{background:#fff;border:1.5px solid #ede9e3;border-radius:20px;padding:28px 24px;width:100%;max-width:340px;text-align:center;box-shadow:0 8px 30px rgba(0,0,0,.06);}
#sa-box .sa-ico{font-size:2rem;margin-bottom:6px;}
#sa-box h1{font-family:'Noto Serif Thai',serif;font-size:1.15rem;color:#2d6a4f;margin-bottom:4px;}
#sa-box p{font-size:.78rem;color:#9e8f82;margin-bottom:18px;}
#sa-box input[type=password]{width:100%;border:1.5px solid #ede9e3;border-radius:12px;padding:12px 14px;font-size:1rem;font-family:inherit;background:#f9f8f6;outline:none;text-align:center;letter-spacing:.1em;}
#sa-box input[type=password]:focus{border-color:#2d6a4f;}
#sa-box button[type=submit]{width:100%;margin-top:12px;background:#2d6a4f;color:#fff;border:none;border-radius:12px;padding:13px;font-size:.92rem;font-weight:600;font-family:inherit;cursor:pointer;}
#sa-box button[type=submit]:disabled{opacity:.5;cursor:wait;}
#sa-err{min-height:1.2em;margin-top:10px;font-size:.78rem;color:#dc2626;}
#sa-user{position:absolute;left:-9999px;width:1px;height:1px;opacity:0;}
#sa-dock{position:fixed;left:10px;bottom:10px;z-index:9000;display:none;gap:6px;align-items:center;font-family:'Noto Sans Thai',sans-serif;}
#sa-dock button{background:#fff;border:1.5px solid #ede9e3;border-radius:20px;padding:5px 12px;font-size:.7rem;color:#9e8f82;font-family:inherit;cursor:pointer;opacity:.85;}
#sa-dock button:hover{opacity:1;color:#18120a;}
#sa-menu{position:absolute;left:0;bottom:36px;background:#fff;border:1.5px solid #ede9e3;border-radius:14px;padding:6px;min-width:190px;box-shadow:0 8px 28px rgba(0,0,0,.12);display:none;}
#sa-menu.open{display:block;}
#sa-menu a{display:flex;align-items:center;gap:8px;padding:9px 12px;border-radius:9px;font-size:.82rem;color:#18120a;text-decoration:none;}
#sa-menu a:hover{background:#f9f8f6;}
#sa-menu a.cur{background:#e8f4ee;color:#2d6a4f;font-weight:600;}
@media print{#sa-dock{display:none!important;}}
`;

const ERRORS = {
  'auth/invalid-credential':   'รหัสผ่านไม่ถูกต้อง',
  'auth/wrong-password':       'รหัสผ่านไม่ถูกต้อง',
  'auth/invalid-login-credentials': 'รหัสผ่านไม่ถูกต้อง',
  'auth/user-not-found':       'ยังไม่มีบัญชีพนักงานใน Firebase (ดูขั้นตอนตั้งค่า)',
  'auth/too-many-requests':    'ใส่ผิดหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่',
  'auth/operation-not-allowed':'ยังไม่ได้เปิดการเข้าสู่ระบบแบบอีเมล/รหัสผ่านใน Firebase',
  'auth/network-request-failed':'เชื่อมต่ออินเทอร์เน็ตไม่ได้'
};

function injectUI(){
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  const overlay = document.createElement('div');
  overlay.id = 'sa-overlay';
  overlay.innerHTML = `
    <form id="sa-box" autocomplete="on">
      <div class="sa-ico">🔒</div>
      <h1>เข้าสู่ระบบพนักงาน</h1>
      <p>หน้านี้สำหรับพนักงานเท่านั้น</p>
      <input id="sa-user" type="text" name="username" autocomplete="username" tabindex="-1" aria-hidden="true">
      <input id="sa-pass" type="password" name="password" autocomplete="current-password" placeholder="รหัสผ่านพนักงาน" required>
      <button type="submit">เข้าสู่ระบบ</button>
      <div id="sa-err" role="alert"></div>
    </form>`;
  document.body.appendChild(overlay);
  overlay.querySelector('#sa-user').value = STAFF_EMAIL;

  const here = (location.pathname.split('/').pop() || 'index.html');
  const dock = document.createElement('div');
  dock.id = 'sa-dock';
  dock.innerHTML = `
    <button id="sa-nav" type="button" aria-haspopup="true">☰ เมนู</button>
    <button id="sa-logout" type="button">🔒 ออกจากระบบ</button>
    <div id="sa-menu" role="menu">${PAGES.map(p =>
      `<a role="menuitem" href="${p.href}"${p.blank?' target="_blank" rel="noopener"':''}${p.href===here?' class="cur"':''}>${p.icon} ${p.label}</a>`
    ).join('')}</div>`;
  document.body.appendChild(dock);
  const menu = dock.querySelector('#sa-menu');
  dock.querySelector('#sa-nav').addEventListener('click', e => { e.stopPropagation(); menu.classList.toggle('open'); });
  document.addEventListener('click', e => { if(!dock.contains(e.target)) menu.classList.remove('open'); });
  const logout = dock.querySelector('#sa-logout');

  return {
    overlay, logout,
    form: overlay.querySelector('#sa-box'),
    pass: overlay.querySelector('#sa-pass'),
    err:  overlay.querySelector('#sa-err'),
    btn:  overlay.querySelector('button[type=submit]'),
    lock(){ overlay.classList.add('show'); dock.style.display = 'none'; menu.classList.remove('open'); setTimeout(()=>this.pass.focus(), 50); },
    unlock(){ overlay.classList.remove('show'); dock.style.display = 'flex'; this.pass.value = ''; this.err.textContent = ''; }
  };
}

export function requireStaff(app){
  const auth = getAuth(app);
  const ui = injectUI();

  return new Promise(resolve => {
    let resolved = false;

    onAuthStateChanged(auth, user => {
      if(user && user.email === STAFF_EMAIL){
        ui.unlock();
        if(!resolved){ resolved = true; resolve(user); }
      } else {
        if(user) signOut(auth);              // ล็อกอินด้วยบัญชีอื่น ไม่ใช่พนักงาน → ไม่ให้ผ่าน
        ui.lock();
        if(resolved) location.reload();      // ออกจากระบบกลางทาง → รีเซ็ตหน้า ไม่ให้ข้อมูลค้าง
      }
    });

    ui.form.addEventListener('submit', async e => {
      e.preventDefault();
      ui.err.textContent = '';
      ui.btn.disabled = true;
      try{
        await signInWithEmailAndPassword(auth, STAFF_EMAIL, ui.pass.value);
      }catch(ex){
        ui.err.textContent = ERRORS[ex && ex.code] || ('เข้าสู่ระบบไม่สำเร็จ (' + ((ex && ex.code) || 'unknown') + ')');
        ui.pass.select();
      }finally{
        ui.btn.disabled = false;
      }
    });

    ui.logout.addEventListener('click', () => signOut(auth));
  });
}
