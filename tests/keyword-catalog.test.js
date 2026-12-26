const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const ROOT = path.resolve(__dirname, '..');
const SECTORS = path.join(ROOT, 'sectors');
const CATALOG_PATH = path.join(ROOT, 'seo', 'keyword-catalog.json');
const catalog = JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
const records = catalog.sectors || [];
const byPath = new Map(records.map((record) => [record.path, record]));

function htmlFiles(directory) {
    return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(directory, entry.name);
        if (entry.isDirectory()) return htmlFiles(full);
        return entry.isFile() && entry.name.endsWith('.html')
            ? [path.relative(ROOT, full).split(path.sep).join('/')]
            : [];
    });
}

test('keyword catalog covers every top-level and nested sector HTML page', () => {
    const expected = htmlFiles(SECTORS).sort();
    const actual = records.map((record) => record.path).sort();
    assert.deepEqual(actual, expected, 'every sector page must have exactly one catalog record');
    assert.equal(byPath.size, records.length, 'catalog paths must be unique');
});

test('each catalog record contains useful, normalized and page-specific keywords', () => {
    const generic = new Set(['الجزائر', 'البوابة الجزائرية للخدمات الرقمية', 'تطبيقات', 'خدمات عن بعد', 'خدمات الاتصال', 'تواصل', 'الخدمات الرقمية']);
    for (const record of records) {
        assert.ok(record.title && record.sector && record.category, record.path + ': title, sector and category are required');
        assert.ok(Array.isArray(record.keywords) && record.keywords.length >= 4, record.path + ': at least four useful keywords are required');
        assert.ok(Array.isArray(record.services) && record.services.length > 0, record.path + ': at least one service phrase is required');
        const normalized = record.keywords.map((word) => word.normalize('NFKC').replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim().toLocaleLowerCase());
        assert.equal(new Set(normalized).size, normalized.length, record.path + ': duplicate normalized keywords');
        assert.ok(record.keywords.some((word) => !generic.has(word.trim())), record.path + ': only generic keywords were found');
        assert.ok(!record.keywords.some((word) => generic.has(word.trim())), record.path + ': generic filler keyword must not be indexed');
    }
});

test('new and recently expanded services have their search intents represented', () => {
    const required = {
        'sectors/wassit.html': ['وسيط الجمهورية', 'إيداع عريضة', 'wassit.dz'],
        'sectors/ostadna.html': ['أستاذنا التعليمية', 'حساب المعدل'],
        'sectors/dzds.html': ['البوابة الوطنية للخدمات الرقمية', 'التسجيل في البوابة الوطنية للخدمات الرقمية', 'الدخول إلى البوابة الوطنية للخدمات الرقمية', 'DZDS'],
        'sectors/dzds-guide-registration.html': ['التسجيل في DZDS', 'inscription DZDS'],
        'sectors/mtpib.html': ['شهادة التأهيل والتصنيف المهني'],
        'sectors/mvet.gov.html': ['التكوين المهني في الجزائر', 'منصة مهنتي'],
        'sectors/sntf-trains.html': ['مواقيت قطارات SNTF', 'horaires trains SNTF Algérie'],
        'sectors/sntf-schedule.html': ['جدول مواقيت قطارات SNTF'],
        'sectors/sonalgaz-bill-guide.html': ['دفع فاتورة سونلغاز'],
        'sectors/dronet.mdn.html': ['الطائرات بدون طيار في الجزائر'],
        'sectors/markabatidz.html': ['منصة مركبتي DZ', 'حجز موعد فحص المركبة'],
        'sectors/ina-elections.html': ['التسجيل في القوائم الانتخابية'],
        'sectors/onpo.html': ['الديوان الوطني للحج والعمرة'],
        'sectors/ufc.dz.html': ['جامعة التكوين المتواصل'],
    };
    for (const [page, phrases] of Object.entries(required)) {
        const record = byPath.get(page);
        assert.ok(record, page + ': missing catalog record');
        for (const phrase of phrases) assert.ok(record.keywords.includes(phrase), page + ': missing keyword "' + phrase + '"');
    }
});

test('bank and insurance detail pages inherit their correct sector taxonomy', () => {
    const nested = records.filter((record) => record.path.startsWith('sectors/bank/') || record.path.startsWith('sectors/assurance/'));
    assert.ok(nested.length >= 25, 'nested bank and insurance pages must be included');
    for (const record of nested) {
        assert.ok(record.keywords.length >= 5, record.path + ': insufficient keywords');
        if (record.path.startsWith('sectors/bank/')) {
            assert.equal(record.category, 'البنوك والخدمات المصرفية');
            assert.ok(record.keywords.includes('الخدمات المصرفية'));
        } else {
            assert.equal(record.category, 'التأمين وشركات التأمين');
            assert.ok(record.keywords.includes('شركات التأمين في الجزائر'));
        }
    }
});
