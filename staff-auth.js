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
#sa-logout{position:fixed;left:10px;bottom:10px;z-index:9000;background:#fff;border:1.5px solid #ede9e3;border-radius:20px;padding:5px 12px;font-size:.7rem;color:#9e8f82;font-family:'Noto Sans Thai',sans-serif;cursor:pointer;opacity:.75;display:none;}
#sa-logout:hover{opacity:1;}
@media print{#sa-logout{display:none!important;}}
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

  const logout = document.createElement('button');
  logout.id = 'sa-logout';
  logout.type = 'button';
  logout.textContent = '🔒 ออกจากระบบ';
  document.body.appendChild(logout);

  return {
    overlay, logout,
    form: overlay.querySelector('#sa-box'),
    pass: overlay.querySelector('#sa-pass'),
    err:  overlay.querySelector('#sa-err'),
    btn:  overlay.querySelector('button[type=submit]'),
    lock(){ overlay.classList.add('show'); logout.style.display = 'none'; setTimeout(()=>this.pass.focus(), 50); },
    unlock(){ overlay.classList.remove('show'); logout.style.display = 'block'; this.pass.value = ''; this.err.textContent = ''; }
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
