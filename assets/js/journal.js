(() => {
    const feed = document.getElementById('journal-feed');
    const more = document.querySelector('.journal-more-button');
    const status = document.getElementById('journal-status');
    const posts = [...document.querySelectorAll('template[data-journal-post]')];
    if (!feed || !more || !posts.length) return;

    const loadNext = (manual) => {
        const next = posts.splice(0, 2);
        if (!next.length) return;
        const batch = document.createDocumentFragment();
        next.forEach((post) => {
            batch.append(post.content);
            post.remove();
        });
        const heading = batch.querySelector('.journal-post h2');
        feed.append(batch);
        if (manual && heading) {
            heading.tabIndex = -1;
            heading.focus();
        }
        if (manual) status.textContent = next.length === 1 ? 'Loaded one older post.' : 'Loaded two older posts.';
        if (!posts.length) {
            observer?.disconnect();
            more.hidden = true;
        }
    };

    const observer = 'IntersectionObserver' in window ? new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting && document.activeElement !== more) loadNext(false);
    }, { rootMargin: '0px 0px 240px 0px' }) : null;
    more.hidden = false;
    more.addEventListener('click', () => loadNext(true));
    observer?.observe(more);
})();
