'use strict';
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.resolve(__dirname, '..');
const SITEMAP = path.join(ROOT, 'assets/data/sitemap-data.json');
const OUT = path.join(ROOT, 'reports/sector-guides-audit');
const TYPES = new Set(['sector', 'service', 'dynamic-service']);
const GUIDE_NOT_REQUIRED = new Map([
  ['sectors/bank.html', 'صفحة فهرسة تجمع روابط البنوك ولا تقدم إجراءً مستقلاً.'],
  ['sectors/bank/banketranger.html', 'صفحة فهرسة لقائمة البنوك وليست خدمة رقمية مستقلة.'],
  ['sectors/bank/ebanking.algerie.natixis.html', 'مؤجلة حتى التحقق من روابط البنك الرسمية وخدماته الرقمية.'],
  ['sectors/assurance/caarama.html', 'مؤجلة حتى التحقق من روابط الخدمات الإلكترونية؛ المتاح حالياً بيانات تعريف واتصال.']
]);
const INSTRUCTIONAL_SECTION_ID = /^(?:exam-guide|how-to-guide|usage-guide|service-instructions)$/i;
const EXPLICIT_GUIDE = /(?:service-guide|guide-grid|guide-card|guide-timeline|guide-heading|guide-contact|video-guide|bill-guide|guide-section|guide-content|guide-steps|recruitment-guide|phase\d+-guide)/i;
const RELATED_ONLY = /phase11-related|phase11-related-links/i;
const GUIDE_HEADING = /(?:دليل\s+(?:عملي|إرشادي|استخدام|التسجيل|الخدمات|الخدمة)|خطوات\s+(?:التسجيل|الاستخدام|الطلب|التقديم|إنشاء)|كيفية\s+(?:التسجيل|الاستخدام|الاستفادة|طلب|استخراج|دفع)|طريقة\s+(?:التسجيل|الاستخدام|الاستفادة|طلب|استخراج|دفع))/i;
const STEP_MARKUP = /<(?:ol|ul)\b[\s\S]{0,9000}?<li\b[\s\S]{0,9000}?<li\b/i;
function read(file) { return fs.readFileSync(file, 'utf8'); }
function esc(value) { return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function stripMarkup(html) {
  return html.replace(/<script\b[\s\S]*?<\/script>/gi, ' ').replace(/<style\b[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ').replace(/&(?:amp|quot|#39|lt|gt);/g, ' ').replace(/\s+/g, ' ').trim();
}
function inspect(filePath) {
  const absolute = path.resolve(ROOT, filePath);
  if (!absolute.startsWith(ROOT + path.sep) || !fs.existsSync(absolute)) return { path:filePath, exists:false, classification:'missing-file', evidence:[] };
  const html = read(absolute);
  const body = (html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i) || [null, html])[1];
  const clean = body.replace(/<script\b[\s\S]*?<\/script>/gi, ' ').replace(/<style\b[\s\S]*?<\/style>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
  const classes = [...clean.matchAll(/\bclass\s*=\s*["']([^"']+)["']/gi)].map(m => m[1]);
  const explicit = classes.filter(value => EXPLICIT_GUIDE.test(value));
  const related = classes.filter(value => RELATED_ONLY.test(value));
  const sections = [...clean.matchAll(/<section\b[^>]*>([\s\S]*?)<\/section>/gi)].map(m => m[1]);
  const semanticGuideSections = [...clean.matchAll(/<section\b([^>]*)>([\s\S]*?)<\/section>/gi)].filter(m => {
    const id = (m[1].match(/\bid=["']([^"']+)["']/i) || [null, ''])[1];
    const heading = (m[2].match(/<h[2-5]\b[^>]*>([\s\S]*?)<\/h[2-5]>/i) || [null, ''])[1];
    return INSTRUCTIONAL_SECTION_ID.test(id) && Boolean(stripMarkup(heading)) && STEP_MARKUP.test(m[2]);
  });
  const headingSections = sections.filter(section => {
    const heading = (section.match(/<h[2-5]\b[^>]*>([\s\S]*?)<\/h[2-5]>/i) || [null, ''])[1];
    return GUIDE_HEADING.test(stripMarkup(heading)) && STEP_MARKUP.test(section);
  });
  const stepSections = sections.filter(section => STEP_MARKUP.test(section) && /(?:خطوة|التسجيل|طريقة|كيفية|اتبع|أولاً|أولًا|ثانياً|ثانيًا|ثالثاً|ثالثًا)/i.test(stripMarkup(section)));
  const evidence = [];
  if (explicit.length) evidence.push('explicit-guide-markup:' + [...new Set(explicit)].join('|'));
  if (headingSections.length) evidence.push('guide-heading-with-steps:' + headingSections.length);
  if (semanticGuideSections.length) evidence.push('semantic-instructional-section-with-steps:' + semanticGuideSections.length);
  if (!explicit.length && !headingSections.length && stepSections.length) evidence.push('instructional-section-with-steps:' + stepSections.length);
  if (related.length) evidence.push('related-guide-links:' + [...new Set(related)].join('|'));
  let classification = 'none';
  if (explicit.length || headingSections.length || semanticGuideSections.length || stepSections.length) classification = 'guide';
  else if (related.length) classification = 'related-guides-only';
  else if (GUIDE_HEADING.test(stripMarkup(clean))) classification = 'guide-mention-only';
  return { path:filePath, exists:true, classification, guide:classification === 'guide', evidence,
    title:(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i) || [null,''])[1].replace(/<[^>]+>/g,'').trim() };
}
function main() {
  const sitemap = JSON.parse(read(SITEMAP));
  const records = sitemap.records.filter(r => r.path && r.path.startsWith('sectors/') && r.path.endsWith('.html') && TYPES.has(r.content_type) && r.status === 'displayable');
  const byPath = new Map(records.map(r => [r.path, r]));
  const pages = records.map(r => {
    const result = inspect(r.path);
    const exclusion = r.content_type === 'dynamic-service' ? 'صفحة ديناميكية لعرض سجل أو رحلة ولا تتطلب دليلاً مستقلاً.' : GUIDE_NOT_REQUIRED.get(r.path) || '';
    const required = !exclusion;
    return {...result, detected_classification:result.classification, classification:required ? result.classification : 'not-required', guide:required && result.guide, required, exclusion_reason:exclusion, content_type:r.content_type, parent_sector_path:r.parent_sector_path || ''};
  });
  const requiredPages = pages.filter(p => p.required);
  const excludedPages = pages.filter(p => !p.required);
  const groups = new Map();
  for (const page of requiredPages) {
    const key = page.parent_sector_path || page.path;
    const parent = byPath.get(key);
    const label = parent?.sector_name || parent?.title || byPath.get(page.path)?.sector_name || page.title || key;
    if (!groups.has(key)) groups.set(key, {key,label,pages:[]});
    groups.get(key).pages.push(page);
  }
  const groupRows = [...groups.values()].map(g => ({
    sector_path:g.key, sector:g.label, total:g.pages.length,
    with_guides:g.pages.filter(p=>p.guide).length,
    related_only:g.pages.filter(p=>p.classification==='related-guides-only').length,
    mention_only:g.pages.filter(p=>p.classification==='guide-mention-only').length,
    without_guides:g.pages.filter(p=>!p.guide).length,
    pages_with_guides:g.pages.filter(p=>p.guide).map(p=>p.path).join('; '),
    pages_without_guides:g.pages.filter(p=>!p.guide).map(p=>p.path+' ['+p.classification+']').join('; ')
  })).sort((a,b)=>a.sector.localeCompare(b.sector,'ar'));
  const summary = {
    total_pages:pages.length, required_pages:requiredPages.length, excluded_from_requirement:excludedPages.length,
    missing_files:pages.filter(p=>!p.exists).length,
    pages_with_guides:requiredPages.filter(p=>p.guide).length, pages_without_guides:requiredPages.filter(p=>!p.guide).length,
    related_guides_only:requiredPages.filter(p=>p.classification==='related-guides-only').length,
    guide_mention_only:requiredPages.filter(p=>p.classification==='guide-mention-only').length,
    no_guide_signal:requiredPages.filter(p=>p.classification==='none').length,
    total_sector_groups:groups.size,
    by_content_type:Object.fromEntries([...TYPES].map(t=>[t,pages.filter(p=>p.content_type===t).length]))
  };
  fs.mkdirSync(OUT,{recursive:true});
  const csvRows=[['sector_path','sector','total','with_guides','without_guides','related_only','mention_only','pages_with_guides','pages_without_guides'],
    ...groupRows.map(r=>[r.sector_path,r.sector,r.total,r.with_guides,r.without_guides,r.related_only,r.mention_only,r.pages_with_guides,r.pages_without_guides])];
  fs.writeFileSync(path.join(OUT,'sector-guides-by-sector.csv'),'\uFEFF'+csvRows.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\n'));
  const detailRows=pages.map(p=>'| '+esc(p.path)+' | '+esc(p.title)+' | '+(p.required?'نعم':'لا')+' | '+(p.guide?'نعم':'لا')+' | '+p.classification+' | '+esc(p.exclusion_reason || p.evidence.join(' ؛ ') || '—')+' |').join('\n');
  const groupMd=groupRows.map(r=>'| '+esc(r.sector)+' | '+esc(r.sector_path)+' | '+r.total+' | '+r.with_guides+' | '+r.without_guides+' | '+r.related_only+' |').join('\n');
  const md=[
    '# تدقيق الأدلة في صفحات القطاعات والخدمات','',
    'تاريخ الإنشاء: '+new Date().toISOString(),'','## الملخص','',
    '| المؤشر | العدد |','|---|---:|',
    '| الصفحات المفحوصة | '+summary.total_pages+' |',
    '| الصفحات التي تتطلب دليلاً إجرائياً | '+summary.required_pages+' |',
    '| الصفحات المستثناة من متطلبات الدليل | '+summary.excluded_from_requirement+' |',
    '| الصفحات التي تحتوي دليلاً إرشادياً | '+summary.pages_with_guides+' |',
    '| الصفحات التي لا تحتوي دليلاً إرشادياً | '+summary.pages_without_guides+' |',
    '| صفحات تحتوي روابط أدلة فقط | '+summary.related_guides_only+' |',
    '| صفحات تذكر الدليل دون بنية إرشادية معروفة | '+summary.guide_mention_only+' |',
    '| صفحات بلا مؤشرات دليل | '+summary.no_guide_signal+' |',
    '| ملفات مفقودة | '+summary.missing_files+' |',
    '| مجموعات القطاعات | '+summary.total_sector_groups+' |','',
    '## الإحصاء حسب القطاع','','| القطاع | الصفحة الأم | الإجمالي | بها دليل | بلا دليل | روابط أدلة فقط |','|---|---|---:|---:|---:|---:|',groupMd,'',
    '## تفاصيل كل صفحة','','| الصفحة | العنوان | الدليل مطلوب | دليل فعلي | التصنيف | سبب الاستثناء / مؤشرات الفحص |','|---|---|---|---|---|---|',detailRows,'',
    '## صفحات مستثناة من متطلبات الدليل','',
    ...excludedPages.map(p=>'- `'+p.path+'`: '+p.exclusion_reason),'',
    '## منهجية التصنيف والحدود','',
    '- يُعد الدليل موجوداً عند العثور على بنية إرشادية صريحة مثل service-guide وguide-grid وguide-card وvideo-guide وbill-guide، أو قسم ذي عنوان إرشادي وقائمة خطوات.',
    '- تُفصل أقسام الروابط ذات الصلة مثل phase11-related عن الدليل الفعلي؛ وجود روابط إلى أدلة أخرى لا يعني أن الصفحة نفسها تحتوي على شرح إجرائي.',
    '- لا يُحتسب ورود كلمة «دليل» في العنوان أو الوصف أو بيانات SEO وحده دليلاً فعلياً.',
    '- تُستثنى صفحات الفهرسة المعروفة والصفحات الديناميكية من مقام الصفحات التي تتطلب دليلاً؛ كما يمكن تعليق صفحة خدمة مؤقتاً عندما لا تكون روابطها أو إجراءاتها موثقة.',
    '- يتعرف الفاحص على قسم إرشادي ذي معرّف دلالي معروف مثل `exam-guide` إذا احتوى عنواناً وقائمة خطوات فعلية؛ لا يكفي المعرّف وحده.',
    '- التصنيف آلي مبني على HTML؛ يلزم تدقيق تحريري للحالات النصية غير النمطية قبل تعميم القالب.',''
  ].join('\n');
  fs.writeFileSync(path.join(OUT,'sector-guides-audit.md'),md);
  console.log(JSON.stringify({...summary,by_sector:groupRows.map(({sector_path,sector,total,with_guides,without_guides,related_only,mention_only,pages_with_guides,pages_without_guides})=>({sector_path,sector,total,with_guides,without_guides,related_only,mention_only,pages_with_guides,pages_without_guides}))},null,2));
}
main();
