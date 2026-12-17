// โหลดออเดอร์แบบจำกัดช่วง — ไม่ดึงประวัติทั้งหมดทุกครั้งที่เปิดหน้า
// watchOrders: ออเดอร์ย้อนหลัง `days` วัน (นับจากเที่ยงคืนวันนี้) + ออเดอร์ที่ยังไม่ชำระทุกใบไม่ว่าเก่าแค่ไหน
// watchOrdersRange: ออเดอร์ในช่วงเวลา from..to (ms) สำหรับหน้ารายงาน
// ทั้งสองคืนฟังก์ชันยกเลิกการฟัง
const UNPAID = ['รอดำเนินการ','กำลังทำ','เสร็จแล้ว'];

function listen(qs, cb){
  const parts = qs.map(()=>null);
  const offs = qs.map((q,i)=>q.on(snap=>{
    parts[i] = snap.val() || {};
    if(parts.every(p=>p)) cb(Object.assign({}, ...parts));
  }));
  return ()=>offs.forEach(f=>f());
}

export function watchOrders(fb, db, cb, opts){
  opts = opts || {};
  const {ref,query,orderByChild,startAt,equalTo,onValue} = fb;
  const days = opts.days==null ? 1 : opts.days;
  let off = null, timer = null, stopped = false;
  const start = ()=>{
    const d = new Date(); d.setHours(0,0,0,0);
    const from = d.getTime() - days*864e5;
    const qs = [{on:f=>onValue(query(ref(db,'orders'),orderByChild('createdAt'),startAt(from)), f)}];
    if(opts.unpaid!==false) UNPAID.forEach(s=>qs.push({on:f=>onValue(query(ref(db,'orders'),orderByChild('status'),equalTo(s)), f)}));
    off = listen(qs, cb);
    // ข้ามเที่ยงคืนแล้วเลื่อนช่วงเวลาให้อัตโนมัติ (กรณีเปิดหน้าค้างไว้ข้ามวัน)
    const next = new Date(); next.setHours(24,0,5,0);
    timer = setTimeout(()=>{ if(stopped) return; off&&off(); start(); }, next - Date.now());
  };
  start();
  return ()=>{ stopped = true; clearTimeout(timer); off&&off(); };
}

export function watchOrdersRange(fb, db, fromMs, toMs, cb){
  const {ref,query,orderByChild,startAt,endAt,onValue} = fb;
  return listen([{on:f=>onValue(query(ref(db,'orders'),orderByChild('createdAt'),startAt(fromMs),endAt(toMs-1)), f)}], cb);
}
