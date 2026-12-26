#!/usr/bin/env python3
"""Build the complete keyword catalog for all sector pages, including nested pages."""
from __future__ import annotations
import argparse, json, re, unicodedata
from pathlib import Path
from bs4 import BeautifulSoup

ROOT = Path(__file__).resolve().parents[1]
SECTORS = ROOT / "sectors"
OUT = ROOT / "seo" / "keyword-catalog.json"
GENERIC = {"تطبيقات", "خدمات عن بعد", "خدمات الاتصال", "تواصل", "الخدمات الرقمية", "الجزائر", "البوابة الجزائرية للخدمات الرقمية"}
ALIASES = {
"wassit":["وسيط الجمهورية","بوابة وسيط الجمهورية","إيداع عريضة","تقديم عريضة إلكترونية","متابعة عريضة","شكوى ضد إدارة عمومية","تظلم إداري","wassit.dz","Médiateur de la République","dépôt de requête","suivi de réclamation"],
"ostadna":["أستاذنا التعليمية","منصة أستاذنا","فروض واختبارات","حساب المعدل","تقييم المكتسبات","ملخصات الدروس","مذكرات الأستاذ","Ostadna"],
"dzds":["البوابة الوطنية للخدمات الرقمية","التسجيل في البوابة الوطنية للخدمات الرقمية","الدخول إلى البوابة الوطنية للخدمات الرقمية","بوابة DZDS الجزائرية","دزاير ديجيتال سيرفيس","DZDS","Dzair Digital Services","الخدمات الحكومية الرقمية","portail national des services numériques"],
"dzds-guide-registration":["التسجيل في DZDS","إنشاء حساب DZDS","كيفية التسجيل في البوابة الوطنية للخدمات الرقمية","تفعيل حساب DZDS","inscription DZDS","création compte DZDS"],
"mtpib":["وزارة الأشغال العمومية والمنشآت القاعدية","شهادة التأهيل والتصنيف المهني","اعتماد مكاتب الدراسات","رخصة شبكة الطرق","محاكي التصنيف","qualification et classification professionnelle"],
"mvet.gov":["التكوين المهني في الجزائر","التسجيل في التكوين المهني","منصة مهنتي","الدخول التكويني","الامتحانات المهنية","formation professionnelle Algérie","inscription formation professionnelle"],
"sntf-trains":["مواقيت قطارات SNTF","البحث عن رحلة قطار","محطات القطار في الجزائر","مواعيد القطارات","horaires trains SNTF Algérie","recherche trajet train"],
"sntf-schedule":["جدول مواقيت قطارات SNTF","مواعيد المغادرة والوصول","جدول رحلات القطارات","horaires et départs SNTF"],
"sntf-direction-trains":["دليل خطوط قطارات الجزائر","شبكة السكك الحديدية الجزائرية","خطوط SNTF","carte réseau ferroviaire Algérie"],
"sntf-trains-suburban":["قطارات الضواحي","مواقيت قطارات الضواحي","قطارات الجزائر العاصمة","trains de banlieue Algérie"],
"sntf-trains-eastern":["قطارات الشرق الجزائري","خطوط قطارات الشرق","trains région Est Algérie"],
"sntf-trains-western":["قطارات الغرب الجزائري","خطوط قطارات الغرب","trains région Ouest Algérie"],
"sntf-trains-sahara":["قطارات الصحراء الجزائرية","خطوط قطارات الجنوب","trains Sahara Algérie"],
"sntf-trains-high-plateau":["قطارات الهضاب العليا","خطوط الهضاب العليا","trains hauts plateaux Algérie"],
"sntf-trains-international":["القطارات الدولية","رحلات القطار الدولية","trains internationaux Algérie"],
"sntf-trains-offers":["عروض قطارات SNTF","بطاقات السفر بالقطار","تخفيضات تذاكر القطار","cartes et tarifs SNTF"],
"sntf-trip":["تفاصيل رحلة القطار","مسار القطار","محطات الرحلة","itinéraire train SNTF"],
"sonalgaz-bill-guide":["دفع فاتورة سونلغاز","تسديد فاتورة الكهرباء","تسديد فاتورة الغاز","رقم الزبون سونلغاز","Sonelgaz facture en ligne"],
"dronet.mdn":["الطائرات بدون طيار في الجزائر","المنظومات الجوية بدون طيار","المركز الوطني لمنظومات الطائرات بدون طيار","drones Algérie","systèmes de drones"],
"markabatidz":["منصة مركبتي DZ","فحص المركبات","حجز موعد فحص المركبة","مراقبة تقنية للسيارات","contrôle technique véhicules Algérie"],
"campuce.jobs":["توظيف الطلبة","منصة توظيف جامعية","عروض عمل للطلبة","emploi étudiants Algérie"],
"ina-elections":["السلطة الوطنية المستقلة للانتخابات","التسجيل في القوائم الانتخابية","مراجعة القوائم الانتخابية","inscription listes électorales"],
"ocrc":["الديوان المركزي لقمع الفساد","مكافحة الفساد في الجزائر","التبليغ عن الفساد"],
"onpo":["الديوان الوطني للحج والعمرة","التسجيل في الحج","قرعة الحج","خدمات الحج والعمرة"],
"ufc.dz":["جامعة التكوين المتواصل","التسجيل في جامعة التكوين المتواصل","التعليم عن بعد","التكوين الجامعي عن بعد"],
"msport.gov":["وزارة الرياضة الجزائرية","الخدمات الرياضية","المنشآت الرياضية"],
"adsns":["الوكالة الجزائرية للتنمية الاجتماعية","التنمية الاجتماعية","الإعانات الاجتماعية"],
"ecolerradja":["بنك الفروض والاختبارات","التعليم الابتدائي","التعليم المتوسط","اختبارات الفصل"],
"educationdz":["التعليم الجزائري","بنك الفروض","اختبارات التعليم","منهاج التعليم الجزائري"],
"dzexam1":["بنك الفروض والاختبارات","فروض التعليم الابتدائي","فروض التعليم المتوسط","اختبارات البكالوريا"],
"dzexams":["بنك الفروض والاختبارات","فروض واختبارات الجزائر","مواضيع البكالوريا"],
"dzexams.pro":["بنك الفروض والاختبارات","مواضيع وحلول البكالوريا","فروض التعليم المتوسط"],
"dztests":["اختبارات التعليم","فروض واختبارات الفصل","بنك الاختبارات الجزائري"],
"eddirasa":["الدراسة في الجزائر","بنك الفروض والاختبارات","دروس وملخصات"],
"etudpdf":["التعليم الجزائري PDF","ملخصات ودروس PDF","فروض واختبارات PDF"],
"exam-compos":["بنك الفروض والاختبارات","مواضيع الامتحانات","DZ Orientation"],
"markabatidz":["منصة مركبتي DZ","فحص المركبات","حجز موعد فحص المركبة","مراقبة تقنية للسيارات","contrôle technique véhicules Algérie"],
"bank":["البنوك الجزائرية","فتح حساب بنكي","الخدمات المصرفية","الدفع الإلكتروني","banque en Algérie","services bancaires"],
"assurance":["شركات التأمين في الجزائر","التأمين على الممتلكات","التأمين على السيارات","تعويضات التأمين","assurance Algérie"]
}
CATEGORY_LABELS = {"assurance":"التأمين وشركات التأمين","bank":"البنوك والخدمات المصرفية"}

def normalize(value):
    value=unicodedata.normalize("NFKC",value or "")
    value=re.sub(r"[\u064B-\u065F\u0670\u0640]","",value)
    value=value.translate(str.maketrans({"أ":"ا","إ":"ا","آ":"ا","ى":"ي"}))
    return re.sub(r"\s+"," ",value).strip().casefold()

def clean(value,limit=120):
    return re.sub(r"\s+"," ",value or "").strip()[:limit].strip(" ,،؛:-")

def category_for(relative):
    parts=Path(relative).parts
    if len(parts)>2 and parts[1] in CATEGORY_LABELS: return CATEGORY_LABELS[parts[1]]
    slug=Path(relative).stem
    if slug.startswith("sntf") or slug=="transport": return "النقل والمواصلات"
    if slug in {"dzds","dzds-guide-registration"}: return "الخدمات الرقمية والإدارة الإلكترونية"
    return "القطاعات والخدمات الحكومية"

def extract_services(soup):
    selectors=".sector-card h2, .sector-card h3, .service-item h2, .service-item h3, .service-card h2, .service-card h3, .app-card h2, .app-card h3, .resource-card h2, .resource-card h3, .service-title, .section-title"
    values,seen=[],set()
    for node in soup.select(selectors):
        phrase=clean(node.get_text(" ",strip=True)); key=normalize(phrase)
        if len(key)>2 and key not in seen and key not in {normalize(x) for x in GENERIC}:
            seen.add(key); values.append(phrase)
    return values[:40]

def extract(path,previous):
    relative=path.relative_to(ROOT).as_posix()
    soup=BeautifulSoup(path.read_text(encoding="utf-8",errors="ignore"),"html.parser")
    title=clean(soup.title.get_text(" ",strip=True) if soup.title else path.stem.replace("-"," "))
    title_name=re.split(r"\s*[|–—]\s*",title,maxsplit=1)[0].strip()
    heading=soup.select_one(".sector-hero h1, .sector-hero h2, main h1, main h2, h1")
    heading_name=clean(heading.get_text(" ",strip=True)) if heading else ""
    name=heading_name if heading_name and "البوابة الجزائرية" not in heading_name else title_name
    old=previous.get(relative,{})
    services=extract_services(soup)
    headings=[clean(node.get_text(" ",strip=True)) for node in soup.select("main h1, main h2, main h3, main h4, .sector-title, .service-title")[:24]]
    candidates=list(old.get("keywords",[]))+ALIASES.get(Path(relative).stem,[])
    if Path(relative).parent.name in {"bank","assurance"}: candidates+=ALIASES[Path(relative).parent.name]
    candidates += [name,title_name,category_for(relative)]+services+headings
    keywords,seen=[],set()
    for candidate in candidates:
        phrase=clean(candidate); key=normalize(phrase)
        if len(key)<3 or key in seen or key in {normalize(x) for x in GENERIC}: continue
        seen.add(key); keywords.append(phrase)
    return {"slug":Path(relative).stem,"path":relative,"title":title,"sector":name,"category":category_for(relative),"services":services,"keywords":keywords[:48]}

def build():
    try: old_payload=json.loads(OUT.read_text(encoding="utf-8"))
    except (OSError,json.JSONDecodeError): old_payload={}
    previous={x.get("path"):x for x in old_payload.get("sectors",[]) if x.get("path")}
    entries=[extract(p,previous) for p in sorted(SECTORS.rglob("*.html"))]
    return {"version":2,"generated_from":"visible sector content, curated aliases and preserved reviewed keywords","sectors":entries}

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("--check",action="store_true",help="fail if the committed catalog is stale")
    args=parser.parse_args(); payload=build()
    rendered=json.dumps(payload,ensure_ascii=False,indent=2)+"\n"
    if args.check:
        current=OUT.read_text(encoding="utf-8") if OUT.exists() else ""
        if current!=rendered: raise SystemExit("Keyword catalog is stale. Run: python3 scripts/build_keyword_catalog.py")
        print("Keyword catalog is current: {} sector pages.".format(len(payload["sectors"])))
        return
    OUT.parent.mkdir(parents=True,exist_ok=True); OUT.write_text(rendered,encoding="utf-8")
    print("Generated {} keyword records: {}".format(len(payload["sectors"]),OUT))

if __name__=="__main__": main()
