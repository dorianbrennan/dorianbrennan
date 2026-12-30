// Small annual homepage decorations, using the calendar in Sydney.
(() => {
    'use strict';
    const portrait = document.getElementById('profilePhoto');
    if (!portrait) return;

    const sydney = new Intl.DateTimeFormat('en-AU', {
        timeZone: 'Australia/Sydney', year: 'numeric', month: 'numeric', day: 'numeric',
        hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23'
    });
    const parts = time => Object.fromEntries(sydney.formatToParts(time)
        .filter(p => p.type !== 'literal').map(p => [p.type, Number(p.value)]));
    const midnight = (year, month, day) => {
        const utc = Date.UTC(year, month - 1, day);
        // Re-evaluate at the converted instant so daylight-saving changes
        // later that same day cannot move local midnight by an hour.
        let instant = utc;
        for (let i = 0; i < 3; i++) {
            const p = parts(instant);
            const local = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
            if (local === utc) break;
            instant += utc - local;
        }
        return instant;
    };
    const season = ({month, day}) => {
        if ((month === 12 && day === 31) || (month === 1 && day === 1)) return 'new-year';
        // Anniversary of the current site's first repository commit, 12 January 2026.
        if (month === 1 && day === 12) return 'anniversary';
        if (month === 10 && day === 31) return 'halloween';
        if (month === 11) return 'jacaranda';
        return '';
    };
    const svg = (markup, size) => `<svg width="${size}" height="${size}" viewBox="0 0 48 48" aria-hidden="true" focusable="false">${markup}</svg>`;
    const spark = '<path d="M24 3v14m0 14v14M3 24h14m14 0h14M9 9l10 10m10 10 10 10M9 39l10-10m10-10 10-10" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"/>';
    const star = '<path d="M24 3L29 18 45 24 29 30 24 45 19 30 3 24 19 18Z" fill="currentColor"/>';
    const ghost = '<path d="M9 36V20a15 15 0 0 1 30 0v16l-5-4-5 5-5-5-5 5-5-5-5 4Z" fill="var(--ghost-fill)" stroke="var(--ghost-line)" stroke-width="1.7" stroke-linejoin="round"/><ellipse cx="19" cy="22" rx="2.2" ry="3" fill="#25374a"/><ellipse cx="29" cy="22" rx="2.2" ry="3" fill="#25374a"/><path d="M22 28q2 2 4 0" fill="none" stroke="#25374a" stroke-width="1.3" stroke-linecap="round"/>';
    let active = '', wrapper, layer, timer;
    const wrap = () => {
        wrapper = document.createElement('div');
        wrapper.className = 'seasonal-portrait';
        portrait.before(wrapper);
        wrapper.append(portrait);
        return wrapper;
    };
    const caption = (kind, text, mark, repeatMark = false) => {
        const c = document.createElement('span');
        c.className = 'seasonal-caption ' + kind;
        c.innerHTML = mark;
        const label = document.createElement("span");
        label.className = "seasonal-label";
        label.textContent = text;
        c.append(label);
        if (repeatMark) c.append(c.firstElementChild.cloneNode(true));
        wrap().append(c);
    };
    const makeLayer = kind => {
        layer = document.createElement('div');
        layer.className = 'seasonal-layer ' + kind;
        layer.setAttribute('aria-hidden', 'true');
        document.body.append(layer);
    };
    const ornament = (markup, x, y, size, index) => {
        const el = document.createElement('span');
        el.className = 'seasonal-ornament';
        el.style.setProperty('--x', x + '%');
        el.style.setProperty('--y', y + '%');
        el.style.setProperty('--size', size + 'px');
        el.style.setProperty('--delay', -(index * 1.73) + 's');
        el.style.setProperty('--duration', (8 + (index % 4) * 1.7) + 's');
        el.innerHTML = markup;
        layer.append(el);
    };
    const burst = (size, paletteOffset, rotation) => {
        let s = '';
        for (let i = 0; i < 12; i++) {
            const a = (i * 30 + rotation) * Math.PI / 180, r1 = 9 + i % 3, r2 = 17 + i % 2 * 4;
            const color = 'var(--firework-' + ((i + paletteOffset) % 3) + ')';
            s += `<path d="M${24 + Math.cos(a)*r1} ${24 + Math.sin(a)*r1} L${24 + Math.cos(a)*r2} ${24 + Math.sin(a)*r2}" stroke="${color}" stroke-width="1.45" stroke-linecap="round"/><circle cx="${24 + Math.cos(a)*(r2+4)}" cy="${24 + Math.sin(a)*(r2+4)}" r=".95" fill="${color}"/>`;
        }
        return svg(s, size);
    };
    const petal = (size, color, rotation, blossom) => {
        let s = '';
        if (blossom) {
            for (let i = 0; i < 5; i++) s += `<path d="M24 25C16 23 9 17 13 12C17 7 25 9 27 19C27 22 26 24 24 25Z" transform="rotate(${72*i} 24 24)" fill="${color}" opacity=".87"/>`;
            s += '<circle cx="24" cy="24" r="2" fill="#dfc7f1"/>';
        } else {
            s = `<path d="M24 40C12 29 8 17 16 9C23 2 36 8 35 21C34 31 28 35 24 40Z" fill="${color}"/><path d="M24 39c0-10 1-17 5-24" fill="none" stroke="var(--petal-detail)" stroke-opacity=".28" stroke-width="1.2"/>`;
        }
        return svg(`<g transform="rotate(${rotation} 24 24)">${s}</g>`, size);
    };
    const render = kind => {
        if (kind === 'new-year') {
            caption(kind, 'Happy New Year', svg(spark, 14), true);
            makeLayer(kind);
            [[92,28,42,0,0],[86,56,54,1,10],[95,69,28,2,7],[79,71,25,0,18]]
                .forEach(([x,y,z,p,r],i) => ornament(burst(z,p,r),x,y,z,i));
        } else if (kind === 'jacaranda') {
            makeLayer(kind);
            [[.5,12,12,-24,0],[54,12,11,50,0],[65,25,12,120,0],[96,13,18,10,1],[97,46,15,-35,0],[79,48,15,60,1],[91,63,11,160,0],[70,65,14,25,0],[.5,54,10,80,0],[85,83,18,24,1],[98,90,13,140,0],[72,91,11,-65,0],[1,94,10,45,0],[66,93,12,5,0]]
                .forEach(([x,y,z,r,b],i) => ornament(petal(z,'var(--petal-' + (i%3) + ')',r,b),x,y,z,i));
        } else if (kind === 'halloween') {
            const g = document.createElement('span');
            g.className = 'seasonal-ghost';
            g.setAttribute('aria-hidden','true');
            g.innerHTML = svg(ghost,35);
            wrap().append(g);
        } else if (kind === 'anniversary') {
            caption(kind, 'Another year of writing', svg(star,12));
        }
    };
    const update = () => {
        const now = Date.now(), p = parts(now);
        clearTimeout(timer);
        timer = setTimeout(update, Math.max(1, midnight(p.year,p.month,p.day+1)-now));
        const next = season(p);
        if (next === active) return;
        layer?.remove();
        layer = null;
        if (wrapper) {
            wrapper.before(portrait);
            wrapper.remove();
            wrapper = null;
        }
        active = next;
        if (active) render(active);
    };
    document.addEventListener('visibilitychange', update);
    update();
})();
