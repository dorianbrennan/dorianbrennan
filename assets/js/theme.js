// Persist only a deliberate theme choice; otherwise follow system appearance.
(() => {
    'use strict';
    const root = document.documentElement;
    const system = matchMedia('(prefers-color-scheme: dark)');
    const toggle = document.getElementById('themeToggle');
    const valid = value => value === 'light' || value === 'dark' ? value : null;
    const read = () => {
        try { return valid(localStorage.getItem('theme')); } catch { return null; }
    };
    let choice = read();
    const theme = () => choice || (system.matches ? 'dark' : 'light');
    const images = [...document.querySelectorAll('[data-light][data-dark]')];
    function apply() {
        const current = theme();
        root.dataset.theme = current;
        let meta = document.querySelector('meta[name="theme-color"]');
        if (!meta) {
            meta = document.createElement('meta');
            meta.name = 'theme-color';
            document.head.append(meta);
        }
        meta.content = current === 'dark' ? '#141f30' : '#f5f7fb';
        if (toggle) {
            toggle.textContent = current === 'dark' ? '☀' : '☾';
            toggle.setAttribute('aria-label', 'Switch to ' + (current === 'dark' ? 'light' : 'dark') + ' mode');
        }
        for (const img of images) {
            const source = img.dataset[current];
            if (source && img.getAttribute('src') !== source) img.setAttribute('src', source);
            const full = img.dataset[current + 'Full'];
            if (full) img.dataset.imageFull = full;
        }
    }
    let pulseTimer;
    toggle?.addEventListener('click', () => {
        choice = theme() === 'dark' ? 'light' : 'dark';
        try { localStorage.setItem('theme', choice); } catch {}
        apply();
        toggle.classList.add('pulse');
        clearTimeout(pulseTimer);
        pulseTimer = setTimeout(() => toggle.classList.remove('pulse'), 600);
    });
    system.addEventListener('change', () => { if (!choice) apply(); });
    window.addEventListener('storage', event => {
        if (event.key === 'theme' || event.key === null) {
            choice = read();
            apply();
        }
    });
    // Maintain the measured nav height for older layouts; avoid viewport resize churn.
    const nav = document.querySelector('nav');
    if (nav) {
        const sync = () => {
            const height = Math.ceil(nav.getBoundingClientRect().height) + 'px';
            if (root.style.getPropertyValue('--nav-height') !== height) {
                root.style.setProperty('--nav-height', height);
            }
        };
        sync();
        if ('ResizeObserver' in window) new ResizeObserver(sync).observe(nav);
        else window.addEventListener('resize', sync);
    }
    apply();
})();
