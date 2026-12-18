/* ===== الصلاة: مواقيت القاهرة + تنبيه لكل صلاة + سكوت الموبايل وقت الصلاة ===== */
const KEY = 'prayer.v1';
const CITY = { name: 'القاهرة', lat: 30.0444, lng: 31.2357 };
const NAMES = [
  { k: 'fajr', t: 'الفجر' }, { k: 'dhuhr', t: 'الظهر' }, { k: 'asr', t: 'العصر' },
  { k: 'maghrib', t: 'المغرب' }, { k: 'isha', t: 'العشاء' }
];
let S = { open: '', dnd: false };
let CFG = load();

function load(){
  try { const j = JSON.parse(localStorage.getItem(KEY) || 'null'); if (j && j.lead) return j; } catch(e){}
  return { lead: { fajr: 10, dhuhr: 10, asr: 10, maghrib: 10, isha: 10 }, silent: true, silentMin: 20, sound: false };
}
function save(){ try { localStorage.setItem(KEY, JSON.stringify(CFG)); } catch(e){} scheduleAll(); }
function pad(n){ return String(n).padStart(2, '0'); }
function todayISO(d){ d = d || new Date(); return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate()); }
function dmy(iso){ const p = iso.split('-'); return p[2]+'/'+p[1]+'/'+p[0]; }
function dayName(iso){ const d = new Date(iso+'T12:00:00'); return ['الأحد','الاتنين','الثلاثا','الأربع','الخميس','الجمعة','السبت'][d.getDay()]; }
function tzOffset(date){ return -new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12).getTimezoneOffset() / 60; }
function timesFor(date){
  const t = PRAY.times(date, CITY.lat, CITY.lng, tzOffset(date));
  return t;
}
function isoFromTime(h){ const p = PRAY.hm(h); return { h: p.h, m: p.m }; }
function toDate(iso, hm){ const d = new Date(iso+'T00:00:00'); d.setHours(hm.h, hm.m, 0, 0); return d; }
function nowMin(){ const d = new Date(); return d.getHours()*60 + d.getMinutes(); }
function minsUntil(dt){ return Math.round((dt.getTime() - Date.now())/60000); }
function hmText(n){ if (n <= 0) return 'دلوقتي'; const h = Math.floor(n/60), m = n%60; let s = ''; if (h) s += h + ' ساعة'; if (m) s += (h?' و':'') + m + ' دقيقة'; return s; }

function scheduleAll(){
  try {
    if (!window.MedNative || !MedNative.scheduleAll) return;
    const out = [];
    for (let d = 0; d < 30; d++){
      const day = new Date(); day.setDate(day.getDate()+d);
      const iso = todayISO(day);
      const t = timesFor(day);
      NAMES.forEach(n => {
        const hm = isoFromTime(t[n.k]);
        const at = toDate(iso, hm).getTime();
        if (at < Date.now()) return;
        out.push({ id: 'prayer:' + n.k, name: n.t, dose: 'موعد الصلاة', at: at, lead: CFG.lead[n.k] || 0,
                   silence: CFG.silent ? (CFG.silentMin || 20) : 0 });
      });
    }
    MedNative.scheduleAll(JSON.stringify(out));
  } catch(e){}
}
window.medRefresh = function(){ render(); };
window.onDnd = function(ok){ S.dnd = !!ok; render(); };

function nextPrayer(){
  const now = Date.now();
  for (let d = 0; d < 3; d++){
    const day = new Date(); day.setDate(day.getDate()+d);
    const iso = todayISO(day);
    const t = timesFor(day);
    for (const n of NAMES){
      const at = toDate(iso, isoFromTime(t[n.k])).getTime();
      if (at > now) return { n, at, iso, t };
    }
  }
  return null;
}

function render(){
  const iso = todayISO();
  const t = timesFor(new Date());
  const np = nextPrayer();
  const now = Date.now();
  let h = '<div class="top"><div><div class="ttl">الصلاة</div><div class="sub">'+dayName(iso)+' '+dmy(iso)+' · '+CITY.name+'</div></div>'+
          '<button class="icon-btn" data-act="dnd">'+(S.dnd?'🔕':'⚙')+'</button></div><div class="wrap">';
  /* الكارت الأخضر */
  if (np){
    const left = minsUntil(new Date(np.at));
    const atD = new Date(np.at);
    h += '<div class="card hero"><div class="hl">الصلاة الجاية</div>'+
      '<div class="hname">'+np.n.t+'</div>'+
      '<div class="htime num">'+PRAY.fmt(atD.getHours()+atD.getMinutes()/60)+'</div>'+
      '<div class="hsub">بعد '+hmText(left)+'</div></div>';
  }
  /* الخمس صلوات */
  h += '<div class="card" style="padding:6px 12px">';
  NAMES.forEach(n => {
    const hm = isoFromTime(t[n.k]);
    const at = toDate(iso, hm).getTime();
    const isNext = np && np.n.k === n.k;
    const passed = at < now;
    h += '<div class="prow'+(isNext?' on':'')+(S.open===n.k?' open':'')+'" data-act="row" data-k="'+n.k+'">'+
         '<span class="pname">'+n.t+'</span>'+
         '<span class="plead">'+(CFG.lead[n.k] ? ('قبل '+CFG.lead[n.k]+' د') : 'من غير تنبيه')+'</span>'+
         '<span class="ptime num'+(passed?' passed':'')+'">'+PRAY.fmt(t[n.k])+'</span></div>';
    if (S.open === n.k){
      h += '<div class="pexp">'+
        '<div class="lbl">تنبيه قبل الصلاة</div><div class="chips">'+
        [0,5,10,15,20].map(x=>'<button class="chip'+(CFG.lead[n.k]===x?' on':'')+'" data-act="lead" data-k="'+n.k+'" data-n="'+x+'">'+(x?('قبل '+x+' د'):'من غير')+'</button>').join('')+
        '</div></div>';
    }
  });
  h += '</div>';
  /* السكوت */
  h += '<div class="card"><div class="rowline"><div><div class="lbl" style="margin:0">اسكت الموبايل وقت الصلاة</div>'+
       '<div class="sub2">'+(!window.MedNative ? 'ده بيشتغل في التطبيق على الموبايل بس' : (S.dnd ? 'الإذن ممنوح' : 'محتاج إذن «الوصول لوضع عدم الإزعاج»'))+'</div></div>'+
       '<button class="toggle'+(CFG.silent?' on':'')+'" data-act="silent"><span></span></button></div>';
  if (CFG.silent){
    h += '<div class="lbl" style="margin:14px 0 0">مدة السكوت بعد الأذان</div><div class="chips">'+
      [10,20,30,45].map(x=>'<button class="chip'+(CFG.silentMin===x?' on':'')+'" data-act="smin" data-n="'+x+'">'+x+' دقيقة</button>').join('')+'</div>';
  }
  h += '</div>';
  h += '<div class="foot">مواقيت محسوبة على الجهاز · طريقة الهيئة المصرية العامة للمساحة</div>';
  h += '</div>';
  document.getElementById('app').innerHTML = h;
}

function toast(m){ const t = document.getElementById('toast'); t.textContent = m; t.classList.add('on'); setTimeout(()=>t.classList.remove('on'), 1600); }

document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act;
  if (act === 'row'){ S.open = (S.open === b.dataset.k) ? '' : b.dataset.k; render(); return; }
  if (act === 'lead'){ CFG.lead[b.dataset.k] = +b.dataset.n; save(); render(); return; }
  if (act === 'silent'){
    CFG.silent = !CFG.silent; save(); render();
    if (!window.MedNative) { if (CFG.silent) toast('السكوت ده في التطبيق بس'); return; }
    if (CFG.silent && MedNative.askDnd) MedNative.askDnd();
    return;
  }
  if (act === 'smin'){ CFG.silentMin = +b.dataset.n; save(); render(); return; }
  if (act === 'dnd'){
    if (window.MedNative && MedNative.askDnd) MedNative.askDnd();
    else toast('السكوت ده في التطبيق بس');
    return;
  }
});
try { if (window.MedNative && MedNative.hasDnd) S.dnd = MedNative.hasDnd(); } catch(e){}
render();
scheduleAll();
setInterval(render, 30000);
