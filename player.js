function addFullscreen(game, frame) {
  function control(label, className, path) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'screen-control ' + className;
    button.title = label;
    button.setAttribute('aria-label', label);
    button.innerHTML = `<svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`;
    game.append(button);
    return button;
  }

  const expand = control('Full screen', 'expand-game', 'M14 4h6v6M20 4l-6 6M10 20H4v-6M4 20l6-6');
  const exit = control('Exit full screen', 'exit-game-view', 'M20 10h-6V4M14 10l6-6M4 14h6v6M10 14l-6 6');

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
    if (player.classList.contains('collapsed')) player.querySelector('.minimize').click();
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
    <button class="minimize" aria-label="Minimize game">−</button>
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

  const minimize = bar.querySelector('.minimize');
  minimize.onclick = () => {
    const small = panel.classList.toggle('collapsed');
    minimize.textContent = small ? '□' : '−';
    minimize.setAttribute('aria-label', small ? 'Restore game' : 'Minimize game');
    frame.inert = small;
  };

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
  if (currentPath === url.pathname) return;
  if (!pages.has(url.pathname)) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error();
      const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
      if (!doc.querySelector('[data-game]') || !doc.querySelector('footer')) throw new Error();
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
  if (push) window.scrollTo(0, 0);
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-game]');
  if (button) return openGame(button);
  const link = event.target.closest('a.game-details, body.detail > header a');
  if (!link || !player || event.defaultPrevented || event.button !== 0 ||
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  navigate(new URL(link.href), true);
});
window.addEventListener('popstate', () => navigate(new URL(location.href), false));
