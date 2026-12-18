/* حساب مواقيت الصلاة محليًا — طريقة الهيئة المصرية العامة للمساحة (الفجر 19.5 · العشاء 17.5) */
const PRAY = (function(){
  const dtr = d => d * Math.PI / 180, rtd = r => r * 180 / Math.PI;
  const fix = (a, b) => { a = a - b * Math.floor(a / b); return a < 0 ? a + b : a; };
  function julian(y, m, d){
    if (m <= 2){ y -= 1; m += 12; }
    const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
  }
  function sunPos(jd){
    const D = jd - 2451545.0;
    const g = fix(357.529 + 0.98560028 * D, 360);
    const q = fix(280.459 + 0.98564736 * D, 360);
    const L = fix(q + 1.915 * Math.sin(dtr(g)) + 0.020 * Math.sin(dtr(2*g)), 360);
    const e = 23.439 - 0.00000036 * D;
    const RA = rtd(Math.atan2(Math.cos(dtr(e)) * Math.sin(dtr(L)), Math.cos(dtr(L)))) / 15;
    const dec = rtd(Math.asin(Math.sin(dtr(e)) * Math.sin(dtr(L))));
    const eqt = q / 15 - fix(RA, 24);
    return { dec, eqt };
  }
  function times(date, lat, lng, tz, params){
    const p = Object.assign({ fajr: 19.5, isha: 17.5, asr: 1, rise: 0.833 }, params || {});
    const jd = julian(date.getFullYear(), date.getMonth() + 1, date.getDate()) - lng / (15 * 24);
    const sp = sunPos(jd);
    const dec = sp.dec;
    const dhuhr = 12 + tz - lng / 15 - sp.eqt;
    const T = ang => {
      const c = (-Math.sin(dtr(ang)) - Math.sin(dtr(dec)) * Math.sin(dtr(lat))) / (Math.cos(dtr(dec)) * Math.cos(dtr(lat)));
      if (c > 1 || c < -1) return 0;
      return rtd(Math.acos(c)) / 15;
    };
    const asrAng = -rtd(Math.atan(1 / (p.asr + Math.tan(Math.abs(dtr(lat) - dtr(dec))))));
    const out = {
      fajr: dhuhr - T(p.fajr),
      sunrise: dhuhr - T(p.rise),
      dhuhr: dhuhr,
      asr: dhuhr + T(asrAng),
      maghrib: dhuhr + T(p.rise),
      isha: dhuhr + T(p.isha)
    };
    Object.keys(out).forEach(k => { out[k] = fix(out[k], 24); });
    return out;
  }
  function fmt(h){
    h = h % 24;
    let hh = Math.floor(h), mm = Math.round((h - hh) * 60);
    if (mm === 60){ mm = 0; hh = (hh + 1) % 24; }
    const ap = hh < 12 ? 'ص' : 'م';
    let h12 = hh % 12; if (h12 === 0) h12 = 12;
    return h12 + ':' + String(mm).padStart(2, '0') + ' ' + ap;
  }
  function hm(h){
    h = h % 24;
    let hh = Math.floor(h), mm = Math.round((h - hh) * 60);
    if (mm === 60){ mm = 0; hh = (hh + 1) % 24; }
    return { h: hh, m: mm };
  }
  return { times, fmt, hm };
})();
if (typeof module !== 'undefined') module.exports = PRAY;
