/* ===== الدوا: تذكير أدوية بعدة أصناف، صورة لكل صنف، مواعيد وتنبيه ===== */
const KEY = 'meds.v1';
let DB = load();
let S = { tab: 'today', editId: null, form: null };

function load(){
  try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j && j.items) return j; } catch(e){}
  return { items: [], log: {} };
}
function save(){ try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch(e){} scheduleAll(); }
function uid(){ return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2,6); }

/* ---------- الوقت ---------- */
function pad(n){ return String(n).padStart(2,'0'); }
function todayISO(d){ d = d || new Date(); return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); }
function fmtTime(h, m){ const ap = h < 12 ? 'ص' : 'م'; let hh = h % 12; if (hh === 0) hh = 12; return hh + ':' + pad(m) + ' ' + ap; }
function nowMin(){ const d = new Date(); return d.getHours()*60 + d.getMinutes(); }
function dayName(iso){ const d = new Date(iso + 'T12:00:00'); return ['الأحد','الاتنين','الثلاثا','الأربع','الخميس','الجمعة','السبت'][d.getDay()]; }
function dmy(iso){ const p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
function money0(n){ return String(Math.round(n*100)/100); }

/* ---------- مواعيد الصنف ---------- */
function itemTimes(it){
  if (it.mode === 'times') return (it.times || []).slice().sort((a,b)=> a.h*60+a.m - (b.h*60+b.m));
  const step = it.everyHours || 6;
  const st = it.start || { h: 8, m: 0 };
  const out = []; let t = st.h*60 + st.m;
  while (t < 24*60) { out.push({ h: Math.floor(t/60), m: t%60 }); t += step*60; }
  return out;
}
function itemActiveOn(it, iso){
  if (!it.startDate) return true;
  if (iso < it.startDate) return false;
  if (!it.durationDays) return true;                       /* مستمر */
  const s = new Date(it.startDate + 'T00:00:00');
  const d = new Date(iso + 'T00:00:00');
  const days = Math.round((d - s) / 86400000);
  return days >= 0 && days < it.durationDays;
}
function doseKey(it, i){ return it.id + '#' + i; }
function isTaken(it, iso, i){ const d = DB.log[iso]; return !!(d && d[doseKey(it,i)]); }
function setTaken(it, iso, i, val){
  DB.log[iso] = DB.log[iso] || {};
  if (val) DB.log[iso][doseKey(it,i)] = Date.now();
  else delete DB.log[iso][doseKey(it,i)];
  save();
}
/* قائمة اليوم: {item, i, time, taken, late} */
function dayList(iso){
  const out = [];
  DB.items.forEach(it => {
    if (!itemActiveOn(it, iso)) return;
    itemTimes(it).forEach((t, i) => {
      const taken = isTaken(it, iso, i);
      const late = !taken && iso === todayISO() && (t.h*60+t.m) < nowMin() - 0;
      out.push({ it, i, t, taken, late, min: t.h*60+t.m });
    });
  });
  return out;
}

/* ---------- الجدولة للتنبيهات (أندرويد) ---------- */
function nextOccurrences(){
  const now = Date.now(), out = [];
  for (let d = 0; d < 30; d++){
    const day = new Date(); day.setDate(day.getDate() + d);
    const iso = todayISO(day);
    DB.items.forEach(it => {
      if (!itemActiveOn(it, iso)) return;
      itemTimes(it).forEach((t, i) => {
        const when = new Date(day.getFullYear(), day.getMonth(), day.getDate(), t.h, t.m, 0, 0).getTime();
        if (when > now + 30000) out.push({ id: it.id + '#' + i, name: it.name, dose: it.dose || '', at: when, lead: it.lead || 0 });
      });
    });
  }
  return out;
}
function scheduleAll(){
  try { if (window.MedNative && MedNative.scheduleAll) MedNative.scheduleAll(JSON.stringify(nextOccurrences())); } catch(e){}
}
/* من أندرويد لما يفتح التطبيق أو يرجع من الإعدادات */
window.medRefresh = function(){ render(); };
window.onPhoto = function(path){
  if (!S.form) return;
  S.form.photo = path; render();
};


/* ===== وضع المعاينة في المتصفح: صورة من كاميرا/معرض المتصفح + بيانات تجريبية ===== */
function demoPhoto(useCamera){
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*';
  if (useCamera) inp.setAttribute('capture', 'environment');
  inp.onchange = () => {
    const f = inp.files && inp.files[0];
    if (!f) return;
    const rd = new FileReader();
    rd.onload = () => {
      const im = new Image();
      im.onload = () => {
        const c = document.createElement('canvas');
        const max = 480;
        const k = Math.min(1, max / Math.max(im.width, im.height));
        c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        try { S.form.photo = c.toDataURL('image/jpeg', 0.82); } catch(e) { S.form.photo = rd.result; }
        render();
      };
      im.onerror = () => { S.form.photo = rd.result; render(); };
      im.src = rd.result;
    };
    rd.readAsDataURL(f);
  };
  inp.click();
}
function demoSeed(){
  if (window.MedNative) return;
  try { if (localStorage.getItem('meds.demoSeeded')) return; localStorage.setItem('meds.demoSeeded', '1'); } catch(e){ return; }
  if (DB.items.length) return;
  const iso = todayISO();
  DB.items = [
    { id:'demo1', name:'أوجمنتين 1 جم', dose:'قرص', photo:'img/p1.png', mode:'times',
      times:[{h:9,m:0},{h:17,m:0}], everyHours:8, start:{h:9,m:0}, durationDays:7, lead:10, startDate:iso, created:Date.now() },
    { id:'demo2', name:'كونكور 5', dose:'نص قرص', photo:'img/p2.png', mode:'times',
      times:[{h:8,m:0},{h:22,m:0}], everyHours:12, start:{h:8,m:0}, durationDays:0, lead:10, startDate:iso, created:Date.now()+1 },
    { id:'demo3', name:'فيتامين د', dose:'٧ نقط', photo:'img/p3.png', mode:'times',
      times:[{h:14,m:0}], everyHours:24, start:{h:14,m:0}, durationDays:0, lead:5, startDate:iso, created:Date.now()+2 }
  ];
  DB.log = DB.log || {};
  DB.log[iso] = { 'demo2#0': Date.now() };
  save();
}

/* ---------- رسم ---------- */
const ICON_EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
const ICON_CAM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8.5h2.6L8.2 6h7.6l1.6 2.5H20a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 20 19.5H4A1.5 1.5 0 0 1 2.5 18v-8A1.5 1.5 0 0 1 4 8.5Z"/><circle cx="12" cy="13.5" r="3.4"/></svg>';
const ICON_GAL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="15" rx="2.5"/><circle cx="8.5" cy="10" r="1.8"/><path d="M3.5 17l4.6-4.2 3.4 3 3-2.6 6 5.3"/></svg>';
const ICON_PLUS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>';
const ICON_LIST = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 7h12M8 12h12M8 17h12"/><circle cx="4" cy="7" r="1.2" fill="currentColor"/><circle cx="4" cy="12" r="1.2" fill="currentColor"/><circle cx="4" cy="17" r="1.2" fill="currentColor"/></svg>';
const ICON_CHART = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V9M10 19V5M16 19v-6M22 19H2"/></svg>';
const ICON_CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 6l-6 6 6 6"/></svg>';
const ICON_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5 5L20 6.5"/></svg>';
const ICON_BIGCHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5 5L20 6.5"/></svg>';

function photoHTML(it, cls){
  const c = cls || 'ph';
  if (it.photo) return '<div class="'+c+'"><img src="'+it.photo+'" alt=""></div>';
  const ch = (it.name || '?').trim().charAt(0);
  return '<div class="'+c+'">'+ch+'</div>';
}
function medCard(row, isNext){
  const it = row.it;
  const cls = row.taken ? ' taken' : ((row.late ? ' late' : '') + (isNext ? ' next' : ''));
  const right = row.taken
    ? '<span class="done" data-act="untake" data-id="'+it.id+'" data-i="'+row.i+'" role="button" aria-label="اتاخد — دوس ترجّعه">'+ICON_BIGCHECK+'</span>'
    : '<button class="took" data-act="took" data-id="'+it.id+'" data-i="'+row.i+'" aria-label="خدت">'+ICON_BIGCHECK+'</button>';
  return '<div class="med'+cls+'" data-act="edit" data-id="'+it.id+'">'+photoHTML(it)+
    '<div class="mi">'+(isNext ? '<span class="nx">'+(row.late ? 'دلوقتي' : 'الجاية')+'</span>' : '')+
    '<b>'+esc(it.name)+'</b><span class="tm"><span class="num">'+fmtTime(row.t.h, row.t.m)+'</span></span>'+
    (it.dose?'<span class="ds">'+esc(it.dose)+'</span>':'')+'</div>'+
    right+'</div>';
}
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }

function viewToday(){
  const iso = todayISO();
  const all = dayList(iso);
  const byTime = (a, b) => a.min - b.min;
  const pending = all.filter(r => !r.taken).sort(byTime);
  const late = pending.filter(r => r.late);
  const rest = pending.filter(r => !r.late);
  const took = all.filter(r => r.taken).sort(byTime);
  const nextRow = pending.length ? pending[0] : null;
  const isNextRow = r => nextRow && r.it.id === nextRow.it.id && r.i === nextRow.i;
  const doneN = all.filter(r => r.taken).length;
  const pct = all.length ? Math.round(doneN / all.length * 100) : 0;
  let h = '<div class="top"><div><div class="ttl">الدوا</div><div class="sub">'+dayName(iso)+' '+dmy(iso)+'</div></div>'+
          '<button class="icon-btn" data-act="add" aria-label="إضافة">'+ICON_PLUS+'</button></div><div class="wrap">';
  if (all.length){
    h += '<div class="sum"><div class="sum-big"><b>'+doneN+'</b><span>من '+all.length+'</span></div>'+
         '<div class="sum-side"><div class="sum-lbl">جرعات النهاردة</div><div class="bar"><i style="width:'+pct+'%"></i></div></div></div>';
  }
  if (!DB.items.length){
    h += '<div class="empty">مفيش دوا مسجل.<br>دوس + وزوّد أول صنف.</div>';
  } else if (!all.length){
    h += '<div class="empty">مفيش مواعيد النهاردة.</div>';
  } else {
    if (late.length) h += '<div class="sec-h red"><span class="dot"></span><span>متأخر</span><span class="cnt">'+late.length+'</span></div>' + late.map(r => medCard(r, isNextRow(r))).join('');
    if (rest.length) h += '<div class="sec-h"><span class="dot"></span><span>النهاردة</span><span class="cnt">'+rest.length+'</span></div>' + rest.map(r => medCard(r, isNextRow(r))).join('');
    if (took.length) h += '<div class="sec-h done-h"><span class="dot"></span><span>اتاخد</span><span class="cnt">'+took.length+'</span></div>' + took.map(r => medCard(r, false)).join('');
  }
  h += '<div style="display:flex;gap:12px;margin-top:18px">'+
       '<button class="btn ghost" data-act="hist" style="margin-top:0">'+ICON_CHART+'السجل</button>'+
       '<button class="btn ghost" data-act="items" style="margin-top:0">'+ICON_LIST+'الأدوية</button></div>';
  h += '</div>';
  return h;
}

function viewAdd(){
  const f = S.form;
  const step = S.step || 1;
  const times = f.mode === 'times' ? (f.times || []) : [];
  let h = '<div class="top"><button class="icon-btn" data-act="back">×</button>'+
          '<div style="text-align:center"><div class="ttl">'+(S.editId?'تعديل دوا':'إضافة دوا')+'</div>'+
          '<div class="sub">خطوة '+step+' من 2</div></div><span style="width:58px"></span></div><div class="wrap">';
  if (step === 1){
    /* الصورة */
    h += '<div class="card"><div class="lbl">صورة الصنف</div><div class="photo-row">'+
         photoHTML({name:f.name, photo:f.photo}, 'photo-box')+
         '<div class="photo-btns">'+
         '<button class="pbtn" data-act="cam">'+ICON_CAM+'كاميرا</button>'+
         '<button class="pbtn" data-act="gal">'+ICON_GAL+'من المعرض</button>'+
         '</div></div>'+(f.photo?'<button class="btn danger" data-act="delPhoto" style="margin-top:12px;height:58px;font-size:19px">شيل الصورة</button>':'')+'</div>';
    /* الاسم والجرعة */
    h += '<div class="card"><div class="lbl">اسم الدوا</div>'+
         '<input class="in" id="fName" placeholder="مثال: أوجمنتين" value="'+esc(f.name||'')+'">'+
         '<div class="lbl" style="margin-top:16px">الجرعة</div>'+
         '<input class="in" id="fDose" placeholder="مثال: قرص" value="'+esc(f.dose||'')+'"></div>';
    h += '<button class="btn" data-act="next">التالي</button>';
  } else {
    /* التكرار */
    h += '<div class="card"><div class="lbl">التكرار</div>'+
         '<div class="seg"><button class="s'+(f.mode!=='times'?' on':'')+'" data-act="mode" data-mode="hours">كل كام ساعة</button>'+
         '<button class="s'+(f.mode==='times'?' on':'')+'" data-act="mode" data-mode="times">كام مرة في اليوم</button></div>';
    if (f.mode !== 'times'){
      h += '<div class="chips">'+[4,6,8,12].map(n=>'<button class="chip'+(f.everyHours===n?' on':'')+'" data-act="every" data-n="'+n+'">'+n+' ساعات</button>').join('')+'</div>';
      h += '<div class="lbl" style="margin:18px 0 8px">أول ميعاد</div><div class="times"><input class="tin" id="fStart" type="time" value="'+pad(f.start.h)+':'+pad(f.start.m)+'"></div>';
      const ts = itemTimes({ mode:'hours', everyHours:f.everyHours||6, start:f.start });
      h += '<div class="lbl" style="margin:18px 0 0">المواعيد</div><div class="times">'+ts.map(t=>'<span class="tpill num">'+fmtTime(t.h,t.m)+'</span>').join('')+'</div>';
    } else {
      h += '<div class="chips">'+[1,2,3,4].map(n=>'<button class="chip'+(times.length===n?' on':'')+'" data-act="count" data-n="'+n+'">'+n+' مرة</button>').join('')+'</div>';
      h += '<div class="lbl" style="margin:18px 0 8px">المواعيد</div><div class="times">'+
           times.map((t,i)=>'<input class="tin" type="time" data-act="t" data-i="'+i+'" value="'+pad(t.h)+':'+pad(t.m)+'">').join('')+'</div>';
    }
    h += '</div>';
    /* المدة */
    h += '<div class="card"><div class="lbl">المدة</div><div class="chips">'+
         [[3,'٣ أيام'],[5,'٥ أيام'],[7,'أسبوع'],[0,'مستمر']].map(([d,l])=>'<button class="chip'+((f.durationDays===d)?' on':'')+'" data-act="dur" data-d="'+d+'">'+l+'</button>').join('')+'</div></div>';
    /* التنبيه */
    h += '<div class="card"><div class="lbl">التنبيه قبل الميعاد</div><div class="chips">'+
         [0,5,10,15].map(n=>'<button class="chip'+(f.lead===n?' on':'')+'" data-act="lead" data-n="'+n+'">'+(n?('قبل '+n+' دقيقة'):'في الميعاد')+'</button>').join('')+'</div></div>';
    h += '<button class="btn" data-act="save">حفظ</button>';
    h += '<button class="btn ghost" data-act="prev" style="margin-top:12px">رجوع</button>';
    if (S.editId) h += '<button class="btn danger" data-act="del" style="margin-top:12px">امسح الصنف</button>';
  }
  h += '</div>';
  return h;
}

function viewItems(){
  let rows = '';
  if (!DB.items.length){
    rows = '<div class="empty">مفيش دوا مسجل.<br>دوس + وزوّد أول صنف.</div>';
  } else {
    rows = DB.items.map(it => {
      const ts = itemTimes(it);
      const n = ts.length;
      const sum = n === 1 ? 'مرة واحدة' : (n === 2 ? 'مرتين' : (n + ' مرات'));
      const dur = it.durationDays ? ('مدة ' + it.durationDays + ' يوم') : 'مستمر';
      return '<div class="med" data-act="edit" data-id="'+it.id+'">'+photoHTML(it)+
             '<div class="mi"><b>'+esc(it.name)+'</b><span class="tm">'+sum+'</span>'+
             '<span class="ds">'+esc(it.dose||'')+(it.dose?' · ':'')+dur+'</span></div>'+
             '<span class="chev">'+ICON_CHEV+'</span></div>';
    }).join('');
  }
  return '<div class="top"><button class="icon-btn" data-act="back">×</button>'+
         '<div style="text-align:center"><div class="ttl">الأدوية</div><div class="sub">'+DB.items.length+' صنف</div></div>'+
         '<button class="icon-btn" data-act="add">'+ICON_PLUS+'</button></div>'+
         '<div class="wrap">'+rows+'</div>';
}

function viewHist(){
  const iso = todayISO();
  let rows = '';
  for (let d = 0; d < 7; d++){
    const day = new Date(); day.setDate(day.getDate() - d);
    const k = todayISO(day);
    const list = dayList(k);
    const tot = list.length, done = list.filter(r => r.taken).length;
    const ok = tot > 0 && done === tot;
    const st = !tot ? 'none' : (done === 0 ? 'no' : (ok ? 'ok' : 'part'));
    rows += '<div class="hist-day"><span class="st '+st+'"></span><span class="d">'+dayName(k)+' '+dmy(k)+'</span>'+
            (tot ? '<span class="v '+(ok?'ok':'')+'">'+done+' من '+tot+'</span>' : '<span style="color:#A9B7B0">مفيش مواعيد</span>')+'</div>';
  }
  return '<div class="top"><button class="icon-btn" data-act="back">×</button><div style="text-align:center"><div class="ttl">السجل</div></div><span style="width:42px"></span></div>'+
         '<div class="wrap"><div class="card" style="padding:6px 14px">'+rows+'</div></div>';
}

function render(){
  const el = document.getElementById('app');
  el.innerHTML = S.tab === 'add' ? viewAdd() : (S.tab === 'hist' ? viewHist() : (S.tab === 'items' ? viewItems() : viewToday()));
  document.body.dir = 'rtl';
  const n = document.getElementById('fName'); if (n) { n.oninput = e => S.form.name = e.target.value; }
  const d = document.getElementById('fDose'); if (d) { d.oninput = e => S.form.dose = e.target.value; }
  const st = document.getElementById('fStart'); if (st) st.onchange = e => { const p = e.target.value.split(':'); S.form.start = { h: +p[0]||0, m: +p[1]||0 }; render(); };
  document.querySelectorAll('input[type=time][data-act=t]').forEach(inp => {
    inp.onchange = e => { const i = +inp.dataset.i; const p = e.target.value.split(':'); S.form.times[i] = { h:+p[0]||0, m:+p[1]||0 }; };
  });
}
function toast(msg){ const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('on'); setTimeout(()=>t.classList.remove('on'), 1600); }

/* ---------- أفعال ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act;
  if (act === 'add'){ S.tab='add'; S.step=1; S.editId=null; S.form={ name:'', dose:'', photo:'', mode:'hours', everyHours:6, start:{h:8,m:0}, times:[{h:8,m:0},{h:14,m:0},{h:20,m:0}], durationDays:0, lead:10 }; render(); return; }
  if (act === 'back'){ S.tab='today'; render(); return; }
  if (act === 'next'){
    if (!(S.form.name||'').trim()) return toast('اكتب اسم الدوا');
    S.step = 2; render(); return;
  }
  if (act === 'prev'){ S.step = 1; render(); return; }
  if (act === 'edit'){
    const it = DB.items.filter(x => x.id === b.dataset.id)[0];
    if (!it) return;
    S.tab='add'; S.step=1; S.editId=it.id;
    S.form = { name:it.name, dose:it.dose||'', photo:it.photo||'', mode:it.mode||'hours',
               everyHours:it.everyHours||6, start:it.start||{h:8,m:0}, times:(it.times||[]).slice(),
               durationDays:it.durationDays||0, lead:it.lead||0 };
    render(); return;
  }
  if (act === 'untake'){
    const it = DB.items.filter(x => x.id === b.dataset.id)[0];
    if (!it) return;
    setTaken(it, todayISO(), +b.dataset.i, false);
    render(); toast('اتشال'); return;
  }
  if (act === 'hist'){ S.tab='hist'; render(); return; }
  if (act === 'items'){ S.tab='items'; render(); return; }
  if (act === 'took'){
    const it = DB.items.filter(x => x.id === b.dataset.id)[0];
    if (!it) return;
    setTaken(it, todayISO(), +b.dataset.i, true);
    render(); toast('تمام ✓'); return;
  }
  if (act === 'mode'){ S.form.mode = b.dataset.mode; render(); return; }
  if (act === 'every'){ S.form.everyHours = +b.dataset.n; render(); return; }
  if (act === 'count'){
    const n = +b.dataset.n, cur = S.form.times || [];
    const def = [{h:8,m:0},{h:14,m:0},{h:20,m:0},{h:2,m:0}];
    const t = []; for (let i=0;i<n;i++) t.push(cur[i] || def[i]); S.form.times = t; render(); return;
  }
  if (act === 'dur'){ S.form.durationDays = +b.dataset.d; render(); return; }
  if (act === 'lead'){ S.form.lead = +b.dataset.n; render(); return; }
  if (act === 'cam' || act === 'gal'){
    if (window.MedNative && MedNative.pickPhoto) { MedNative.pickPhoto(act === 'cam' ? 'camera' : 'gallery'); return; }
    demoPhoto(act === 'cam');
    return;
  }
  if (act === 'delPhoto'){ S.form.photo = ''; render(); return; }
  if (act === 'save'){
    const f = S.form;
    if (!f.name.trim()) return toast('اكتب اسم الدوا');
    const it = S.editId ? DB.items.filter(x=>x.id===S.editId)[0] : null;
    const rec = it || { id: uid(), startDate: todayISO(), created: Date.now() };
    rec.name = f.name.trim(); rec.dose = f.dose.trim(); rec.photo = f.photo || '';
    rec.mode = f.mode; rec.everyHours = f.everyHours; rec.start = f.start;
    rec.times = (f.times || []).slice(); rec.durationDays = f.durationDays; rec.lead = f.lead;
    if (!it) DB.items.push(rec);
    save(); S.tab='today'; render(); toast('اتحفظ ✓'); return;
  }
  if (act === 'del'){
    DB.items = DB.items.filter(x => x.id !== S.editId);
    save(); S.tab='today'; render(); toast('اتمسح'); return;
  }
});
demoSeed();
render();
scheduleAll();
setInterval(() => { if (S.tab === 'today') render(); }, 60000);
