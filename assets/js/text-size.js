// Native disclosure and radio controls; the choice affects reading text only.
(() => {
    'use strict';
    const root = document.documentElement;
    const control = document.querySelector('[data-text-size]');
    if (!control) return;
    const summary = control.querySelector('summary');
    const options = [...control.querySelectorAll('input')];
    const valid = value => options.some(input => input.value === value) ? value : 'default';
    const read = () => { try { return valid(localStorage.getItem('reading-size')); } catch { return valid(root.dataset.readingSize); } };
    const apply = value => {
        const size = valid(value);
        root.dataset.readingSize = size;
        for (const option of options) option.checked = option.value === size;
    };
    const close = (restoreFocus = false) => {
        control.open = false;
        if (restoreFocus) summary.focus();
    };
    apply(read());
    control.hidden = false;
    control.addEventListener('change', event => {
        if (!options.includes(event.target)) return;
        apply(event.target.value);
        try { localStorage.setItem('reading-size', event.target.value); } catch {}
        // Keep the menu open so the reader can compare sizes, including with arrow keys.
    });
    document.addEventListener('pointerdown', event => {
        if (control.open && !control.contains(event.target)) close();
    });
    control.addEventListener('keydown', event => {
        if (event.key === 'Escape' && control.open) { event.preventDefault(); close(true); }
    });
    control.addEventListener('focusout', event => {
        if (event.relatedTarget && !control.contains(event.relatedTarget)) close();
    });
    window.addEventListener('storage', event => {
        if (event.key === 'reading-size' || event.key === null) apply(read());
    });
})();
