// A tiny Valentine's signature on the landing page, 11–14 February in Sydney.
(() => {
    'use strict';

    const portrait = document.getElementById('profilePhoto');
    const template = document.getElementById('valentine-signature-template');
    if (!portrait || !template) return;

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
        const utc = Date.UTC(year, 1, day);
        const p = parts(utc);
        const localAsUTC = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
        return utc - (localAsUTC - utc);
    };
    let wrapper;
    let timer;
    const update = () => {
        const now = Date.now();
        const year = parts(now).year;
        const start = midnight(year, 11);
        const end = midnight(year, 15);
        const active = now >= start && now < end;
        const next = now < start ? start : active ? end : midnight(year + 1, 11);
        clearTimeout(timer);
        timer = setTimeout(update, Math.min(2147483647, Math.max(1, next - now)));

        if (active && !wrapper) {
            wrapper = document.createElement('div');
            wrapper.className = 'valentine-portrait';
            portrait.before(wrapper);
            wrapper.append(portrait, template.content.cloneNode(true));
        } else if (!active && wrapper) {
            wrapper.before(portrait);
            wrapper.remove();
            wrapper = null;
        }
    };
    document.addEventListener('visibilitychange', update);
    update();
})();
