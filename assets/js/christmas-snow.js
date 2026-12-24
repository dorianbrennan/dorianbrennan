// Annual snowfall from 22 December through Boxing Day, Australia/Sydney.
(() => {
    'use strict';

    const sydney = new Intl.DateTimeFormat('en-AU', {
        timeZone: 'Australia/Sydney',
        year: 'numeric', month: 'numeric', day: 'numeric',
        hour: 'numeric', minute: 'numeric', second: 'numeric',
        hourCycle: 'h23'
    });
    const parts = (time) => Object.fromEntries(
        sydney.formatToParts(time).filter(p => p.type !== 'literal').map(p => [p.type, Number(p.value)])
    );
    const midnight = (year, day) => {
        // Calculate the Sydney offset on the actual December date rather
        // than using the visitor's timezone or a hard-coded DST offset.
        const utc = Date.UTC(year, 11, day);
        const p = parts(utc);
        const localAsUTC = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
        return utc - (localAsUTC - utc);
    };
    const season = (now) => {
        const year = parts(now).year;
        const start = midnight(year, 22);
        const end = midnight(year, 27);
        return {
            active: now >= start && now < end,
            next: now < start ? start : now < end ? end : midnight(year + 1, 22)
        };
    };

    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let layer = null;
    let style = null;
    let timer;
    const remove = () => {
        layer?.remove();
        style?.remove();
        layer = style = null;
    };

    const update = () => {
        const now = Date.now();
        const current = season(now);
        clearTimeout(timer);
        // A browser timeout has a roughly 24-day limit. Long-lived tabs
        // recheck infrequently while snow is inactive, not on every frame.
        timer = setTimeout(update, Math.min(2147483647, Math.max(1, current.next - now)));
        if (!current.active || motion.matches || document.hidden) {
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

    motion.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    update();
})();
