// Minimal runtime replacing the dashboard host: data store, calcs, drawings.
(function () {
  const RAW = window.__CS_DATA;
  const DATA = {};
  for (const [k, v] of Object.entries(RAW)) {
    DATA[k] = v.cols ? v.rows.map(r => { const o = {}; v.cols.forEach((c, i) => o[c] = r[i]); return o; }) : v;
  }
  const calcs = {}, cache = {}, draws = {};
  const visible = el => !el.closest('[hidden]');
  window.dash = {
    colors: ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)'],
    data(id) {
      if (DATA[id]) return {status: 'ok', data: DATA[id], columns: Object.keys(DATA[id][0] || {})};
      if (calcs[id]) {
        if (!(id in cache)) cache[id] = calcs[id].fn(...calcs[id].inputs.map(i => dash.data(i).data));
        return {status: 'ok', data: cache[id]};
      }
      return {status: 'missing', data: []};
    },
    calc(id, o) { calcs[id] = o; },
    loader() {},
    onData(fn) { fn(); },
    draw(name, fn) {
      if (fn) { draws[name] = typeof fn === 'function' ? fn : (fn.update ? el => fn.update(el, fn.mount && fn.mount(el)) : () => {}); return; }
      if (!window.__csReady) return;
      document.querySelectorAll('[data-draw="' + name + '"]').forEach(el => { if (visible(el) && draws[name]) try { draws[name](el); } catch (e) { console.error(name, e); } });
    },
    refresh() {}, params: () => ({}), setParams() {}, resetParams() {},
    setLink(id) { try { history.replaceState(null, '', '#' + id); } catch (e) {} }
  };
  window.__csRunAll = function () {
    window.__csReady = true;
    Object.keys(draws).forEach(n => dash.draw(n));
  };
})();
