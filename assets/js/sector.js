// Smooth scroll for quick links
const sectionLinks = document.querySelectorAll('.quick-link, .sidebar-menu a');
const sections = document.querySelectorAll('.section-card');
const quickLinks = document.querySelectorAll('.quick-link');

// Calculate the visible area occupied by the sticky header and quick-links bar.
function getSectionScrollOffset() {
    const header = document.querySelector('.header');
    const quickLinksBar = document.querySelector('.quick-links');
    const headerBottom = header ? header.getBoundingClientRect().bottom : 0;
    const quickLinksBottom = quickLinksBar ? quickLinksBar.getBoundingClientRect().bottom : 0;
    const cssOffset = Number.parseFloat(
        getComputedStyle(document.documentElement).getPropertyValue('--section-scroll-offset')
    ) || 0;

    return Math.ceil(Math.max(headerBottom, quickLinksBottom, cssOffset)) + 16;
}

function scrollToSection(target, behavior = 'smooth') {
    const offset = getSectionScrollOffset();
    const targetTop = target.getBoundingClientRect().top + window.scrollY - offset;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    window.scrollTo({
        top: Math.max(0, targetTop),
        behavior: reducedMotion ? 'auto' : behavior
    });
}

sectionLinks.forEach(link => {
    link.addEventListener('click', function (event) {
        const href = this.getAttribute('href') || '';
        if (!href.startsWith('#')) return;

        const target = document.getElementById(href.slice(1));
        if (!target) return;

        event.preventDefault();
        history.pushState(null, '', href);
        scrollToSection(target);
    });
});

function updateActiveSection() {
    const offset = getSectionScrollOffset();
    const activationLine = window.scrollY + offset + 1;
    let current = '';

    sections.forEach(section => {
        const sectionTop = section.getBoundingClientRect().top + window.scrollY;
        if (activationLine >= sectionTop) {
            current = section.id;
        }
    });

    quickLinks.forEach(link => {
        link.classList.toggle('active', link.getAttribute('href') === `#${current}`);
    });
}

window.addEventListener('scroll', updateActiveSection, { passive: true });
window.addEventListener('resize', updateActiveSection);

// Align direct hash navigation below the sticky controls after the page is laid out.
if (window.location.hash) {
    window.addEventListener('load', () => {
        const target = document.getElementById(window.location.hash.slice(1));
        if (target) scrollToSection(target, 'auto');
    }, { once: true });
}

updateActiveSection();

// Automatic service counters
// Count every service card in each section instead of relying on manual HTML numbers.
document.querySelectorAll('.section-card').forEach(section => {
    const counter = section.querySelector('.service-count');
    if (!counter) return;

    const services = section.querySelectorAll('.service-item');
    // The education bulletin section contains article cards, not service-item
    // cards. Count them without affecting other service sections.
    const bulletinCount = section.id === 'official-notice'
        ? section.querySelectorAll('.education-notice-card').length
        : 0;
    const currentLabel = counter.textContent.trim().replace(/^\s*\d+\s*/u, '');
    const label = currentLabel || 'خدمات';
    const formattedCount = String(bulletinCount || services.length).padStart(2, '0');

    counter.textContent = `${formattedCount} ${label}`;
});

// Automatic page service total
// Update the first hero statistic labeled "خدمة رقمية" from the actual page content.
const digitalServiceStat = Array.from(document.querySelectorAll('.hero-stat')).find(stat => {
    const label = stat.querySelector('.hero-stat-label');
    const text = label ? label.textContent.trim() : '';
    return text.includes('خدمة رقمية') || text.includes('خدمات رقمية');
});

if (digitalServiceStat) {
    const number = digitalServiceStat.querySelector('.hero-stat-number');
    const standardServices = document.querySelectorAll('.service-item').length;
    const specializedServices = document.querySelectorAll('.train-card, .promo-card, .video-card').length;
    const actionServices = document.querySelectorAll('.exam-banner-btn, .video-btn.youtube-btn').length;
    const totalServices = standardServices || specializedServices || actionServices;

    if (number) {
        number.textContent = String(totalServices).padStart(2, '0');
    }
}

// Local page search
function loadLocalPageSearch() {
    if (window.localPageSearchLoaded || document.querySelector('script[data-local-page-search]')) return;

    const script = document.createElement('script');
    const currentScript = document.currentScript;
    script.src = currentScript
        ? new URL('localSearch.js', currentScript.src).href
        : '../assets/js/localSearch.js';
    script.defer = true;
    script.dataset.localPageSearch = 'true';
    script.onload = () => { window.localPageSearchLoaded = true; };
    document.head.appendChild(script);
}

loadLocalPageSearch();



// زر الطباعة والنشر

function shareNotice(){

    if(navigator.share){

        navigator.share({

            title:"البوابة الجزائرية للخدمات الرقمية",

            text:"بيان / منشور رسمي.",

            url:window.location.href

        });

    }else{

        navigator.clipboard.writeText(window.location.href);

        alert("تم نسخ رابط البيان");

    }

}



function printNotice(){

    const notice=document.querySelector(".official-title").innerHTML;

    const printWindow=window.open("","_blank");

    printWindow.document.write(`

        <html dir="rtl">

        <head>

        <title>طباعة البيان</title>

        <style>

        body{
            font-family:Arial;
            padding:30px;
            text-align:right;
        }

        img{
            max-width:100%;
        }

        </style>

        </head>

        <body>

        ${notice}

        </body>

        </html>

    `);


    printWindow.document.close();

    printWindow.print();

}

// Accessible Algeria Post security dialog.
document.addEventListener("DOMContentLoaded", () => {
    const modal = document.getElementById("securityAlert");
    if (!modal) return;

    const dialog = modal.querySelector(".alert-content");
    const closeBtn = modal.querySelector(".alert-close");
    const actionBtn = modal.querySelector(".alert-btn");
    const previousOverflow = document.body.style.overflow;
    const previousFocus = document.activeElement;

    document.body.style.overflow = "hidden";
    (closeBtn || dialog || modal).focus({ preventScroll: true });

    function closeModal() {
        if (modal.hidden) return;
        modal.hidden = true;
        modal.style.display = "none";
        document.body.style.overflow = previousOverflow;
        if (previousFocus && typeof previousFocus.focus === "function") {
            previousFocus.focus({ preventScroll: true });
        }
        modal.removeEventListener("keydown", handleKeydown);
    }

    function handleKeydown(event) {
        if (event.key === "Escape") {
            event.preventDefault();
            closeModal();
            return;
        }
        if (event.key !== "Tab") return;

        const focusable = [...modal.querySelectorAll(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )].filter(element => element.getClientRects().length > 0);
        if (!focusable.length) {
            event.preventDefault();
            modal.focus();
            return;
        }
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    }

    closeBtn?.addEventListener("click", closeModal);
    actionBtn?.addEventListener("click", closeModal);
    modal.addEventListener("click", event => {
        if (event.target === modal) closeModal();
    });
    modal.addEventListener("keydown", handleKeydown);
});

// Hide sector-page service badges automatically after the shared 20-day window.
document.querySelectorAll('.service-item[data-new-since] .service-new-label').forEach(label => {
    const card = label.closest('.service-item');
    const value = card ? card.dataset.newSince : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        label.hidden = true;
        return;
    }
    const [year, month, day] = value.split('-').map(Number);
    const addedAt = Date.UTC(year, month - 1, day);
    const parsed = new Date(addedAt);
    const validDate = parsed.getUTCFullYear() === year &&
        parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
    const isNew = validDate && addedAt <= Date.now() &&
        Date.now() < addedAt + 20 * 24 * 60 * 60 * 1000;
    label.hidden = !isNew;
});
