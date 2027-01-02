// Views and behaviour of the app. Data comes from app.py, on the phone from mobil.js.
'use strict';

const state = {
  snapshot: null, results: null, track: [], status: {}, automation: null,
  rangeModel: 'mischung', modelPage: 'ueberblick', trackModel: 'mischung', hitHorizon: 1, regime: '', outlookHorizon: 63, reasonModel: 'lstm', reasonHorizon: 21,
  testHorizon: 21, indexDays: 252, marketDays: 252, marketAsset: 'gold', period: 'test',
  day: 59, playing: null, lstmHorizon: 21, allHorizon: 21,
};
const $ = (id) => document.getElementById(id);
const view = $('view');

async function api(path, options) {
  if (window.mobil) return mobil.get(path);
  const response = await fetch(`/api/${path}`, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Unbekannter Fehler');
  return data;
}
const post = (path) => api(path, { method: 'POST', headers: { 'X-App': 'silberprognose' } });

// ---------- Building blocks ----------

const card = (size, title, body, { hint = '', controls = '' } = {}) => `
  <section class="card ${size}">
    <div class="head"><h2>${title}</h2>${controls}</div>
    ${body}${hint ? `<p class="hint">${hint}</p>` : ''}
  </section>`;

/** Segmented control; a click stores the value in state[key] and redraws the view. */
const segments = (key, options, label) => `
  <div class="seg" role="group" aria-label="${label}">${Object.entries(options).map(([value, text]) =>
    `<button type="button" data-key="${key}" data-value="${value}" aria-pressed="${String(state[key]) === value}">${text}</button>`).join('')}</div>`;

const modelKey = (model) => `<span class="key" style="--c:var(--${model}, var(--neutral))">${ALL_MODELS[model] || model}</span>`;
const modelLegend = () => `<div class="legend">${Object.keys(MODELS).map(modelKey).join('')}</div>`;
const signed = (value, digits) => {
  const text = fmt.pct(value, digits);
  return `<span class="num ${text.startsWith('+') ? 'up' : text.startsWith('-') ? 'down' : ''}">${text}</span>`;
};
const forecast = (model, horizon) => state.snapshot.forecasts.find((f) => f.model === model && f.horizon === horizon);

// ---------- Overview ----------

/** Models of today's forecast, in display order. */
const liveModels = () => MODEL_ORDER.filter((m) => state.snapshot.models?.includes(m));
const validation = () => (state.results.netze || {}).relative || {};

/** Model with the smallest validation error for a horizon, among the given ones. */
function bestModel(horizon, models) {
  const rel = validation();
  return models.filter((m) => rel[m]?.[horizon] != null).sort((a, b) => rel[a][horizon] - rel[b][horizon])[0];
}

function overview() {
  const { markets, price, margin_factor: factor } = state.snapshot;
  const silver = markets.silver;
  const change = (days) => price / silver.at(-1 - days) - 1;
  const year = silver.slice(-252);
  const models = liveModels();
  if (!models.includes(state.rangeModel)) state.rangeModel = models[0];

  view.innerHTML = `
    ${card('s4', 'Silberpreis', `
      <div class="price num">${fmt.price(price)} <small>$ je Unze</small></div>
      <div class="hint">Schlusskurs vom ${fmt.date(state.snapshot.day)}</div>
      <dl class="figures">
        <div><dt>Zum Vortag</dt><dd>${signed(change(1))}</dd></div>
        <div><dt>1 Monat</dt><dd>${signed(change(21))}</dd></div>
        <div><dt>1 Jahr</dt><dd>${signed(change(252))}</dd></div>
        <div><dt>Schwankung</dt><dd>${fmt.price(factor)}× normal</dd></div>
        <div><dt>Jahrestief</dt><dd class="num">${fmt.price(Math.min(...year))} $</dd></div>
        <div><dt>Jahreshoch</dt><dd class="num">${fmt.price(Math.max(...year))} $</dd></div>
      </dl>`)}
    ${directionTeaser('s4')}
    ${state.snapshot.anbahnung ? `<a class="card s4 teaser stack" href="#anbahnung"><div><div class="label">Anbahnungs-Index</div>
      <div class="value num">${fmt.int(state.snapshot.anbahnung.today.big * 100)} <small>von 100</small></div></div>
      <p class="hint">${indexText(state.snapshot.anbahnung.today.big)}. Wahrscheinlichkeit, dass sich Silber in den nächsten ${state.snapshot.anbahnung.days} Handelstagen um mindestens ${fmt.int(state.snapshot.anbahnung.move * 100)} % bewegt. Eigenes Modell, siehe Anbahnung.</p></a>` : ''}
    ${card('', 'Wohin könnte der Preis gehen?', '<div id="fan" class="chart" style="height:460px"></div>', {
      controls: `<div class="controls">${segments('outlookHorizon', { 21: '1 Monat', 63: '3 Monate', 252: '1 Jahr' }, 'Zeitraum')}
        <label>Spanne für <select id="range-model">${models.map((m) => `<option value="${m}" ${m === state.rangeModel ? 'selected' : ''}>${ALL_MODELS[m]}</option>`).join('')}</select></label></div>`,
      hint: `Grau ist der bisherige Kurs, jede farbige Linie ein Modell. Die gewählte Linie ist kräftiger, ihre Fläche zeigt, wie weit ${ALL_MODELS[state.rangeModel]} im Rückblick üblicherweise danebenlag, angepasst an die aktuelle Schwankung. Mit der Maus über eine Linie fahren hebt sie hervor, ein Klick auf einen Namen oben blendet sie aus.`,
    })}
    ${card('', 'Was sagen die Modelle?', modelTable(models), {
      hint: '★ = dieses Modell hatte für diesen Zeitraum im Rückblick 2017 bis 2022 den kleinsten Fehler. Das ist ein Hinweis, keine Garantie: Live wird die Rangfolge erst nach etwa einem halben Jahr belastbar (siehe Treffer). Alle Preismodelle lernen aus denselben Kursdaten; die Richtung (oben) und der Anbahnungs-Index kommen aus eigenen, getrennten Modellen.' })}
    <section class="card notice"><h2>Wie viel ist das wert?</h2>
      <p class="hint">Bis 1 Monat waren die Modelle im Rückblick kaum besser als die Annahme „der Preis bleibt gleich“, bei 3 Monaten und 1 Jahr etwas besser, aber mit wenigen unabhängigen Zeiträumen. Bitte nicht als Kauf- oder Verkaufssignal nutzen. Keine Anlageberatung.</p></section>`;

  $('range-model').onchange = (event) => { state.rangeModel = event.target.value; render(); };
  draw('fan', () => {
    const history = { 21: 42, 63: 95, 252: 260 }[state.outlookHorizon]; // forecast takes about 40 % of the width
    const days = state.snapshot.market_days.slice(-history);
    const past = days.map((d, i) => [d, silver.slice(-history)[i]]);
    const start = [state.snapshot.day, price];
    const points = (model, field) => [start, ...Object.keys(HORIZONS).map(Number)
      .filter((h) => h <= state.outlookHorizon && forecast(model, h)).map((h) => [forecast(model, h).due, forecast(model, h)[field]])];
    const low = points(state.rangeModel, 'low');
    const high = points(state.rangeModel, 'high');
    const color = css(state.rangeModel);
    // A polygon avoids stacking two series on a time axis
    const band = {
      type: 'custom', silent: true, z: 1, data: [start], tooltip: { show: false },
      renderItem: (_, chart) => ({
        type: 'polygon', shape: { points: [...high, ...[...low].reverse()].map((p) => chart.coord([+new Date(p[0]), p[1]])) },
        style: { fill: color, opacity: 0.12 },
      }),
    };
    const all = [...past, ...low, ...high, ...models.flatMap((m) => points(m, 'price'))].map((p) => p[1]);
    const spread = Math.max(...all) - Math.min(...all);
    const step = spread > 80 ? 20 : spread > 20 ? 10 : 5;
    return {
      legend: { type: 'scroll', top: 0, left: 0, right: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 10, textStyle: { color: css('muted'), fontSize: 13 }, data: ['Bisher', ...models.map((m) => ALL_MODELS[m])] },
      grid: { left: 8, right: 20, top: 40, bottom: 6, containLabel: true },
      tooltip: axisTooltip((items) => `${fmt.date(new Date(items[0].value[0]).toISOString().slice(0, 10))}<br>${items.slice().sort((a, b) => b.value[1] - a.value[1]).map((i) => `${swatch(i.color)}${i.seriesName}: <b>${fmt.price(i.value[1])} $</b>`).join('<br>')}`),
      xAxis: axis('time', { axisLabel: { formatter: (v) => { const d = new Date(v); return d.getDate() === 1 ? d.toLocaleDateString('de-DE', { month: 'short', year: d.getMonth() ? undefined : 'numeric' }) : `${d.getDate()}.${d.getMonth() + 1}.`; } } }),
      yAxis: axis('value', { min: Math.floor(Math.min(...all) / step) * step, max: Math.ceil(Math.max(...all) / step) * step, interval: step, axisLabel: { formatter: (v) => `${fmt.int(v)} $` } }),
      series: [band, line('Bisher', past, css('neutral')),
        ...models.map((m) => {
          const chosen = m === state.rangeModel;
          return line(ALL_MODELS[m], points(m, 'price'), css(m), {
            showSymbol: true, symbolSize: chosen ? 8 : 5, z: chosen ? 5 : 3,
            lineStyle: { width: chosen ? 3 : 1.6, color: css(m) }, emphasis: { focus: 'series', lineStyle: { width: 3 } },
          });
        })],
    };
  });
}

/** Rows = models, columns = horizons; price and change, best validated model starred. */
function modelTable(models) {
  const horizons = Object.keys(HORIZONS).map(Number);
  const best = Object.fromEntries(horizons.map((h) => [h, bestModel(h, models)]));
  const cell = (m, h) => {
    const f = forecast(m, h);
    return f ? `<td class="num${best[h] === m ? ' best' : ''}">${fmt.price(f.price)} $ ${signed(f.return)}</td>` : '<td class="num">–</td>';
  };
  const majority = (h) => {
    const rows = models.map((m) => forecast(m, h)).filter(Boolean);
    const up = rows.filter((f) => f.return > 0).length;
    return `${Math.max(up, rows.length - up)} von ${rows.length}: ${up * 2 >= rows.length ? 'steigt' : 'fällt'}`;
  };
  return `<div class="scroll"><table><thead><tr><th>Modell</th>${horizons.map((h) => `<th class="num">${HORIZONS[h]}</th>`).join('')}</tr></thead><tbody>
    ${models.map((m) => `<tr${m === 'mischung' ? ' class="lead"' : ''}><td><a href="#modelle" data-model-link="${m}" style="color:inherit;text-decoration:none">${modelKey(m)}</a></td>${horizons.map((h) => cell(m, h)).join('')}</tr>`).join('')}
    <tr><td><b>Mehrheit</b></td>${horizons.map((h) => `<td class="num"><b>${majority(h)}</b></td>`).join('')}</tr>
    </tbody></table></div>`;
}

// ---------- Anbahnungs-Index ----------

const indexText = (probability) => { const p = Math.round(probability * 100) / 100; return (p >= 0.6 ? 'Bewegung um 5 % sehr wahrscheinlich' : p >= 0.4 ? 'Erhöhte Unruhe' : p >= 0.2 ? 'Normale Lage' : 'Ruhige Lage'); };

const BEWEGT = 'Silber bewegte sich danach ±5 %';

function anbahnung() {
  const a = state.snapshot.anbahnung;
  if (!a) {
    view.innerHTML = card('', 'Anbahnungs-Index', '<p class="hint">Noch nicht berechnet. Bitte einmal aktualisieren.</p>');
    return;
  }
  const big = a.today.big;
  const drivers = Object.entries(a.drivers).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 8);
  const move = fmt.int(a.move * 100);

  view.innerHTML = `
    ${card('s5', 'Bewegt sich Silber bald um 5 % oder mehr?', `
      <div id="gauge" class="chart" style="height:250px"></div>
      <p style="text-align:center;font-size:18px;font-weight:600">${indexText(big)}</p>`, {
      hint: `Der Index ist eine Wahrscheinlichkeit: Mit ${fmt.int(big * 100)} % schließt Silber in den nächsten ${a.days} Handelstagen mindestens einmal ${move} % oder mehr über oder unter dem Schlusskurs vom ${fmt.date(a.day)}. Die Richtung ist dabei egal. Im langjährigen Mittel passiert das nach ${fmt.int(a.base_rate.big * 100)} von 100 Tagen.` })}
    <section class="card s7">
      <div class="head"><h2>In welche Richtung?</h2></div>
      <dl class="figures">
        <div><dt>Nach oben: mindestens +${move} %</dt><dd class="num">${a.today.up !== undefined ? `${fmt.int(a.today.up * 100)} von 100` : '–'}</dd></div>
        <div><dt>Nach unten: mindestens −${move} %</dt><dd>nicht vorhersagbar</dd></div>
      </dl>
      <p class="hint" style="margin-top:12px">Der Wert für einen Anstieg hat die Prüfung knapp bestanden. Er steigt aber vor allem, wenn der Markt allgemein unruhig ist, und verrät daher wenig darüber, ob es eher hoch- oder runtergeht. Für einen Rückgang ist das Modell nicht besser als die einfache Häufigkeit, deshalb gibt es dafür keinen Wert.</p>
      <p class="hint notice" style="margin-top:12px;padding:10px 12px;border-radius:10px">Ein hoher Index heißt auch: Hebelprodukte wie x3 verlieren in solchen Phasen besonders schnell an Wert, und ein Ausschlag in die falsche Richtung trifft sie dreifach. Das ist keine Anlageberatung.</p>
    </section>
    ${card('', 'Verlauf: Hat sich das angebahnt?', '<div id="index-history" class="chart tall"></div>', {
      controls: segments('indexDays', { 63: '3 Monate', 252: '1 Jahr', 1260: '5 Jahre', 99999: 'Seit 2018' }, 'Zeitraum'),
      hint: 'Die Linien zeigen den Index, wie er damals ohne Wissen über die Zukunft berechnet wurde: orange für ±5 % in beide Richtungen, blau nur für +5 % nach oben. Graue Balken markieren Tage, nach denen Silber sich innerhalb von 5 Handelstagen wirklich um 5 % oder mehr bewegt hat. Gute Vorwarnung heißt: Die orange Linie steigt, bevor die grauen Balken kommen. Der Punkt ganz rechts ist der heutige Wert. Er stammt vom aktuellen Modell, das auch die unruhigen Monate 2026 kennt und deshalb höher ausfallen kann als die Linie davor.' })}
    ${card('s6', 'Was den Index heute treibt', '<div id="index-drivers" class="chart"></div>', {
      hint: 'Blau hebt den Index, rot senkt ihn. Die Länge zeigt den Einfluss im Modell.' })}
    ${card('s6', 'Stimmt der Index? Was danach wirklich passierte', '<div id="index-check" class="chart"></div>', {
      hint: 'Test 2024 bis 2026: So oft bewegte sich Silber nach Tagen mit diesem Index-Wert wirklich um 5 % oder mehr. Je höher der Index, desto öfter. Zuletzt lag der Index aber eher zu niedrig: Bei Werten zwischen 20 und 40 kam die Bewegung in rund 40 % der Fälle.' })}`;

  draw('gauge', () => ({
    series: [{
      type: 'gauge', startAngle: 200, endAngle: -20, min: 0, max: 100, splitNumber: 5, radius: '96%', center: ['50%', '62%'],
      progress: { show: true, width: 18, roundCap: true, itemStyle: { color: css(big >= 0.6 ? 'down' : big >= 0.4 ? 'xgboost' : 'ridge') } },
      axisLine: { roundCap: true, lineStyle: { width: 18, color: [[1, css('sunken')]] } },
      axisTick: { show: false }, splitLine: { show: false }, pointer: { show: false },
      axisLabel: { distance: -48, color: css('muted'), fontSize: 12 },
      detail: { offsetCenter: [0, '-4%'], fontSize: 54, fontWeight: 650, color: css('text'), formatter: (v) => fmt.int(v) },
      title: { offsetCenter: [0, '30%'], color: css('muted'), fontSize: 14 },
      data: [{ value: Math.round(big * 100), name: 'von 100' }],
    }],
  }));

  const count = Math.min(Number(state.indexDays), a.history.dates.length);
  draw('index-history', () => {
    const dates = a.history.dates.slice(-count);
    const xs = a.day === dates.at(-1) ? dates : [...dates, a.day];
    return {
      legend: { top: 0, left: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 10, textStyle: { color: css('muted'), fontSize: 13 } },
      grid: { left: 8, right: 20, top: 38, bottom: 6, containLabel: true },
      tooltip: axisTooltip((items) => `${fmt.date(items[0].axisValue)}<br>${items.filter((i) => i.seriesName !== BEWEGT && i.value != null).map((i) => `${swatch(i.color)}${i.seriesName}: <b>${fmt.int(i.value)}</b>`).join('<br>')}${a.history.event.slice(-count)[items[0].dataIndex] === 1 ? '<br>Danach bewegte sich Silber wirklich um 5 % oder mehr' : '<br>Danach blieb Silber innerhalb von ±5 %'}`),
      xAxis: axis('category', { data: xs, boundaryGap: false, axisLabel: { formatter: fmt.shortDate } }),
      yAxis: axis('value', { min: 0, max: 100, interval: 20 }),
      series: [
        { name: BEWEGT, type: 'bar', barCategoryGap: 0, silent: true, itemStyle: { color: css('neutral'), opacity: 0.18 }, data: a.history.event.slice(-count).map((e) => (e === 1 ? 100 : 0)) },
        line('Index ±5 %', a.history.big.slice(-count), css('xgboost')),
        ...(a.history.up ? [line('Index +5 % nach oben', a.history.up.slice(-count), css('ridge'))] : []),
        { name: 'Heute', type: 'scatter', symbolSize: 12, itemStyle: { color: css('xgboost'), borderColor: css('surface'), borderWidth: 2 }, data: xs.map((_, i) => (i === xs.length - 1 ? Math.round(big * 100) : null)) },
      ],
    };
  });
  draw('index-drivers', () => signedBars(drivers.map(([k]) => a.labels[k] || k), drivers.map(([, v]) => v), (v) => number(2).format(v)));
  draw('index-check', () => {
    const bins = state.results.anbahnung || [];
    return {
      grid: { left: 8, right: 16, top: 24, bottom: 26, containLabel: true },
      tooltip: tooltip({ trigger: 'item', formatter: (p) => `Index ${p.name}: In <b>${fmt.share(p.value)}</b> der ${bins[p.dataIndex].days} Fälle bewegte sich Silber danach wirklich um 5 % oder mehr` }),
      xAxis: axis('category', { data: bins.map((b) => `${b.low} bis ${b.high}`), name: 'Index-Wert', nameLocation: 'middle', nameGap: 26, nameTextStyle: { color: css('muted') }, axisLabel: { color: css('text') } }),
      yAxis: axis('value', { min: 0, max: 1, axisLabel: { formatter: (v) => fmt.share(v) } }),
      series: [{ type: 'bar', barMaxWidth: 46, itemStyle: { color: css('xgboost'), borderRadius: [4, 4, 0, 0] },
        data: bins.map((b) => b.rate), label: { show: true, position: 'top', color: css('text'), formatter: (p) => fmt.share(p.value) } }],
    };
  });
}

// ---------- Richtung ----------

function directionTeaser(size = 's6') {
  const r = state.snapshot.richtung;
  if (!r || !r.horizons) return '';
  const shown = Object.entries(r.horizons).filter(([, e]) => e.show && e.p !== undefined).sort((a, b) => a[0] - b[0]);
  if (!shown.length) {
    return `<a class="card ${size} teaser stack" href="#richtung"><div><div class="label">Richtung</div><div class="value">nicht vorhersagbar</div></div>
      <p class="hint">Für keinen Zeitraum war das Modell in der Prüfung besser als die einfache Häufigkeit.</p></a>`;
  }
  const [key, e] = shown.at(-1);
  const up = e.p >= 0.5;
  const hidden = Object.entries(r.horizons).filter(([, x]) => !(x.show && x.p !== undefined)).map(([k]) => DIRECTION_NAMES[k] || `${k} Tage`);
  return `<a class="card ${size} teaser stack" href="#richtung"><div><div class="label">Richtung ${DIRECTION_NAMES[key] || key}</div>
    <div class="value num">${fmt.share(up ? e.p : 1 - e.p)} <small>${up ? 'steigt' : 'fällt'}</small></div></div>
    <p class="hint">Chance, dass Silber am ${fmt.date(e.due)} höher schließt${e.trial ? ' (in Erprobung)' : ''}.${hidden.length ? ` ${hidden.join(' und ')}: nicht vorhersagbar.` : ''} Eigenes Richtungsmodell, siehe Richtung.</p></a>`;
}


const DIRECTION_NAMES = { 1: '1 Tag', 5: '1 Woche', 21: '1 Monat' };

function directionTile(key, entry) {
  const name = DIRECTION_NAMES[key] || `${key} Tage`;
  const due = fmt.date(entry.due);
  if (entry.show && entry.p !== undefined) {
    const up = entry.p >= 0.5;
    return card('s4', name, `
      <div class="value num direction ${up ? 'up' : 'down'}">${fmt.share(up ? entry.p : 1 - entry.p)} <small>${up ? 'steigt' : 'fällt'}</small></div>
      ${entry.trial ? '<span class="badge">in Erprobung</span>' : ''}`, {
      hint: `Chance, dass Silber am ${due} höher schließt als am nächsten Handelstag. Normal steigt Silber in ${fmt.int(entry.base * 100)} von 100 Fällen.` });
  }
  return card('s4', name, `
    <div class="value direction muted">nicht vorhersagbar</div>`, {
    hint: `Das Modell war in der Prüfung nicht besser als die einfache Häufigkeit: Silber steigt über diesen Zeitraum in ${fmt.int(entry.base * 100)} von 100 Fällen, egal was vorher war. Das ist fast ein Münzwurf.` });
}

function richtungView() {
  const r = state.snapshot.richtung;
  const res = state.results.richtung || {};
  if (!r || !r.horizons) {
    view.innerHTML = card('', 'Richtung', `<p class="hint">${r?.error || 'Noch nicht berechnet. Bitte einmal aktualisieren.'}</p>`);
    return;
  }
  const keys = Object.keys(r.horizons).sort((a, b) => a - b);
  const shown = keys.filter((k) => r.horizons[k].show && r.horizons[k].p !== undefined);
  const main = shown.at(-1);
  const drivers = main ? Object.entries(r.horizons[main].drivers).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 8) : [];
  const pos = r.positions;

  const inputs = Object.keys((r.horizons[main || keys.at(-1)] || {}).drivers || {}).map((k) => r.labels[k] || k);
  const settings = (res.settings || {}).horizons || {};
  view.innerHTML = `
    ${card('', 'Woher kommen diese Zahlen?', `<div class="prose">
      <p><b>Eigenes Richtungsmodell</b>, getrennt von den Preismodellen auf der Übersicht: eine logistische Regression, die nur eine Frage beantwortet: Schließt Silber am Ende des Zeitraums höher als am nächsten Handelstag? Die Antwort ist eine Wahrscheinlichkeit.</p>
      <p>Eingaben (${inputs.length}): ${inputs.map(esc).join(', ')}. Eine Variante mit den Terminmarkt-Positionen (CFTC) wurde geprüft und brachte nichts zusätzlich.</p>
      <p>Lernt jeden Morgen neu aus allen Tagen seit 2015. Geprüft wurde Jahr für Jahr 2017 bis 2023, immer nur mit Wissen bis zum Vorjahr.</p></div>
      <div class="scroll" style="margin-top:12px"><table><thead><tr><th>Zeitraum</th><th>Status</th><th class="num">Jahre besser als die Häufigkeit</th><th class="num">Vorteil in der Prüfung</th></tr></thead><tbody>
      ${keys.map((k) => { const e = r.horizons[k]; const st = settings[k] || {}; return `<tr><td>${DIRECTION_NAMES[k] || k}</td>
        <td>${e.show ? (e.trial ? '<span class="status warn">gezeigt, in Erprobung bis Dez. 2027</span>' : '<span class="status ok">gezeigt</span>') : '<span class="status">nicht vorhersagbar</span>'}</td>
        <td class="num">${st.positive_years != null ? `${st.positive_years} von 7` : '–'}</td><td class="num">${st.bss_validation != null ? fmt.pct(st.bss_validation, 1) : '–'}</td></tr>`; }).join('')}
      </tbody></table></div>`, {
      hint: 'Vorteil = um so viel kleiner war der Fehler (Brier-Score) als bei „Silber steigt so oft wie immer“. Schon wenige Prozent sind bei Kursen viel. Das Rechenbeispiel für x3 unten nutzt diese Wahrscheinlichkeit und die erwartete Bewegung der Mischung.' })}
    ${keys.map((k) => directionTile(k, r.horizons[k])).join('')}
    ${main ? card('s6', `Was für ${DIRECTION_NAMES[main]} spricht`, '<div id="dir-drivers" class="chart"></div>', {
      hint: 'Blau spricht für steigende, rot für fallende Kurse. Die Länge zeigt den Einfluss im Modell. Wichtigster Gedanke dahinter: Ist Silber im Vergleich zu Gold ungewöhnlich billig oder war die Angst am Markt hoch, holte Silber danach oft auf.' }) : ''}
    ${main ? card('s6', 'Stimmt die Zahl? Prüfung 2017 bis 2023', '<div id="dir-check" class="chart"></div>', {
      hint: `So oft stieg Silber über ${DIRECTION_NAMES[main]} wirklich, je nachdem, welche Chance das Modell damals ohne Wissen über die Zukunft genannt hat. Steigen die Balken von links nach rechts, passt die Zahl.` }) : ''}
    ${card('', 'Besser als die einfache Häufigkeit? Prüfung je Jahr', '<div id="dir-years" class="chart"></div>', {
      hint: 'Über null heißt: In diesem Jahr war das Modell besser als „Silber steigt so oft wie immer“. 1 Tag und 1 Woche liegen meist bei null oder darunter und werden deshalb nicht angezeigt. Für 1 Monat klappte es in 6 von 7 Jahren. Weil es dafür keinen Schlusstest mehr gibt, läuft dieser Wert bis Dezember 2027 in Erprobung und wird dann mit den täglich gesammelten Werten überprüft.' })}
    ${card('s8', 'Wer setzt auf Silber? Positionen am Terminmarkt', '<div id="dir-positions" class="chart"></div>', {
      hint: `Netto-Position in Prozent aller offenen Kontrakte an der COMEX (Bericht der US-Aufsicht CFTC vom ${fmt.date(pos.report_date)}, erscheint freitags). Spekulanten sind vor allem Fonds, Absicherer sind Minen, Händler und Banken. Die Prüfung zeigte: Für die Prognose bringen diese Daten nichts zusätzlich. Sie zeigen aber, wie der Markt aufgestellt ist.` })}
    ${card('s4', 'Stand der Positionen', `<dl class="figures">
      <div><dt>Spekulanten netto</dt><dd class="num">${fmt.pct(pos.mm_net, 1)}</dd></div>
      <div><dt>Absicherer netto</dt><dd class="num">${fmt.pct(pos.hedger_net, 1)}</dd></div>
      <div><dt>Spekulanten im 3-Jahres-Vergleich</dt><dd>${Math.abs(pos.mm_net_z) >= 2 ? 'sehr ungewöhnlich' : Math.abs(pos.mm_net_z) >= 1 ? 'auffällig' : 'normal'} ${pos.mm_net_z < 0 ? '(wenig long)' : '(viel long)'}</dd></div>
      <div><dt>Bericht vom</dt><dd>${fmt.date(pos.report_date)}</dd></div></dl>
      ${r.warning ? `<p class="hint notice" style="margin-top:12px;padding:10px 12px;border-radius:10px">${r.warning}</p>` : ''}`)}
    ${leverageCard()}
    <a class="card teaser" href="#papier"><div><div class="label">Papier-Protokoll</div><div class="value" style="font-size:22px">Wie wären die Signale ausgegangen?</div></div>
      <p class="hint">Jedes Signal der Richtung, der Mischung, des Index und jede Großereignis-Meldung wird ohne echtes Geld nachverfolgt. Zum Protokoll →</p></a>
    <section class="card notice"><h2>Wie viel ist das wert?</h2>
      <p class="hint">Gemessen wird ab dem Schlusskurs des nächsten Handelstags, weil die Prognose erst morgens fertig ist. Eine Chance von 60 % heißt: In 4 von 10 Fällen geht es trotzdem runter. Ein Monat ist für Hebelprodukte wie x3 lang: Sie verlieren bei Schwankung auch dann an Wert, wenn Silber am Ende leicht steigt. Das ist keine Anlageberatung.</p></section>`;

  if (main) {
    draw('dir-drivers', () => signedBars(drivers.map(([k]) => r.labels[k] || k), drivers.map(([, v]) => v), (v) => number(2).format(v)));
    const bins = (res.calibration || {})[main] || [];
    draw('dir-check', () => ({
      grid: { left: 8, right: 16, top: 24, bottom: 26, containLabel: true },
      tooltip: tooltip({ trigger: 'item', formatter: (p) => `Genannte Chance ${p.name}: Silber stieg in <b>${fmt.share(p.value)}</b> der ${bins[p.dataIndex].days} Fälle` }),
      xAxis: axis('category', { data: bins.map((b) => `${fmt.int(Math.max(b.low, 0) * 100)} bis ${fmt.int(b.high * 100)} %`), name: 'genannte Chance', nameLocation: 'middle', nameGap: 26, nameTextStyle: { color: css('muted') }, axisLabel: { color: css('text') } }),
      yAxis: axis('value', { min: 0, max: 1, axisLabel: { formatter: (v) => fmt.share(v) } }),
      series: [{ type: 'bar', barMaxWidth: 46, itemStyle: { color: css('ridge'), borderRadius: [4, 4, 0, 0] },
        data: bins.map((b) => b.rate), label: { show: true, position: 'top', color: css('text'), formatter: (p) => fmt.share(p.value) },
        markLine: { silent: true, symbol: 'none', label: { show: false }, lineStyle: { color: css('neutral'), type: 'dashed' }, data: [{ yAxis: 0.5 }] } }],
    }));
  }
  const years = res.years || {};
  const allYears = [...new Set(Object.values(years).flatMap(Object.keys))].sort();
  const colors = [css('ridge'), css('xgboost'), css('lstm')];
  draw('dir-years', () => ({
    legend: { top: 0, left: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 10, textStyle: { color: css('muted'), fontSize: 13 } },
    grid: { left: 8, right: 16, top: 38, bottom: 6, containLabel: true },
    tooltip: axisTooltip((items) => `${items[0].axisValue}<br>${items.map((i) => `${swatch(i.color)}${i.seriesName}: <b>${number(3).format(i.value)}</b>`).join('<br>')}`, { axisPointer: { type: 'shadow', shadowStyle: { color: css('neutral'), opacity: 0.1 } } }),
    xAxis: axis('category', { data: allYears }),
    yAxis: axis('value', { axisLabel: { formatter: (v) => number(2).format(v) } }),
    series: Object.keys(years).sort((a, b) => a - b).map((k, i) => ({
      name: DIRECTION_NAMES[k] || `${k} Tage`, type: 'bar', barMaxWidth: 18, barGap: '15%',
      itemStyle: { color: colors[i % colors.length], borderColor: css('surface'), borderWidth: 1 },
      data: allYears.map((y) => ({ value: years[k][y], itemStyle: { borderRadius: years[k][y] < 0 ? [0, 0, 4, 4] : [4, 4, 0, 0] } })),
    })),
  }));
  const h = r.history;
  draw('dir-positions', () => ({
    legend: { top: 0, left: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 10, textStyle: { color: css('muted'), fontSize: 13 } },
    grid: { left: 8, right: 20, top: 38, bottom: 6, containLabel: true },
    tooltip: axisTooltip((items) => `Bericht vom ${fmt.date(items[0].axisValue)}<br>${items.map((i) => `${swatch(i.color)}${i.seriesName}: <b>${number(1).format(i.value)} %</b>`).join('<br>')}`),
    xAxis: axis('category', { data: h.dates, boundaryGap: false, axisLabel: { formatter: (d) => d.slice(0, 4) } }),
    yAxis: axis('value', { axisLabel: { formatter: (v) => `${number(0).format(v)} %` } }),
    series: [line('Spekulanten', h.speculators, css('ridge')), line('Absicherer', h.hedgers, css('xgboost'),
      { markLine: { silent: true, symbol: 'none', label: { show: false }, lineStyle: { color: css('neutral'), type: 'solid' }, data: [{ yAxis: 0 }] } })],
  }));
}

// Text from outside (news feeds) is escaped before it enters the page
const esc = (text) => String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeLink = (url) => (/^https?:\/\//i.test(String(url)) ? esc(url) : '#');

// ---------- Models: overview and one page per model ----------

const H5 = [1, 5, 21, 63, 252];

function modelsView() {
  const rel = validation();
  const present = MODEL_ORDER.filter((m) => rel[m] || state.snapshot.models?.includes(m));
  const page = present.includes(state.modelPage) ? state.modelPage : 'ueberblick';
  const chips = `<section class="card"><div class="chips" role="group" aria-label="Modell">
    <button type="button" class="plain" data-key="modelPage" data-value="ueberblick" aria-pressed="${page === 'ueberblick'}">Überblick: Wer ist wo am besten?</button>
    ${present.map((m) => `<button type="button" data-key="modelPage" data-value="${m}" aria-pressed="${page === m}" style="--c:var(--${m})">${ALL_MODELS[m]}</button>`).join('')}
  </div></section>`;
  if (page === 'ueberblick') {
    view.innerHTML = chips + comparisonHtml();
    comparisonDraw();
  } else {
    view.innerHTML = chips + modelDetailHtml(page) + (page === 'lstm' ? lstmHtml() : '');
    modelDetailDraw(page);
    if (page === 'lstm') lstmDraw();
  }
}

/** Validation folds better than "price stays the same", out of 5 folds x 5 horizons. */
function wins(m) {
  const folds = ((state.results.netze || {}).folds || {})[m] || {};
  const values = Object.values(folds).flat();
  return { better: values.filter((v) => v < 1).length, total: values.length };
}

function learningVerdict(m) {
  const { better, total } = wins(m);
  if (!total) return '<span class="status">keine Prüfung</span>';
  if (better >= 15) return `<span class="status ok">lernt brauchbare Muster (${better} von ${total})</span>`;
  if (better >= 9) return `<span class="status warn">lernt wenig (${better} von ${total})</span>`;
  return `<span class="status">kaum besser als Raten (${better} von ${total})</span>`;
}

function reliabilityCards() {
  const nets = state.results.netze || {};
  if (!nets.relative) return '';
  const rel = nets.relative;
  const models = MODEL_ORDER.filter((m) => rel[m]);
  const best = Object.fromEntries(H5.map((h) => [h, bestModel(h, models)]));
  const daily = (m) => (state.snapshot.models || []).includes(m);
  return `
    ${card('', 'Welches Modell ist wo am zuverlässigsten?', `<div class="scroll"><table><thead><tr><th>Modell</th><th>Art</th>${H5.map((h) => `<th class="num">${HORIZONS[h]}</th>`).join('')}<th>täglich dabei</th><th>Lernt es?</th></tr></thead><tbody>
      ${models.map((m) => `<tr${m === 'mischung' ? ' class="lead"' : ''}><td><button type="button" data-key="modelPage" data-value="${m}" style="border:0;background:none;padding:0">${modelKey(m)}</button></td><td>${MODEL_INFO[m]?.family || ''}</td>
        ${H5.map((h) => { const v = rel[m][h]; return `<td class="num ${best[h] === m ? 'best' : ''} ${v < 1 ? 'cell-good' : 'cell-bad'}">${v == null ? '–' : number(3).format(v)}</td>`; }).join('')}
        <td>${daily(m) ? 'ja' : 'nein'}</td><td>${learningVerdict(m)}</td></tr>`).join('')}
      <tr><td>${modelKey('zero_return')}</td><td>Vergleich</td>${H5.map(() => '<td class="num">1,000</td>').join('')}<td></td><td></td></tr>
      </tbody></table></div>`, {
      hint: 'Fehler im Rückblick 2017 bis 2022 im Verhältnis zu „Preis bleibt gleich“, Mittel über 5 Prüfabschnitte. Unter 1 (blau hinterlegt) heißt besser, ★ = bester Wert je Zeitraum. „Lernt es?“ zählt, in wie vielen der 25 Prüfungen (5 Abschnitte × 5 Zeiträume) das Modell besser war. Kursprognosen sind schwer: Werte knapp unter 1 sind schon ein Erfolg. Wie sich die Modelle live schlagen, steht unter Treffer.' })}
    ${card('', 'Vorteil gegenüber „Preis bleibt gleich“ je Zeitraum', `<div id="all-models" class="chart"></div>`, {
      controls: segments('allHorizon', { 1: '1 Tag', 5: '1 Woche', 21: '1 Monat', 63: '3 Monate', 252: '1 Jahr' }, 'Zeitraum'),
      hint: 'Balken nach rechts: kleinerer Fehler als „Preis bleibt gleich“. „+Z“ und „+W“ sind Prüfvarianten mit Angebot/Nachfrage bzw. Nachrichten-Indizes; sie laufen nur täglich mit, wenn sie übernommen wurden. Chronos und TimesFM haben die Prüfjahre beim Vortraining womöglich gesehen.' })}`;
}

function drawAllModels() {
  const nets = state.results.netze || {};
  if (!nets.relative) return;
  const h = Number(state.allHorizon);
  const name = (m) => (m.includes('+') ? `${ALL_MODELS[m.split('+')[0]] || m.split('+')[0]} +${m.split('+')[1]}` : ALL_MODELS[m] || m);
  const entries = Object.entries(nets.relative).map(([m, row]) => [m, 1 - row[h]]).sort((a, b) => b[1] - a[1]);
  draw('all-models', () => signedBars(entries.map(([m]) => name(m)), entries.map(([, v]) => v), (v) => fmt.pct(v, 1)));
}

function currentRegime() {
  const silver = state.snapshot.markets.silver.slice(-61);
  const r = silver.slice(1).map((v, i) => Math.log(v / silver[i]));
  const sd = (x) => { const m = x.reduce((a, b) => a + b, 0) / x.length; return Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1)); };
  return sd(r.slice(-5)) > sd(r) ? 'unruhig' : 'ruhig';
}

function modelDetailHtml(m) {
  const info = MODEL_INFO[m] || {};
  const nets = state.results.netze || {};
  const daily = (state.snapshot.models || []).includes(m);
  const net = (nets.nets || {})[m];
  const live = liveRank()[m] || {};
  const top = H5.filter((h) => bestModel(h, MODEL_ORDER.filter((x) => validation()[x])) === m);
  const settings = net ? `${net.units} Zellen je Schicht, Lernrate ${number(4).format(net.learning_rate)}, ${net.epochs} Lernrunden im täglichen Lauf.` : '';
  let extra = '';
  if (net) {
    extra = card('s5', 'Einstellungssuche', `<div class="scroll"><table><thead><tr><th class="num">Zellen</th><th class="num">Lernrate</th><th class="num">Fehler</th></tr></thead><tbody>
      ${net.grid.map((g) => `<tr><td class="num">${g.units}</td><td class="num">${number(4).format(g.learning_rate)}</td><td class="num ${g.units === net.units && g.learning_rate === net.learning_rate ? 'best' : ''}">${number(3).format(g.score)}</td></tr>`).join('')}
      </tbody></table></div>`, { hint: '4 Einstellungen am ersten Prüfabschnitt getestet, die beste (★) gilt. Fehler wie oben, kleiner ist besser.' });
  } else if (m === 'mischung') {
    if (!state.regime) state.regime = currentRegime();
    extra = card('', 'Wer zählt wie viel?', '<div id="m-weights" class="chart"></div>', {
      controls: segments('regime', { ruhig: 'ruhiger Markt', unruhig: 'unruhiger Markt' }, 'Marktlage'),
      hint: `Anteil jedes Modells an der Mischung je Zeitraum. Gerade ist der Markt ${currentRegime()}. Wer im Rückblick in dieser Lage kleinere Fehler hatte, bekommt mehr Gewicht.` });
  } else if (state.snapshot.effects?.[m]) {
    extra = card('s5', 'Was die 1-Monats-Prognose treibt', '<div id="m-effects" class="chart"></div>', {
      hint: 'Blau hebt, rot senkt die Prognose. Mehr Zeiträume und Modelle unter Gründe.' });
  }
  return `
    ${card('s8', `${modelKey(m)} <small class="hint" style="font-weight:400">${info.family || ''}</small>`, `<div class="prose">
      <p>${info.what || ''}</p>
      <p><b>Liest:</b> ${info.inputs || ''}</p>
      <p><b>Lernt:</b> ${info.training || ''} ${settings}</p>
      <p><b>Stand:</b> ${daily ? 'läuft täglich mit' : 'läuft nicht täglich mit'} · ${learningVerdict(m)}${top.length ? ` · im Rückblick bestes Modell für ${top.map((h) => HORIZONS[h]).join(', ')}` : ''}</p></div>`)}
    ${card('s4', 'Prognose heute', daily ? `<div class="outputs">${H5.map((h) => { const f = forecast(m, h); return f ? `<div class="row"><span>${HORIZONS[h]}</span><b class="num">${fmt.price(f.price)} $ ${signed(f.return)}</b></div>` : ''; }).join('')}</div>` : '<p class="hint">Dieses Modell rechnet nicht täglich mit.</p>')}
    ${card('s7', 'Prüfung im Rückblick 2017 bis 2022', '<div id="m-folds" class="chart"></div>', {
      hint: 'Balken: mittlerer Vorteil gegenüber „Preis bleibt gleich“, über null heißt besser. Punkte: die 5 einzelnen Prüfabschnitte. Liegen die Punkte weit auseinander, hängt das Ergebnis stark vom Zeitraum ab.' })}
    ${card('s5', 'Live seit Dezember 2026', `<div class="scroll"><table><thead><tr><th>Zeitraum</th><th class="num">fällig</th><th class="num">Fehler live</th><th class="num">Rückblick</th></tr></thead><tbody>
      ${H5.map((h) => { const r = live[h]; const v = validation()[m]?.[h]; return `<tr><td>${HORIZONS[h]}</td><td class="num">${r ? r.n : 0}</td><td class="num">${r && r.relative != null ? number(3).format(r.relative) : '–'}</td><td class="num">${v != null ? number(3).format(v) : '–'}</td></tr>`; }).join('')}
      </tbody></table></div>`, { hint: 'Fehler im Verhältnis zu „Preis bleibt gleich“. Belastbar ab etwa 120 fälligen Prognosen je Zeitraum.' })}
    ${extra}`;
}

function modelDetailDraw(m) {
  const nets = state.results.netze || {};
  const folds = (nets.folds || {})[m];
  const mean = (nets.relative || {})[m];
  if (folds && mean) {
    draw('m-folds', () => ({
      grid: { left: 8, right: 16, top: 16, bottom: 6, containLabel: true },
      tooltip: tooltip({ trigger: 'item', formatter: (p) => `${p.name}: <b>${fmt.pct(p.value[1] ?? p.value, 1)}</b>${p.seriesType === 'scatter' ? ' (ein Prüfabschnitt)' : ' (Mittel)'}` }),
      xAxis: axis('category', { data: H5.map((h) => HORIZONS[h]), axisLabel: { color: css('text') } }),
      yAxis: axis('value', { axisLabel: { formatter: (v) => fmt.pct(v, 0) } }),
      series: [{ type: 'bar', barMaxWidth: 34, data: H5.map((h) => ({ value: 1 - mean[h], itemStyle: { color: css(m), opacity: 0.85, borderRadius: mean[h] > 1 ? [0, 0, 4, 4] : [4, 4, 0, 0] } })),
        markLine: { silent: true, symbol: 'none', label: { show: false }, lineStyle: { color: css('neutral'), type: 'solid' }, data: [{ yAxis: 0 }] } },
      { type: 'scatter', symbolSize: 8, itemStyle: { color: css('text'), opacity: 0.55 },
        data: H5.flatMap((h, i) => (folds[h] || []).map((v) => [i, 1 - v])) }],
    }));
  }
  if (m === 'mischung' && nets.mixture_weights?.[state.regime]) {
    const weights = nets.mixture_weights[state.regime];
    const members = MODEL_ORDER.filter((x) => weights[x]);
    draw('m-weights', () => ({
      legend: { top: 0, left: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 10, textStyle: { color: css('muted'), fontSize: 13 } },
      grid: { left: 8, right: 16, top: 40, bottom: 6, containLabel: true },
      tooltip: axisTooltip((items) => `${items[0].axisValue}<br>${items.slice().reverse().map((i) => `${swatch(i.color)}${i.seriesName}: <b>${fmt.share(i.value)}</b>`).join('<br>')}`, { axisPointer: { type: 'shadow', shadowStyle: { color: css('neutral'), opacity: 0.1 } } }),
      xAxis: axis('category', { data: H5.map((h) => HORIZONS[h]), axisLabel: { color: css('text') } }),
      yAxis: axis('value', { max: 1, axisLabel: { formatter: (v) => fmt.share(v) } }),
      series: members.map((x) => ({ name: ALL_MODELS[x], type: 'bar', stack: 'w', barMaxWidth: 48, data: weights[x],
        itemStyle: { color: css(x), borderColor: css('surface'), borderWidth: 2 } })),
    }));
  }
  if (state.snapshot.effects?.[m]) {
    const column = Object.keys(HORIZONS).map(Number).indexOf(21);
    const top = state.snapshot.features.map((name, i) => ({ name: FEATURE_NAMES[name] || name, value: state.snapshot.effects[m][i][column] }))
      .sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, 8);
    draw('m-effects', () => signedBars(top.map((t) => t.name), top.map((t) => t.value), (v) => `${v > 0 ? '+' : ''}${number(2).format(v * 100)} %`));
  }
}

// ---------- Data: supply, scarcity, news ----------

function datenView() {
  const d = state.snapshot.daten || {};
  const s = d.supply;
  const curve = d.curve;
  view.innerHTML = `
    ${(d.warnings || []).length ? `<section class="card notice"><h2>Hinweise</h2>${d.warnings.map((w) => `<p class="hint">${esc(w)}</p>`).join('')}</section>` : ''}
    ${card('s5', 'Ist Silber knapp?', curve && curve.lease_rate != null ? `
      <div class="direction num">${curve.lease_rate > 0 ? '+' : ''}${number(1).format(curve.lease_rate * 100)} <small>% implizite Leasingrate</small></div>
      <p>${curve.lease_rate > 0.02 ? 'Physisches Silber ist knapp.' : curve.lease_rate > 0 ? 'Leicht angespannt.' : 'Keine Knappheit erkennbar.'}</p>` : '<p class="hint">Heute nicht abgerufen.</p>', {
      hint: curve && curve.near ? `Vergleich der Terminkontrakte ${curve.near.replace('.CMX', '')} und ${curve.far.replace('.CMX', '')}: Der spätere kostet ${fmt.pct(curve.carry, 1)} pro Jahr mehr, der US-Zins liegt bei ${fmt.pct(curve.tbill, 1).replace('+', '')}. Ist der Aufschlag kleiner als der Zins, leihen sich Händler Silber teuer, es ist also knapp. Wird ab Dezember 2026 täglich gesammelt (bisher ${fmt.int(curve.collected_days || 1)} Tage) und fließt ab 250 Tagen in die Prüfung ein.` : '' })}
    ${card('s7', 'Silber in Londoner Tresoren', s ? '<div id="lbma" class="chart"></div>' : '<p class="hint">Keine Daten.</p>', {
      hint: 'Monatsende-Bestände der LBMA in Millionen Unzen. Sinkende Bestände bedeuten: Es wird mehr abgezogen als eingelagert.' })}
    ${s ? card('', 'Angebot und Nachfrage weltweit (World Silver Survey)', `<div id="balance" class="chart"></div>
      ${s.survey_overdue ? '<p class="hint notice" style="margin-top:12px;padding:10px 12px;border-radius:10px">Der neue World Silver Survey ist erschienen, aber noch nicht eingetragen. Anleitung: data/manual/LIESMICH.md.</p>' : ''}`, {
      hint: 'Marktbilanz je Jahr in Millionen Unzen: über null mehr Angebot als Nachfrage, unter null ein Defizit. Seit 2021 fehlt jedes Jahr Silber. Wird einmal im Jahr von Hand ergänzt.' }) : ''}
    ${s ? card('', 'Diese Werte prüfen die Modelle als Eingabe', `<dl class="figures" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">${Object.entries(s.values).map(([k, v]) => `<div><dt>${s.labels[k] || k}</dt><dd class="num">${v == null ? '–' : number(3).format(v)}</dd></div>`).join('')}</dl>`, {
      hint: 'Bestände und Solar als Veränderung (Logarithmus), Bilanz in 100 Mio. Unzen, Fed-Termine als Anteil von 60 Handelstagen. Ob sie die Prognose verbessern, steht unter Vergleich.' }) : ''}`;

  if (s) {
    draw('lbma', () => ({
      grid: { left: 8, right: 20, top: 16, bottom: 6, containLabel: true },
      tooltip: axisTooltip((items) => `${fmt.date(items[0].axisValue)}: <b>${fmt.int(items[0].value)} Mio. Unzen</b>`),
      xAxis: axis('category', { data: s.lbma.months, boundaryGap: false, axisLabel: { formatter: (v) => v.slice(0, 4) } }),
      yAxis: axis('value', { scale: true, axisLabel: { formatter: (v) => fmt.int(v) } }),
      series: [line('London', s.lbma.silver_moz, css('ridge'))],
    }));
    const years = s.survey.map((r) => String(r.datenjahr));
    draw('balance', () => ({
      grid: { left: 8, right: 16, top: 24, bottom: 6, containLabel: true },
      tooltip: tooltip({ trigger: 'item', formatter: (p) => { const r = s.survey[p.dataIndex]; return `${r.datenjahr}: <b>${number(1).format(r.bilanz_moz)} Mio. Unzen</b><br>Solar-Nachfrage ${number(1).format(r.pv_moz)} Mio. Unzen<br><small>${r.quelle}</small>`; } }),
      xAxis: axis('category', { data: years }),
      yAxis: axis('value', { axisLabel: { formatter: (v) => fmt.int(v) } }),
      series: [{ type: 'bar', barMaxWidth: 28, data: s.survey.map((r) => ({ value: r.bilanz_moz, itemStyle: { color: r.bilanz_moz < 0 ? css('div-low') : css('div-high'), borderRadius: r.bilanz_moz < 0 ? [0, 0, 4, 4] : [4, 4, 0, 0] } })),
        markLine: { silent: true, symbol: 'none', label: { show: false }, lineStyle: { color: css('neutral'), type: 'solid' }, data: [{ yAxis: 0 }] } }],
    }));
  }
}

// ---------- News: process, silver news, world news, historical test ----------

function newsView() {
  const d = state.snapshot.daten || {};
  const news = d.news;
  const signedNumber = (v, digits = 2) => `<span class="num ${v > 0.005 ? 'up' : v < -0.005 ? 'down' : ''}">${v > 0 ? '+' : ''}${number(digits).format(v)}</span>`;
  const newsText = (v) => (v >= 0.5 ? 'eher positiv für Silber' : v <= -0.5 ? 'eher negativ für Silber' : 'gemischt bis neutral');
  const warnings = (d.warnings || []).filter((w) => /Nachricht|Welt|Sprachmodell|GPR|EPU/.test(w));
  view.innerHTML = `
    ${card('', 'So läuft die Nachrichten-Auswertung', `<ol class="steps">
      <li><h3>1. Sammeln, stündlich</h3><p>GitHub liest jede Stunde 9 freie Nachrichtenseiten (rund 300 Schlagzeilen am Tag) und morgens 5 Seiten nur zu Silber.</p></li>
      <li><h3>2. Bewerten</h3><p>Claude liest jede Überschrift: Wie groß ist die Reichweite, wie schwer das Ereignis, eher gut oder schlecht für Silber? Gleiche Ereignisse aus mehreren Quellen zählen einmal.</p></li>
      <li><h3>3. Tageswerte</h3><p>Daraus entstehen Welt-Risiko, Schock ja oder nein und die mittlere Wirkung. Sie werden jeden Tag gespeichert.</p></li>
      <li><h3>4. Melden</h3><p>Großereignisse kommen sofort aufs Handy, wichtige Meldungen und Kurssprünge tagsüber, jeweils mit Zeitstempel.</p></li>
      <li><h3>5. Nachprüfen</h3><p>Das Papier-Protokoll hält fest, wie sich Silber nach jeder Großereignis-Meldung bewegt hat. Ab etwa 250 gesammelten Tagen (Dezember 2027) wird geprüft, ob die Werte die Modelle verbessern.</p></li></ol>`, {
      hint: 'Bis dahin fließen die eigenen Nachrichtenwerte nicht in die Prognose ein, sie werden nur angezeigt und gemeldet. Für einen früheren Test gibt es unten zwei Nachrichten-Indizes, die bis 1985 zurückreichen.' })}
    ${warnings.length ? `<section class="card notice"><h2>Hinweise</h2>${warnings.map((w) => `<p class="hint">${esc(w)}</p>`).join('')}</section>` : ''}
    ${card('s5', 'Nachrichten heute', news && news.today ? `
      <div class="direction">${signedNumber(news.today.score)} <small>von −2 bis +2</small></div>
      <p>${newsText(news.today.score)}, ${fmt.int(news.today.relevant)} von ${fmt.int(news.today.headlines)} Meldungen betreffen Silber.</p>` : `
      <div class="direction muted">noch nicht bewertet</div><p class="hint">${news ? `${fmt.int(news.headlines_today)} Überschriften gesammelt.` : 'Noch keine Nachrichten abgerufen.'}</p>`, {
      hint: `Claude bewertet jede Überschrift der letzten 24 Stunden: Wie wichtig für Silber, eher steigend oder fallend? Quellen: ${news ? news.sources.join(', ') : 'Google News, Bing News, Yahoo Finance, Investing.com, FXStreet'}.${news && news.failed_sources.length ? ` Heute nicht erreichbar: ${esc(news.failed_sources.join(', '))}.` : ''} Fließt ab etwa 250 gesammelten Tagen in die Modelle ein, wenn die Prüfung zeigt, dass es hilft${news ? ` (bewertet bisher: ${fmt.int(news.collected_days || 0)} Tage)` : ''}.` })}
    ${card('s7', 'Wichtigste Meldungen', news && news.top.length ? `<ul class="headlines">${news.top.map((n) => `<li>${signedNumber(n.impact, 0)} <a href="${safeLink(n.link)}" target="_blank" rel="noopener noreferrer">${esc(n.title)}</a> <small class="hint">${esc(n.source)}</small></li>`).join('')}</ul>` : '<p class="hint">Erscheint, sobald die Überschriften bewertet sind.</p>')}
    ${news && news.history && news.history.day && news.history.day.length > 1 ? card('', 'Nachrichten-Stimmung im Verlauf', '<div id="news-history" class="chart"></div>') : ''}
    ${worldCards(d)}
    ${historyCards(d)}`;
  drawWorld(d);
  drawHistory(d);
  if (news && news.history && news.history.day && news.history.day.length > 1) {
    draw('news-history', () => ({
      grid: { left: 8, right: 20, top: 16, bottom: 6, containLabel: true },
      tooltip: axisTooltip((items) => `${fmt.date(items[0].axisValue)}: <b>${number(2).format(items[0].value)}</b>`),
      xAxis: axis('category', { data: news.history.day, boundaryGap: false, axisLabel: { formatter: fmt.shortDate } }),
      yAxis: axis('value', { min: -2, max: 2, interval: 1 }),
      series: [line('Stimmung', news.history.score, css('ridge'), { showSymbol: true,
        markLine: { silent: true, symbol: 'none', label: { show: false }, lineStyle: { color: css('neutral'), type: 'solid' }, data: [{ yAxis: 0 }] } })],
    }));
  }

}

const W_NAMES = { ridge: 'Ridge', lstm_tief: 'LSTM 3 Schichten', gru: 'GRU', tcn: 'TCN', transformer: 'Transformer', lstm: 'LSTM' };

/** Group W: GPR and EPU since 1985, the test result and the shock study. */
function historyCards(d) {
  const nets = state.results.netze || {};
  const w = nets.w || {};
  const study = nets.w_shock_study;
  const lage = d.weltlage;
  const verdict = Object.keys(w).length ? (Object.values(w).some((x) => x.adopted) ? 'Ja, zumindest für ein Modell.' : 'Nein, nach der festgelegten Regel nicht.') : 'Prüfung läuft noch.';
  return `
    ${card('', 'Haben Nachrichten früher die Prognose verbessert?', `<div class="prose">
      <p><b>${verdict}</b> Getestet mit zwei frei verfügbaren Tagesindizes, die aus Zeitungsartikeln gezählt werden: dem geopolitischen Risiko (GPR, Krieg, Terror, Spannungen) und der wirtschaftspolitischen Unsicherheit (EPU). Sie wurden mit der Verzögerung, mit der sie wirklich erscheinen, an die Modelle angehängt und in denselben 5 Prüfabschnitten 2017 bis 2022 geprüft.</p></div>
      ${Object.keys(w).length ? `<div class="scroll" style="margin-top:12px"><table><thead><tr><th>Modell</th><th class="num">Abschnitte besser</th><th class="num">Fehler ohne</th><th class="num">mit</th><th class="num">1 Tag</th><th class="num">1 Woche</th><th class="num">1 Monat</th><th>übernommen</th></tr></thead><tbody>
      ${Object.entries(w).map(([m, x]) => `<tr><td>${modelKey(m)}</td><td class="num">${x.folds_better} von 5</td><td class="num">${number(3).format(x.mean_without)}</td><td class="num">${number(3).format(x.mean_with)}</td>
        ${['1', '5', '21'].map((h) => `<td class="num">${number(3).format(x.short[h].without)} → ${number(3).format(x.short[h].with)}</td>`).join('')}<td>${x.adopted ? '<span class="status ok">ja</span>' : '<span class="status">nein</span>'}</td></tr>`).join('')}
      </tbody></table></div>` : ''}`, {
      hint: 'Fehler im Verhältnis zu „Preis bleibt gleich“, kleiner ist besser. Übernommen wird nur, wenn der Fehler in mindestens 3 von 5 Abschnitten und im Mittel sinkt (Regel vorab festgelegt, docs/NETZE_PRUEFREGEL.md). Die eigenen Claude-Bewertungen messen etwas anderes und werden ab Dezember 2027 eigens geprüft.' })}
    ${card('s4', 'Was passierte nach Schock-Tagen?', study ? `<div class="scroll"><table><thead><tr><th>Danach</th><th class="num">gestiegen</th><th class="num">Ausschlag</th></tr></thead><tbody>
      ${Object.entries(study.horizons).map(([h, r]) => `<tr><td>${HORIZONS[h]}</td><td class="num">${r.up_after == null ? '–' : fmt.share(r.up_after)} <small class="hint">sonst ${fmt.share(r.up_all)}</small></td>
        <td class="num">${r.abs_after == null ? '–' : fmt.pct(r.abs_after, 1).replace('+', '±')} <small class="hint">sonst ${fmt.pct(r.abs_all, 1).replace('+', '±')}</small></td></tr>`).join('')}
      </tbody></table></div>` : '<p class="hint">Erscheint nach der Prüfung.</p>', {
      hint: `Schock-Tag = geopolitisches Risiko mehr als dreimal so hoch wie normal${study ? `, seit 2015 ${study.shocks}-mal (${study.days.map((x) => fmt.date(x)).join(', ')})` : ''}. Gezählt ab dem Tag, an dem der Wert bekannt war, also etwa eine Woche nach dem Ereignis. „Ausschlag“ = mittlere Bewegung in beide Richtungen. So wenige Fälle können Zufall sein, deshalb nur zur Anschauung.` })}
    ${lage ? card('s4', 'Geopolitisches Risiko (GPR), letztes Jahr', '<div id="gpr-history" class="chart low"></div>', {
      hint: `Wochenmittel, 100 = Durchschnitt 1985 bis 2019. Letzter Wert vom ${fmt.date(lage.gpr_latest)}. Quelle: Caldara und Iacoviello.` }) : ''}
    ${lage ? card('s4', 'Wirtschaftspolitische Unsicherheit (EPU), letztes Jahr', '<div id="epu-history" class="chart low"></div>', {
      hint: `Wochenmittel, 100 = Durchschnitt 1985 bis 2009. Letzter Wert vom ${fmt.date(lage.epu_latest)}. Quelle: Baker, Bloom und Davis.` }) : ''}`;
}

function drawHistory(d) {
  const lage = d.weltlage;
  if (!lage) return;
  [['gpr', 'ridge'], ['epu', 'xgboost']].forEach(([name, color]) => draw(`${name}-history`, () => {
    const h = lage.history[name];
    return {
      grid: { left: 8, right: 20, top: 16, bottom: 6, containLabel: true },
      tooltip: axisTooltip((items) => `Woche bis ${fmt.date(items[0].axisValue)}: <b>${fmt.int(items[0].value)}</b>`),
      xAxis: axis('category', { data: h.day, boundaryGap: false, axisLabel: { formatter: fmt.shortDate } }),
      yAxis: axis('value', { min: 0 }),
      series: [line(name.toUpperCase(), h.value, css(color))],
    };
  }));
}

// ---------- World news and alarms ----------

const SEVERITY = { 1: 'bemerkenswert', 2: 'wichtig', 3: 'Großereignis' };
const REACH = { 0: 'lokal', 1: 'ein Land', 2: 'große Wirtschaft', 3: 'weltweit' };

function worldCards(d) {
  const w = d.welt;
  const today = w && w.today;
  const alarms = d.alarme || [];
  const effect = (v) => `<span class="num ${v > 0 ? 'up' : v < 0 ? 'down' : ''}">${v > 0 ? '+' : ''}${fmt.int(v)}</span>`;
  return `
    ${card('s5', 'Weltgeschehen, letzte 24 Stunden', today ? `
      <div class="direction num">${fmt.int(today.risk)} <small>Welt-Risiko</small></div>
      <p>${fmt.int(today.events)} Ereignisse mit großer Reichweite${today.shock ? ', <b>darunter ein Großereignis</b>' : ''}. Wirkung auf Silber im Schnitt: ${number(2).format(today.effect)}.</p>` : `
      <div class="direction muted">noch nicht bewertet</div><p class="hint">${w ? `${fmt.int(w.headlines_24h || 0)} Überschriften gesammelt, ${fmt.int(w.unrated || 0)} warten auf Bewertung.` : 'Noch keine Weltnachrichten abgerufen.'}</p>`, {
      hint: `Welt-Risiko = Summe über alle Ereignisse, die eine große Wirtschaft oder die ganze Welt betreffen: wichtig zählt 4, Großereignis 9. Quellen: ${w && w.sources ? w.sources.join(', ') : 'neun freie Nachrichtenseiten'}. Wird stündlich abgerufen und von Claude bewertet. Fließt erst nach einer Prüfung mit etwa 250 gesammelten Tagen in die Modelle ein${w ? ` (bisher ${fmt.int(w.collected_days || 0)} Tage)` : ''}.` })}
    ${card('s7', 'Wichtigste Weltereignisse', w && w.top && w.top.length ? `<ul class="headlines">${w.top.map((e) => `<li>${effect(e.impact)} <a href="${safeLink(e.link)}" target="_blank" rel="noopener noreferrer">${esc(e.german || e.title)}</a> <small class="hint">${esc(e.category)} · ${SEVERITY[e.severity] || ''} · ${REACH[e.reach] || ''}${e.sources > 1 ? ` · ${fmt.int(e.sources)} Quellen` : ''}</small></li>`).join('')}</ul>` : '<p class="hint">Erscheint, sobald die Meldungen bewertet sind.</p>', {
      hint: 'Zahl vorne: vermutete Wirkung auf Silber von −2 bis +2, eingeschätzt von Claude nur anhand der Überschrift.' })}
    ${w && w.history && w.history.day && w.history.day.length > 1 ? card('', 'Welt-Risiko im Verlauf', '<div id="world-history" class="chart"></div>') : ''}
    ${card('', 'Zusätzliche Benachrichtigungen', alarms.length ? `<div class="scroll"><table><thead><tr><th>Zeit</th><th>Meldung</th></tr></thead><tbody>
      ${alarms.slice().reverse().map((a) => `<tr><td>${esc(new Date(a.time).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }))}</td><td>${esc(a.title)}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="hint">Bisher keine.</p>', {
      hint: 'Stündliche Prüfung bei GitHub: Großereignisse sofort, wichtige Meldungen und Kursbewegungen ab 3 % in 24 Stunden tagsüber. Nachtruhe 22 bis 7 Uhr, höchstens 4 Zusatznachrichten am Tag. Zum Informieren, nicht zum schnellen Handeln.' })}`;
}

function drawWorld(d) {
  const h = d.welt && d.welt.history;
  if (!h || !h.day || h.day.length < 2) return;
  draw('world-history', () => ({
    grid: { left: 8, right: 20, top: 16, bottom: 6, containLabel: true },
    tooltip: axisTooltip((items) => `${fmt.date(items[0].axisValue)}: <b>${fmt.int(items[0].value)}</b>`),
    xAxis: axis('category', { data: h.day, axisLabel: { formatter: fmt.shortDate } }),
    yAxis: axis('value', { min: 0 }),
    series: [{ type: 'bar', barMaxWidth: 18, data: h.risk.map((v, i) => ({ value: v, itemStyle: { color: h.shock[i] ? css('div-low') : css('ridge'), borderRadius: [4, 4, 0, 0] } })) }],
  }));
}

// ---------- Paper protocol ----------

const PAPER_SIGNALS = { steigt: 'steigt', 'fällt': 'fällt', ausschlag: 'Ausschlag' };
const PAPER_KINDS = { richtung: 'Richtung', mischung: 'Mischung', anbahnung: 'Index', alarm: 'Alarm' };

function paperCard() {
  const p = (state.snapshot.daten || {}).papier;
  if (!p) return '';
  const rows = Object.values(p.summary);
  const value = (v) => (v == null ? '–' : signed(v));
  return card('', 'Papier-Protokoll: Wie wären die Signale ausgegangen?', `<div class="scroll"><table><thead><tr><th>Signal</th><th class="num">Signale</th><th class="num">abgeschlossen</th><th class="num">Treffer</th><th class="num">ohne Hebel</th><th class="num">x3 täglich</th></tr></thead><tbody>
    ${rows.map((r) => `<tr><td>${esc(r.name)}</td><td class="num">${fmt.int(r.signals)}</td><td class="num">${fmt.int(r.closed)}</td>
      <td class="num">${r.enough && r.hit_rate != null ? fmt.share(r.hit_rate) : `<small class="hint">${r.closed ? 'zu wenige Fälle' : '–'}</small>`}</td>
      <td class="num">${r.enough ? value(r.x1_mean) : '–'}</td><td class="num">${r.enough ? value(r.x3_mean) : '–'}</td></tr>`).join('')}
    </tbody></table></div>
    ${p.recent.length ? `<p class="hint" style="margin-top:12px">Letzte Signale: ${p.recent.slice().reverse().slice(0, 6).map((r) => `${fmt.date(r.day)} ${PAPER_KINDS[r.kind] || ''} ${r.kind === 'alarm' ? '' : esc(PAPER_SIGNALS[r.signal] || r.signal)}${r.hit == null ? ' (offen)' : r.hit ? ' ✓' : ' ✗'}`).join(' · ')}</p>` : ''}`, {
    hint: `Ohne echtes Geld. Signal Richtung: Chance ≥ ${fmt.share(p.rules.p_up)} steigt, ≤ ${fmt.share(p.rules.p_down)} fällt. Mischung: erwartete Bewegung ab ±${fmt.int(p.rules.return_limit * 100)} %. Einstieg zum Schlusskurs des nächsten Handelstags, Ausstieg nach 21 Handelstagen. x3 täglich verdreifacht jede Tagesbewegung, ohne Gebühren. Durchschnittswerte erscheinen ab ${fmt.int(p.min_cases)} abgeschlossenen Signalen. Keine Anlageberatung.` });
}

// ---------- Leverage example (wish 2) ----------

function leverageCard() {
  const r = state.snapshot.richtung;
  const month = r && r.horizons && r.horizons['21'];
  const base = forecast('mischung', 21) || forecast('lstm', 21);
  if (!month || !month.show || month.p === undefined || !base) return '';
  const silver = state.snapshot.markets.silver.slice(-61);
  const returns = silver.slice(1).map((v, i) => Math.log(v / silver[i]));
  const avg = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, b) => a + (b - avg) ** 2, 0) / (returns.length - 1);
  const mu = Math.log(1 + base.return);
  const drag = 3 * variance * 21;           // (L^2 - L) / 2 * sigma^2 * T for L = 3
  const long = Math.expm1(3 * mu - drag);
  const short = Math.expm1(-3 * mu - drag);
  return card('', 'Rechenbeispiel: x3-Produkte über 1 Monat', `<dl class="figures" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">
      <div><dt>Chance, dass Silber steigt</dt><dd class="num">${fmt.share(month.p)}</dd></div>
      <div><dt>Erwartete Silberbewegung (${ALL_MODELS[base.model]})</dt><dd>${signed(base.return)}</dd></div>
      <div><dt>Long x3, grob erwartet</dt><dd>${signed(long)}</dd></div>
      <div><dt>Short x3, grob erwartet</dt><dd>${signed(short)}</dd></div>
      <div><dt>Verlust allein durch Schwankung</dt><dd>${signed(-(1 - Math.exp(-drag)))}</dd></div></dl>`, {
    hint: 'x3-Produkte verdreifachen jeden Tag die Tagesbewegung. Schwankt Silber hin und her, verlieren sie dabei Wert, auch wenn Silber am Ende gleich steht. Diese Rechnung nutzt die Schwankung der letzten 60 Tage und die Prognose. Sie ist grob, berücksichtigt keine Gebühren und ist keine Anlageberatung. Die Prognose kann deutlich danebenliegen; ein x3-Produkt verliert dann dreifach.' });
}

// ---------- Reasons ----------

const FEATURE_NAMES = {
  silver_log_return: 'Silber: Tagesbewegung', silver_volatility_20d: 'Silber: Schwankung',
  silver_cumulative_return_1d: 'Silber: Trend 1 Tag', silver_cumulative_return_5d: 'Silber: Trend 1 Woche',
  silver_cumulative_return_20d: 'Silber: Trend 1 Monat', gold_log_return: 'Gold: Tagesbewegung',
  gold_volatility_20d: 'Gold: Schwankung', oil_log_return: 'Öl: Tagesbewegung',
  usd_index_log_return: 'US-Dollar: Tagesbewegung', usd_index_pct_change: 'US-Dollar: Veränderung',
  tnx_level: 'US-Zinsen: Höhe', tnx_change: 'US-Zinsen: Veränderung',
  spy_log_return: 'S&P 500: Tagesbewegung', spy_volatility_20d: 'S&P 500: Schwankung',
  vix_level: 'VIX: Höhe', vix_change: 'VIX: Veränderung', copper_log_return: 'Kupfer: Tagesbewegung',
  gold_silver_ratio: 'Gold im Verhältnis zu Silber', oil_silver_ratio: 'Öl im Verhältnis zu Silber',
  copper_silver_ratio: 'Kupfer im Verhältnis zu Silber', correlation_silver_gold_30d: 'Gleichlauf Silber und Gold',
  correlation_silver_oil_30d: 'Gleichlauf Silber und Öl', correlation_silver_spy_30d: 'Gleichlauf Silber und S&P 500',
};

function reasons() {
  const { snapshot } = state;
  const horizon = Number(state.reasonHorizon);
  const column = Object.keys(HORIZONS).map(Number).indexOf(horizon);
  const top = snapshot.features
    .map((name, i) => ({ name: FEATURE_NAMES[name] || name, value: snapshot.effects[state.reasonModel][i][column] }))
    .sort((a, b) => Math.abs(b.value) - Math.abs(a.value)).slice(0, 10);
  const current = forecast(state.reasonModel, horizon);

  view.innerHTML = `
    ${card('', 'Auswahl', `<p>${MODELS[state.reasonModel]} erwartet in ${HORIZONS[horizon].replace('Monate', 'Monaten')} <b class="num">${fmt.price(current.price)} $</b> (${signed(current.return)}).</p>`, {
      controls: `<div class="controls">${segments('reasonModel', MODELS, 'Modell')}${segments('reasonHorizon', HORIZONS, 'Zeitraum')}</div>` })}
    ${card('s7', 'Was die Prognose nach oben oder unten zieht', '<div id="effects" class="chart tall"></div>', {
      hint: 'So weit verschiebt sich die Prognose, weil dieser Wert zuletzt vom langjährigen Durchschnitt abweicht. Das erklärt das Modell, nicht den echten Markt.' })}
    ${card('s5', 'Übliche Spanne im Vergleich', '<div id="ranges" class="chart"></div>', {
      hint: 'Der Punkt ist die Prognose, der Balken die übliche Spanne. Die senkrechte Linie ist der heutige Kurs.' })}
    ${card('', 'Alle Prognosen', `<div class="scroll"><table><thead><tr><th>Modell</th><th>Zeitraum</th><th>Fällig etwa</th><th class="num">Veränderung</th><th class="num">Preis</th><th class="num">Übliche Spanne</th></tr></thead><tbody>
      ${snapshot.forecasts.map((f) => `<tr><td>${modelKey(f.model)}</td><td>${HORIZONS[f.horizon]}</td><td>${fmt.date(f.due)}</td><td class="num">${signed(f.return)}</td><td class="num">${fmt.price(f.price)} $</td><td class="num">${fmt.price(f.low)} bis ${fmt.price(f.high)} $</td></tr>`).join('')}
      </tbody></table></div>`)}`;

  draw('effects', () => signedBars(top.map((t) => t.name), top.map((t) => t.value), (v) => `${v > 0 ? '+' : ''}${number(2).format(v * 100)} %`));
  draw('ranges', () => {
    const rows = Object.keys(MODELS).map((m) => forecast(m, horizon));
    return {
      grid: { left: 8, right: 24, top: 24, bottom: 6, containLabel: true },
      tooltip: tooltip({ trigger: 'item', formatter: (p) => { const f = rows[p.dataIndex]; return f ? `${MODELS[f.model]}: <b>${fmt.price(f.price)} $</b><br>${fmt.price(f.low)} bis ${fmt.price(f.high)} $` : ''; } }),
      xAxis: axis('value', { scale: true, axisLabel: { formatter: (v) => `${fmt.int(v)} $` } }),
      yAxis: axis('category', { data: rows.map((f) => MODELS[f.model]), inverse: true, axisLine: { show: false }, axisLabel: { color: css('text'), fontSize: 14 } }),
      series: [{
        type: 'custom', encode: { x: [0, 1], y: 2 }, data: rows.map((f, i) => [f.low, f.high, i]),
        renderItem: (params, chart) => {
          const [x1, y] = chart.coord([chart.value(0), chart.value(2)]);
          const [x2] = chart.coord([chart.value(1), chart.value(2)]);
          return { type: 'rect', shape: { x: x1, y: y - 7, width: x2 - x1, height: 14, r: 7 }, style: { fill: css(rows[params.dataIndex].model), opacity: 0.28 } };
        },
      }, {
        type: 'scatter', symbolSize: 14, data: rows.map((f, i) => ({ value: [f.price, i], itemStyle: { color: css(f.model), borderColor: css('surface'), borderWidth: 2 } })),
        label: { show: true, position: 'top', distance: 8, formatter: (p) => `${fmt.price(p.value[0])} $`, color: css('text'), fontSize: 13, backgroundColor: css('surface'), padding: [1, 4] },
        markLine: { silent: true, symbol: 'none', label: { show: false }, lineStyle: { color: css('muted'), type: 'solid' }, data: [{ xAxis: snapshot.price }] },
      }],
    };
  });
}

// ---------- Track record ----------

/** Live error relative to "price stays the same", per model and horizon (from app.py). */
const liveRank = () => state.results.live || {};

const TRUST = {
  frueh: ['', 'zu früh'], gut: ['ok', 'besser als Raten'], muenze: ['', 'wie Raten'], schlecht: ['warn', 'schlechter als Raten'],
};
const ENOUGH = 30; // same limit as RELIABLE in bilanz.py

/** Plain answer first: who was right last time, who leads, can I trust it. */
function hitCards() {
  const h = Number(state.hitHorizon);
  const controls = segments('hitHorizon', HORIZONS, 'Zeitraum');
  const entry = (state.results.treffer || {})[h];
  if (!entry) {
    const due = state.track.filter((r) => r.horizon === h && r.actual === null).map((r) => r.due).sort()[0];
    return card('', 'Welches Modell liegt richtig?', `<div class="empty"><h3>Für ${HORIZONS[h]} gibt es noch kein Ergebnis</h3>
      <p class="hint">${due ? `Die erste Prognose wird etwa am ${fmt.date(due)} geprüft.` : 'Es wurde noch keine Prognose gespeichert.'}</p></div>`, { controls });
  }
  const { ranking, last } = entry;
  const rate = (r) => r.hits / r.n;
  const top = ranking.filter((r) => rate(r) === rate(ranking[0]));
  const proven = ranking.filter((r) => r.trust === 'gut');
  const most = Math.max(...ranking.map((r) => r.n));
  const name = (m) => ALL_MODELS[m] || m;
  const lead = top.length === ranking.length && ranking.length > 1
    ? `Gleichstand: Alle ${ranking.length} Modelle liegen gleichauf.`
    : `Vorne: ${top.map((r) => `${name(r.model)} (${r.hits} von ${r.n} richtig)`).join(' und ')}`;
  const verdict = proven.length ? `Besser als Raten: ${proven.map((r) => name(r.model)).join(', ')}.`
    : most < ENOUGH ? `Das kann noch Glück sein. Erst ab ${ENOUGH} Prüfungen zählt es, bisher sind es höchstens ${most}.`
      : 'Bisher ist kein Modell nachweislich besser als Raten.';
  const moved = last.move > 0 ? 'gestiegen' : last.move < 0 ? 'gefallen' : 'gleich geblieben';
  const list = (models) => models.map((m) => `<li>${modelKey(m)}</li>`).join('') || '<li class="hint">keines</li>';
  const marks = (row) => row.map((ok) => `<span class="mark ${ok ? 'yes' : 'no'}">${ok ? '✓' : '✗'}</span>`).join('');
  const call = (m) => { const f = forecast(m, h); return !f ? '–' : f.return > 0 ? '<span class="up">▲ steigt</span>' : '<span class="down">▼ fällt</span>'; };
  return `
    ${card('', 'Welches Modell liegt richtig?', `<p class="answer">${lead}</p><p class="answer-note">${verdict}</p>`, {
      controls, hint: 'Richtig heißt: Das Modell hat „steigt“ gesagt und Silber ist gestiegen, oder es hat „fällt“ gesagt und Silber ist gefallen.' })}
    ${card('s4', 'Letzte Prüfung', `<p>Silber ist ${moved} (${signed(last.move)}).</p>
      <h3 class="up">✓ Richtig lagen</h3><ul class="plain-list">${list(last.right)}</ul>
      <h3 class="down">✗ Falsch lagen</h3><ul class="plain-list">${list(last.wrong)}</ul>`, {
      hint: `Prognose vom ${fmt.date(last.day)} für ${HORIZONS[h]}.` })}
    ${card('s8', 'Rangliste', `<div class="scroll"><table><thead><tr><th class="num">Platz</th><th>Modell</th><th>Richtig</th><th>Letzte Prüfungen</th><th>Verlässlich?</th><th>Sagt jetzt</th></tr></thead><tbody>
      ${ranking.map((r) => `<tr><td class="num">${1 + ranking.filter((x) => rate(x) > rate(r)).length}</td><td>${modelKey(r.model)}</td><td><b>${r.hits} von ${r.n}</b></td>
        <td>${marks(r.last)}</td><td><span class="status ${TRUST[r.trust][0]}">${TRUST[r.trust][1]}</span></td><td>${call(r.model)}</td></tr>`).join('')}
      </tbody></table></div>`, {
      hint: `Die neueste Prüfung steht rechts. „Sagt jetzt“ ist die aktuelle Prognose für ${HORIZONS[h]}. Nicht alle Modelle sind gleich lange dabei, deshalb haben manche mehr Prüfungen.` })}`;
}

function trackRecord() {
  const done = state.track.filter((r) => r.actual !== null);
  const open = state.track.filter((r) => r.actual === null);
  const nextDays = [...new Set(open.map((r) => r.due))].sort().slice(0, 6);
  const runs = new Set(state.track.map((r) => r.day)).size;
  const models = MODEL_ORDER.filter((m) => state.track.some((r) => r.model === m));
  const withDone = models.filter((m) => done.some((r) => r.model === m));
  if (!withDone.includes(state.trackModel)) state.trackModel = withDone[0] || models[0];

  const stats = models.map((model) => {
    const rows = done.filter((r) => r.model === model);
    const mean = (f) => rows.reduce((sum, r) => sum + f(r), 0) / rows.length;
    return { model, n: rows.length, since: state.track.filter((r) => r.model === model).map((r) => r.day).sort()[0],
      hits: rows.length ? mean((r) => (Math.sign(r.predicted) === Math.sign(r.actual) ? 1 : 0)) : null,
      error: rows.length ? mean((r) => Math.abs(r.predicted - r.actual)) : null,
      still: rows.length ? mean((r) => Math.abs(r.actual)) : null };
  });
  const H = [1, 5, 21, 63, 252];
  const live = liveRank();
  const rel = validation();
  const pctCell = (v) => (v == null ? '–' : fmt.pct(v, 2).replace('+', ''));

  view.innerHTML = `
    ${hitCards()}
    <details class="more"${state.moreHits ? ' open' : ''}><summary>Mehr Zahlen für Neugierige</summary><div class="more-body">
    ${card('', 'Lernen die Modelle gut? Echte Prognosen gegen die Wirklichkeit', `<div class="scroll"><table><thead><tr><th>Modell</th><th>dabei seit</th><th class="num">ausgewertet</th><th class="num">Richtung richtig</th><th class="num">mittlerer Fehler</th><th class="num">Fehler von „bleibt gleich“</th><th>Urteil</th></tr></thead><tbody>
      ${stats.map((s) => `<tr${s.model === 'mischung' ? ' class="lead"' : ''}><td>${modelKey(s.model)}</td><td>${fmt.date(s.since)}</td><td class="num">${s.n}</td>
        <td class="num">${s.hits == null ? '–' : fmt.share(s.hits)}</td><td class="num">${pctCell(s.error)}</td><td class="num">${pctCell(s.still)}</td>
        <td>${s.n < 30 ? '<span class="status">zu früh</span>' : s.error < s.still ? '<span class="status ok">besser</span>' : '<span class="status warn">schlechter</span>'}</td></tr>`).join('')}
      </tbody></table></div>`, {
      hint: `Alle Zeiträume zusammen. „Fehler von bleibt gleich“ ist der Fehler, den man mit der Annahme „der Preis ändert sich nicht“ gemacht hätte. Ein Modell lernt brauchbar, wenn sein Fehler darunter liegt. Ein Urteil gibt es ab 30 ausgewerteten Prognosen. Bisher ${runs} Tage mit Prognose, ${open.length} noch offen.` })}
    ${card('', 'Live-Rangliste je Zeitraum', `<div class="scroll"><table><thead><tr><th>Modell</th>${H.map((h) => `<th class="num">${HORIZONS[h]}</th>`).join('')}</tr></thead><tbody>
      ${models.map((m) => `<tr><td>${modelKey(m)}</td>${H.map((h) => { const r = (live[m] || {})[h]; const v = rel[m]?.[h];
        return `<td class="num">${r && r.relative != null ? `<b>${number(3).format(r.relative)}</b> <small class="hint">(${r.n})</small>` : '<small class="hint">offen</small>'}${v != null ? `<br><small class="hint">Rückblick ${number(3).format(v)}</small>` : ''}</td>`; }).join('')}</tr>`).join('')}
      </tbody></table></div>`, {
      hint: 'Fett: Fehler der echten Prognosen im Verhältnis zu „Preis bleibt gleich“, unter 1 heißt besser. In Klammern die Zahl der fälligen Prognosen. Darunter der Wert aus dem Rückblick 2017 bis 2022. Liegt live später deutlich über dem Rückblick, hat das Modell dort zu gut ausgesehen. Belastbar ab etwa 120 Prognosen je Zeitraum, für 1 Tag bis 1 Monat also ab Sommer 2027.' })}
    ${card('s8', 'Prognose gegen Wirklichkeit', done.length ? `<div class="chips" style="margin-bottom:8px">${withDone.map((m) => `<button type="button" data-key="trackModel" data-value="${m}" aria-pressed="${state.trackModel === m}" style="--c:var(--${m})">${ALL_MODELS[m]}</button>`).join('')}</div><div id="live" class="chart"></div>` : `
      <div class="empty"><h3>Noch keine Prognose ist fällig</h3><p class="hint">${nextDays.length ? `Die erste wird etwa am ${fmt.date(nextDays[0])} fällig.` : 'Aktualisiere einmal, dann wird die erste Prognose gespeichert.'}</p></div>`, {
      hint: done.length ? 'Jeder Punkt ist eine fällige Prognose des gewählten Modells. Nahe an der Diagonale heißt gut getroffen; im richtigen Viertel (oben rechts, unten links) heißt Richtung richtig.' : '' })}
    ${card('s4', 'Nächste Termine', `
      <dl class="figures"><div><dt>Tage mit Prognose</dt><dd>${runs}</dd></div><div><dt>Noch offen</dt><dd>${open.length}</dd></div></dl>
      <div class="scroll"><table><thead><tr><th>Fällig etwa</th><th class="num">Prognosen</th></tr></thead><tbody>${nextDays.map((d) => `<tr><td>${fmt.date(d)}</td><td class="num">${open.filter((r) => r.due === d).length}</td></tr>`).join('')}</tbody></table></div>`)}
    ${card('', 'Rückblick: So lagen die drei Grundmodelle 2023', '<div id="test" class="chart tall"></div>', {
      controls: segments('testHorizon', HORIZONS, 'Zeitraum'),
      hint: `Prognose und tatsächliche Veränderung nach ${HORIZONS[state.testHorizon].replace('Monate', 'Monaten')}, eingetragen am Tag der Prognose. Das Jahr 2023 kannten die Modelle beim Lernen nicht. Die übrigen Modelle kamen später dazu, als dieses Testjahr schon verbraucht war; für sie zählt nur der Rückblick 2017 bis 2022 und live.` })}
    </div></details>`;
  view.querySelector('details.more').addEventListener('toggle', (event) => { state.moreHits = event.target.open; });

  if (done.length) {
    const rows = done.filter((r) => r.model === state.trackModel);
    // Equal limits on both axes keep the diagonal visible
    const largest = Math.max(...rows.flatMap((r) => [Math.abs(r.predicted), Math.abs(r.actual)]), 0.001);
    const limit = Math.ceil(largest * 110) / 100;
    const square = { min: -limit, max: limit, nameLocation: 'middle', nameTextStyle: { color: css('muted') }, axisLabel: { formatter: (v) => fmt.pct(v, limit < 0.05 ? 1 : 0) } };
    draw('live', () => ({
      grid: { left: 28, right: 24, top: 20, bottom: 28, containLabel: true },
      tooltip: tooltip({ trigger: 'item', formatter: (p) => (p.data.row ? `${ALL_MODELS[state.trackModel]}, ${HORIZONS[p.data.row.horizon]} ab ${fmt.date(p.data.row.day)}<br>Prognose <b>${fmt.pct(p.data.row.predicted)}</b>, tatsächlich <b>${fmt.pct(p.data.row.actual)}</b>` : '') }),
      xAxis: axis('value', { ...square, name: 'Prognose', nameGap: 28 }),
      yAxis: axis('value', { ...square, name: 'Tatsächlich', nameGap: 48 }),
      series: [{
        name: ALL_MODELS[state.trackModel], type: 'scatter', symbolSize: 10,
        itemStyle: { color: css(state.trackModel), borderColor: css('surface'), borderWidth: 1.5 },
        data: rows.map((row) => ({ value: [row.predicted, row.actual], row })),
        markLine: { silent: true, symbol: 'none', lineStyle: { color: css('neutral'), type: 'solid' }, data: [[{ coord: [-limit, -limit] }, { coord: [limit, limit] }]] },
      }],
    }));
  }
  const test = state.results.test[state.testHorizon];
  draw('test', () => ({
    legend: { top: 0, left: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 10, textStyle: { color: css('muted'), fontSize: 13 } },
    grid: { left: 8, right: 20, top: 40, bottom: 6, containLabel: true },
    tooltip: axisTooltip((items) => `${fmt.date(items[0].axisValue)}<br>${items.map((i) => `${swatch(i.color)}${i.seriesName}: <b>${fmt.pct(i.value)}</b>`).join('<br>')}`),
    xAxis: axis('category', { data: test.dates, boundaryGap: false, axisLabel: { formatter: fmt.shortDate } }),
    yAxis: axis('value', { axisLabel: { formatter: (v) => fmt.pct(v, 0) } }),
    series: [line('Tatsächlich', test.actual, css('neutral'), { areaStyle: { color: css('neutral'), opacity: 0.12 } }),
      ...Object.keys(MODELS).map((m) => line(MODELS[m], test[m], css(m)))],
  }));
}

// ---------- Paper protocol (own view) ----------

function paperView() {
  const p = (state.snapshot.daten || {}).papier;
  if (!p) {
    view.innerHTML = card('', 'Papier-Protokoll', '<p class="hint">Noch nicht berechnet. Bitte einmal aktualisieren.</p>');
    return;
  }
  const rows = p.all || p.recent.slice().reverse();
  const result = (r) => {
    if (r.kind === 'alarm') return r.after_5 != null ? `5 Tage: ${fmt.pct(r.after_5)}${r.after_21 != null ? `, 21 Tage: ${fmt.pct(r.after_21)}` : ''}` : '<small class="hint">offen</small>';
    if (r.hit == null) return '<small class="hint">offen</small>';
    return `${r.hit ? '✓ Treffer' : '✗ daneben'}${r.x1 != null ? `, Silber ${fmt.pct(r.x1)}` : ''}${r.x3 != null ? `, x3 ${fmt.pct(r.x3)}` : ''}`;
  };
  view.innerHTML = `
    ${paperCard()}
    ${card('', 'Alle Signale', rows.length ? `<div class="scroll"><table><thead><tr><th>Signal vom</th><th>Quelle</th><th>Signal</th><th>Einstieg</th><th>Ausstieg</th><th>Ergebnis</th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td>${fmt.date(r.day)}</td><td>${PAPER_KINDS[r.kind] || esc(r.kind)}</td><td>${r.kind === 'alarm' ? esc(String(r.signal).slice(0, 70)) : esc(PAPER_SIGNALS[r.signal] || r.signal)}</td>
        <td>${r.entry_day ? fmt.date(r.entry_day) : '<small class="hint">nächster Handelstag</small>'}</td><td>${r.exit_day ? fmt.date(r.exit_day) : '–'}</td><td>${result(r)}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="hint">Noch keine Signale.</p>')}
    ${card('', 'So funktioniert das Protokoll', `<div class="prose">
      <p>Das Protokoll tut so, als hätte man jedes Signal befolgt, ohne echtes Geld. Damit sieht man nach einigen Monaten, ob die Signale etwas taugen, bevor man ihnen vertraut.</p>
      <ul>
        <li><b>Richtung</b> (Richtungsmodell, 1 Monat): Chance ab ${fmt.share(p.rules.p_up)} heißt „steigt“, bis ${fmt.share(p.rules.p_down)} „fällt“.</li>
        <li><b>Mischung</b> (Preismodell): erwartete Bewegung in 1 Monat mindestens ±${fmt.int(p.rules.return_limit * 100)} %.</li>
        <li><b>Index</b> (Anbahnungs-Index): ab ${fmt.int(p.rules.index_level)} gilt „Ausschlag“. Treffer, wenn Silber innerhalb von 5 Handelstagen einmal ±5 % erreicht.</li>
        <li><b>Alarm</b>: jede Großereignis-Meldung; festgehalten wird die Bewegung 1, 5 und 21 Handelstage danach.</li>
        <li>Einstieg zum Schlusskurs des nächsten Handelstags (die Prognose ist erst morgens fertig), Ausstieg 21 Handelstage später. x3 verdreifacht jede Tagesbewegung, ohne Gebühren.</li>
        <li>Zählt nur der erste Tag eines Signals; bleibt es mehrere Tage gleich, ist das kein neues Signal.</li>
      </ul></div>`, { hint: `Durchschnitte erscheinen ab ${fmt.int(p.min_cases)} abgeschlossenen Signalen je Art. Keine Anlageberatung.` })}`;
}

// ---------- Markets ----------

function marketsView() {
  const { markets, market_days: allDays, correlation } = state.snapshot;
  const count = Math.min(Number(state.marketDays) + 1, allDays.length); // +1: start value of the change
  const days = allDays.slice(-count);
  const unit = { silver: ' $', gold: ' $', oil: ' $', copper: ' $', spy: ' $', tnx: ' %' };
  const tiles = Object.entries(ASSETS).map(([key, name]) => {
    const values = markets[key].slice(-count);
    return `<section class="card s3"><div class="row"><h3>${name}</h3>${signed(values.at(-1) / values[0] - 1)}</div>
      <div class="value num" style="font-size:22px;font-weight:650">${fmt.price(values.at(-1))}${unit[key] || ''}</div>
      <div id="m-${key}" class="chart mini"></div></section>`;
  }).join('');
  const others = Object.fromEntries(Object.entries(ASSETS).filter(([k]) => k !== 'silver'));

  view.innerHTML = `
    ${card('', 'Diese acht Märkte lesen die Modelle', '', { controls: segments('marketDays', { 63: '3 Monate', 252: '1 Jahr', 1260: '5 Jahre', 99999: 'Seit 2015' }, 'Zeitraum'), hint: 'Alle Kurse werden bei jeder Aktualisierung neu geladen. Die Prozentzahl gilt für den gewählten Zeitraum.' })}
    ${tiles}
    ${card('s7', `Silber und ${ASSETS[state.marketAsset]} im Vergleich`, '<div id="compare" class="chart tall"></div>', {
      controls: `<label>Vergleichen mit <select id="asset">${Object.entries(others).map(([k, n]) => `<option value="${k}" ${k === state.marketAsset ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`,
      hint: 'Beide Kurse starten bei 100. So sieht man, welcher stärker gestiegen oder gefallen ist.' })}
    ${card('s5', 'Wer bewegt sich gemeinsam?', '<div id="correlation" class="chart tall"></div>', { hint: 'Letzte 60 Handelstage. 1 heißt völliger Gleichlauf, 0 kein Zusammenhang, −1 genau entgegengesetzt.' })}`;
  $('asset').onchange = (event) => { state.marketAsset = event.target.value; render(); };

  Object.keys(ASSETS).forEach((key) => draw(`m-${key}`, () => ({
    grid: { left: 0, right: 0, top: 6, bottom: 2 },
    tooltip: axisTooltip((items) => `${fmt.date(items[0].axisValue)}: <b>${fmt.price(items[0].value)}${unit[key] || ''}</b>`),
    xAxis: { type: 'category', data: days, show: false, boundaryGap: false }, yAxis: { type: 'value', show: false, scale: true },
    series: [line(ASSETS[key], markets[key].slice(-count), key === 'silver' ? css('ridge') : css('neutral'), { sampling: 'lttb' })],
  })));
  draw('compare', () => {
    const indexed = (key) => { const v = markets[key].slice(-count); return v.map((x) => (x / v[0]) * 100); };
    return {
      legend: { top: 0, left: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 10, textStyle: { color: css('muted'), fontSize: 13 } },
      grid: { left: 8, right: 20, top: 40, bottom: 6, containLabel: true },
      tooltip: axisTooltip((items) => `${fmt.date(items[0].axisValue)}<br>${items.map((i) => `${swatch(i.color)}${i.seriesName}: <b>${number(1).format(i.value)}</b>`).join('<br>')}`),
      xAxis: axis('category', { data: days, boundaryGap: false, axisLabel: { formatter: (d) => new Date(d).toLocaleDateString('de-DE', { month: 'short', year: '2-digit' }) } }),
      yAxis: axis('value', { scale: true }),
      series: [line('Silber', indexed('silver'), css('ridge')), line(ASSETS[state.marketAsset], indexed(state.marketAsset), css('xgboost'))],
    };
  });
  draw('correlation', () => {
    const names = correlation.assets.map((a) => ASSETS[a]);
    return {
      grid: { left: 4, right: 4, top: 4, bottom: 4, containLabel: true },
      tooltip: tooltip({ trigger: 'item', formatter: (p) => `${names[p.value[1]]} und ${names[p.value[0]]}: <b>${number(2).format(p.value[2])}</b>` }),
      xAxis: axis('category', { data: names, axisLine: { show: false }, axisLabel: { rotate: 45, interval: 0, hideOverlap: false } }),
      yAxis: axis('category', { data: names, inverse: true, axisLine: { show: false } }),
      visualMap: { show: false, min: -1, max: 1, inRange: { color: [css('div-low'), css('div-mid'), css('div-high')] } },
      series: [{
        type: 'heatmap', itemStyle: { borderColor: css('surface'), borderWidth: 2, borderRadius: 3 },
        data: correlation.values.flatMap((row, y) => row.map((v, x) => ({ value: [x, y, v], label: { color: Math.abs(v) > 0.6 ? '#fff' : css('text') } }))),
        label: { show: true, fontSize: 11.5, formatter: (p) => number(1).format(p.value[2]) },
      }],
    };
  });
}

// ---------- LSTM ----------

function lstmHtml() {
  const { lstm, training_samples: samples } = state.snapshot;
  return `
    ${card('', 'Einmal durch das Gehirn des LSTM', `
      <p class="hint">Das LSTM liest die letzten 60 Handelstage nacheinander, wie ein Mensch einen Text liest. Nach jedem Tag aktualisieren seine Zellen ihr Gedächtnis. Erst nach dem letzten Tag nennt es die Prognose. Du siehst hier die echten Werte der aktuellen Berechnung.</p>
      <div class="switch"><button id="play" type="button" class="primary">Abspielen</button>
        <input id="day" type="range" min="0" max="59" value="${state.day}" aria-label="Handelstag">
        <b id="day-label" class="num" style="min-width:190px"></b></div>
      <div class="flow">
        <div><h3>1. Eingabe</h3><p class="hint">23 Werte pro Tag. Blau liegt über, rot unter dem Durchschnitt.</p><canvas id="c-input" role="img" aria-label="Eingabewerte je Tag"></canvas></div>
        <div><h3>2. Erste Schicht</h3><p class="hint">64 Zellen suchen einfache Muster. Je kräftiger, desto aktiver.</p><canvas id="c-layer1" role="img" aria-label="Aktivität der ersten Schicht"></canvas></div>
        <div><h3>3. Zweite Schicht</h3><p class="hint">64 Zellen fassen die Muster der ersten Schicht zusammen.</p><canvas id="c-layer2" role="img" aria-label="Aktivität der zweiten Schicht"></canvas></div>
        <div><h3>4. Prognose</h3><p class="hint">Aus dem letzten Zustand entstehen fünf Zahlen auf einmal.</p>
          <div id="outputs" class="outputs">${Object.keys(HORIZONS).map((h) => { const f = forecast('lstm', Number(h)); return `<div class="row"><span>${HORIZONS[h]}</span><b class="num">${fmt.price(f.price)} $ ${signed(f.return)}</b></div>`; }).join('')}</div></div>
      </div>`)}
    ${card('s6', 'Wie aktiv ist das Netz?', '<div id="activity" class="chart low"></div>', { hint: 'Mittlere Aktivität aller Zellen nach jedem Tag. Die senkrechte Linie folgt dem Regler oben.' })}
    ${card('s6', 'Auf welche Tage schaut es?', '<div id="days" class="chart low"></div>', {
      controls: segments('lstmHorizon', HORIZONS, 'Zeitraum'), hint: 'So stark ändert sich die Prognose, wenn man diesen einen Tag durch einen Durchschnittstag ersetzt.' })}
    ${card('s8', 'Wie lernt es?', '<div id="training" class="chart"></div>', {
      hint: 'Fehler auf unbekannten Daten nach jeder Lernrunde in fünf Versuchen, kleiner ist besser. Der Punkt markiert die beste Runde. Steigt die Linie danach wieder, lernt das Netz nur noch auswendig, deshalb wird dort gestoppt. Bis Dezember 2026 sprang dieser Fehler zeitweise auf das Millionenfache, das ist seit der Umstellung behoben.' })}
    ${card('s4', 'Steckbrief', `<dl class="figures">
      <div><dt>Stellschrauben</dt><dd>${fmt.int(lstm.parameters)}</dd></div><div><dt>Lernbeispiele</dt><dd>${fmt.int(samples)}</dd></div>
      <div><dt>Schichten</dt><dd>2 × 64 Zellen</dd></div><div><dt>Lernrunden</dt><dd>${lstm.epochs}</dd></div>
      <div><dt>Blick zurück</dt><dd>60 Tage</dd></div><div><dt>Werte pro Tag</dt><dd>23</dd></div></dl>`, {
      hint: 'Das Netz hat viel mehr Stellschrauben als Lernbeispiele. Das macht es schwer, verlässliche Muster zu finden.' })}`;
}

function lstmDraw() {
  const { lstm } = state.snapshot;
  const horizon = Number(state.lstmHorizon);
  $('day').oninput = (event) => { stopPlaying(); state.day = Number(event.target.value); paintLstm(); };
  $('play').onclick = () => (state.playing ? stopPlaying() : startPlaying());
  const average = (layer) => layer.map((row) => row.reduce((a, b) => a + b, 0) / row.length);
  const labels = lstm.days;
  draw('activity', () => ({
    legend: { top: 0, left: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 10, textStyle: { color: css('muted'), fontSize: 13 } },
    grid: { left: 8, right: 16, top: 34, bottom: 4, containLabel: true },
    tooltip: axisTooltip((items) => `${fmt.date(items[0].axisValue)}<br>${items.map((i) => `${swatch(i.color)}${i.seriesName}: <b>${number(3).format(i.value)}</b>`).join('<br>')}`),
    xAxis: axis('category', { data: labels, boundaryGap: false, axisLabel: { formatter: fmt.shortDate } }), yAxis: axis('value', { splitNumber: 3 }),
    series: [line('Erste Schicht', average(lstm.layer1), css('lstm'), { markLine: { silent: true, symbol: 'none', animation: false, label: { show: false }, lineStyle: { color: css('muted'), type: 'solid' }, data: [{ xAxis: state.day }] } }),
      line('Zweite Schicht', average(lstm.layer2), css('xgboost'))],
  }));
  const column = Object.keys(HORIZONS).map(Number).indexOf(horizon);
  draw('days', () => ({
    grid: { left: 8, right: 16, top: 12, bottom: 4, containLabel: true },
    tooltip: axisTooltip((items) => `${fmt.date(items[0].axisValue)}: <b>${number(3).format(items[0].value * 100)} Prozentpunkte</b>`),
    xAxis: axis('category', { data: labels, axisLabel: { formatter: fmt.shortDate } }),
    yAxis: axis('value', { splitNumber: 3, axisLabel: { formatter: (v) => `${number(1).format(v * 100)} %` } }),
    series: [{ type: 'bar', barCategoryGap: '25%', data: lstm.day_effects.map((r) => ({ value: r[column], itemStyle: { color: r[column] < 0 ? css('div-low') : css('div-high'), borderRadius: r[column] < 0 ? [0, 0, 3, 3] : [3, 3, 0, 0] } })) }],
  }));
  draw('training', () => {
    const folds = state.results.lstm_training;
    const rounds = Math.max(...folds.map((f) => f.val_loss.length));
    return {
      legend: { top: 0, left: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 10, textStyle: { color: css('muted'), fontSize: 13 } },
      grid: { left: 8, right: 20, top: 38, bottom: 26, containLabel: true },
      tooltip: axisTooltip((items) => `Lernrunde ${items[0].axisValue}<br>${items.filter((i) => i.value != null).map((i) => `${swatch(i.color)}${i.seriesName}: <b>${number(2).format(i.value)}</b>`).join('<br>')}`),
      xAxis: axis('category', { data: Array.from({ length: rounds }, (_, i) => i + 1), name: 'Lernrunde', nameLocation: 'middle', nameGap: 26, nameTextStyle: { color: css('muted') } }),
      yAxis: axis('value', { scale: true, axisLabel: { formatter: (v) => number(2).format(v) } }),
      series: folds.map((f, i) => {
        const color = mix(css('seq-low'), css('seq-high'), 0.35 + i * 0.16);
        return line(`Versuch ${i + 1}`, f.val_loss, color, { markPoint: { symbol: 'circle', symbolSize: 11, label: { show: false }, itemStyle: { color, borderColor: css('surface'), borderWidth: 2 }, data: [{ coord: [f.best_epoch - 1, f.val_loss[f.best_epoch - 1]] }] } });
      }),
    };
  });
  paintLstm();
}

function paintLstm() {
  if (!$('c-input')) return;
  const { lstm } = state.snapshot;
  const { day } = state;
  const last = day === 59;
  $('day').value = day;
  $('day-label').textContent = `Tag ${day + 1} von 60: ${fmt.shortDate(lstm.days[day])}`;
  $('outputs').classList.toggle('waiting', !last);

  const [low, middle, high] = ['div-low', 'div-mid', 'div-high'].map(css);
  const input = paintCells($('c-input'), 23, 60, 250, (r, c) => {
    if (c > day) return css('sunken');
    const v = Math.max(-1, Math.min(1, lstm.input[c][r] / 2.5));
    return v < 0 ? mix(middle, low, -v) : mix(middle, high, v);
  }, 0.5);
  input.context.fillStyle = css('text');
  input.context.fillRect((day + 1) * input.w - 1, 0, 2, 250);

  const [from, to] = [css('seq-low'), css('seq-high')];
  ['layer1', 'layer2'].forEach((name) => {
    const strongest = Math.max(...lstm[name].flat()) || 1;
    // The square root keeps weakly active cells visible
    paintCells($(`c-${name}`), 8, 8, 250, (r, c) => mix(from, to, Math.sqrt(Math.max(0, lstm[name][day][r * 8 + c]) / strongest)), 3);
  });
  const activity = charts.find((c) => c.element.id === 'activity');
  if (activity) activity.chart.setOption({ series: [{ markLine: { data: [{ xAxis: day }] } }] });
}

function startPlaying() {
  if (state.day === 59) state.day = -1;
  $('play').textContent = 'Anhalten';
  state.playing = setInterval(() => {
    state.day += 1;
    paintLstm();
    if (state.day >= 59) stopPlaying();
  }, 130);
}

function stopPlaying() {
  clearInterval(state.playing);
  state.playing = null;
  if ($('play')) $('play').textContent = 'Abspielen';
}

// ---------- Model comparison ----------

function comparisonHtml() {
  const rows = state.results.summary.filter((r) => r.period === state.period);
  const find = (model, horizon) => rows.find((r) => r.model === model && r.horizon_days === horizon);
  const horizons = Object.keys(HORIZONS).map(Number);
  const names = { ridge: 'Ridge', xgboost: 'XGBoost', lstm: 'LSTM', zero_return: 'Preis bleibt gleich', persistence: 'Letzte Bewegung wiederholt sich', historical_mean: 'Langjähriger Durchschnitt' };

  return `
    ${reliabilityCards()}
    ${card('', 'Die drei Grundmodelle: besser als „der Preis bleibt gleich“?', `${modelLegend()}<div id="advantage" class="chart"></div>`, {
      controls: segments('period', { test: 'Test 2023', validation: 'Validierung 2017 bis 2022' }, 'Zeitraum'),
      hint: 'Balken nach oben: kleinerer Fehler als diese einfache Annahme. Nach unten: schlechter. Bei 3 Monaten und 1 Jahr steckt im Test nur eine Handvoll unabhängiger Zeiträume, hohe Balken sind dort kein Beweis.' })}
    ${card('s6', 'Grundmodelle: Wie oft stimmte die Richtung?', `${modelLegend()}<div id="direction" class="chart"></div>`, { hint: 'Die Linie bei 50 % entspricht einem Münzwurf. Der hohe Wert bei 1 Jahr im Test heißt nur, dass Silber fast durchgehend stieg.' })}
    ${card('s6', 'So wurde geprüft', '<div id="folds" class="chart"></div>', { hint: 'Das Modell lernt immer aus der Vergangenheit und wird an der Zeit danach geprüft. Die letzten 240 Tage blieben bis zum Schluss unberührt.' })}
    ${card('', 'Typischer Fehler in Zahlen', `<div class="scroll"><table><thead><tr><th>Modell</th>${horizons.map((h) => `<th class="num">${HORIZONS[h]}</th>`).join('')}</tr></thead><tbody>
      ${Object.entries(names).map(([m, n]) => `<tr><td>${MODELS[m] ? modelKey(m) : n}</td>${horizons.map((h) => `<td class="num">${number(2).format(find(m, h).rmse * 100)} %</td>`).join('')}</tr>`).join('')}</tbody></table></div>`, { hint: 'Kleiner ist besser (RMSE der logarithmischen Rendite). Diese Tabelle und die Grafiken darüber stammen aus Phase 7 mit Testjahr 2023; die übrigen Modelle kamen später dazu.' })}`;
}

function comparisonDraw() {
  const rows = state.results.summary.filter((r) => r.period === state.period);
  const find = (model, horizon) => rows.find((r) => r.model === model && r.horizon_days === horizon);
  const horizons = Object.keys(HORIZONS).map(Number);
  drawAllModels();
  const grouped = (value, format, extra = {}) => ({
    grid: { left: 8, right: 16, top: 24, bottom: 6, containLabel: true },
    tooltip: axisTooltip((items) => `${items[0].axisValue}<br>${items.map((i) => `${swatch(i.color)}${i.seriesName}: <b>${format(i.value)}</b>`).join('<br>')}`, { axisPointer: { type: 'shadow', shadowStyle: { color: css('neutral'), opacity: 0.1 } } }),
    xAxis: axis('category', { data: horizons.map((h) => HORIZONS[h]), axisLine: { onZero: false, show: false }, axisLabel: { color: css('text'), fontSize: 13 } }),
    yAxis: axis('value', { axisLabel: { formatter: (v) => format(v, 0) }, ...extra }),
    series: Object.keys(MODELS).map((m) => ({
      name: MODELS[m], type: 'bar', barMaxWidth: 24, barGap: '10%', itemStyle: { color: css(m) },
      data: horizons.map((h) => { const v = value(m, h); return { value: v, itemStyle: { borderRadius: v < 0 ? [0, 0, 4, 4] : [4, 4, 0, 0] } }; }),
    })),
  });
  draw('advantage', () => {
    const option = grouped((m, h) => 1 - find(m, h).rmse / find('zero_return', h).rmse, (v, d = 1) => fmt.pct(v, d));
    option.series[0].markLine = { silent: true, symbol: 'none', label: { show: false }, lineStyle: { color: css('muted'), type: 'solid' }, data: [{ yAxis: 0 }] };
    return option;
  });
  draw('direction', () => {
    const option = grouped((m, h) => find(m, h).directional_accuracy, (v) => fmt.share(v), { min: 0, max: 1 });
    option.series[0].markLine = { silent: true, symbol: 'none', label: { show: false }, lineStyle: { color: css('muted'), type: 'solid' }, data: [{ yAxis: 0.5 }] };
    return option;
  });
  draw('folds', () => {
    const starts = [600, 800, 1000, 1200, 1400];
    const block = (name, data, color, extra = {}) => ({ name, type: 'bar', stack: 'a', barMaxWidth: 22, data, itemStyle: { color, borderColor: css('surface'), borderWidth: 1, borderRadius: 4 }, ...extra });
    return {
      legend: { top: 0, left: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 10, textStyle: { color: css('muted'), fontSize: 13 }, data: ['Lernen', 'Prüfen', 'Schlusstest'] },
      grid: { left: 8, right: 20, top: 38, bottom: 26, containLabel: true },
      tooltip: tooltip({ trigger: 'item', formatter: (p) => `${p.name}, ${p.seriesName}: <b>${fmt.int(p.value)} Tage</b>` }),
      xAxis: axis('value', { max: 2171, name: 'Handelstage ab Mai 2015', nameLocation: 'middle', nameGap: 26, nameTextStyle: { color: css('muted') }, axisLabel: { formatter: (v) => fmt.int(v), showMaxLabel: false } }),
      yAxis: axis('category', { data: [...starts.map((_, i) => `Versuch ${i + 1}`), 'Finale'], inverse: true, axisLine: { show: false }, axisLabel: { color: css('text'), fontSize: 13 } }),
      series: [block('Lernen', [...starts, 1931], css('neutral')), block('Prüfen', [...starts.map(() => 300), 0], css('ridge')),
        block('Pause', [...starts.map((s) => 1931 - s - 300), 0], 'transparent', { silent: true, tooltip: { show: false }, itemStyle: { color: 'transparent' } }),
        block('Schlusstest', [...starts.map(() => 0), 240], css('xgboost'))],
    };
  });
}

// ---------- System ----------

function system() {
  if (window.mobil) { mobileSystem(); return; }
  const on = state.automation?.enabled;
  view.innerHTML = `
    ${card('s7', 'So kommt die Prognose jeden Tag zu dir', `
      <ol class="steps compact">
        <li><h3>GitHub rechnet</h3><p>Dienstags bis samstags morgens, meist zwischen 5 und 8 Uhr, mit dem Schlusskurs vom Vortag. Dein PC kann aus sein. GitHub startet manchmal verspätet, deshalb gibt es drei Starttermine.</p></li>
        <li><h3>Handy bekommt die Nachricht</h3><p>Über die App ntfy, direkt nach der Berechnung.</p></li>
        <li><h3>Diese App holt sie ab</h3><p>Beim Öffnen und vor jeder eigenen Berechnung. Ist die Prognose von GitHub neuer, rechnet die App nicht selbst.</p></li></ol>`, {
      hint: 'Der Schlusskurs eines Tages steht erst spät abends deutscher Zeit fest. Bis zur nächsten Berechnung am Morgen ist deshalb der Kurs von gestern der neueste. „Jetzt aktualisieren“ rechnet auf diesem PC sofort neu, mit denselben Kursen bringt das aber nichts Neues.' })}
    ${card('s5', 'Zusätzlich auf diesem PC rechnen', `
      <p>Nur nötig, falls GitHub einmal ausfällt: Windows rechnet dann dienstags bis samstags um ${state.automation?.time || '08:00'} Uhr selbst.</p>
      <div class="switch"><button id="auto" type="button" role="switch" aria-checked="${Boolean(on)}" aria-label="Zusätzlich auf diesem PC rechnen" ${state.automation ? '' : 'disabled'}></button>
      <b id="auto-text">${state.automation ? (on ? 'Eingeschaltet' : 'Ausgeschaltet') : 'Wird geprüft …'}</b></div>`)}
    ${card('', 'Darstellung', segments('theme', { auto: 'Automatisch', light: 'Hell', dark: 'Dunkel' }, 'Darstellung'))}
    ${card('', 'Was beim Aktualisieren passiert', `<ol class="steps">
      <li><h3>Kurse laden</h3><p>Acht Märkte von Yahoo Finance, zurück bis 2015.</p></li>
      <li><h3>Aufbereiten</h3><p>Aus den Kursen werden 23 Werte pro Tag, etwa Trends und Schwankungen.</p></li>
      <li><h3>Neu lernen</h3><p>Ridge, XGBoost, LSTM und die weiteren Netze lernen aus allen bekannten Ergebnissen; Chronos liest nur den Kurs; die Mischung fasst alle zusammen.</p></li>
      <li><h3>Vorhersagen</h3><p>Jedes Modell schätzt fünf Zeiträume von 1 Tag bis 1 Jahr. Richtung und Anbahnungs-Index sind eigene Modelle.</p></li>
      <li><h3>Nachprüfen</h3><p>Fällige alte Prognosen werden mit dem echten Kurs verglichen.</p></li></ol>`)}
    ${card('', 'Datenstand', `<dl class="figures" style="grid-template-columns:repeat(auto-fit,minmax(190px,1fr))">
      <div><dt>Schlusskurs vom</dt><dd>${fmt.date(state.snapshot.day)}</dd></div>
      <div><dt>Berechnet am</dt><dd>${new Date(state.snapshot.generated_at).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}</dd></div>
      <div><dt>Berechnet von</dt><dd>${state.snapshot.source === 'GitHub' ? 'GitHub' : 'diesem PC'}</dd></div>
      <div><dt>Lernbeispiele</dt><dd>${fmt.int(state.snapshot.training_samples)}</dd></div>
      <div><dt>Gespeicherte Prognosen</dt><dd>${fmt.int(state.track.length)}</dd></div></dl>`)}`;

  $('auto').onclick = async () => {
    $('auto').disabled = true;
    $('auto-text').textContent = 'Wird geändert …';
    try {
      state.automation = await post(`automation/${on ? 'off' : 'on'}`);
      showMessage('');
    } catch (error) {
      showMessage(`Die Automatik konnte nicht geändert werden: ${error.message}`);
    }
    if (currentView() === 'system') system();
  };
  if (!state.automation) {
    api('automation').then((data) => {
      state.automation = data;
      if (currentView() === 'system') system();
    }).catch((error) => showMessage(`Die Automatik konnte nicht geprüft werden: ${error.message}`));
  }
}

/** Phone: nothing to calculate or switch on here. */
function mobileSystem() {
  view.innerHTML = `
    ${card('', 'So kommen die Zahlen aufs Handy', `<ol class="steps compact">
      <li><h3>GitHub rechnet</h3><p>Dienstags bis samstags morgens, mit dem Schlusskurs vom Vortag.</p></li>
      <li><h3>GitHub legt die Zahlen verschlüsselt ab</h3><p>Lesen kann sie nur, wer dein App-Passwort kennt.</p></li>
      <li><h3>Diese App holt sie beim Öffnen</h3><p>Ohne Internet siehst du den letzten geladenen Stand.</p></li></ol>`)}
    ${card('', 'Darstellung', segments('theme', { auto: 'Automatisch', light: 'Hell', dark: 'Dunkel' }, 'Darstellung'))}
    ${card('', 'Datenstand', `<dl class="figures">
      <div><dt>Schlusskurs vom</dt><dd>${fmt.date(state.snapshot.day)}</dd></div>
      <div><dt>Berechnet am</dt><dd>${new Date(state.snapshot.generated_at).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })}</dd></div>
      <div><dt>Lernbeispiele</dt><dd>${fmt.int(state.snapshot.training_samples)}</dd></div>
      <div><dt>Gespeicherte Prognosen</dt><dd>${fmt.int(state.track.length)}</dd></div></dl>`)}
    ${card('', 'Abmelden', '<p><button id="forget" type="button">Passwort auf diesem Handy vergessen</button></p>')}`;
  $('forget').onclick = async () => { await mobil.forgetKey(); location.reload(); };
}

/** Phone: the areas that have no place in the bar at the bottom. */
function moreView() {
  view.innerHTML = `<nav class="card more-links" aria-label="Weitere Bereiche">${[...document.querySelectorAll('.nav a.minor')].map((a) =>
    `<a href="${a.hash}">${a.innerHTML}</a>`).join('')}</nav>`;
}

// ---------- Navigation and updates ----------

const VIEWS = {
  uebersicht: ['Übersicht', overview], anbahnung: ['Anbahnung', anbahnung], richtung: ['Richtung', richtungView],
  nachrichten: ['Nachrichten', newsView], daten: ['Daten', datenView], gruende: ['Gründe', reasons], treffer: ['Treffer', trackRecord],
  papier: ['Papier-Protokoll', paperView], maerkte: ['Märkte', marketsView], modelle: ['Modelle', modelsView], system: ['System', system],
  mehr: ['Mehr', moreView],
};
const currentView = () => (VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : 'uebersicht');
// Old bookmark: the LSTM page now lives under Modelle
if (location.hash === '#lstm') { state.modelPage = 'lstm'; history.replaceState(null, '', '#modelle'); }

function render() {
  stopPlaying();
  clearCharts();
  const [title, build] = VIEWS[currentView()];
  $('title').textContent = title;
  document.querySelectorAll('.nav a').forEach((a) => {
    if (a.hash.slice(1) === currentView()) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  // On the phone the minor areas are reached through "Mehr"
  $('nav-more').classList.toggle('active', Boolean(document.querySelector('.nav a.minor[aria-current]')));
  if (!state.snapshot) {
    view.innerHTML = card('', 'Willkommen', '<div class="empty"><h3>Die erste Prognose wird berechnet</h3><p class="hint">Das dauert etwa eine Minute und braucht Internet.</p></div>');
    return;
  }
  build();
}

function showMessage(text) {
  $('message').textContent = text;
  $('message').hidden = !text;
}

// "Schlusskurs Mo., 14. Dez. · berechnet heute 07:31 bei GitHub"
function standText({ day, generated_at: generated, source }) {
  const close = new Date(`${day}T12:00`).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
  if (!generated) return `Schlusskurs ${close}`;
  const at = new Date(generated);
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5);
  const when = days === 0 ? 'heute' : days === 1 ? 'gestern' : at.toLocaleDateString('de-DE', { day: 'numeric', month: 'short' });
  const time = at.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  return `Schlusskurs ${close} · berechnet ${when} ${time}${source === 'GitHub' ? ' bei GitHub' : ''}`;
}

function showStatus() {
  const { running, step, steps, text, error, day } = state.status;
  $('refresh').disabled = running;
  $('progress').hidden = !running;
  $('progress-bar').style.width = `${Math.max(4, (step / steps) * 100)}%`;
  $('stand').textContent = running ? `${text} …` : (day ? standText(state.status) : 'Noch keine Daten');
  if (error) showMessage(`Aktualisierung fehlgeschlagen: ${error}`);
}

async function loadData() {
  [state.snapshot, state.results, state.track] = await Promise.all([api('snapshot'), api('results'), api('track')]);
}

/** Phone: fetch the newest file. */
async function reload() {
  $('refresh').disabled = true;
  try {
    await mobil.load();
    state.status = await api('status');
    await loadData();
    showStatus();
    render();
    showMessage(mobil.isOld() ? 'Diese Zahlen sind schon einige Tage alt. Entweder hast du gerade kein Internet, oder die tägliche Berechnung ist ausgefallen.' : '');
  } catch (error) {
    showMessage(`Die Prognosen konnten nicht geladen werden. Hast du Internet? (${error.message})`);
  }
  $('refresh').disabled = false;
}

async function refresh() {
  showMessage('');
  try {
    await post('refresh');
    state.status = await api('status');
    showStatus();
    while (state.status.running) {
      await new Promise((resolve) => { setTimeout(resolve, 800); });
      state.status = await api('status');
      showStatus();
    }
    if (!state.status.error) {
      await loadData();
      render();
    }
  } catch {
    connectionLost();
  }
}

function connectionLost() {
  $('refresh').disabled = true;
  $('progress').hidden = true;
  showMessage('Die App wurde beendet. Bitte das Fenster schließen und neu starten.');
}

function applyTheme() {
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  document.documentElement.dataset.theme = state.theme === 'auto' ? (dark ? 'dark' : 'light') : state.theme;
  redrawCharts();
  paintLstm();
}

view.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-key]');
  if (!button) return;
  const { key, value } = button.dataset;
  state[key] = value;
  if (typeof HORIZONS[value] === 'string' || key === 'marketDays') state[key] = Number(value);
  if (key === 'theme') {
    localStorage.setItem('theme', value);
    applyTheme();
  }
  const scroll = scrollY;
  render();
  scrollTo(0, scroll);
  view.querySelector(`button[data-key="${key}"][data-value="${value}"]`)?.focus({ preventScroll: true });
});
// A model name in a table opens its page under Modelle
document.addEventListener('click', (event) => {
  const link = event.target.closest('a[data-model-link]');
  if (link) state.modelPage = link.dataset.modelLink;
});
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
addEventListener('resize', paintLstm);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
$('refresh').onclick = refresh;

async function start() {
  state.theme = localStorage.getItem('theme') || 'auto';
  applyTheme();
  if (window.mobil) {
    $('refresh').textContent = 'Neu laden';
    $('refresh').onclick = reload;
    // The phone keeps the app open for days; look for new numbers when it comes back
    document.addEventListener('visibilitychange', () => { if (!document.hidden && mobil.needsReload()) reload(); });
    await reload();
    return;
  }
  try {
    state.status = await api('status');
    await loadData();
  } catch (error) {
    showMessage(`Die Daten konnten nicht geladen werden: ${error.message}`);
    return;
  }
  showStatus();
  render();
  // Keeps the server alive while the window is open
  setInterval(() => { if (!state.status.running) api('ping').catch(connectionLost); }, 30000);
  if (state.status.stale || state.status.running) refresh();
}
start();
