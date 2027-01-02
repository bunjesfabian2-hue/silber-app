// Formatting and chart helpers shared by all views.
'use strict';

const MODELS = { ridge: 'Ridge', xgboost: 'XGBoost', lstm: 'LSTM' };
// All models of the daily run; only the three above have their own colour
const ALL_MODELS = {
  ...MODELS, gru: 'GRU', tcn: 'TCN', transformer: 'Transformer', lstm_tief: 'LSTM 3 Schichten',
  chronos: 'Chronos-2', timesfm: 'TimesFM', mischung: 'Mischung', zero_return: 'Preis bleibt gleich',
};
// Order in tables, charts and the model pages: the mixture first, then by family
const MODEL_ORDER = ['mischung', 'ridge', 'xgboost', 'lstm', 'gru', 'tcn', 'transformer', 'lstm_tief', 'chronos', 'timesfm'];
const MODEL_INFO = {
  mischung: { family: 'Kombination', what: 'Gewichteter Durchschnitt aller zugelassenen Modelle. Wer im Rückblick kleinere Fehler hatte, zählt mehr. Die Gewichte gelten getrennt für ruhige und unruhige Märkte (Schwankung der letzten 5 Tage über oder unter der der letzten 60 Tage).', inputs: 'Die Prognosen der anderen Modelle.', training: 'Gewichte aus der Validierung 2017 bis 2022, fest bis zur nächsten Prüfung.' },
  ridge: { family: 'Klassisch', what: 'Zählt alle Werte mit Gewichten zusammen. Einfach, robust und gut nachvollziehbar, erkennt aber nur geradlinige Zusammenhänge.', inputs: '23 Werte pro Tag aus acht Märkten, die letzten 60 Handelstage.', training: 'Lernt jeden Morgen neu aus allen bekannten Ergebnissen seit 2015.' },
  xgboost: { family: 'Klassisch', what: 'Viele kleine Entscheidungsbäume, die sich gegenseitig korrigieren, etwa „Wenn der VIX hoch ist und Gold steigt, dann …“.', inputs: '23 Werte pro Tag aus acht Märkten, die letzten 60 Handelstage.', training: 'Lernt jeden Morgen neu aus allen bekannten Ergebnissen seit 2015.' },
  lstm: { family: 'Neuronales Netz', what: 'Netz mit Gedächtnis: liest die 60 Tage der Reihe nach und kann Abläufe erkennen. 2 Schichten mit je 64 Zellen.', inputs: '23 Werte pro Tag aus acht Märkten, die letzten 60 Handelstage.', training: 'Lernt jeden Morgen neu, mit frühem Abbruch, sobald es nur noch auswendig lernt.' },
  gru: { family: 'Neuronales Netz', what: 'Verwandter des LSTM mit einfacherem Gedächtnis (2 GRU-Schichten). Lernt oft schneller und braucht weniger Daten.', inputs: '23 Werte pro Tag aus acht Märkten, die letzten 60 Handelstage.', training: 'Jeden Morgen 3 Netze mit verschiedenen Startwerten, Prognose = deren Mittel.' },
  tcn: { family: 'Neuronales Netz', what: 'Zeitliche Faltung: sucht Muster über 1, 2 und 4 Tage Abstand gleichzeitig, ähnlich wie Bilderkennung, nur entlang der Zeit.', inputs: '23 Werte pro Tag aus acht Märkten, die letzten 60 Handelstage.', training: 'Jeden Morgen 3 Netze mit verschiedenen Startwerten, Prognose = deren Mittel.' },
  transformer: { family: 'Neuronales Netz', what: 'Die Technik hinter Sprachmodellen: Jeder Tag „schaut“ auf alle anderen Tage und gewichtet, welche wichtig sind (Attention mit 4 Köpfen, 2 Blöcke).', inputs: '23 Werte pro Tag aus acht Märkten, die letzten 60 Handelstage.', training: 'Jeden Morgen 3 Netze mit verschiedenen Startwerten, Prognose = deren Mittel.' },
  lstm_tief: { family: 'Neuronales Netz', what: 'Wie das LSTM, aber mit 3 statt 2 Schichten. Frage des Kollegen: Bringt mehr Tiefe etwas?', inputs: '23 Werte pro Tag aus acht Märkten, die letzten 60 Handelstage.', training: 'Jeden Morgen 3 Netze mit verschiedenen Startwerten, Prognose = deren Mittel.' },
  chronos: { family: 'Vortrainiert', what: 'Chronos-2 von Amazon: an sehr vielen fremden Zeitreihen vortrainiert, lernt hier nichts dazu. Liest nur den Silberkurs.', inputs: 'Nur die Silber-Schlusskurse der letzten 512 Handelstage.', training: 'Kein eigenes Training. Achtung: Es hat die Prüfjahre beim Vortraining womöglich schon gesehen.' },
  timesfm: { family: 'Vortrainiert', what: 'TimesFM von Google: wie Chronos vortrainiert, liest nur den Silberkurs.', inputs: 'Nur die Silber-Schlusskurse der letzten 512 Handelstage.', training: 'Kein eigenes Training. Nicht zugelassen: in keinem Zeitraum in 3 von 5 Prüfabschnitten besser als „Preis bleibt gleich“.' },
};
const HORIZONS = { 1: '1 Tag', 5: '1 Woche', 21: '1 Monat', 63: '3 Monate', 252: '1 Jahr' };
const ASSETS = {
  silver: 'Silber', gold: 'Gold', oil: 'Öl', usd_index: 'US-Dollar', tnx: 'US-Zinsen',
  spy: 'S&P 500 ETF', vix: 'VIX', copper: 'Kupfer',
};

const number = (digits) => new Intl.NumberFormat('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const fmt = {
  price: (v) => number(2).format(v),
  int: (v) => number(0).format(v),
  pct: (v, digits = 1) => {
    const rounded = Number((v * 100).toFixed(digits)) || 0; // avoids "-0,0"
    return `${rounded > 0 ? '+' : ''}${number(digits).format(rounded)} %`;
  },
  share: (v) => `${number(0).format(v * 100)} %`,
  date: (iso) => new Date(`${iso}T12:00`).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' }),
  shortDate: (iso) => new Date(`${iso}T12:00`).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' }),
};
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();

// Every chart is registered, so a resize or theme change can redraw all of them.
let charts = [];

function clearCharts() {
  charts.forEach((c) => { c.chart.dispose(); c.observer.disconnect(); });
  charts = [];
}

function draw(id, build) {
  const element = document.getElementById(id);
  if (!element) return null;
  let entry = charts.find((c) => c.element === element);
  if (!entry) {
    const chart = echarts.init(element);
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(element);
    entry = { element, chart, observer };
    charts.push(entry);
  }
  entry.build = build;
  entry.chart.setOption({ ...baseOption(), ...build() }, true);
  return entry.chart;
}

function redrawCharts() {
  charts.forEach((c) => c.chart.setOption({ ...baseOption(), ...c.build() }, true));
}

function baseOption() {
  return {
    animationDuration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 350,
    textStyle: { fontFamily: getComputedStyle(document.body).fontFamily },
    grid: { left: 8, right: 16, top: 16, bottom: 6, containLabel: true },
  };
}

const tooltip = (extra = {}) => ({
  backgroundColor: css('surface'), borderColor: css('line'), confine: true,
  textStyle: { color: css('text'), fontSize: 13 }, ...extra,
});
const axisTooltip = (formatter, extra = {}) => tooltip({
  trigger: 'axis', formatter, axisPointer: { type: 'line', lineStyle: { color: css('neutral'), type: 'solid' } }, ...extra,
});
const swatch = (color) => `<span style="display:inline-block;width:9px;height:9px;border-radius:3px;margin-right:6px;background:${color}"></span>`;

function axis(type, extra = {}) {
  const isValue = type === 'value';
  const { axisLabel = {}, ...rest } = extra;
  return {
    type,
    axisLine: { show: !isValue, lineStyle: { color: css('line') } },
    axisTick: { show: false },
    splitLine: { show: isValue, lineStyle: { color: css('line') } },
    axisLabel: { color: css('muted'), fontSize: 12, hideOverlap: true, ...axisLabel },
    ...rest,
  };
}

const line = (name, data, color, extra = {}) => ({
  name, type: 'line', data, showSymbol: false, symbolSize: 8,
  lineStyle: { width: 2, color }, itemStyle: { color }, ...extra,
});

/** Signed horizontal bars around zero. */
function signedBars(labels, values, format) {
  return {
    tooltip: tooltip({ trigger: 'item', formatter: (p) => `${p.name}: <b>${format(p.value)}</b>` }),
    grid: { left: 8, right: 64, top: 4, bottom: 4, containLabel: true },
    xAxis: axis('value', { axisLabel: { show: false }, splitLine: { show: false } }),
    yAxis: axis('category', { data: labels, inverse: true, axisLine: { show: false }, axisLabel: { color: css('text'), fontSize: 13, margin: 14 } }),
    series: [{
      type: 'bar', barMaxWidth: 18,
      data: values.map((v) => ({
        value: v,
        itemStyle: { color: v < 0 ? css('div-low') : css('div-high'), borderRadius: v < 0 ? [4, 0, 0, 4] : [0, 4, 4, 0] },
        label: { position: v < 0 ? 'left' : 'right' },
      })),
      label: { show: true, formatter: (p) => format(p.value), color: css('text') },
      markLine: { silent: true, symbol: 'none', label: { show: false }, lineStyle: { color: css('neutral'), type: 'solid' }, data: [{ xAxis: 0 }] },
    }],
  };
}

/** Linear mix of two #rrggbb colours. */
function mix(a, b, t) {
  const read = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const [from, to] = [read(a), read(b)];
  return `rgb(${from.map((v, i) => Math.round(v + (to[i] - v) * t)).join(',')})`;
}

/** Paint a grid of cells; color(row, column) returns a CSS colour. */
function paintCells(canvas, rows, columns, height, color, gap = 1) {
  const ratio = devicePixelRatio || 1;
  const width = canvas.clientWidth;
  canvas.style.height = `${height}px`;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const context = canvas.getContext('2d');
  context.scale(ratio, ratio);
  const [w, h] = [width / columns, height / rows];
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < columns; c += 1) {
      context.fillStyle = color(r, c);
      context.fillRect(c * w, r * h, Math.max(w - gap, 1), Math.max(h - gap, 1));
    }
  }
  return { context, w, h, width };
}
