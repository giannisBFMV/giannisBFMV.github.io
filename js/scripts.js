document.querySelectorAll('[data-up]').forEach((h) => {
  const t = h.textContent.trim().split(/\s+/);
  h.textContent = '';
  t.forEach((w, i) => {
    const o = document.createElement('span'),
      s = document.createElement('span');
    o.className = 'up';
    s.style.setProperty('--i', i);
    s.textContent = w;
    o.append(s);
    h.append(o, i < t.length - 1 ? ' ' : '');
  });
});
{
  const root = document.documentElement,
    calm = matchMedia('(prefers-reduced-motion: reduce)');
  // mode: dark unless the visitor chose otherwise
  const sync = () =>
    document.querySelectorAll('[data-mode]').forEach((b) => {
      const t = root.dataset.theme == 'dark' ? 'White mode' : 'Dark mode';
      b.querySelector('span').textContent = t;
    }) ||
    document
      .querySelector('meta[name=theme-color]')
      ?.setAttribute('content', root.dataset.theme == 'dark' ? '#121016' : '#f6f5f8');
  const flip = () => {
    root.dataset.theme = root.dataset.theme == 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem('theme', root.dataset.theme);
    } catch {}
    sync();
  };
  document.querySelectorAll('[data-mode]').forEach((b) =>
    b.addEventListener('click', () => {
      if (!document.startViewTransition || calm.matches) return flip();
      const r = b.getBoundingClientRect(),
        x = r.left + r.width / 2,
        y = r.top + r.height / 2,
        R = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      document
        .startViewTransition(flip)
        .ready.then(() =>
          root.animate(
            { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${R}px at ${x}px ${y}px)`] },
            {
              duration: 550,
              easing: 'cubic-bezier(.4,0,.2,1)',
              pseudoElement: '::view-transition-new(root)',
            },
          ),
        )
        .catch(() => {});
    }),
  );
  sync();
  document.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-copy]');
    if (!b) return;
    let ok = true;
    try {
      await navigator.clipboard.writeText(b.dataset.copy);
    } catch {
      const a = document.createElement('textarea');
      a.value = b.dataset.copy;
      document.body.append(a);
      a.select();
      ok = document.execCommand('copy');
      a.remove();
    }
    b.textContent = ok ? 'Copied' : 'Press Ctrl+C';
    clearTimeout(b._t);
    b._t = setTimeout(() => (b.textContent = 'Copy'), 1600);
  });
  document.querySelectorAll('[data-print]').forEach((b) => b.addEventListener('click', () => print()));
  // current section in the navigation
  const links = [...document.querySelectorAll('[data-spy] a[href^="#"]')],
    map = new Map(links.map((a) => [document.querySelector(a.hash), a]));
  const spy = new IntersectionObserver(
    (es) =>
      es.forEach((e) => {
        if (e.isIntersecting)
          links.forEach((a) =>
            a == map.get(e.target)
              ? a.setAttribute('aria-current', 'true')
              : a.removeAttribute('aria-current'),
          );
      }),
    { rootMargin: '-30% 0px -65% 0px' },
  );
  map.forEach((a, s) => s && spy.observe(s));
}
{
  // project cards stack: the one underneath steps back
  const J = [...document.querySelectorAll('.job')];
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
    MO.add(document.querySelector('.deck'), () =>
      J.forEach((j, i) => {
        const n = J[i + 1];
        if (!n) return;
        const a = j.getBoundingClientRect(),
          b = n.getBoundingClientRect();
        j.style.setProperty(
          '--k',
          innerWidth > 900 ? MO.clamp(1 - (b.top - a.top) / a.height).toFixed(4) : 0,
        );
      }),
    );

  // the header turns solid once the page scrolls past the 3D story
  const top = document.querySelector('.top'),
    story = document.querySelector('.story');
  const head = () => top.classList.toggle('solid', story.getBoundingClientRect().bottom < 76);
  addEventListener('scroll', head, { passive: true });
  addEventListener('resize', head);
  head();

  // years at Threenitas, counted from September 2021
  const now = new Date();
  document.querySelector('#years').textContent =
    now.getFullYear() - 2021 - (now.getMonth() < 8 ? 1 : 0) + '+';
  document.querySelector('#year').textContent = now.getFullYear();
}

// command menu: Ctrl K, Cmd K or /
{
  const box = document.querySelector('.palette'),
    input = box.querySelector('input'),
    list = box.querySelector('ul'),
    none = box.querySelector('p'),
    key = document.querySelector('.key');
  const go = (h) => () => {
      location.hash = h;
      document.querySelector(h).scrollIntoView();
    },
    site = (u) => () => open(u, '_blank', 'noopener'),
    press = (s) => () => document.querySelector(s).click();
  const commands = [
    ['Go to CMS platforms', go('#cms')],
    ['Go to Front-end', go('#front-end')],
    ['Go to Web analytics', go('#analytics')],
    ['Go to About', go('#about')],
    ['Go to Selected work', go('#work')],
    ['Go to Skills', go('#skills')],
    ['Go to Education', go('#education')],
    ['Go to Interests', go('#interests')],
    ['Go to Contact', go('#contact')],
    ['Switch between dark and white mode', press('[data-mode]')],
    ['Copy email address', press('[data-copy]')],
    ['Open GitHub', site('https://github.com/giannisBFMV')],
    ['Open LinkedIn', site('https://www.linkedin.com/in/john-efthimiou-516103243/')],
    ['Print or save CV', () => print()],
  ];
  let shown = [],
    at = 0;
  const pick = (i) => {
    const o = list.children;
    if (!o.length) return input.removeAttribute('aria-activedescendant');
    at = (i + o.length) % o.length;
    [...o].forEach((e, j) => e.setAttribute('aria-selected', j == at));
    input.setAttribute('aria-activedescendant', o[at].id);
    o[at].scrollIntoView({ block: 'nearest' });
  };
  const run = (i) => {
    const c = shown[i];
    if (c) {
      box.close();
      c[1]();
    }
  };
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    shown = commands.filter((c) => c[0].toLowerCase().includes(q));
    list.replaceChildren(
      ...shown.map((c, i) => {
        const li = document.createElement('li');
        li.id = 'cmd-' + i;
        li.role = 'option';
        li.textContent = c[0];
        li.addEventListener('click', () => run(i));
        return li;
      }),
    );
    none.hidden = shown.length > 0;
    pick(0);
  };
  const show = () => {
    if (box.open) return;
    input.value = '';
    draw();
    box.showModal();
  };
  input.addEventListener('input', draw);
  input.addEventListener('keydown', (e) => {
    const d = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (d) {
      e.preventDefault();
      pick(at + d);
    } else if (e.key == 'Enter') {
      e.preventDefault();
      run(at);
    }
  });
  box.addEventListener('click', (e) => {
    if (e.target == box) box.close();
  });
  document.addEventListener('keydown', (e) => {
    const typing = e.target.closest?.('input, textarea, select');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() == 'k') {
      e.preventDefault();
      show();
    } else if (e.key == '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      show();
    }
  });
  if (/Mac|iPhone|iPad/.test(navigator.platform)) key.textContent = '⌘ K';
  key.addEventListener('click', show);
}
