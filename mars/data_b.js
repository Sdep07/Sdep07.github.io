// ===== Berkowits Product Ad account =====
// Meta returns {ad_entities: "<JSON list>"}. Results come as {indicator, values:[{value}]}, custom pixel events as
// "conversions:offsite_conversion.fb_pixel_custom.NAME" keys and WhatsApp chats as "actions:onsite_conversion.messaging_conversation_started_7d".
const berkRows = ({ answer }) => {
  if (answer && answer.error) throw new Error(typeof answer.error === 'string' ? answer.error : (answer.error.message || 'Meta Ads error'));
  const raw = answer && answer.ad_entities;
  if (raw == null) throw new Error('Meta Ads sent no ad_entities in its answer');
  const list = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const TEXT = new Set(['id', 'name', 'campaign_id', 'campaign_name', 'effective_status', 'optimization_goal', 'date_start', 'date_stop', 'age', 'gender', 'region', 'publisher_platform', 'platform_position']);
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
      if (k === 'results') { const n = first(v); o.result_count = Number.isFinite(n) ? n : null; o.result_event = v && v.indicator ? String(v.indicator).split('.').pop() : null; o.result_ind = v && v.indicator ? String(v.indicator) : null; continue; }
      if (k === 'result_values') { const n = first(v); o.result_value = Number.isFinite(n) ? n : null; continue; }
      if (k === 'actions:onsite_conversion.messaging_conversation_started_7d') { o.chats = v == null ? null : parseFloat(v); continue; }
      if (k.startsWith('conversions:')) { o['cv_' + k.split('.').pop().replace(/&/g, 'and').replace(/[^A-Za-z0-9_]/g, '_')] = parseFloat(v); continue; }
      if (k === 'conversions') continue;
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
['b_adsets', 'b_adsets_prev', 'b_camp', 'b_daily', 'b_agegender', 'b_placements', 'b_regions'].forEach((id) =>
  dash.loader(id, { description: 'Reads Meta Ads’ list: amounts to numbers, the result event and its count, custom pixel events as cv_ columns, WhatsApp chats as “chats”.', fn: berkRows })
);

dash.calc('b_kpi', {
  inputs: ['b_adsets', 'b_adsets_prev', 'b_camp'],
  title: 'Berkowits: numbers by campaign type',
  description: 'Campaign name containing “Service” = Service, “Product” = Product, “Grow” = Grow. Service leads = Meta’s Leads column across all Service campaigns; messages = conversations started in campaigns with CTWA in the name; total = leads + messages. Cost per lead uses non-CTWA campaigns, cost per conversation uses CTWA campaigns. Product orders and sales are the ConfmPageView event. Grow results are AI hair analysis submits. CRM stages (Prospect, appointments, won) come from the CRM events sent to Meta and have no previous-period comparison.',
  fn: (adsets, prevAdsets, camps) => {
    const type = (n) => (/service/i.test(n || '') ? 'S' : /product/i.test(n || '') ? 'P' : /grow/i.test(n || '') ? 'G' : 'O');
    const v = (x) => Number(x) || 0;
    const agg = (rows) => {
      const t = { all: 0, P: { spend: 0, orders: 0, rev: 0, lpv: 0, clicks: 0, impr: 0 }, S: { spend: 0, leads: 0, chats: 0, clicks: 0, impr: 0, lspend: 0, lleads: 0, cspend: 0 }, G: { spend: 0, submits: 0, clicks: 0, impr: 0 } };
      rows.forEach((r) => {
        const ty = type(r.campaign_name), s = v(r.amount_spent);
        t.all += s;
        if (ty === 'P') { const p = t.P; p.spend += s; p.impr += v(r.impressions); p.clicks += v(r.link_click); p.lpv += v(r.omni_landing_page_view); if (r.result_event === 'ConfmPageView') { p.orders += v(r.result_count); p.rev += v(r.result_value); } }
        if (ty === 'S') { const q = t.S; q.spend += s; q.impr += v(r.impressions); q.clicks += v(r.link_click); q.leads += v(r.lead); if (/ctwa/i.test(r.campaign_name || '')) { q.chats += v(r.chats); q.cspend += s; } else { q.lleads += v(r.lead); q.lspend += s; } }
        if (ty === 'G') { const g = t.G; g.spend += s; g.impr += v(r.impressions); g.clicks += v(r.link_click); if (r.result_event === 'ai_ha_goal_submit') g.submits += v(r.result_count); }
      });
      return t;
    };
    const div = (a, b) => (b ? a / b : null);
    const m = (t) => ({
      all_spend: t.all,
      p_spend: t.P.spend, p_orders: t.P.orders, p_rev: t.P.rev, p_roas: div(t.P.rev, t.P.spend), p_cpo: div(t.P.spend, t.P.orders), p_aov: div(t.P.rev, t.P.orders),
      p_lpv: t.P.lpv, p_cvr: div(t.P.orders * 100, t.P.lpv), p_ctr: div(t.P.clicks * 100, t.P.impr),
      s_spend: t.S.spend, s_leads: t.S.leads, s_cpl: div(t.S.lspend, t.S.lleads), s_chats: t.S.chats, s_cpchat: div(t.S.cspend, t.S.chats), s_contacts: t.S.leads + t.S.chats,
      s_cpcontact: div(t.S.spend, t.S.leads + t.S.chats), s_ctr: div(t.S.clicks * 100, t.S.impr),
      g_spend: t.G.spend, g_submits: t.G.submits, g_cps: div(t.G.spend, t.G.submits), g_ctr: div(t.G.clicks * 100, t.G.impr)
    });
    const cur = m(agg(adsets)), prev = m(agg(prevAdsets));
    // lead-campaign spend = Service campaigns without CTWA in the name
    const leadSpend = (rows) => rows.filter((r) => type(r.campaign_name) === 'S' && !/ctwa/i.test(r.campaign_name || '')).reduce((t, r) => t + v(r.amount_spent), 0);
    // CRM + Grow pixel events (campaign level, current period only)
    const sum = (ty, k) => camps.filter((c) => type(c.name) === ty).reduce((t, c) => t + v(c[k]), 0);
    cur.s_ql = sum('S', 'cv_PROSPECT');
    cur.s_cpql = div(leadSpend(adsets), cur.s_ql);
    cur.s_qlrate = div(cur.s_ql * 100, cur.s_leads);
    cur.s_appt = sum('S', 'cv_APPOINTMENT_SCHEDULED') + sum('S', 'cv_APPOINTMENT_CONFIRMED') + sum('S', 'cv_APPOINTMENT_RESCHEDULED');
    cur.s_visit = sum('S', 'cv_VISITED_and_ACTIVE');
    cur.s_won = sum('S', 'cv_OPPORTUNITY_WON');
    cur.g_lpview = sum('G', 'cv_ai_ha_lp_view');
    cur.g_kit = sum('G', 'cv_ai_ha_buy_kit_click');
    cur.g_rate = div(cur.g_submits * 100, cur.g_lpview);
    const dp = { all_spend: 0, p_spend: 0, p_orders: 0, p_rev: 0, p_roas: 2, p_cpo: 0, p_aov: 0, p_lpv: 0, p_cvr: 2, p_ctr: 2, s_spend: 0, s_leads: 0, s_cpl: 0, s_chats: 0, s_cpchat: 0, s_contacts: 0, s_cpcontact: 0, s_ctr: 2, s_ql: 0, s_cpql: 0, s_qlrate: 1, s_appt: 0, s_visit: 0, s_won: 0, g_spend: 0, g_submits: 0, g_cps: 0, g_ctr: 2, g_lpview: 0, g_kit: 0, g_rate: 1 };
    const round = (x, d) => (x == null || !isFinite(x) ? null : +x.toFixed(d));
    return Object.keys(dp).map((k) => ({
      metric: k, value: round(cur[k], dp[k]), prev: k in prev ? round(prev[k], dp[k]) : null,
      change_pct: k in prev && cur[k] != null && prev[k] ? round(((cur[k] - prev[k]) / prev[k]) * 100, 1) : null
    }));
  }
});

dash.calc('b_split', {
  inputs: ['b_adsets'],
  title: 'Berkowits: spend by campaign type',
  description: 'Share of spend going to Product, Service and Grow campaigns (anything else is Other).',
  fn: (adsets) => {
    const type = (n) => (/service/i.test(n || '') ? 'Service' : /product/i.test(n || '') ? 'Product' : /grow/i.test(n || '') ? 'Grow' : 'Other');
    const by = {}; let total = 0;
    adsets.forEach((r) => { const t = type(r.campaign_name), s = Number(r.amount_spent) || 0; by[t] = (by[t] || 0) + s; total += s; });
    return ['Product', 'Service', 'Grow', 'Other'].filter((t) => by[t]).map((t) => ({ type: t, spend: Math.round(by[t]), share: total ? +((by[t] / total) * 100).toFixed(1) : null }));
  }
});

dash.calc('b_daily_type', {
  inputs: ['b_daily'],
  title: 'Berkowits: daily spend and results by type',
  description: 'Per day: spend by type, Product orders and sales, Service leads (Meta Leads, all Service campaigns) and conversations started (CTWA campaigns), Grow AI analyses.',
  fn: (daily) => {
    const type = (n) => (/service/i.test(n || '') ? 'S' : /product/i.test(n || '') ? 'P' : /grow/i.test(n || '') ? 'G' : 'O');
    const days = {};
    daily.forEach((r) => {
      const d = r.date_start; if (!d) return;
      const o = days[d] || (days[d] = { day: d, p_spend: 0, s_spend: 0, g_spend: 0, o_spend: 0, p_orders: 0, p_rev: 0, s_leads: 0, s_chats: 0, g_submits: 0 });
      const t = type(r.name), s = Number(r.amount_spent) || 0;
      o[t.toLowerCase() + '_spend'] += s;
      if (t === 'P' && r.result_event === 'ConfmPageView') { o.p_orders += Number(r.result_count) || 0; o.p_rev += Number(r.result_value) || 0; }
      if (t === 'S') { o.s_leads += Number(r.lead) || 0; if (/ctwa/i.test(r.name)) o.s_chats += Number(r.chats) || 0; }
      if (t === 'G' && r.result_event === 'ai_ha_goal_submit') o.g_submits += Number(r.result_count) || 0;
    });
    return Object.values(days).sort((a, b) => (a.day < b.day ? -1 : 1)).map((o) => {
      const r = {};
      for (const [k, val] of Object.entries(o)) r[k] = typeof val === 'number' ? Math.round(val) : val;
      return r;
    });
  }
});

dash.calc('b_prod_camp', {
  inputs: ['b_adsets', 'b_camp'],
  title: 'Berkowits: Product campaigns',
  description: 'Product campaigns (name contains “Product”): ConfmPageView orders and their value, ROAS and cost per order.',
  fn: (adsets, camps) => {
    const isP = (n) => !/service/i.test(n || '') && /product/i.test(n || '');
    const by = {};
    adsets.filter((r) => isP(r.campaign_name)).forEach((r) => {
      const o = by[r.campaign_id] || (by[r.campaign_id] = { id: r.campaign_id, name: r.campaign_name, spend: 0, orders: 0, revenue: 0, lpv: 0 });
      o.spend += Number(r.amount_spent) || 0; o.lpv += Number(r.omni_landing_page_view) || 0;
      if (r.result_event === 'ConfmPageView') { o.orders += Number(r.result_count) || 0; o.revenue += Number(r.result_value) || 0; }
    });
    const meta = {}; camps.forEach((c) => { meta[c.id] = c; });
    const total = Object.values(by).reduce((t, o) => t + o.spend, 0);
    return Object.values(by).sort((a, b) => b.spend - a.spend).map((o) => ({
      id: o.id, name: o.name, status: meta[o.id] ? meta[o.id].effective_status : null,
      daily_budget: meta[o.id] && meta[o.id].daily_budget != null ? Math.round(meta[o.id].daily_budget) : null,
      spend: Math.round(o.spend), share: total ? +((o.spend / total) * 100).toFixed(1) : null, orders: o.orders, revenue: Math.round(o.revenue),
      roas: o.spend ? +(o.revenue / o.spend).toFixed(2) : null, cpo: o.orders ? Math.round(o.spend / o.orders) : null,
      lpv: o.lpv, cvr: o.lpv ? +((o.orders / o.lpv) * 100).toFixed(2) : null
    }));
  }
});

dash.calc('b_serv_camp', {
  inputs: ['b_adsets', 'b_camp'],
  title: 'Berkowits: Service campaigns',
  description: 'Service campaigns: leads = Meta Leads column, conversations started counted in CTWA campaigns, total = both, and CRM stages (Prospect = qualified lead, appointments, won) sent back to Meta.',
  fn: (adsets, camps) => {
    const by = {};
    adsets.filter((r) => /service/i.test(r.campaign_name || '')).forEach((r) => {
      const o = by[r.campaign_id] || (by[r.campaign_id] = { id: r.campaign_id, name: r.campaign_name, spend: 0, leads: 0, chats: 0 });
      o.spend += Number(r.amount_spent) || 0; o.leads += Number(r.lead) || 0;
      if (/ctwa/i.test(r.campaign_name || '')) o.chats += Number(r.chats) || 0;
    });
    const meta = {}; camps.forEach((c) => { meta[c.id] = c; });
    const n = (c, k) => (c ? Number(c[k]) || 0 : 0);
    return Object.values(by).sort((a, b) => b.spend - a.spend).map((o) => {
      const c = meta[o.id];
      const ql = n(c, 'cv_PROSPECT');
      return {
        id: o.id, name: o.name, status: c ? c.effective_status : null, kind: /ctwa/i.test(o.name) ? 'WhatsApp' : 'Lead form',
        spend: Math.round(o.spend), leads: o.leads, cpl: o.leads && !/ctwa/i.test(o.name) ? Math.round(o.spend / o.leads) : null,
        chats: o.chats, cpchat: o.chats ? Math.round(o.spend / o.chats) : null,
        total: o.leads + o.chats, cptotal: o.leads + o.chats ? Math.round(o.spend / (o.leads + o.chats)) : null,
        ql, cpql: ql ? Math.round(o.spend / ql) : null, qlrate: o.leads && ql ? +((ql / o.leads) * 100).toFixed(1) : null,
        appt: n(c, 'cv_APPOINTMENT_SCHEDULED') + n(c, 'cv_APPOINTMENT_CONFIRMED') + n(c, 'cv_APPOINTMENT_RESCHEDULED'),
        won: n(c, 'cv_OPPORTUNITY_WON')
      };
    });
  }
});

dash.calc('b_serv_cat', {
  inputs: ['b_adsets'],
  title: 'Berkowits: Service by treatment',
  description: 'Service ad sets grouped by treatment from the campaign name, or the ad set name when the campaign mixes treatments: Hair loss, Hair patch, Hair transplant (HT), Laser hair (LHR/HR).',
  fn: (adsets) => {
    const cat = (s) => (/hair\s*loss/i.test(s) ? 'Hair loss' : /hair\s*patch|\bHP\b/i.test(s) ? 'Hair patch' : /\bHT\b|transplant/i.test(s) ? 'Hair transplant' : /\bLHR\b|laser|\bHR\b/i.test(s) ? 'Laser hair' : null);
    const by = {};
    adsets.filter((r) => /service/i.test(r.campaign_name || '')).forEach((r) => {
      const c = cat(r.campaign_name || '') || cat(r.name || '') || 'Other';
      const o = by[c] || (by[c] = { treatment: c, spend: 0, leads: 0, chats: 0, lspend: 0, lleads: 0, cspend: 0 });
      const s = Number(r.amount_spent) || 0; o.spend += s; o.leads += Number(r.lead) || 0;
      if (/ctwa/i.test(r.campaign_name || '')) { o.chats += Number(r.chats) || 0; o.cspend += s; } else { o.lleads += Number(r.lead) || 0; o.lspend += s; }
    });
    const total = Object.values(by).reduce((t, o) => t + o.spend, 0);
    return Object.values(by).sort((a, b) => b.spend - a.spend).map((o) => ({
      treatment: o.treatment, spend: Math.round(o.spend), share: total ? +((o.spend / total) * 100).toFixed(1) : null,
      leads: o.leads, cpl: o.lleads ? Math.round(o.lspend / o.lleads) : null, chats: o.chats, cpchat: o.chats ? Math.round(o.cspend / o.chats) : null,
      contacts: o.leads + o.chats, cpcontact: o.leads + o.chats ? Math.round(o.spend / (o.leads + o.chats)) : null
    }));
  }
});

dash.calc('b_pipe', {
  inputs: ['b_adsets', 'b_camp'],
  title: 'Berkowits: Service lead pipeline',
  description: 'Meta leads plus CTWA conversations, then CRM stages sent back to Meta in the same dates: Prospect (qualified), appointment booked, visited, won. Stages are counted on the day the CRM updates, so they can include leads from earlier days.',
  fn: (adsets, camps) => {
    const sv = adsets.filter((r) => /service/i.test(r.campaign_name || ''));
    const leads = sv.reduce((t, r) => t + (Number(r.lead) || 0), 0);
    const chats = sv.filter((r) => /ctwa/i.test(r.campaign_name || '')).reduce((t, r) => t + (Number(r.chats) || 0), 0);
    const sc = camps.filter((c) => /service/i.test(c.name || ''));
    const s = (k) => sc.reduce((t, c) => t + (Number(c[k]) || 0), 0);
    const steps = [['Leads + messages', leads + chats], ['Qualified (Prospect)', s('cv_PROSPECT')], ['Appointment booked', s('cv_APPOINTMENT_SCHEDULED') + s('cv_APPOINTMENT_CONFIRMED') + s('cv_APPOINTMENT_RESCHEDULED')], ['Visited', s('cv_VISITED_and_ACTIVE')], ['Won', s('cv_OPPORTUNITY_WON')]];
    let before = null;
    return steps.map(([stage, count]) => { const step_rate = before ? +((count / before) * 100).toFixed(1) : null; before = count; return { stage, count, step_rate }; });
  }
});

dash.calc('b_crm_other', {
  inputs: ['b_camp'],
  title: 'Berkowits: CRM statuses outside the funnel',
  description: 'Service leads the CRM marked uncontacted, not reachable (RNR), lost or closed negative in these dates.',
  fn: (camps) => {
    const sc = camps.filter((c) => /service/i.test(c.name || ''));
    const s = (k) => sc.reduce((t, c) => t + (Number(c[k]) || 0), 0);
    return [
      { status: 'Uncontacted', count: s('cv_UNCONTACTED_NEW') + s('cv_UNCONTACTED_RECHURNED') },
      { status: 'Prospecting (in follow-up)', count: s('cv_PROSPECTING') },
      { status: 'Not reachable (RNR)', count: s('cv_RNR') },
      { status: 'Lost / closed negative', count: s('cv_OPPORTUNITY_LOST') + s('cv_CLOSED_NEGATIVE_OUTCOME') }
    ];
  }
});

dash.calc('b_grow_funnel', {
  inputs: ['b_camp'],
  title: 'Berkowits: Grow AI hair analysis funnel',
  description: 'Grow campaigns: link clicks, AI hair analysis page views (ai_ha_lp_view), analyses submitted (ai_ha_goal_submit) and “buy kit” clicks (ai_ha_buy_kit_click).',
  fn: (camps) => {
    const gc = camps.filter((c) => !/service|product/i.test(c.name || '') && /grow/i.test(c.name || ''));
    const s = (k) => gc.reduce((t, c) => t + (Number(c[k]) || 0), 0);
    const steps = [['Clicked the ad', s('link_click')], ['Opened AI hair analysis', s('cv_ai_ha_lp_view')], ['Submitted analysis', s('cv_ai_ha_goal_submit')], ['Clicked “buy kit”', s('cv_ai_ha_buy_kit_click')]];
    let before = null;
    return steps.map(([stage, count]) => { const step_rate = before ? +((count / before) * 100).toFixed(1) : null; before = count; return { stage, count, step_rate }; });
  }
});

dash.calc('b_grow_camp', {
  inputs: ['b_adsets', 'b_camp'],
  title: 'Berkowits: Grow campaigns',
  description: 'Grow campaigns with spend, AI analyses submitted, cost per analysis, link CTR and CPM (ad sets added up per campaign).',
  fn: (adsets, camps) => {
    const by = {};
    adsets.filter((r) => !/service|product/i.test(r.campaign_name || '') && /grow/i.test(r.campaign_name || '')).forEach((r) => {
      const o = by[r.campaign_id] || (by[r.campaign_id] = { id: r.campaign_id, name: r.campaign_name, spend: 0, submits: 0, imp: 0, clk: 0 });
      o.spend += Number(r.amount_spent) || 0; o.imp += Number(r.impressions) || 0; o.clk += Number(r.link_click) || 0;
      if (r.result_event === 'ai_ha_goal_submit') o.submits += Number(r.result_count) || 0;
    });
    const meta = {}; camps.forEach((c) => { meta[c.id] = c; });
    return Object.values(by).sort((a, b) => b.spend - a.spend).map((o) => ({
      id: o.id, name: o.name, status: meta[o.id] ? meta[o.id].effective_status : null, spend: Math.round(o.spend),
      lpview: meta[o.id] ? Number(meta[o.id].cv_ai_ha_lp_view) || 0 : null, submits: o.submits, cps: o.submits ? Math.round(o.spend / o.submits) : null,
      ctr: o.imp ? +((o.clk / o.imp) * 100).toFixed(2) : null, cpm: o.imp ? Math.round((o.spend * 1000) / o.imp) : null
    }));
  }
});

// ----- Breakdowns (age & gender, placement, state) across all campaigns -----
// Leads = Meta Leads column; if Meta leaves it empty for a breakdown (it does for states), the campaign's own lead result is used.
// Conversations = WhatsApp conversations started in CTWA campaigns. Orders/sales = ConfmPageView in Product campaigns.
const bBreak = (rows, keyOf, extra) => {
  const by = {}; let total = 0;
  rows.forEach((r) => {
    const key = keyOf(r); if (key == null) return;
    const n = r.name || '', s = Number(r.amount_spent) || 0;
    const o = by[key] || (by[key] = Object.assign({ key, spend: 0, imp: 0, clk: 0, leads: 0, chats: 0, sspend: 0, orders: 0, rev: 0, pspend: 0 }, extra ? extra(r) : {}));
    o.spend += s; total += s; o.imp += Number(r.impressions) || 0; o.clk += Number(r.link_click) || 0;
    const ind = r.result_ind || '';
    if (/service/i.test(n)) {
      o.sspend += s;
      o.leads += r.lead != null ? Number(r.lead) || 0 : (/leadgen/i.test(ind) ? Number(r.result_count) || 0 : 0);
      if (/ctwa/i.test(n)) o.chats += r.chats != null ? Number(r.chats) || 0 : (/messaging_conversation_started/.test(ind) ? Number(r.result_count) || 0 : 0);
    } else if (/product/i.test(n)) {
      o.pspend += s;
      if (r.result_event === 'ConfmPageView') { o.orders += Number(r.result_count) || 0; o.rev += Number(r.result_value) || 0; }
    }
  });
  const rd = (x, d) => (x == null || !isFinite(x) ? null : +x.toFixed(d));
  return Object.values(by).filter((o) => o.spend >= 1).sort((a, b) => b.spend - a.spend).map((o) => {
    const t = o.leads + o.chats;
    const out = {
      spend: Math.round(o.spend), share: total ? rd((o.spend / total) * 100, 1) : null,
      ctr: o.imp ? rd((o.clk / o.imp) * 100, 2) : null, cpm: o.imp ? Math.round((o.spend * 1000) / o.imp) : null,
      leads: o.leads, chats: o.chats, total: t, cptotal: t ? Math.round(o.sspend / t) : null,
      orders: o.orders, roas: o.pspend ? rd(o.rev / o.pspend, 2) : null
    };
    for (const [k, v] of Object.entries(o)) if (!(k in out) && !['imp', 'clk', 'sspend', 'pspend', 'rev'].includes(k)) out[k] = v;
    return out;
  });
};

dash.calc('b_ag', {
  inputs: ['b_agegender'],
  title: 'Berkowits: age and gender',
  description: 'All campaigns by age and gender (unknown gender and age left out): spend, link CTR, CPM, Meta leads, CTWA conversations, leads + messages and their cost (Service spend), Product orders and ROAS.',
  fn: (rows) => bBreak(rows.filter((r) => r.gender !== 'unknown' && r.age !== 'Unknown'),
    (r) => (r.gender === 'female' ? 'Women' : 'Men') + ' ' + r.age,
    (r) => ({ segment: (r.gender === 'female' ? 'Women' : 'Men') + ' ' + r.age, age: r.age, gender: r.gender === 'female' ? 'Women' : 'Men' }))
});

dash.calc('b_place', {
  inputs: ['b_placements'],
  title: 'Berkowits: placements',
  description: 'All campaigns by app and placement: spend, link CTR, CPM, leads, CTWA conversations, cost per lead + message, Product orders and ROAS.',
  fn: (rows) => {
    const names = { feed: 'Feed', instagram_reels: 'Reels', facebook_reels: 'Reels', instagram_stories: 'Stories', facebook_stories: 'Stories', instagram_explore_grid_home: 'Explore', instagram_explore: 'Explore', instagram_search: 'Search', status: 'Status', threads_feed: 'Feed', an_classic: 'Classic', rewarded_video: 'Rewarded video', instream_video: 'In-stream video', marketplace: 'Marketplace', right_hand_column: 'Right column', search: 'Search', facebook_notification: 'Notification', facebook_profile_feed: 'Profile feed', facebook_reels_overlay: 'Reels overlay', messenger_inbox: 'Inbox', messenger_stories: 'Stories', instagram_profile_feed: 'Profile feed' };
    const apps = { instagram: 'Instagram', facebook: 'Facebook', audience_network: 'Audience Network', whatsapp: 'WhatsApp', threads: 'Threads', messenger: 'Messenger' };
    const lab = (r) => (apps[r.publisher_platform] || r.publisher_platform) + ' · ' + (names[r.platform_position] || r.platform_position);
    return bBreak(rows, lab, (r) => ({ placement: lab(r) }));
  }
});

dash.calc('b_geo', {
  inputs: ['b_regions'],
  title: 'Berkowits: states',
  description: 'Top 15 states by spend across all campaigns. Meta gives no Leads column by state, so leads here are each Service campaign’s lead result (form leads), and conversations are CTWA campaigns’ conversation results.',
  fn: (rows) => bBreak(rows, (r) => r.region || 'Unknown', (r) => ({ region: r.region || 'Unknown' })).slice(0, 15)
});

dash.calc('b_alerts', {
  inputs: ['b_kpi', 'b_prod_camp', 'b_serv_camp'],
  title: 'Berkowits: health checks',
  description: 'Product ROAS vs the 2× target; Product campaigns under 1×; Service cost per lead or per chat up 20%+; Service campaigns that spent 3× the cost per lead with no lead; qualified-lead rate under 10%; Grow cost per analysis up 20%+.',
  fn: (kpi, prodCamps, servCamps) => {
    const TARGET_ROAS = 2;
    const k = {}; (kpi || []).forEach((r) => { k[r.metric] = r; });
    const val = (m) => (k[m] ? k[m].value : null), chg = (m) => (k[m] ? k[m].change_pct : null);
    const inr = (x) => '₹' + Math.round(x).toLocaleString('en-IN');
    const out = []; const add = (level, area, where, finding, action) => out.push({ level, area, where, finding, action });
    const roas = val('p_roas');
    if (val('p_spend') > 0 && roas != null) {
      if (roas >= TARGET_ROAS) add('good', 'Product', 'All product campaigns', 'ROAS ' + roas.toFixed(2) + '× is at or above the 2× target.', 'Keep scaling budget in steps of 15–20%.');
      else add(roas < 1 ? 'bad' : 'warn', 'Product', 'All product campaigns', 'ROAS ' + roas.toFixed(2) + '×, below the 2× target.', 'Move budget to the best campaign below; refresh offers and creatives.');
    }
    (prodCamps || []).forEach((c) => { if (c.spend >= 1000 && c.roas != null && c.roas < 1) add('bad', 'Product', c.name, 'ROAS ' + c.roas.toFixed(2) + '× on ' + inr(c.spend) + '.', 'Cut budget or pause; shift to winners.'); });
    if (chg('s_cpl') != null && chg('s_cpl') >= 20) add('warn', 'Service', 'Lead campaigns', 'Cost per lead up ' + chg('s_cpl').toFixed(0) + '% to ' + inr(val('s_cpl')) + '.', 'Check frequency and creative fatigue; test new hooks.');
    if (chg('s_cpchat') != null && chg('s_cpchat') >= 20) add('warn', 'Service', 'CTWA campaigns', 'Cost per conversation up ' + chg('s_cpchat').toFixed(0) + '% to ' + inr(val('s_cpchat')) + '.', 'Refresh CTWA creatives; check city-level costs.');
    const cpl = val('s_cpl');
    if (cpl) (servCamps || []).filter((c) => !/ctwa/i.test(c.name || '')).forEach((c) => {
      if (c.spend >= Math.max(3 * cpl, 500) && !(c.leads > 0)) add('bad', 'Service', c.name, 'Spent ' + inr(c.spend) + ' with no lead.', 'Check the form and the ad sets in this campaign.');
    });
    const qr = val('s_qlrate');
    if (val('s_leads') >= 50 && qr != null && qr < 10) add('warn', 'Service', 'Lead quality', 'Only ' + qr.toFixed(1) + '% of leads became Prospects in the CRM.', 'Shift budget to CAPI (qualified-lead) campaigns; tighten form questions.');
    (servCamps || []).forEach((c) => { if (c.won > 0) add('good', 'Service', c.name, c.won + ' won in the CRM in these dates.', 'Note the creative and city; scale carefully.'); });
    if (chg('g_cps') != null && chg('g_cps') >= 20) add('warn', 'Grow', 'Grow campaigns', 'Cost per AI analysis up ' + chg('g_cps').toFixed(0) + '% to ' + inr(val('g_cps')) + '.', 'Test new hooks for the AI hair analysis.');
    if (!out.some((x) => x.level !== 'good')) add('good', 'Account', 'All campaigns', 'No problems found by the checks.', 'Keep the daily routine going.');
    const order = { bad: 0, warn: 1, good: 2 };
    return out.sort((a, b) => order[a.level] - order[b.level]).map((x, i) => ({ id: 'b' + (i + 1), ...x }));
  }
});

dash.calc('b_alert_levels', {
  inputs: ['b_alerts'],
  title: 'Berkowits: checks by colour',
  description: 'How many checks came out red, amber and green.',
  fn: (alerts) => ['bad', 'warn', 'good'].map((level) => ({ level, count: (alerts || []).filter((x) => x.level === level).length }))
});
