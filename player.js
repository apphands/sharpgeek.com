function addFullscreen(game, frame) {
  function control(label, className, path) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'screen-control ' + className;
    button.title = label;
    button.setAttribute('aria-label', label);
    button.innerHTML = `<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
    return button;
  }

  const expand = control('Full screen', 'expand-game', 'M14 4h6v6M20 4l-6 6M10 20H4v-6M4 20l6-6');
  const exit = control('Exit full screen', 'exit-game-view', 'M20 10h-6V4M14 10l6-6M4 14h6v6M10 14l-6 6');

  game.querySelector('.close').before(expand);
  game.append(exit);

  expand.addEventListener('click', async () => {
    try {
      await game.requestFullscreen();
    } catch {
      // Keep the current hand on browsers without element fullscreen.
      game.classList.add('expanded');
    }
    frame.focus({ preventScroll: true });
  });

  exit.addEventListener('click', async () => {
    if (document.fullscreenElement === game) await document.exitFullscreen();
    game.classList.remove('expanded');
    expand.focus({ preventScroll: true });
  });
}

let player;
function syncButtons() {
  for (const button of document.querySelectorAll('[data-game]')) {
    const active = button.dataset.title === player?.getAttribute('aria-label');
    button.textContent = active ? 'Show game' : 'Play Now';
  }
}

function openGame(button) {
  const title = button.dataset.title;
  if (player?.getAttribute('aria-label') === title) {
    player.querySelector('iframe').focus({ preventScroll: true });
    return;
  }
  if (player && !confirm('Close ' + player.getAttribute('aria-label') + ' and start ' + title + '?')) return;
  player?.querySelector('.close').click();

  const panel = document.createElement('section');
  panel.className = 'game-window';
  panel.setAttribute('aria-label', title);
  panel.innerHTML = `<div class="game-bar">
    <span></span>
    <button class="close" aria-label="Close game">×</button>
  </div>`;
  const bar = panel.querySelector('.game-bar');
  bar.querySelector('span').textContent = title;
  const frame = document.createElement('iframe');
  frame.title = title;
  frame.allow = 'fullscreen; autoplay';
  frame.src = new URL(button.dataset.game, location.href).href;
  panel.append(frame);
  addFullscreen(panel, frame);
  document.body.append(panel);
  player = panel;
  syncButtons();
  frame.focus({ preventScroll: true });

  function move(x, y) {
    panel.style.left = Math.max(0, Math.min(x, innerWidth - panel.offsetWidth)) + 'px';
    panel.style.top = Math.max(0, Math.min(y, innerHeight - panel.offsetHeight)) + 'px';
    panel.style.right = panel.style.bottom = 'auto';
  }
  bar.onpointerdown = event => {
    if (event.target.closest('button') || event.button !== 0) return;
    const dx = event.clientX - panel.offsetLeft;
    const dy = event.clientY - panel.offsetTop;
    bar.setPointerCapture(event.pointerId);
    bar.onpointermove = e => move(e.clientX - dx, e.clientY - dy);
  };
  bar.onlostpointercapture = () => { bar.onpointermove = null; };
  function constrain() {
    if (panel.style.left && !panel.matches(':fullscreen, .expanded')) move(panel.offsetLeft, panel.offsetTop);
  }
  const observer = new ResizeObserver(constrain);
  observer.observe(panel);
  window.addEventListener('resize', constrain);
  bar.querySelector('.close').onclick = () => {
    observer.disconnect();
    window.removeEventListener('resize', constrain);
    panel.remove();
    player = null;
    syncButtons();
    if (button.isConnected) button.focus({ preventScroll: true });
  };
}

// Devlog posts are tagged by game on /devlog/ (data-tags). /devlog/#Tag shows one game's posts,
// and each game's page lists its own.
const tagsOf = card => card.dataset.tags.split(' ');
let devlogCards;
function loadDevlog() {
  devlogCards ??= fetch('/devlog/').then(async response => {
    if (!response.ok) throw new Error();
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
    return [...doc.querySelectorAll('.devlog-card[data-tags]')];
  }).catch(() => {
    devlogCards = null;
    return [];
  });
  return devlogCards;
}

function filterDevlog() {
  const filter = document.querySelector('.devlog-filter');
  if (!filter) return;
  const cards = [...document.querySelectorAll('.devlog-card[data-tags]')];
  const tags = [...new Set(cards.flatMap(tagsOf))];
  const wanted = location.hash.slice(1).toLowerCase();
  const chosen = tags.find(tag => tag.toLowerCase() === wanted);
  for (const card of cards) card.hidden = Boolean(chosen) && !tagsOf(card).includes(chosen);
  if (!filter.children.length) {
    for (const tag of ['', ...tags]) {
      const link = document.createElement('a');
      link.href = '/devlog/' + (tag && '#' + tag);
      link.dataset.siteLink = '';
      link.dataset.tag = tag;
      link.textContent = tag ? '#' + tag : 'All';
      filter.append(link);
    }
    filter.hidden = false;
  }
  for (const link of filter.children) {
    if (link.dataset.tag === (chosen || '')) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
}

async function fillGameDevlog() {
  const section = document.querySelector('[data-devlog-tag]');
  if (!section?.hidden) return;
  const cards = (await loadDevlog()).filter(card => tagsOf(card).includes(section.dataset.devlogTag));
  if (!cards.length || !section.hidden) return;
  section.querySelector('.devlog-list').append(...cards.map(card => {
    const copy = document.importNode(card, true);
    const heading = document.createElement('h3');
    const title = copy.querySelector('h2');
    heading.append(...title.childNodes);
    title.replaceWith(heading);
    return copy;
  }));
  section.hidden = false;
}

// The home page's "Updated" dates are the newest What's new dates on the games' own pages.
function fillUpdated() {
  for (const span of document.querySelectorAll('[data-updated]:empty')) {
    fetch(span.dataset.updated).then(async response => {
      if (!response.ok) return;
      const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
      const newest = doc.querySelector('.whats-new time');
      if (newest) span.textContent = ' · Updated ' + newest.textContent;
    }).catch(() => {});
  }
}

function refreshPage() {
  filterDevlog();
  fillGameDevlog();
  fillUpdated();
}
refreshPage();

// Only replace site content. Moving the iframe would restart Unity.
const pages = new Map();
function rememberPage(doc, path) {
  pages.set(path, {
    nodes: ['header', 'main', 'footer'].map(tag => doc.body.querySelector(':scope > ' + tag)),
    title: doc.title,
    className: doc.body.className,
    description: doc.querySelector('meta[name="description"]')?.content || ''
  });
}
let currentPath = location.pathname;
rememberPage(document, currentPath);
let navigation = 0;
async function navigate(url, push) {
  const id = ++navigation;
  if (currentPath === url.pathname) {
    if (push && url.href !== location.href) history.pushState(null, '', url);
    refreshPage();
    return;
  }
  if (!pages.has(url.pathname)) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error();
      const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
      if (!['header', 'main', 'footer'].every(tag => doc.body.querySelector(':scope > ' + tag))) throw new Error();
      rememberPage(doc, url.pathname);
    } catch {
      if (id === navigation && confirm('Could not load this page. Leave the game and retry?')) location.assign(url.href);
      return;
    }
  }
  if (id !== navigation) return;
  const page = pages.get(url.pathname);
  if (push) history.pushState(null, '', url);
  pages.get(currentPath).nodes.forEach((node, index) => node.replaceWith(page.nodes[index]));
  currentPath = url.pathname;
  document.title = page.title;
  document.body.className = page.className;
  const description = document.querySelector('meta[name="description"]');
  if (description) description.content = page.description;
  syncButtons();
  refreshPage();
  if (push) window.scrollTo(0, 0);
}

document.addEventListener('click', event => {
  const copy = event.target.closest('[data-copy-trail]');
  if (copy) {
    const form = copy.form;
    if (!form.reportValidity()) return;
    const url = new URL(copy.dataset.copyTrail || form.action, location.href);
    for (const [key, value] of new FormData(form)) {
      if (value !== '') url.searchParams.set(key, value);
    }
    const result = form.querySelector('.trail-share-result');
    const link = result.querySelector('a');
    link.href = url.href;
    link.textContent = url.href;
    link.hidden = false;
    const message = result.firstElementChild;
    message.textContent = 'Copy this link. ';
    navigator.clipboard?.writeText(url.href).then(() => {
      if (link.href === url.href) message.textContent = 'Link copied. ';
    }).catch(() => {});
    return;
  }
  const button = event.target.closest('[data-game]');
  if (button) return openGame(button);
  const link = event.target.closest('a[data-site-link], a.game-details, body.detail > header a');
  if (!link || event.defaultPrevented || event.button !== 0 ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const url = new URL(link.href);
  if (url.origin !== location.origin) return;
  // Without a game to keep running, only links within this page (a devlog filter) are handled here.
  if (!player && url.pathname !== currentPath) return;
  event.preventDefault();
  navigate(url, true);
});
window.addEventListener('popstate', () => navigate(new URL(location.href), false));
