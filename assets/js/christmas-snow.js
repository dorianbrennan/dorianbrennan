// Christmas Eve and Christmas Day 2026, Australia/Sydney (AEDT).
(() => {
    'use strict';

    const start = Date.parse('2026-12-24T00:00:00+11:00');
    const end = Date.parse('2026-12-26T00:00:00+11:00');
    const now = Date.now();
    if (now < start || now >= end) return;

    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let layer = null;
    let style = null;
    const remove = () => {
        layer?.remove();
        style?.remove();
        layer = style = null;
    };

    const update = () => {
        if (Date.now() >= end || motion.matches || document.hidden) {
            remove();
            return;
        }
        if (layer) return;

        style = document.createElement('style');
        style.textContent = `
            #christmas-snow {
                position: fixed;
                inset: 0;
                overflow: hidden;
                pointer-events: none;
                z-index: 90;
                color: #809ab9;
            }
            :root[data-theme="dark"] #christmas-snow { color: #e2efff; }
            @media (prefers-color-scheme: dark) {
                :root:not([data-theme]) #christmas-snow { color: #e2efff; }
            }
            #christmas-snow span {
                position: absolute;
                top: 0;
                width: var(--size);
                height: var(--size);
                border-radius: 50%;
                background: currentColor;
                animation: christmas-fall linear infinite;
            }
            @keyframes christmas-fall {
                from { transform: translate3d(0, -8px, 0); }
                to { transform: translate3d(var(--drift), calc(100dvh + 8px), 0); }
            }
            @media (prefers-reduced-motion: reduce), print {
                #christmas-snow { display: none; }
            }
        `;
        document.head.append(style);

        layer = document.createElement('div');
        layer.id = 'christmas-snow';
        layer.setAttribute('aria-hidden', 'true');
        const count = Math.min(50, Math.max(26, Math.round(innerWidth / 25)));
        for (let i = 0; i < count; i++) {
            const flake = document.createElement('span');
            const duration = 8 + Math.random() * 10;
            flake.style.left = ((i + Math.random()) / count * 100) + '%';
            flake.style.setProperty('--size', (2 + Math.random() * 4) + 'px');
            flake.style.setProperty('--drift', (-28 + Math.random() * 56) + 'px');
            flake.style.opacity = String(0.38 + Math.random() * 0.37);
            flake.style.animationDuration = duration + 's';
            flake.style.animationDelay = (-Math.random() * duration) + 's';
            layer.append(flake);
        }
        document.body.append(layer);
    };

    const expired = () => {
        remove();
        motion.removeEventListener('change', update);
        document.removeEventListener('visibilitychange', update);
    };

    motion.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    setTimeout(expired, Math.max(0, end - Date.now()));
    update();
})();
