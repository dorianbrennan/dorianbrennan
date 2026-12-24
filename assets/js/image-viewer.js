(() => {
    const viewer = document.getElementById('imageViewer');
    if (typeof viewer?.showModal !== 'function') return;

    const main = document.getElementById('main');
    const enlarged = viewer.querySelector('img');
    const close = viewer.querySelector('button');
    const eligible = '.reading-copy img:not(.duo-app-title img), .editorial-portrait, .app-screenshot img';
    let opener;
    let openedWithKeyboard = false;

    function enhance(img) {
        if (img.hasAttribute('data-image-zoom') || img.closest('a, button')) return;
        img.setAttribute('data-image-zoom', '');
        img.setAttribute('role', 'button');
        const description = img.alt.trim();
        img.setAttribute('aria-label', description ? 'Enlarge image: ' + description : 'Enlarge image');
        img.setAttribute('aria-haspopup', 'dialog');
        img.setAttribute('aria-controls', viewer.id);
        img.tabIndex = 0;
    }

    main.querySelectorAll(eligible).forEach(enhance);
    const feed = document.getElementById('journal-feed');
    if (feed) {
        new MutationObserver((records) => {
            for (const record of records) {
                for (const node of record.addedNodes) {
                    if (node.nodeType !== Node.ELEMENT_NODE) continue;
                    if (node.matches(eligible)) enhance(node);
                    node.querySelectorAll(eligible).forEach(enhance);
                }
            }
        }).observe(feed, {childList: true});
    }

    function show(img, keyboard = false) {
        const src = img.dataset.imageFull || img.currentSrc || img.getAttribute('src');
        if (!src || viewer.open) return;
        opener = img;
        openedWithKeyboard = keyboard;
        enlarged.alt = img.alt;
        enlarged.src = src;
        viewer.showModal();
    }

    main.addEventListener('click', (event) => {
        if (event.target.matches('img[data-image-zoom]')) show(event.target);
    });
    main.addEventListener('keydown', (event) => {
        if ((event.key === 'Enter' || event.key === ' ') && event.target.matches('img[data-image-zoom]')) {
            event.preventDefault();
            if (!event.repeat) show(event.target, true);
        }
    });
    close.addEventListener('click', () => viewer.close());
    viewer.addEventListener('click', (event) => {
        if (event.target === viewer) viewer.close();
    });
    viewer.addEventListener('close', () => {
        enlarged.removeAttribute('src');
        // After a pointer-opened app screenshot, do not leave a keyboard-style
        // outline on the device frame. Keep focus restoration for keyboard users.
        if (opener?.matches('.app-screenshot img') && !openedWithKeyboard) {
            opener.blur();
        } else {
            opener?.focus({preventScroll: true});
        }
        opener = null;
    });
})();
