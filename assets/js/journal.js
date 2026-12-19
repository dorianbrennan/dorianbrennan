(() => {
    const feed = document.getElementById('journal-feed');
    const more = document.querySelector('.journal-more-button');
    const status = document.getElementById('journal-status');
    const posts = [...document.querySelectorAll('#journal-older [data-url]')]
        .map((post) => ({...post.dataset}));
    if (!feed || !more || !posts.length) return;

    let offset = 0;
    let loading = false;

    const element = (tag, className, text) => {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text) node.textContent = text;
        return node;
    };

    const loadPost = async (post) => {
        const url = new URL(post.url, location.href);
        if (url.origin !== location.origin) throw new Error('Invalid post address');
        const response = await fetch(url, {mode: 'same-origin'});
        if (!response.ok) throw new Error('Post unavailable');
        // Template parsing is inert: images only load when the article is appended.
        const page = document.createElement('template');
        page.innerHTML = await response.text();
        const content = page.content.querySelector('.post-content');
        if (!content) throw new Error('Post content not found');
        const article = element('article', 'journal-post');
        const time = element('time', 'eyebrow', post.dateLabel);
        const heading = element('h2', '', post.title);
        const permalink = element('a', 'editorial-link journal-permalink', 'Permalink');
        heading.id = post.id;
        article.setAttribute('aria-labelledby', post.id);
        time.dateTime = post.date;
        permalink.href = url;
        permalink.setAttribute('aria-label', 'Permalink for ' + post.title);
        content.className = 'journal-content reading-copy';
        content.querySelectorAll('img').forEach((image) => {
            image.loading = 'lazy';
            image.decoding = 'async';
        });
        article.append(time, heading, content, permalink);
        return article;
    };

    const loadNext = async (manual) => {
        if (loading || offset >= posts.length) return;
        loading = true;
        observer?.unobserve(more);
        more.setAttribute('aria-disabled', 'true');
        more.textContent = 'Loading older posts…';
        let succeeded = false;
        try {
            const next = posts.slice(offset, offset + 2);
            const articles = await Promise.all(next.map(loadPost));
            const focusHeading = manual || document.activeElement === more;
            feed.append(...articles);
            offset += articles.length;
            if (focusHeading) {
                const heading = articles[0].querySelector('h2');
                heading.tabIndex = -1;
                heading.focus();
            }
            if (manual) status.textContent = articles.length === 1 ? 'Loaded one older post.' : 'Loaded two older posts.';
            more.textContent = 'Load older posts';
            succeeded = true;
        } catch {
            more.textContent = 'Retry loading older posts';
            status.textContent = 'Older posts could not load. Retry or use Post archive.';
        } finally {
            loading = false;
            more.removeAttribute('aria-disabled');
            if (offset >= posts.length) {
                observer?.disconnect();
                more.hidden = true;
            } else if (succeeded) {
                observer?.observe(more);
            }
        }
    };

    const observer = 'IntersectionObserver' in window ? new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting && document.activeElement !== more) loadNext(false);
    }, {rootMargin: '0px 0px 240px 0px'}) : null;
    more.hidden = false;
    more.addEventListener('click', () => loadNext(true));
    observer?.observe(more);
})();
