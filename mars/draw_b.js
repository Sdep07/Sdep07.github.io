// ===== Berkowits drawings =====
(function () {
  const TYPE_C = { Product: '#0866ff', Service: '#0a3d91', Grow: '#73abff', Other: '#bcc0c4' };
  const msg = (el, text) => { const p = document.createElement('p'); p.className = 'z-empty'; p.textContent = text; el.replaceChildren(p); };

  // Spend split: one stacked bar with a legend
  dash.draw('b_splitbar', (el) => {
    const d = dash.data('b_split');
    Z.loadState(el, d.status);
    if (d.status !== 'ok' || !Array.isArray(d.data)) { if (d.status === 'error') msg(el, 'The spend split did not load.'); return; }
    if (!d.data.length) { msg(el, 'Nothing spent in these dates.'); return; }
    const bar = document.createElement('div'); bar.className = 'zb-stack';
    const legend = document.createElement('div'); legend.className = 'zb-stack-legend';
    d.data.forEach((r) => {
      const seg = document.createElement('div'); seg.className = 'zb-seg';
      seg.style.width = Math.max(0.5, r.share || 0) + '%'; seg.style.background = TYPE_C[r.type] || '#94a3b8';
      if ((r.share || 0) >= 9) seg.textContent = Math.round(r.share) + '%';
      bar.append(seg);
      const item = document.createElement('div'); item.className = 'zb-li';
      const dot = document.createElement('i'); dot.style.background = TYPE_C[r.type] || '#94a3b8';
      const name = document.createElement('span'); name.textContent = r.type;
      const val = document.createElement('b'); val.textContent = Z.inr(r.spend);
      val.dataset.source = 'b_split'; val.dataset.field = 'spend'; val.dataset.where = 'type=' + r.type;
      const sh = document.createElement('span'); sh.className = 'zb-muted'; sh.textContent = Z.pct(r.share);
      sh.dataset.source = 'b_split'; sh.dataset.field = 'share'; sh.dataset.where = 'type=' + r.type;
      item.append(dot, name, val, sh);
      legend.append(item);
    });
    el.replaceChildren(bar, legend);
  });

  // ROAS vs 2x target progress bar
  dash.draw('b_roasbar', (el) => {
    const TARGET_ROAS = 2;
    const d = dash.data('b_kpi');
    Z.loadState(el, d.status);
    if (d.status !== 'ok' || !Array.isArray(d.data)) return;
    const r = d.data.find((x) => x.metric === 'p_roas');
    const v = r && r.value != null ? r.value : 0;
    const pct = Math.min(100, (v / (TARGET_ROAS * 1.5)) * 100), tpos = (TARGET_ROAS / (TARGET_ROAS * 1.5)) * 100;
    const wrap = document.createElement('div'); wrap.className = 'zb-gauge';
    const fill = document.createElement('div'); fill.className = 'zb-gfill';
    fill.style.width = pct + '%'; fill.style.background = '#0866ff';
    const mark = document.createElement('div'); mark.className = 'zb-gmark'; mark.style.left = tpos + '%';
    const lab = document.createElement('div'); lab.className = 'zb-glab'; lab.style.left = tpos + '%'; lab.textContent = 'Target 2×';
    wrap.append(fill, mark, lab);
    const cap = document.createElement('p'); cap.className = 'z-note';
    cap.textContent = v >= TARGET_ROAS ? 'At or above target.' : 'Needs ' + Z.x(TARGET_ROAS - v) + ' more to reach target.';
    el.replaceChildren(wrap, cap);
  });

  // Daily spend by type: one line per type, results in the tooltip
  dash.draw('b_trend', (el) => {
    const d = dash.data('b_daily_type');
    Z.loadState(el, d.status);
    if (d.status !== 'ok' || !Array.isArray(d.data)) { if (d.status === 'error') msg(el, 'The daily trend did not load.'); return; }
    const rows = d.data;
    if (!rows.length) { msg(el, 'Nothing spent in these dates.'); return; }
    const keys = [['p_spend', 'Product'], ['s_spend', 'Service'], ['g_spend', 'Grow'], ['o_spend', 'Other']].filter(([k]) => rows.some((r) => r[k] > 0));
    const W = Math.max(280, (el.clientWidth || 620) - 20), H = 220;
    const maxY = d3.max(rows, (r) => d3.max(keys, ([k]) => r[k] || 0)) || 1;
    const y = d3.scaleLinear().domain([0, maxY * 1.1]).nice().range([H - 28, 10]);
    const ticks = y.ticks(5);
    const fmtTick = (v) => (v >= 100000 ? '₹' + (v / 100000).toFixed(1) + 'L' : v >= 1000 ? '₹' + (v / 1000).toFixed(0) + 'k' : '₹' + v);
    const left = 10 + d3.max(ticks, (t) => fmtTick(t).length) * 7;
    const x = d3.scalePoint().domain(rows.map((r) => r.day)).range([left + 16, W - 16]).padding(rows.length === 1 ? 0.5 : 0);
    const svg = d3.create('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Daily spend of Product, Service and Grow campaigns as lines');
    svg.append('g').selectAll('line').data(ticks).join('line').attr('x1', left).attr('x2', W - 8).attr('y1', y).attr('y2', y).style('stroke', 'var(--cds-chart-grid)');
    svg.append('g').selectAll('text').data(ticks).join('text').attr('class', 'z-axis').attr('x', left - 6).attr('y', (t) => y(t) + 4).attr('text-anchor', 'end').text(fmtTick);
    const every = Math.max(1, Math.ceil(rows.length / Math.max(2, Math.floor((W - left) / 64))));
    svg.append('g').selectAll('text').data(rows.filter((r, i) => i % every === 0)).join('text').attr('class', 'z-axis')
      .attr('x', (r) => x(r.day)).attr('y', H - 8).attr('text-anchor', 'middle').text((r) => d3.utcFormat('%-d %b')(new Date(r.day + 'T00:00:00Z')));
    svg.append('g').selectAll('line').data(rows).join('line').attr('x1', (r) => x(r.day)).attr('x2', (r) => x(r.day)).attr('y1', 10).attr('y2', H - 28).style('stroke', 'var(--cds-chart-grid)');
    const p = dash.params();
    const sel = rows.filter((r) => p.since && r.day >= p.since && r.day <= p.until);
    if (sel.length && sel.length < rows.length) {
      const half = rows.length > 1 ? x.step() / 2 : 20;
      const x0 = Math.max(left, x(sel[0].day) - half), x1 = Math.min(W - 8, x(sel[sel.length - 1].day) + half);
      svg.append('rect').attr('x', x0).attr('width', x1 - x0).attr('y', 10).attr('height', H - 38).attr('fill', '#e7f0ff').attr('opacity', 0.8);
    }
    const guide = svg.append('line').attr('y1', 10).attr('y2', H - 28).style('stroke', '#bcc0c4').attr('stroke-dasharray', '3 3').attr('visibility', 'hidden');
    keys.forEach(([k, label]) => {
      const c = TYPE_C[label];
      if (rows.length > 1) svg.append('path').datum(rows).attr('fill', 'none').style('stroke', c).attr('stroke-width', 2.5).attr('stroke-linejoin', 'round').attr('stroke-linecap', 'round')
        .attr('d', d3.line().x((r) => x(r.day)).y((r) => y(r[k] || 0)));
      svg.append('g').selectAll('circle').data(rows).join('circle').attr('cx', (r) => x(r.day)).attr('cy', (r) => y(r[k] || 0))
        .attr('r', rows.length > 20 ? 3.5 : 5).style('fill', c).style('stroke', '#1c2b33').attr('stroke-width', 1.2);
    });
    const box = document.createElement('div'); box.className = 'z-chartbox'; box.append(svg.node());
    const tip = document.createElement('div'); tip.className = 'z-tip'; tip.hidden = true; box.append(tip);
    svg.append('rect').attr('x', left).attr('y', 0).attr('width', W - left).attr('height', H).attr('fill', 'transparent')
      .on('mousemove', (ev) => {
        const [mx] = d3.pointer(ev);
        let best = rows[0];
        rows.forEach((r) => { if (Math.abs(x(r.day) - mx) < Math.abs(x(best.day) - mx)) best = r; });
        guide.attr('x1', x(best.day)).attr('x2', x(best.day)).attr('visibility', 'visible');
        tip.replaceChildren();
        const b = document.createElement('b'); b.textContent = Z.day(best.day); tip.append(b);
        [
          'Product: ' + Z.inr(best.p_spend) + ' → ' + Z.num(best.p_orders) + ' orders, ' + Z.inr(best.p_rev),
          'Service: ' + Z.inr(best.s_spend) + ' → ' + Z.num(best.s_leads) + ' leads + ' + Z.num(best.s_chats) + ' conversations',
          'Grow: ' + Z.inr(best.g_spend) + ' → ' + Z.num(best.g_submits) + ' AI analyses'
        ].forEach((t) => { const dv = document.createElement('div'); dv.textContent = t; tip.append(dv); });
        tip.hidden = false;
        tip.style.left = Math.min(Math.max(0, x(best.day) + 12), W - 300) + 'px'; tip.style.top = '20px';
      })
      .on('mouseleave', () => { tip.hidden = true; guide.attr('visibility', 'hidden'); });
    const legend = document.createElement('div'); legend.className = 'z-legend';
    keys.forEach(([, label]) => { const s = document.createElement('span'), dot = document.createElement('i'); dot.style.background = TYPE_C[label]; s.append(dot, document.createTextNode(label)); legend.append(s); });
    const parts = [legend, box];
    if (p.since && rows[0].day < p.since) { const n = document.createElement('p'); n.className = 'z-note'; n.textContent = 'Showing the last 14 days so the trend is visible; the numbers above are for ' + Z.range(p.since, p.until) + ' (shaded).'; parts.push(n); }
    el.replaceChildren(...parts);
  });

  const st = { fmt: Z.status, cls: (v) => (v ? Z.stCls(v) : '') };
  dash.draw('b_prod_tbl', (tb) => Z.table(tb, 'b_prod_camp', [
    { f: 'name', wide: true }, { f: 'status', ...st }, { f: 'daily_budget', num: true, fmt: (v) => (v == null ? 'Ad set level' : Z.inr(v)) },
    { f: 'spend', num: true, fmt: (v) => Z.inr(v) }, { f: 'share', num: true, fmt: (v) => Z.pct(v), bar: '#0866ff' },
    { f: 'orders', num: true, fmt: (v) => Z.num(v) }, { f: 'revenue', num: true, fmt: (v) => Z.inr(v) }, { f: 'roas', num: true, fmt: Z.x, pill: true },
    { f: 'cpo', num: true, fmt: (v) => Z.inr(v) }, { f: 'cvr', num: true, fmt: (v) => Z.pct(v, 2) }
  ], 'id'));

  dash.draw('b_serv_tbl', (tb) => Z.table(tb, 'b_serv_camp', [
    { f: 'name', wide: true }, { f: 'kind', cls: (v) => (v === 'WhatsApp' ? 'zb-wa' : 'zb-lf') }, { f: 'spend', num: true, fmt: (v) => Z.inr(v) },
    { f: 'leads', num: true, fmt: (v) => Z.num(v) }, { f: 'cpl', num: true, fmt: (v) => Z.inr(v) },
    { f: 'chats', num: true, fmt: (v) => Z.num(v) }, { f: 'cpchat', num: true, fmt: (v) => Z.inr(v) },
    { f: 'total', num: true, fmt: (v) => Z.num(v) }, { f: 'cptotal', num: true, fmt: (v) => Z.inr(v) },
    { f: 'ql', num: true, fmt: (v) => Z.num(v) }, { f: 'cpql', num: true, fmt: (v) => Z.inr(v) }, { f: 'qlrate', num: true, fmt: (v) => Z.pct(v) },
    { f: 'appt', num: true, fmt: (v) => Z.num(v) }, { f: 'won', num: true, fmt: (v) => Z.num(v), cls: (v) => (v > 0 ? 'z-yes' : '') }
  ], 'id'));

  dash.draw('b_cat_tbl', (tb) => Z.table(tb, 'b_serv_cat', [
    { f: 'treatment' }, { f: 'spend', num: true, fmt: (v) => Z.inr(v) }, { f: 'share', num: true, fmt: (v) => Z.pct(v), bar: '#0866ff' },
    { f: 'leads', num: true, fmt: (v) => Z.num(v) }, { f: 'cpl', num: true, fmt: (v) => Z.inr(v) },
    { f: 'chats', num: true, fmt: (v) => Z.num(v) }, { f: 'cpchat', num: true, fmt: (v) => Z.inr(v) },
    { f: 'contacts', num: true, fmt: (v) => Z.num(v) }, { f: 'cpcontact', num: true, fmt: (v) => Z.inr(v) }
  ], 'treatment'));

  dash.draw('b_prod_tbl_c', (tb) => Z.table(tb, 'b_prod_camp', [
    { f: 'name', wide: true }, { f: 'spend', num: true, fmt: (v) => Z.inr(v) }, { f: 'orders', num: true, fmt: (v) => Z.num(v) },
    { f: 'revenue', num: true, fmt: (v) => Z.inr(v) }, { f: 'roas', num: true, fmt: Z.x, pill: true }
  ], 'id'));

  dash.draw('b_cat_tbl_c', (tb) => Z.table(tb, 'b_serv_cat', [
    { f: 'treatment' }, { f: 'spend', num: true, fmt: (v) => Z.inr(v) }, { f: 'leads', num: true, fmt: (v) => Z.num(v) },
    { f: 'chats', num: true, fmt: (v) => Z.num(v) }, { f: 'contacts', num: true, fmt: (v) => Z.num(v) }, { f: 'cpcontact', num: true, fmt: (v) => Z.inr(v) }
  ], 'treatment'));

  dash.draw('b_crm_tbl', (tb) => Z.table(tb, 'b_crm_other', [
    { f: 'status' }, { f: 'count', num: true, fmt: (v) => Z.num(v) }
  ], 'status'));

  dash.draw('b_grow_tbl', (tb) => Z.table(tb, 'b_grow_camp', [
    { f: 'name', wide: true }, { f: 'status', ...st }, { f: 'spend', num: true, fmt: (v) => Z.inr(v) },
    { f: 'lpview', num: true, fmt: (v) => Z.num(v) }, { f: 'submits', num: true, fmt: (v) => Z.num(v) }, { f: 'cps', num: true, fmt: (v) => Z.inr(v) },
    { f: 'ctr', num: true, fmt: (v) => Z.pct(v, 2) }, { f: 'cpm', num: true, fmt: (v) => Z.inr(v) }
  ], 'id'));

  const brk = (first) => [
    first, { f: 'spend', num: true, fmt: (v) => Z.inr(v) }, { f: 'share', num: true, fmt: (v) => Z.pct(v), bar: '#0866ff' },
    { f: 'ctr', num: true, fmt: (v) => Z.pct(v, 2) }, { f: 'cpm', num: true, fmt: (v) => Z.inr(v) },
    { f: 'leads', num: true, fmt: (v) => Z.num(v) }, { f: 'chats', num: true, fmt: (v) => Z.num(v) },
    { f: 'total', num: true, fmt: (v) => Z.num(v) }, { f: 'cptotal', num: true, fmt: (v) => Z.inr(v) },
    { f: 'orders', num: true, fmt: (v) => Z.num(v) }, { f: 'roas', num: true, fmt: Z.x, pill: true }
  ];
  dash.draw('b_ag_tbl', (tb) => Z.table(tb, 'b_ag', brk({ f: 'segment' }), 'segment'));
  dash.draw('b_place_tbl', (tb) => Z.table(tb, 'b_place', brk({ f: 'placement', wide: true }), 'placement'));
  dash.draw('b_geo_tbl', (tb) => Z.table(tb, 'b_geo', brk({ f: 'region' }), 'region'));
})();
