(function (root) {
  'use strict';

  const LINKS = [
    { href: '/', label: 'Inicio', sub: 'Panel principal', match: (p) => p === '/' },
    { href: '/inventario/', label: 'Inventario general', sub: 'Juarez · sucursales', match: (p) => p.startsWith('/inventario') },
    { href: '/chihuahua/', label: 'Chihuahua', sub: 'PLT · CVT · proveedores', match: (p) => p.startsWith('/chihuahua') },
    { href: '/criticas/', label: 'Criticas', sub: 'En definicion', match: (p) => p.startsWith('/criticas') },
    { href: '/admin/', label: 'Administracion', sub: 'Usuarios y accesos', match: (p) => p.startsWith('/admin'), adminOnly: true }
  ];

  function path() {
    const p = root.location.pathname || '/';
    return p.endsWith('/') || p === '/' ? p : `${p}/`;
  }

  function buildShell(current) {
    const nav = document.createElement('header');
    nav.id = 'appTopnav';
    nav.className = 'app-topnav';

    const left = document.createElement('div');
    left.className = 'app-topnav-left';

    const menuBtn = document.createElement('button');
    menuBtn.id = 'appMenuBtn';
    menuBtn.type = 'button';
    menuBtn.className = 'app-menu-btn';
    menuBtn.setAttribute('aria-label', 'Abrir menu');
    menuBtn.setAttribute('aria-expanded', 'false');
    menuBtn.setAttribute('aria-controls', 'appDrawer');
    menuBtn.textContent = '☰';

    const brand = document.createElement('a');
    brand.className = 'app-topnav-brand';
    brand.href = '/';
    brand.textContent = 'Servillantas';

    left.append(menuBtn, brand);

    const actions = document.createElement('div');
    actions.className = 'app-topnav-actions';
    const logout = document.createElement('button');
    logout.type = 'button';
    logout.textContent = 'Cerrar sesion';
    logout.onclick = () => root.Auth && root.Auth.signOut();
    actions.appendChild(logout);

    nav.append(left, actions);

    const backdrop = document.createElement('div');
    backdrop.id = 'appDrawerBackdrop';
    backdrop.className = 'app-drawer-backdrop';

    const drawer = document.createElement('aside');
    drawer.id = 'appDrawer';
    drawer.className = 'app-drawer';
    drawer.setAttribute('aria-label', 'Menu del sistema');
    drawer.setAttribute('aria-hidden', 'true');

    const head = document.createElement('div');
    head.className = 'app-drawer-head';
    const titleWrap = document.createElement('div');
    titleWrap.innerHTML = '<strong>Servillantas</strong><span>Sistema de operaciones</span>';
    const closeBtn = document.createElement('button');
    closeBtn.id = 'appDrawerClose';
    closeBtn.type = 'button';
    closeBtn.className = 'app-drawer-close';
    closeBtn.setAttribute('aria-label', 'Cerrar menu');
    closeBtn.textContent = '✕';
    head.append(titleWrap, closeBtn);

    const list = document.createElement('nav');
    list.className = 'shell-nav';
    const items = [];
    for (const item of LINKS) {
      const a = document.createElement('a');
      a.href = item.href;
      a.innerHTML = `${item.label}<small>${item.sub}</small>`;
      if (item.match(current)) a.classList.add('active');
      if (item.adminOnly) a.hidden = true;
      list.appendChild(a);
      items.push({ el: a, item });
    }

    const foot = document.createElement('div');
    foot.className = 'shell-side-foot';
    const account = document.createElement('a');
    account.className = 'shell-btn';
    account.href = '/cuenta/';
    account.textContent = 'Mi cuenta';
    if (current.startsWith('/cuenta')) account.classList.add('active');
    const drawerLogout = document.createElement('button');
    drawerLogout.type = 'button';
    drawerLogout.textContent = 'Cerrar sesion';
    drawerLogout.onclick = () => root.Auth && root.Auth.signOut();
    foot.append(account, drawerLogout);

    drawer.append(head, list, foot);

    const setOpen = (open) => {
      drawer.classList.toggle('open', open);
      backdrop.classList.toggle('open', open);
      drawer.setAttribute('aria-hidden', String(!open));
      menuBtn.setAttribute('aria-expanded', String(open));
    };

    menuBtn.addEventListener('click', () => setOpen(!drawer.classList.contains('open')));
    closeBtn.addEventListener('click', () => setOpen(false));
    backdrop.addEventListener('click', () => setOpen(false));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && drawer.classList.contains('open')) setOpen(false);
    });

    document.body.prepend(backdrop, drawer, nav);
    document.body.classList.add('has-app-topnav');

    return { items };
  }

  async function mountTopNav(options = {}) {
    if (document.getElementById('appTopnav')) return null;
    const current = path();
    const { items } = buildShell(current);

    if (!root.Auth) return null;
    const auth = options.auth || await root.Auth.requireAuth({ page: options.page || current });
    if (!auth) return null;

    const role = auth.profile.role;
    for (const { el, item } of items) {
      if (item.adminOnly) {
        el.hidden = role !== 'super_admin';
      } else if (item.href !== '/') {
        el.hidden = !root.Auth.canOpen(role, item.href);
      }
    }
    return auth;
  }

  root.AppNav = Object.freeze({ mountTopNav, LINKS });
})(typeof window === 'undefined' ? globalThis : window);
