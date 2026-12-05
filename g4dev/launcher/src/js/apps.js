/* Apps page: all apps grid, sort, hidden apps, and favorites move mode */
(function () {
  'use strict';
  var $ = G4.$, t = G4.t, el, grid, showHidden = false;
  var EXCLUDE = /^(com\.g4dev\.home|com\.webos\.app\.home|com\.webos\.app\.quicksettings|com\.webos\.app\.hdmi\d|com\.webos\.app\.splash)$/;

  function appList() {
    var hidden = G4.cfg.hidden || [];
    var list = G4.data.apps.filter(function (a) { return a.visible && !EXCLUDE.test(a.id) && (showHidden || hidden.indexOf(a.id) < 0) && (!G4.kidsFilter || G4.kidsFilter(a.id)); });
    var sort = G4.cfg.appSort || 'custom';
    if (sort === 'name') list.sort(function (a, b) { return a.title.localeCompare(b.title); });
    else if (sort === 'recent') list.sort(function (a, b) { return (b.installTime || 0) - (a.installTime || 0); });
    else {
      var order = G4.cfg.order || [], fav = G4.cfg.favorites || [];
      var rank = function (id) { var i = order.indexOf(id); if (i >= 0) return i; var f = fav.indexOf(id); return f >= 0 ? 1000 + f : 5000; };
      list.sort(function (a, b) { return rank(a.id) - rank(b.id) || (a.systemApp - b.systemApp) || a.title.localeCompare(b.title); });
    }
    return list;
  }
  function render() {
    if (!grid) return;
    var keep = document.activeElement && grid.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    grid.innerHTML = '';
    var hidden = G4.cfg.hidden || [];
    appList().forEach(function (a) {
      var tl = G4.appTile(a.id, { cls: hidden.indexOf(a.id) >= 0 ? 'dim' : '', flag: (G4.cfg.favorites || []).indexOf(a.id) >= 0 ? '★' : '' });
      grid.appendChild(tl);
    });
    var bar = el.querySelector('.chips');
    bar.innerHTML = '';
    [['custom', t('sortCustom')], ['name', t('sortName')], ['recent', t('sortRecent')]].forEach(function (s) {
      var c = G4.h('div', 'chip' + ((G4.cfg.appSort || 'custom') === s[0] ? ' on' : ''), G4.icon('list') + G4.esc(s[1]));
      G4.f(c, function () { G4.save({ appSort: s[0] }); render(); G4.focus(bar.children[['custom', 'name', 'recent'].indexOf(s[0])]); });
      bar.appendChild(c);
    });
    var hc = G4.h('div', 'chip' + (showHidden ? ' on' : ''), G4.icon(showHidden ? 'eye' : 'eyeoff') + G4.esc(t('showHidden')) + ' (' + G4.num(hidden.length) + ')');
    G4.f(hc, function () { showHidden = !showHidden; render(); G4.focus(bar.lastChild); });
    bar.appendChild(hc);
    bar.dataset.row = 'appchips';
    el.querySelector('.psub').textContent = G4.num(appList().length) + ' • ' + t('pressOk');
    if (keep) { var k = grid.querySelector('[data-id="' + keep + '"]'); if (k) G4.focus(k, { noScroll: true }); }
  }

  // ---------- move mode (favorites order, Apple TV "jiggle") ----------
  var moving = null;
  G4.startMove = function (id) {
    var tr = G4.$('#p-home .track[data-row="favorites"]');
    if (G4.current() !== 'home' || !tr) { G4.show('home'); tr = G4.$('#p-home .track[data-row="favorites"]'); }
    var tile = tr && tr.querySelector('[data-id="' + id + '"]');
    if (!tile) return;
    moving = { id: id, tr: tr };
    document.body.classList.add('editing');
    tile.classList.add('moving');
    G4.focus(tile);
    G4.toast(t('moveHint'), 'move');
    G4.hints([['◀ ▶', t('move')], ['OK', t('done')]]);
  };
  G4.emitKey = function (e) {
    if (!moving) return false;
    var k = e.keyCode, favs = (G4.cfg.favorites || []).slice(), i = favs.indexOf(moving.id);
    if (k === 37 || k === 39) {
      var forward = (k === 39) !== (document.documentElement.dir === 'rtl');
      var j = i + (forward ? 1 : -1);
      if (i >= 0 && j >= 0 && j < favs.length) {
        favs[i] = favs[j]; favs[j] = moving.id;
        G4.cfg.favorites = favs;
        var tiles = G4.$$('.tile', moving.tr), cur = tiles[i], other = tiles[j];
        if (forward) other.after(cur); else other.before(cur);
        G4.focus(cur);
      }
      return true;
    }
    if (k === 13 || k === 461 || k === 27 || k === 38 || k === 40) {
      G4.save({ favorites: G4.cfg.favorites });
      var tile = moving.tr.querySelector('.moving'); if (tile) tile.classList.remove('moving');
      document.body.classList.remove('editing');
      moving = null;
      G4.toast(t('saved'));
      G4.hints();
      return true;
    }
    return true;
  };

  G4.on('apps', render);
  G4.on('config', render);
  G4.pages.apps = {
    init: function () {
      el = $('#p-apps');
      el.innerHTML = '<div class="scroller"><div class="ph"><div class="ptitle">' + G4.esc(t('allApps')) + '</div><div class="psub"></div><div class="chips"></div></div><div class="grid"></div></div>';
      grid = el.querySelector('.grid');
      grid.dataset.row = 'grid';
      render();
    },
    show: function () { el.querySelector('.ptitle').textContent = t('allApps'); render(); },
    first: function () { return grid && (grid._last && document.contains(grid._last) ? grid._last : grid.querySelector('.tile')); },
    hints: function () { return [['OK', t('open')], ['OK ⏱', t('addFav') + ' / ' + t('hide') + ' / ' + t('uninstall')]]; }
  };
})();
