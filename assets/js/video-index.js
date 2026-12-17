(() => {
    'use strict';

    const counter = document.querySelector('[data-video-count]');
    if (!counter) return;

    const videoLinks = document.querySelectorAll(
        '.video-index-featured-media[href], .video-index-card-media[href]'
    );
    const uniquePages = new Set();

    videoLinks.forEach((link) => {
        try {
            const url = new URL(link.getAttribute('href'), document.baseURI);
            uniquePages.add(url.pathname.replace(/\\/+$/, '') || '/');
        } catch (error) {
            // Ignore malformed links; only valid watch-page URLs are counted.
        }
    });

    counter.textContent = new Intl.NumberFormat('ar-DZ').format(uniquePages.size);
})();
