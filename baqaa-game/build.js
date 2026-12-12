// يبني اللعبة: يقرأ بنك الأسئلة وصور الفئات والقالب، يتحقق من سلامة الأسئلة، ثم يكتب index.html
// التشغيل:  node build.js
const fs = require('fs');
const path = require('path');
const here = __dirname;

const bankSrc = fs.readFileSync(path.join(here, 'src', 'questions.js'), 'utf8');
const tpl = fs.readFileSync(path.join(here, 'src', 'template.html'), 'utf8');
const BANK = new Function(bankSrc + ';return BANK')();

const errors = [], notes = [];
const flagIds = new Set([...tpl.matchAll(/^([a-z]{2}):'</gm)].map(m => m[1]));
const ids = new Set();
let total = 0;

for (const c of BANK) {
  if (!c.id || !c.name || !c.group) errors.push(`فئة ناقصة الحقول (id/name/group): ${JSON.stringify(c).slice(0, 60)}`);
  if (ids.has(c.id)) errors.push(`معرّف مكرر: ${c.id}`);
  ids.add(c.id);
  for (const p of [200, 400, 600]) {
    const n = c.q.filter(q => q[0] === p).length;
    if (n < 2) errors.push(`${c.id}: مستوى ${p} فيه ${n} سؤال، والحد الأدنى سؤالان`);
  }
  const need = (c.type === 'act' || c.type === 'draw') ? 2 : 3;
  for (const q of c.q) {
    total++;
    if (![200, 400, 600].includes(q[0])) errors.push(`${c.id}: قيمة نقاط غير صحيحة ${q[0]}`);
    if ((q.length !== need && !(q.length === need + 1 && q[need] === 1)) || q.slice(1, need).some(s => typeof s !== 'string' || !s.trim())) errors.push(`${c.id}: سؤال غير مكتمل ${JSON.stringify(q)}`);
    if (c.type === 'flag' && !flagIds.has(q[1])) errors.push(`${c.id}: لا يوجد رسم للعلم «${q[1]}» في FLAGS داخل template.html`);
  }
  const texts = c.q.map(q => q[1]);
  if (new Set(texts).size !== texts.length) errors.push(`${c.id}: سؤال مكرر`);
}

// صور الفئات: ملف باسم معرّف الفئة داخل src/art بصيغة svg أو png أو jpg أو webp
const artDir = path.join(here, 'src', 'art');
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };
const ART = {};
let artBytes = 0;
for (const c of BANK) {
  const ext = ['svg', 'png', 'jpg', 'jpeg', 'webp'].find(e => fs.existsSync(path.join(artDir, `${c.id}.${e}`)));
  if (!ext) { notes.push(`${c.id}: بلا صورة (ستظهر الفئة بالاسم فقط)`); continue; }
  const file = path.join(artDir, `${c.id}.${ext}`);
  if (ext === 'svg') {
    const svg = fs.readFileSync(file, 'utf8').replace(/<\?xml[\s\S]*?\?>|<!DOCTYPE[\s\S]*?>|<!--[\s\S]*?-->/g, '').trim();
    if (!/^<svg[\s>]/.test(svg) || /<script|\son\w+\s*=/i.test(svg)) { errors.push(`${c.id}: ملف SVG غير صالح أو يحتوي سكربت`); continue; }
    ART[c.id] = svg.replace(/\sxmlns="[^"]*"/, '');
  } else {
    const buf = fs.readFileSync(file);
    if (buf.length > 150 * 1024) notes.push(`${c.id}: الصورة ${Math.round(buf.length / 1024)} ك.ب، صغّروها لتبقى اللعبة خفيفة`);
    ART[c.id] = `<img alt="" src="data:${MIME[ext]};base64,${buf.toString('base64')}">`;
  }
  artBytes += ART[c.id].length;
}

for (const mark of ['//__BANK__', '//__ART__']) if (!tpl.includes(mark)) errors.push(`العلامة ${mark} غير موجودة في src/template.html`);
if (errors.length) {
  console.log('لم يكتمل البناء. أصلحوا التالي:\n- ' + errors.join('\n- '));
  process.exit(1);
}

const safe = s => s.replace(/<\//g, '<\\/');   // حتى لا ينهي نص داخل البيانات وسم السكربت
const bankOut = 'const BANK=[\n' + BANK.map(c => safe(JSON.stringify(c))).join(',\n') + '\n];';
const artOut = 'const ART={\n' + Object.entries(ART).map(([id, v]) => `${JSON.stringify(id)}:${safe(JSON.stringify(v))}`).join(',\n') + '\n};';
const out = tpl.replace('//__BANK__', () => bankOut).replace('//__ART__', () => artOut);
// رابط المزامنة (اختياري): ضعوه في src/sync-url.txt أو في متغير البيئة SYNC_URL
const syncFile = path.join(here, 'src', 'sync-url.txt');
const syncUrl = (process.env.SYNC_URL || (fs.existsSync(syncFile) ? fs.readFileSync(syncFile, 'utf8') : '')).trim();
if (syncUrl && !/^https:\/\/[\w.-]+(\/[\w./-]*)?$/.test(syncUrl)) { console.log('رابط المزامنة غير صالح'); process.exit(1); }
const out2 = out.replace("const SYNC_URL='';", () => `const SYNC_URL='${syncUrl}';`);
fs.writeFileSync(path.join(here, 'index.html'), out2);
if (notes.length) console.log('ملاحظات:\n- ' + notes.join('\n- '));
console.log(`تم البناء: ${BANK.length} فئة و${total} سؤالًا و${Object.keys(ART).length} صورة ← index.html (${Math.round(Buffer.byteLength(out2) / 1024)} ك.ب)`);
