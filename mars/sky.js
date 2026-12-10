// ===== Sky Sham client: two Meta ad accounts (AED) =====
// sa = Sky Sham (account 573233711824133), st = Sky Tours (account 1171144215047315), sx = both together.
// Leads = Meta's Leads column. WhatsApp conversations = conversations started in campaigns whose result is
// conversations (click-to-WhatsApp). Enquiries = leads + conversations.
(function () {
  const ACC = { sa: 'Sky Sham', st: 'Sky Tours' };
  const MONTHLY = { sa: 7000, st: 3000 }; // monthly budgets agreed in the 7 Dec 2026 client meeting (AED)

  // ---------- loader ----------
  const skyRows = ({ answer }) => {
    if (answer && answer.error) throw new Error(typeof answer.error === 'string' ? answer.error : (answer.error.message || 'Meta Ads error'));
    const raw = answer && answer.ad_entities;
    if (raw == null) throw new Error('Meta Ads sent no ad_entities in its answer');
    const list = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const TEXT = new Set(['id', 'name', 'campaign_id', 'campaign_name', 'effective_status', 'objective', 'date_start', 'date_stop', 'age', 'gender', 'region', 'publisher_platform', 'platform_position']);
    const first = (o) => {
      if (o == null) return null;
      if (Array.isArray(o.values) && o.values.length) return parseFloat(o.values[0].value);
      if ('value' in o) return parseFloat(o.value);
      return null;
    };
    const rows = list.map((r) => {
      const o = {};
      for (const [k, v] of Object.entries(r)) {
        if (TEXT.has(k)) { o[k] = v == null ? null : String(v); continue; }
        if (k === 'results') { const n = first(v); o.result_count = Number.isFinite(n) ? n : null; o.result_ind = v && v.indicator ? String(v.indicator) : null; continue; }
        if (k === 'cost_per_result') continue;
        if (k === 'actions:onsite_conversion.messaging_conversation_started_7d') { o.chats = v == null ? null : parseFloat(v); continue; }
        let x = v;
        if (x && typeof x === 'object' && 'value' in x) x = x.value;
        if (x == null || x === '') { o[k] = null; continue; }
        const n = parseFloat(String(x).replace('%', '').replace(/,/g, ''));
        o[k] = Number.isFinite(n) ? n : String(x);
      }
      return o;
    });
    return { data: rows, truncated: !!(answer.pagination && answer.pagination.next_cursor) };
  };
  ['sa', 'st'].forEach((p) => ['camp', 'camp_prev', 'daily', 'ag', 'place', 'geo', 'budg_c', 'budg_a', 'mtd'].forEach((k) =>
    dash.loader(p + '_' + k, { description: 'Reads Meta Ads’ list: amounts to plain AED numbers, the result type and count, WhatsApp conversations as “chats”.', fn: skyRows })
  ));

  // ---------- helpers ----------
  const isConv = (r) => /messaging_conversation_started/.test(r.result_ind || '');
  const isLeadForm = (r) => /leadgen/.test(r.result_ind || '');
  const v = (x) => Number(x) || 0;
  const div = (a, b) => (b ? a / b : null);
  const rd = (x, d) => (x == null || !isFinite(x) ? null : +x.toFixed(d));
  const cat = (n) => {
    const s = n || '';
    if (/air\s*ticket/i.test(s)) return 'Air tickets';
    if (/uae\s*visa/i.test(s)) return 'UAE visa';
    if (/saudi\s*visa/i.test(s)) return 'Saudi visa';
    if (/umrah/i.test(s)) return 'Umrah';
    if (/georgia/i.test(s)) return 'Georgia tour';
    if (/armenia/i.test(s)) return 'Armenia tour';
    if (/istanbul|turkey|t[üu]rkiye/i.test(s)) return 'Istanbul tour';
    if (/national\s*day/i.test(s)) return 'UAE National Day';
    if (/awareness|engag/i.test(s)) return 'Awareness / engagement';
    return 'Other';
  };
  const agg = (rows) => {
    const t = { spend: 0, impr: 0, clicks: 0, leads: 0, convs: 0, lspend: 0, lleads: 0, cspend: 0 };
    rows.forEach((r) => {
      const s = v(r.amount_spent);
      t.spend += s; t.impr += v(r.impressions); t.clicks += v(r.link_click); t.leads += v(r.lead);
      if (isConv(r)) { t.convs += v(r.chats); t.cspend += s; }
      if (isLeadForm(r)) { t.lleads += v(r.lead); t.lspend += s; }
    });
    return t;
  };
  const mets = (t) => ({
    spend: t.spend, leads: t.leads, convs: t.convs, total: t.leads + t.convs, cpt: div(t.spend, t.leads + t.convs),
    cpl: div(t.lspend, t.lleads), cpconv: div(t.cspend, t.convs), ctr: div(t.clicks * 100, t.impr), cpm: div(t.spend * 1000, t.impr), clicks: t.clicks
  });
  const DP = { spend: 0, leads: 0, convs: 0, total: 0, cpt: 2, cpl: 2, cpconv: 2, ctr: 2, cpm: 2, clicks: 0 };

  // ---------- headline numbers ----------
  dash.calc('sky_kpi', {
    inputs: ['sa_camp', 'st_camp', 'sa_camp_prev', 'st_camp_prev'],
    title: 'Sky Sham: headline numbers',
    description: 'Per account (sa = Sky Sham, st = Sky Tours) and both together (sx): spend, Meta leads, WhatsApp conversations from conversation campaigns, enquiries (leads + conversations), cost per enquiry, cost per lead (lead-form campaigns), cost per conversation (conversation campaigns), link CTR, CPM and link clicks, against the previous period of the same length.',
    fn: (saCamp, stCamp, saPrev, stPrev) => {
      const cur = { sa: mets(agg(saCamp)), st: mets(agg(stCamp)), sx: mets(agg(saCamp.concat(stCamp))) };
      const prev = { sa: mets(agg(saPrev)), st: mets(agg(stPrev)), sx: mets(agg(saPrev.concat(stPrev))) };
      const out = [];
      ['sx', 'sa', 'st'].forEach((p) => Object.keys(DP).forEach((k) => {
        const c = rd(cur[p][k], DP[k]), pv = rd(prev[p][k], DP[k]);
        out.push({ metric: p + '_' + k, value: c, prev: pv, change_pct: c != null && pv ? rd(((c - pv) / pv) * 100, 1) : null });
      }));
      return out;
    }
  });

  // ---------- campaigns ----------
  dash.calc('sky_camp', {
    inputs: ['sa_camp', 'st_camp'],
    title: 'Sky Sham: campaigns',
    description: 'Every campaign that spent, in both accounts: service (from the name), type (WhatsApp = conversation result, Lead form = form-lead result), spend and share of its account, leads, WhatsApp conversations, enquiries and cost per enquiry, link CTR and CPM.',
    fn: (sa, st) => {
      const rows = [];
      [['sa', sa], ['st', st]].forEach(([p, list]) => {
        const total = list.reduce((t, r) => t + v(r.amount_spent), 0);
        list.forEach((r) => {
          const s = v(r.amount_spent), leads = v(r.lead), convs = isConv(r) ? v(r.chats) : 0, enq = leads + convs;
          rows.push({
            id: r.id, acct: ACC[p], name: r.name, service: cat(r.name), status: r.effective_status,
            kind: isConv(r) ? 'WhatsApp' : isLeadForm(r) ? 'Lead form' : 'Other',
            daily_budget: r.daily_budget != null ? v(r.daily_budget) : null,
            spend: rd(s, 2), share: total ? rd((s / total) * 100, 1) : null, leads, convs, total: enq, cpt: enq ? rd(s / enq, 2) : null,
            ctr: v(r.impressions) ? rd((v(r.link_click) / v(r.impressions)) * 100, 2) : null, cpm: v(r.impressions) ? rd((s * 1000) / v(r.impressions), 2) : null
          });
        });
      });
      return rows.sort((a, b) => b.spend - a.spend);
    }
  });

  dash.calc('sky_camp_sa', { inputs: ['sky_camp'], title: 'Sky Sham account: campaigns', description: 'The Sky Sham account’s rows of the campaign list.', fn: (rows) => rows.filter((r) => r.acct === 'Sky Sham') });
  dash.calc('sky_camp_st', { inputs: ['sky_camp'], title: 'Sky Tours account: campaigns', description: 'The Sky Tours account’s rows of the campaign list.', fn: (rows) => rows.filter((r) => r.acct === 'Sky Tours') });

  // ---------- services (from campaign names) ----------
  dash.calc('sky_cat', {
    inputs: ['sa_camp', 'st_camp'],
    title: 'Sky Sham: enquiries by service',
    description: 'Campaigns grouped by the service in their name (air tickets, UAE visa, Umrah, tours…) per account: spend, share of all spend, leads, WhatsApp conversations, enquiries and cost per enquiry.',
    fn: (sa, st) => {
      const by = {}; let all = 0;
      [['sa', sa], ['st', st]].forEach(([p, list]) => list.forEach((r) => {
        const key = ACC[p] + ' · ' + cat(r.name);
        const o = by[key] || (by[key] = { key, acct: ACC[p], service: cat(r.name), spend: 0, leads: 0, convs: 0 });
        const s = v(r.amount_spent); o.spend += s; all += s; o.leads += v(r.lead); if (isConv(r)) o.convs += v(r.chats);
      }));
      return Object.values(by).sort((a, b) => b.spend - a.spend).map((o) => ({
        key: o.key, acct: o.acct, service: o.service, spend: rd(o.spend, 2), share: all ? rd((o.spend / all) * 100, 1) : null,
        leads: o.leads, convs: o.convs, total: o.leads + o.convs, cpt: o.leads + o.convs ? rd(o.spend / (o.leads + o.convs), 2) : null
      }));
    }
  });

  // ---------- daily ----------
  dash.calc('sky_daily', {
    inputs: ['sa_daily', 'st_daily'],
    title: 'Sky Sham: daily spend and enquiries',
    description: 'Per day and account: spend, leads, WhatsApp conversations and enquiries. Covers at least the last 14 days so a trend shows.',
    fn: (sa, st) => {
      const days = {};
      [['a', sa], ['t', st]].forEach(([p, list]) => list.forEach((r) => {
        const d = r.date_start; if (!d) return;
        const o = days[d] || (days[d] = { day: d, a_spend: 0, t_spend: 0, a_leads: 0, t_leads: 0, a_convs: 0, t_convs: 0 });
        o[p + '_spend'] += v(r.amount_spent); o[p + '_leads'] += v(r.lead); if (isConv(r)) o[p + '_convs'] += v(r.chats);
      }));
      return Object.values(days).sort((a, b) => (a.day < b.day ? -1 : 1)).map((o) => ({
        day: o.day, a_spend: rd(o.a_spend, 2), t_spend: rd(o.t_spend, 2), x_spend: rd(o.a_spend + o.t_spend, 2),
        a_leads: o.a_leads, t_leads: o.t_leads, a_convs: o.a_convs, t_convs: o.t_convs,
        a_total: o.a_leads + o.a_convs, t_total: o.t_leads + o.t_convs, x_total: o.a_leads + o.a_convs + o.t_leads + o.t_convs
      }));
    }
  });

  // ---------- breakdowns (both accounts together) ----------
  const brk = (rows, keyOf, extra) => {
    const by = {}; let total = 0;
    rows.forEach((r) => {
      const key = keyOf(r); if (key == null) return;
      const s = v(r.amount_spent);
      const o = by[key] || (by[key] = Object.assign({ key, spend: 0, imp: 0, clk: 0, leads: 0, convs: 0 }, extra ? extra(r) : {}));
      o.spend += s; total += s; o.imp += v(r.impressions); o.clk += v(r.link_click);
      o.leads += r.lead != null ? v(r.lead) : (isLeadForm(r) ? v(r.result_count) : 0);
      if (isConv(r)) o.convs += r.chats != null ? v(r.chats) : v(r.result_count);
    });
    return Object.values(by).filter((o) => o.spend >= 0.5).sort((a, b) => b.spend - a.spend).map((o) => {
      const t = o.leads + o.convs;
      const out = { spend: rd(o.spend, 2), share: total ? rd((o.spend / total) * 100, 1) : null, ctr: o.imp ? rd((o.clk / o.imp) * 100, 2) : null, cpm: o.imp ? rd((o.spend * 1000) / o.imp, 2) : null, leads: o.leads, convs: o.convs, total: t, cpt: t ? rd(o.spend / t, 2) : null };
      for (const [k, val] of Object.entries(o)) if (!(k in out) && !['imp', 'clk'].includes(k)) out[k] = val;
      return out;
    });
  };
  const G = (g) => (g === 'female' ? 'Women' : 'Men');
  dash.calc('sky_ag', {
    inputs: ['sa_ag', 'st_ag'], title: 'Sky Sham: age and gender',
    description: 'Both accounts by age and gender (unknown left out): spend, share, link CTR, CPM, leads, WhatsApp conversations, enquiries and cost per enquiry.',
    fn: (a, b) => brk(a.concat(b).filter((r) => r.gender !== 'unknown' && r.age !== 'Unknown'), (r) => G(r.gender) + ' ' + r.age, (r) => ({ segment: G(r.gender) + ' ' + r.age, age: r.age, gender: G(r.gender) }))
  });
  dash.calc('sky_place', {
    inputs: ['sa_place', 'st_place'], title: 'Sky Sham: placements',
    description: 'Both accounts by app and placement: spend, share, link CTR, CPM, leads, WhatsApp conversations, enquiries and cost per enquiry.',
    fn: (a, b) => {
      const names = { feed: 'Feed', instagram_reels: 'Reels', facebook_reels: 'Reels', instagram_stories: 'Stories', facebook_stories: 'Stories', instagram_explore_grid_home: 'Explore', instagram_explore: 'Explore', instagram_search: 'Search', status: 'Status', threads_feed: 'Feed', an_classic: 'Classic', rewarded_video: 'Rewarded video', instream_video: 'In-stream video', marketplace: 'Marketplace', right_hand_column: 'Right column', search: 'Search', facebook_notification: 'Notification', facebook_profile_feed: 'Profile feed', facebook_reels_overlay: 'Reels overlay', messenger_inbox: 'Inbox', messenger_stories: 'Stories', instagram_profile_feed: 'Profile feed' };
      const apps = { instagram: 'Instagram', facebook: 'Facebook', audience_network: 'Audience Network', whatsapp: 'WhatsApp', threads: 'Threads', messenger: 'Messenger' };
      const lab = (r) => (apps[r.publisher_platform] || r.publisher_platform) + ' · ' + (names[r.platform_position] || r.platform_position);
      return brk(a.concat(b), lab, (r) => ({ placement: lab(r) }));
    }
  });
  dash.calc('sky_geo', {
    inputs: ['sa_geo', 'st_geo'], title: 'Sky Sham: regions',
    description: 'Top 15 regions by spend in both accounts. Meta gives no Leads column by region, so leads here are lead-form campaigns’ results and conversations are conversation campaigns’ results.',
    fn: (a, b) => brk(a.concat(b), (r) => r.region || 'Unknown', (r) => ({ region: r.region || 'Unknown' })).slice(0, 15)
  });

  // ---------- budgets ----------
  dash.calc('sky_budget', {
    inputs: ['sa_budg_c', 'sa_budg_a', 'st_budg_c', 'st_budg_a'], title: 'Sky Sham: current daily budgets',
    description: 'Active campaign budgets, and active ad set budgets added up per campaign, in both accounts (AED). Live settings, not tied to the dates.',
    fn: (ac, aa, tc, ta) => {
      const out = [];
      [['sa', ac, aa], ['st', tc, ta]].forEach(([p, camps, sets]) => {
        camps.forEach((c) => { if (v(c.daily_budget) > 0 || v(c.lifetime_budget) > 0) out.push({ id: c.id, acct: ACC[p], name: c.name, level: 'Campaign budget', daily_budget: v(c.daily_budget) || null, lifetime_budget: v(c.lifetime_budget) || null }); });
        const g = {};
        sets.forEach((s) => {
          if (!(v(s.daily_budget) > 0 || v(s.lifetime_budget) > 0)) return;
          const k = s.campaign_name || s.name;
          const o = g[k] || (g[k] = { id: p + ':' + k, acct: ACC[p], name: k, n: 0, daily_budget: null, lifetime_budget: null });
          o.n += 1;
          if (v(s.daily_budget) > 0) o.daily_budget = (o.daily_budget || 0) + v(s.daily_budget);
          if (v(s.lifetime_budget) > 0) o.lifetime_budget = (o.lifetime_budget || 0) + v(s.lifetime_budget);
        });
        Object.values(g).forEach((o) => out.push({ id: o.id, acct: o.acct, name: o.name, level: 'Ad set budgets (' + o.n + ')', daily_budget: o.daily_budget, lifetime_budget: o.lifetime_budget }));
      });
      return out.sort((a, b) => (b.daily_budget || 0) - (a.daily_budget || 0));
    }
  });
  dash.calc('sky_pace', {
    inputs: ['sky_budget', 'sa_mtd', 'st_mtd'], title: 'Sky Sham: budget and month pacing',
    description: 'Per account: total active daily budget, spend so far this month, the monthly budget agreed with the client (Sky Sham AED 7,000, Sky Tours AED 3,000), the share used, where spend should be by today, and the month-end projection at this month’s daily pace.',
    fn: (budgets, aM, tM) => {
      const now = new Date(Date.parse(dash.snap().meta.generated) + 4 * 3600e3); // UAE time at the last update
      const day = now.getUTCDate(), dim = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
      return [['sa', aM], ['st', tM]].map(([p, m]) => {
        const mtd = m.reduce((t, r) => t + v(r.amount_spent), 0);
        const daily = budgets.filter((b) => b.acct === ACC[p]).reduce((t, b) => t + (b.daily_budget || 0), 0);
        const budget = MONTHLY[p];
        const proj = day ? (mtd / day) * dim : null;
        return { acct: ACC[p], daily: rd(daily, 0), mtd: rd(mtd, 0), budget, used: rd((mtd / budget) * 100, 1), should: rd((budget * day) / dim, 0), projected: rd(proj, 0), proj_pct: proj != null ? rd((proj / budget) * 100, 0) : null };
      });
    }
  });

  // ---------- health checks ----------
  dash.calc('sky_alerts', {
    inputs: ['sky_kpi', 'sky_camp', 'sky_pace'], title: 'Sky Sham: health checks',
    description: 'Per account: cost per enquiry up 20%+ vs the previous period; campaigns that spent 3× the account’s cost per enquiry (AED 30+) with no enquiry; monthly budget projected over 110% or under 85%; the cheapest campaign per enquiry with 10%+ of its account’s spend.',
    fn: (kpi, camps, pace) => {
      const k = {}; (kpi || []).forEach((r) => { k[r.metric] = r; });
      const aed = (x) => 'AED ' + (x >= 100 ? Math.round(x).toLocaleString('en-IN') : (+x).toFixed(2));
      const out = []; const add = (level, area, where, finding, action) => out.push({ level, area, where, finding, action });
      [['sa', 'Sky Sham'], ['st', 'Sky Tours']].forEach(([p, name]) => {
        const c = k[p + '_cpt'];
        if (c && c.change_pct != null && c.change_pct >= 20) add('warn', name, 'Whole account', 'Cost per enquiry up ' + c.change_pct.toFixed(0) + '% to ' + aed(c.value) + '.', 'Check frequency and refresh creatives in the costliest campaigns.');
        if (c && c.change_pct != null && c.change_pct <= -15) add('good', name, 'Whole account', 'Cost per enquiry down ' + Math.abs(c.change_pct).toFixed(0) + '% to ' + aed(c.value) + '.', 'Keep what changed; scale the best campaign gradually.');
        const cpt = c ? c.value : null;
        (camps || []).filter((r) => r.acct === name).forEach((r) => {
          if (cpt && r.spend >= Math.max(3 * cpt, 30) && !(r.total > 0)) add('bad', name, r.name, 'Spent ' + aed(r.spend) + ' with no lead or conversation.', 'Pause it or check the form / WhatsApp link.');
        });
        const best = (camps || []).filter((r) => r.acct === name && r.share >= 10 && r.cpt != null).sort((a, b) => a.cpt - b.cpt)[0];
        if (best) add('good', name, best.name, 'Cheapest enquiries: ' + aed(best.cpt) + ' each (' + best.total + ' enquiries).', 'Give it more of the budget if quality holds.');
        const pc = (pace || []).find((x) => x.acct === name);
        if (pc && pc.proj_pct != null && pc.proj_pct > 110) add('warn', name, 'Monthly budget', 'At this pace the month ends at ' + aed(pc.projected) + ' (' + pc.proj_pct + '% of ' + aed(pc.budget) + ').', 'Lower daily budgets to land on the monthly budget.');
        if (pc && pc.proj_pct != null && pc.proj_pct < 85) add('warn', name, 'Monthly budget', 'At this pace the month ends at ' + aed(pc.projected) + ' (' + pc.proj_pct + '% of ' + aed(pc.budget) + ').', 'Raise daily budgets on the best campaigns to use the budget.');
      });
      if (!out.some((x) => x.level !== 'good')) add('good', 'Both accounts', 'All campaigns', 'No problems found by the checks.', 'Keep the daily routine going.');
      const order = { bad: 0, warn: 1, good: 2 };
      return out.sort((a, b) => order[a.level] - order[b.level]).map((x, i) => ({ id: 's' + (i + 1), ...x }));
    }
  });
  dash.calc('sky_alert_levels', {
    inputs: ['sky_alerts'], title: 'Sky Sham: checks by colour', description: 'How many checks came out red, amber and green.',
    fn: (alerts) => ['bad', 'warn', 'good'].map((level) => ({ level, count: (alerts || []).filter((x) => x.level === level).length }))
  });

  // ---------- formats ----------
  const aed0 = (x) => (x == null ? '—' : 'AED ' + Z.num(x, 0));
  const aed2 = (x) => (x == null ? '—' : 'AED ' + Z.num(x, 2));
  const meta = {};
  ['sx', 'sa', 'st'].forEach((p) => {
    meta[p + '_spend'] = { f: aed0, g: 0 }; meta[p + '_leads'] = { f: (x) => Z.num(x), g: 1 }; meta[p + '_convs'] = { f: (x) => Z.num(x), g: 1 };
    meta[p + '_total'] = { f: (x) => Z.num(x), g: 1 }; meta[p + '_cpt'] = { f: aed2, g: -1 }; meta[p + '_cpl'] = { f: aed2, g: -1 };
    meta[p + '_cpconv'] = { f: aed2, g: -1 }; meta[p + '_ctr'] = { f: (x) => Z.pct(x, 2), g: 1 }; meta[p + '_cpm'] = { f: aed2, g: -1 }; meta[p + '_clicks'] = { f: (x) => Z.num(x), g: 1 };
  });
  Object.assign(Z.KPI, meta);

  // ---------- drawings ----------
  const st = { fmt: Z.status, cls: (x) => (x ? Z.stCls(x) : '') };
  // a table's rows come from the dataset its <table> names (sky_camp_sa = Sky Sham only, sky_camp_st = Sky Tours only)
  const tableFor = (cols, key) => (tb) => { const t = tb.closest('table'); Z.table(tb, t ? t.dataset.source : 'sky_camp', cols, key); };
  dash.draw('sky_camp_c', tableFor([
    { f: 'name', wide: true }, { f: 'service' }, { f: 'spend', num: true, fmt: aed0 }, { f: 'leads', num: true, fmt: (x) => Z.num(x) },
    { f: 'convs', num: true, fmt: (x) => Z.num(x) }, { f: 'total', num: true, fmt: (x) => Z.num(x) }, { f: 'cpt', num: true, fmt: aed2 }
  ], 'id'));
  dash.draw('sky_camp_m', tableFor([
    { f: 'name', wide: true }, { f: 'status', ...st }, { f: 'kind', cls: (x) => (x === 'WhatsApp' ? 'zb-wa' : 'zb-lf') }, { f: 'service' },
    { f: 'daily_budget', num: true, fmt: (x) => (x == null ? 'Ad set level' : aed0(x)) }, { f: 'spend', num: true, fmt: aed0 },
    { f: 'share', num: true, fmt: (x) => Z.pct(x), bar: '#0866ff' }, { f: 'leads', num: true, fmt: (x) => Z.num(x) }, { f: 'convs', num: true, fmt: (x) => Z.num(x) },
    { f: 'total', num: true, fmt: (x) => Z.num(x) }, { f: 'cpt', num: true, fmt: aed2 }, { f: 'ctr', num: true, fmt: (x) => Z.pct(x, 2) }, { f: 'cpm', num: true, fmt: aed2 }
  ], 'id'));
  dash.draw('sky_cat_tbl', (tb) => Z.table(tb, 'sky_cat', [
    { f: 'acct' }, { f: 'service' }, { f: 'spend', num: true, fmt: aed0 }, { f: 'share', num: true, fmt: (x) => Z.pct(x), bar: '#0866ff' },
    { f: 'leads', num: true, fmt: (x) => Z.num(x) }, { f: 'convs', num: true, fmt: (x) => Z.num(x) }, { f: 'total', num: true, fmt: (x) => Z.num(x) }, { f: 'cpt', num: true, fmt: aed2 }
  ], 'key'));
  const brkCols = (first) => [first, { f: 'spend', num: true, fmt: aed0 }, { f: 'share', num: true, fmt: (x) => Z.pct(x), bar: '#0866ff' },
    { f: 'ctr', num: true, fmt: (x) => Z.pct(x, 2) }, { f: 'cpm', num: true, fmt: aed2 }, { f: 'leads', num: true, fmt: (x) => Z.num(x) },
    { f: 'convs', num: true, fmt: (x) => Z.num(x) }, { f: 'total', num: true, fmt: (x) => Z.num(x) }, { f: 'cpt', num: true, fmt: aed2 }];
  dash.draw('sky_ag_tbl', (tb) => Z.table(tb, 'sky_ag', brkCols({ f: 'segment' }), 'segment'));
  dash.draw('sky_place_tbl', (tb) => Z.table(tb, 'sky_place', brkCols({ f: 'placement', wide: true }), 'placement'));
  dash.draw('sky_geo_tbl', (tb) => Z.table(tb, 'sky_geo', brkCols({ f: 'region' }), 'region'));
  dash.draw('sky_budget_tbl', (tb) => Z.table(tb, 'sky_budget', [
    { f: 'acct' }, { f: 'name', wide: true }, { f: 'level' }, { f: 'daily_budget', num: true, fmt: aed0 }, { f: 'lifetime_budget', num: true, fmt: aed0 }
  ], 'id'));
  dash.draw('sky_pace_tbl', (tb) => Z.table(tb, 'sky_pace', [
    { f: 'acct' }, { f: 'daily', num: true, fmt: aed0 }, { f: 'mtd', num: true, fmt: aed0 }, { f: 'budget', num: true, fmt: aed0 },
    { f: 'used', num: true, fmt: (x) => Z.pct(x), bar: '#0866ff' }, { f: 'should', num: true, fmt: aed0 },
    { f: 'projected', num: true, fmt: aed0, cls: (x, r) => (r.proj_pct > 110 || r.proj_pct < 85 ? 'z-warncell' : '') }
  ], 'acct'));

  // daily lines: data-keys="a_total|Sky Sham,t_total|Sky Tours", data-unit="num" or "aed"
  const COL = ['#0866ff', '#0a3d91', '#73abff'];
  dash.draw('sky_lines', (el) => {
    const d = dash.data('sky_daily');
    Z.loadState(el, d.status);
    const msg = (t) => { const p = document.createElement('p'); p.className = 'z-empty'; p.textContent = t; el.replaceChildren(p); };
    if (d.status !== 'ok' || !Array.isArray(d.data)) { if (d.status === 'error') msg('The daily trend did not load.'); return; }
    const rows = d.data;
    if (!rows.length) { msg('Nothing spent in these dates.'); return; }
    const keys = (el.dataset.keys || '').split(',').map((s) => s.split('|'));
    const isAed = el.dataset.unit === 'aed';
    const W = Math.max(280, (el.clientWidth || 620) - 20), H = 220;
    const maxY = d3.max(rows, (r) => d3.max(keys, ([k]) => r[k] || 0)) || 1;
    const y = d3.scaleLinear().domain([0, maxY * 1.1]).nice().range([H - 28, 10]);
    const ticks = y.ticks(5);
    const fmtTick = (t) => (isAed ? (t >= 1000 ? (t / 1000).toFixed(t % 1000 ? 1 : 0) + 'k' : String(t)) : Z.num(t));
    const left = 14 + d3.max(ticks, (t) => fmtTick(t).length) * 7;
    const x = d3.scalePoint().domain(rows.map((r) => r.day)).range([left + 16, W - 16]).padding(rows.length === 1 ? 0.5 : 0);
    const svg = d3.create('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', 'Daily ' + (isAed ? 'spend' : 'enquiries') + ' for Sky Sham and Sky Tours as lines');
    svg.append('g').selectAll('line').data(ticks).join('line').attr('x1', left).attr('x2', W - 8).attr('y1', y).attr('y2', y).style('stroke', 'var(--cds-chart-grid)');
    svg.append('g').selectAll('text').data(ticks).join('text').attr('class', 'z-axis').attr('x', left - 6).attr('y', (t) => y(t) + 4).attr('text-anchor', 'end').text(fmtTick);
    const every = Math.max(1, Math.ceil(rows.length / Math.max(2, Math.floor((W - left) / 64))));
    svg.append('g').selectAll('text').data(rows.filter((r, i) => i % every === 0)).join('text').attr('class', 'z-axis')
      .attr('x', (r) => x(r.day)).attr('y', H - 8).attr('text-anchor', 'middle').text((r) => d3.utcFormat('%-d %b')(new Date(r.day + 'T00:00:00Z')));
    const p = dash.params();
    const sel = rows.filter((r) => p.since && r.day >= p.since && r.day <= p.until);
    if (sel.length && sel.length < rows.length) {
      const half = rows.length > 1 ? x.step() / 2 : 20;
      const x0 = Math.max(left, x(sel[0].day) - half), x1 = Math.min(W - 8, x(sel[sel.length - 1].day) + half);
      svg.append('rect').attr('x', x0).attr('width', x1 - x0).attr('y', 10).attr('height', H - 38).attr('fill', '#e7f0ff').attr('opacity', 0.8);
    }
    const guide = svg.append('line').attr('y1', 10).attr('y2', H - 28).style('stroke', '#bcc0c4').attr('stroke-dasharray', '3 3').attr('visibility', 'hidden');
    keys.forEach(([k], i) => {
      const c = COL[i % COL.length];
      if (rows.length > 1) svg.append('path').datum(rows).attr('fill', 'none').style('stroke', c).attr('stroke-width', 2.5).attr('stroke-linejoin', 'round')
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
        [['a', 'Sky Sham'], ['t', 'Sky Tours']].forEach(([q, n]) => {
          const dv = document.createElement('div');
          dv.textContent = n + ': ' + aed0(best[q + '_spend']) + ' → ' + Z.num(best[q + '_leads']) + ' leads + ' + Z.num(best[q + '_convs']) + ' WhatsApp';
          tip.append(dv);
        });
        tip.hidden = false;
        tip.style.left = Math.min(Math.max(0, x(best.day) + 12), W - 320) + 'px'; tip.style.top = '20px';
      })
      .on('mouseleave', () => { tip.hidden = true; guide.attr('visibility', 'hidden'); });
    const legend = document.createElement('div'); legend.className = 'z-legend';
    keys.forEach(([, label], i) => { const s = document.createElement('span'), dot = document.createElement('i'); dot.style.background = COL[i % COL.length]; s.append(dot, document.createTextNode(label)); legend.append(s); });
    const parts = [legend, box];
    if (p.since && rows[0].day < p.since) { const n = document.createElement('p'); n.className = 'z-note'; n.textContent = 'Showing the last 14 days so the trend is visible; the numbers above are for ' + Z.range(p.since, p.until) + ' (shaded).'; parts.push(n); }
    el.replaceChildren(...parts);
  });
})();
