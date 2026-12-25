(() => {
  const demo = document.querySelector('#insights');
  if (!demo?.querySelector('[data-ix-view]')) return;

  const find = (selector) => demo.querySelector(selector);
  const all = (selector) => [...demo.querySelectorAll(selector)];
  const locale = () => document.documentElement.lang === 'fr' ? 'fr-FR' : 'en-GB';
  const label = (fr, en) => locale() === 'fr-FR' ? fr : en;
  const number = (value) => value.toLocaleString(locale(), { maximumFractionDigits: 3 });
  const percent = (value) => (value / 100).toLocaleString(locale(), { style: 'percent', maximumFractionDigits: 1 });
  const today = new Date();
  const date = (offset) => new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() - offset));
  const dateLabel = (offset) => new Intl.DateTimeFormat(locale(), {
    day: 'numeric', month: 'short', timeZone: 'UTC',
  }).format(date(offset));

  // Days before the demo's reference date, recorded minutes, recorded accuracy.
  const sessions = [
    [87, 17, 67], [80, 14, 69], [73, 21, 93], [64, 18, 68], [58, 24, 72],
    [52, 16, 74], [46, 22, 72], [40, 20, 76], [34, 20, 77], [29, 24, 75],
    [25, 16, 79], [22, 19, 77], [20, 25, 91], [16, 28, 79], [13, 17, 83],
    [11, 12, 81], [9, 21, 84], [6, 21, 82], [5, 25, 86], [3, 18, 85],
    [2, 20, 89], [0, 24, 90],
  ];
  const games = {
    aimlab: {
      exercise: 'Micro 2 Sphere VALORANT', score: 1125,
      method: ['Vision lit le score sur l’écran de résultat après avoir suivi le chrono.', 'Vision reads the score on the results screen after tracking the countdown.'],
      status: ['Score lu à l’écran et ajouté à l’historique de démo.', 'Score read from the screen and added to the demo history.'],
    },
    kovaak: {
      exercise: '1wall 6targets small', score: 1054.5,
      method: ['AimRoutine lit le fichier Stats.csv d’un défi terminé.', 'AimRoutine reads the Stats.csv file from a completed challenge.'],
      status: ['Score importé depuis le fichier de défi fictif.', 'Score imported from the fictional challenge file.'],
    },
    oblivity: {
      exercise: 'Strafe Bot (Beginner)', score: 38.141,
      method: ['Vision vérifie le changement de manche et lit le score du dernier essai.', 'Vision checks that the round changed and reads the score of the last attempt.'],
      status: ['Score de la manche fictive ajouté à l’historique de démo.', 'The fictional round score was added to the demo history.'],
    },
  };
  const views = all('[data-ix-view]');
  const panels = all('[data-ix-panel]');
  const periodButtons = all('[data-ix-period]');
  const metricButtons = all('[data-ix-metric]');
  const goal = find('[data-ix-goal]');
  const account = find('.ix-account');
  const sampleList = find('[data-ix-sample-list]');
  const gameButtons = all('[data-ix-game]');
  const filterButtons = all('[data-ix-filter]');
  const matchRows = all('[data-ix-match]');
  const chart = find('[data-ix-chart]');
  const timeline = find('[data-ix-chart-labels]');
  const reading = find('[data-ix-reading]');
  const svgNamespace = 'http://www.w3.org/2000/svg';
  let period = 30;
  let metric = 'accuracy';
  let game = 'aimlab';
  let filter = 'all';
  let simulated = false;
  let sampleIndex = -1;
  let samples = [];

  function showView(name, focus = false) {
    const target = views.find((button) => button.dataset.ixView === name);
    if (!target) return;
    account.open = false;
    for (const button of views) {
      button.setAttribute('aria-selected', String(button === target));
      button.tabIndex = button === target ? 0 : -1;
    }
    for (const panel of panels) panel.hidden = panel.dataset.ixPanel !== name;
    if (focus) target.focus();
  }

  function select(buttons, attribute, value) {
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset[attribute] === String(value)));
  }

  function average(rows) {
    return rows.reduce((total, row) => total + row[2], 0) / rows.length;
  }

  const totalMinutes = rows => rows.reduce((total, row) => total + row[1], 0);
  const bestAccuracy = rows => Math.max(...rows.map(row => row[2]));
  const metrics = {
    sessions: {title: ['Fréquence des séances', 'Session frequency'], value: rows => rows.length, format: number},
    time: {title: ['Temps d’entraînement', 'Training time'], value: totalMinutes, format: timeLabel},
    accuracy: {title: ['Précision moyenne', 'Average accuracy'], value: average, format: percent},
    best: {title: ['Meilleure précision', 'Best accuracy'], value: bestAccuracy, format: percent},
  };

  function renderGoal() {
    const target = Number(goal.value);
    const completed = sessions.filter(([day]) => day < 7).length;
    const remaining = Math.max(0, target - completed);
    const count = label(target === 1 ? 'séance' : 'séances', target === 1 ? 'session' : 'sessions');
    const feedback = remaining === 0
      ? label('Objectif atteint', 'Goal reached')
      : label(remaining === 1 ? 'Encore une séance' : `Encore ${remaining} séances`, remaining === 1 ? 'One session to go' : `${remaining} sessions to go`);
    const summary = label(`${completed} / ${target} séances sur 7 jours`, `${completed} / ${target} sessions in 7 days`);
    goal.setAttribute('aria-valuetext', `${target} ${count}`);
    updateText('[data-ix-goal-value]', `${target} ${count}`);
    updateText('[data-ix-goal-status]', summary + ' · ' + feedback);
    updateText('[data-ix-home-goal]', summary + ' · ' + feedback);
  }

  function timeLabel(minutes) {
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    return hours ? `${number(hours)} h ${String(remainder).padStart(2, '0')} min` : `${number(minutes)} min`;
  }

  function updateText(selector, value) {
    const node = find(selector);
    if (node) node.textContent = value;
  }

  function reportSample(index) {
    const sample = samples[index];
    if (!sample || (sampleIndex === index && chart.querySelector('[aria-pressed="true"]'))) return;
    sampleIndex = index;
    const buttons = all('[data-ix-point]');
    select(buttons, 'ixPoint', index);
    for (const button of buttons) button.tabIndex = Number(button.dataset.ixPoint) === index ? 0 : -1;
    const active = buttons[index];
    chart.style.setProperty('--active-x', active.style.getPropertyValue('--point-x'));
    chart.style.setProperty('--active-y', active.style.getPropertyValue('--point-y'));
    chart.dataset.value = metrics[metric].format(sample.value);
    [...timeline.children].forEach((tick, i) => tick.classList.toggle('ix-current', i === index));
    if (reading) reading.textContent = sampleDescription(sample);
    const rows = [...sample.rows].reverse().map(([day, minutes, accuracy], i) => {
      const item = document.createElement('li');
      item.className = 'ix-session-row';
      item.style.setProperty('--accuracy', accuracy + '%');
      item.style.setProperty('--order', i);
      const date = document.createElement('span');
      date.textContent = dateLabel(day);
      const duration = document.createElement('span');
      duration.textContent = timeLabel(minutes);
      const precision = document.createElement('strong');
      precision.textContent = percent(accuracy);
      item.append(date, duration, precision);
      return item;
    });
    sampleList.replaceChildren(...rows);
    if (!rows.length) {
      const empty = document.createElement('li');
      empty.textContent = label('Jour de repos', 'Rest day');
      sampleList.append(empty);
    }
  }

  function sampleDescription({ value, rows, day }) {
    const first = dateLabel(rows[0]?.[0] ?? day);
    const last = dateLabel(rows.at(-1)?.[0] ?? day);
    const range = first === last ? first : `${first} – ${last}`;
    const count = rows.length;
    const countLabel = label(count === 1 ? 'séance' : 'séances', count === 1 ? 'session' : 'sessions');
    const countText = `${number(count)} ${countLabel}`;
    if (metric === 'sessions') return `${range} · ${countText}`;
    return `${range} · ${metrics[metric].format(value)} · ${countText}`;
  }

  function createSvgElement(tag, attributes = {}) {
    const element = document.createElementNS(svgNamespace, tag);
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
    return element;
  }

  // All charts share the same intervals. A rest day has volume but no accuracy.
  function series(rows, key) {
    const bucketSize = { 7: 1, 30: 6, 90: 15 }[period];
    const isPercent = key === 'accuracy' || key === 'best';
    const buckets = [];
    for (let day = period - bucketSize; day >= 0; day -= bucketSize) {
      const bucket = rows.filter(([offset]) => offset >= day && offset < day + bucketSize);
      if (isPercent && !bucket.length) continue;
      buckets.push({ rows: bucket, day, value: metrics[key].value(bucket), x: 1 - day / (period - bucketSize) });
    }
    return buckets;
  }

  // Control handles stay between observations, including at a change of direction.
  function curve(points) {
    return points.map(([x, y], i) => {
      if (!i) return 'M ' + x + ' ' + y;
      const [px, py] = points[i - 1];
      const handle = (x - px) * .38;
      return `C ${px + handle} ${py} ${x - handle} ${y} ${x} ${y}`;
    }).join(' ');
  }

  function spark(button, buckets) {
    const svg = createSvgElement('svg', {class:'ix-spark',viewBox:'0 0 64 28','aria-hidden':'true',focusable:'false'});
    const values = buckets.map(item => item.value);
    const low = Math.min(...values);
    const high = Math.max(...values);
    const bars = ['sessions','time'].includes(button.dataset.ixMetric);
    if (bars) {
      for (const {x, value} of buckets) {
        const height = 22 * value / high;
        svg.append(createSvgElement('rect',{x: 1 + x * 56, y: 25 - height, width: 6, height, rx: 1.6, fill: 'currentColor'}));
      }
    } else {
      const points = buckets.map(({x,value})=>[3 + x * 58, 24 - (value - low) / (high - low || 1) * 20]);
      svg.append(createSvgElement('path',{d:curve(points),fill:'none',stroke:'currentColor','stroke-width':2}));
      svg.append(createSvgElement('circle',{cx:points.at(-1)[0],cy:points.at(-1)[1],r:2.8,fill:'currentColor'}));
    }
    button.querySelector('.ix-spark')?.remove();
    button.append(svg);
  }

  function renderChart(buckets) {
    if (!chart) return;
    const isPercent = metric === 'accuracy' || metric === 'best';
    chart.classList.toggle('ix-columns', !isPercent);
    const currentMetric = metrics[metric];
    updateText('[data-ix-chart-title]', label(...currentMetric.title));
    updateText('.ix-chart-top p .fr', isPercent ? 'Sélectionne un point pour consulter les séances.' : 'Sélectionne une barre pour consulter les séances.');
    updateText('.ix-chart-top p .en', isPercent ? 'Select a point to explore the sessions.' : 'Select a bar to explore the sessions.');
    samples = buckets;
    const values = samples.map(sample => sample.value);
    const floor = isPercent ? Math.max(0, Math.floor((Math.min(...values) - 1) / 5) * 5) : 0;
    const step = isPercent ? 5 : metric === 'time' ? Math.ceil(Math.max(...values)/20)*5 : 1;
    const ceiling = isPercent ? Math.min(100, Math.ceil((Math.max(...values) + 1) / 5) * 5) : Math.ceil(Math.max(...values) / step) * step;
    const yAt = value => 54 + (ceiling - value) / (ceiling - floor) * 162;
    const points = samples.map(sample => [
      80 + sample.x * 840, yAt(sample.value),
    ]);
    const plot = createSvgElement('svg', {
      class: 'ix-chart-plot', viewBox: '0 0 1000 240', preserveAspectRatio: 'none',
      'aria-hidden': 'true', focusable: 'false',
    });
    const axis = document.createElement('div');
    axis.className = 'ix-axis';
    axis.setAttribute('aria-hidden', 'true');
    for (let value = floor; value <= ceiling; value += step) {
      const y = yAt(value);
      const tick = document.createElement('span');
      tick.style.top = y / 2.4 + '%';
      tick.textContent = isPercent ? percent(value) : number(value) + (metric === 'time' ? ' min' : '');
      axis.append(tick);
      plot.append(createSvgElement('line', { class: 'ix-chart-grid', x1: 0, x2: 1000, y1: y, y2: y }));
    }
    if (isPercent) {
      const gradient = createSvgElement('linearGradient', {id:'ix-fill', x1:'0', y1:'0', x2:'0', y2:'1'});
      gradient.append(
        createSvgElement('stop', {offset:'0%', 'stop-color':'currentColor', 'stop-opacity':0.45}),
        createSvgElement('stop', {offset:'100%', 'stop-color':'currentColor', 'stop-opacity':0.01}),
      );
      const path = curve(points);
      const trace = createSvgElement('g',{class:'ix-trace'});
      trace.append(
        createSvgElement('path', {class:'ix-chart-area', d:`${path} L ${points.at(-1)[0]} 216 L ${points[0][0]} 216 Z`}),
        createSvgElement('path', {class:'ix-chart-line',d:path}),
      );
      plot.append(gradient, trace);
    }
    const markers = points.map(([x, y], index) => {
      const button = document.createElement('button');
      button.className = 'ix-chart-point';
      button.type = 'button';
      button.dataset.ixPoint = String(index);
      button.style.setProperty('--point-x', `${x / 10}%`);
      button.style.setProperty('--point-y', `${y / 2.4}%`);
      button.style.setProperty('--order', index);
      button.style.setProperty('--arrival', Math.round(samples[index].x * 470) + 'ms');
      button.setAttribute('aria-label', sampleDescription(samples[index]));
      button.addEventListener('focus', () => reportSample(index));
      button.addEventListener('pointerenter', (event) => {
        if (event.pointerType === 'mouse') reportSample(index);
      });
      return button;
    });
    chart.replaceChildren(plot, axis, ...markers);
    if (timeline) {
      timeline.replaceChildren(...samples.map((sample, index) => {
        const tick = document.createElement('span');
        tick.textContent = dateLabel(sample.day);
        tick.style.left = `${points[index][0] / 10}%`;
        return tick;
      }));
    }
    reportSample(sampleIndex >= 0 && sampleIndex < samples.length ? sampleIndex : samples.length - 1);
    const trend = samples.at(-1).value - samples[0].value;
    const signed = trend.toLocaleString(locale(), { signDisplay: 'exceptZero', maximumFractionDigits: 1 });
    const unit = isPercent ? 'pts' : metric === 'time' ? 'min' : label(Math.abs(trend) === 1 ? 'séance' : 'séances', Math.abs(trend) === 1 ? 'session' : 'sessions');
    const badge = find('[data-ix-trend]');
    badge.textContent = `${signed} ${unit}`;
    badge.title = label('Écart entre le premier et le dernier point', 'Change from first to last point');
    badge.classList.toggle('ix-decline', trend < 0);
    badge.classList.toggle('ix-steady', trend === 0);
  }

  function renderProgress() {
    const rows = sessions.filter(([day]) => day < period);
    let activeSeries;
    for (const [key, item] of Object.entries(metrics)) {
      const stat = find(`[data-ix-stat="${key}"]`);
      const value = item.format(item.value(rows));
      if (value !== stat.textContent) {
        stat.textContent = value;
        if (demo.dataset.ixReady !== undefined && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
          stat.animate([{opacity:.42, transform:'translateY(4px)'},{opacity:1,transform:'none'}], {duration:255,easing:'ease-out'});
        }
      }
      const buckets = series(rows,key);
      spark(stat.closest('button'),buckets);
      if (key === metric) activeSeries = buckets;
    }
    select(metricButtons, 'ixMetric', metric);
    select(periodButtons, 'ixPeriod', period);
    renderChart(activeSeries);
  }

  function renderTraining() {
    const example = games[game];
    select(gameButtons, 'ixGame', game);
    updateText('[data-ix-exercise]', example.exercise);
    updateText('[data-ix-method]', label(...example.method));
    updateText('[data-ix-score]', simulated ? number(example.score) : '—');
    find('.ix-training-reading').toggleAttribute('data-recorded', simulated);
    updateText('[data-ix-simulate] .fr', simulated ? 'Préparer un nouvel essai' : 'Simuler la fin de l’exercice');
    updateText('[data-ix-simulate] .en', simulated ? 'Prepare another attempt' : 'Simulate finishing the exercise');
    updateText('[data-ix-training-status]', simulated ? label(...example.status) : label('En attente d’un résultat de démonstration.', 'Waiting for a demo result.'));
  }

  function renderMatches() {
    select(filterButtons, 'ixFilter', filter);
    for (const row of matchRows) row.hidden = filter !== 'all' && row.dataset.ixMatch !== filter;
    const visible = matchRows.filter((row) => !row.hidden).length;
    const noun = label(visible === 1 ? 'partie' : 'parties', visible === 1 ? 'match' : 'matches');
    updateText('[data-ix-match-count]', `${number(visible)} ${noun}`);
  }

  demo.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button || !demo.contains(button)) return;
    const { ixView, ixGo, ixPeriod, ixMetric, ixGame, ixFilter, ixPoint } = button.dataset;
    if (ixView || ixGo) showView(ixView || ixGo, Boolean(ixGo));
    else if (ixPeriod && period !== Number(ixPeriod)) {
      period = Number(ixPeriod);
      sampleIndex = -1;
      renderProgress();
    } else if (ixMetric && metric !== ixMetric) {
      metric = ixMetric;
      sampleIndex = -1;
      renderProgress();
    } else if (ixGame && game !== ixGame) {
      game = ixGame;
      simulated = false;
      renderTraining();
    } else if (ixFilter) {
      filter = ixFilter;
      renderMatches();
    } else if (button.hasAttribute('data-ix-edit-goal')) {
      account.open = true;
      goal.focus();
    } else if (ixPoint !== undefined) reportSample(Number(ixPoint));
    else if (button.hasAttribute('data-ix-simulate')) {
      simulated = !simulated;
      renderTraining();
      const result = find('.ix-training-reading');
      if (simulated && result.getBoundingClientRect().bottom > window.innerHeight - 24) {
        result.scrollIntoView({block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
      }
    } else if (button.hasAttribute('data-ix-reset')) {
      period = 30;
      metric = 'accuracy';
      goal.value = goal.defaultValue;
      game = 'aimlab';
      filter = 'all';
      simulated = false;
      sampleIndex = -1;
      for (const row of matchRows) row.open = false;
      showView('progress');
      renderProgress();
      renderTraining();
      renderMatches();
      renderGoal();
    }
  });

  demo.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && account.open) {
      account.open = false;
      account.querySelector('summary').focus();
      return;
    }
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const focused = event.target;
    const navigatesViews = views.includes(focused);
    const buttons = navigatesViews ? views : all('[data-ix-point]');
    const current = buttons.indexOf(focused);
    if (current < 0) return;
    const next = {
      ArrowLeft: (current - 1 + buttons.length) % buttons.length,
      ArrowRight: (current + 1) % buttons.length,
      Home: 0,
      End: buttons.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    if (navigatesViews) showView(buttons[next].dataset.ixView, true);
    else buttons[next].focus();
  });

  // A full vertical slice of the chart selects each sample, including on touch.
  function pickSample(event) {
    if (!samples.length || event.target.closest('button')) return;
    const bounds = chart.getBoundingClientRect();
    const x = ((event.clientX - bounds.left) / bounds.width - .08) / .84;
    const nearest = samples.reduce((best, sample, index) =>
      Math.abs(sample.x - x) < Math.abs(samples[best].x - x) ? index : best, 0);
    if (nearest !== sampleIndex) reportSample(nearest);
  }
  chart.addEventListener('pointermove', event => { if (event.pointerType === 'mouse') pickSample(event); });
  chart.addEventListener('click', pickSample);
  if ('IntersectionObserver' in window) {
    const reveal = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      demo.classList.add('ix-in-view');
      reveal.disconnect();
    }, {threshold:.12});
    reveal.observe(chart);
  }
  goal.addEventListener('input', renderGoal);
  document.addEventListener('pointerdown', event => {
    if (account.open && !account.contains(event.target)) account.open = false;
  });
  account.addEventListener('focusout', event => {
    if (event.relatedTarget && !account.contains(event.relatedTarget)) account.open = false;
  });
  new MutationObserver(() => {
    const focusedPoint = document.activeElement?.dataset?.ixPoint;
    renderProgress();
    renderTraining();
    renderMatches();
    renderGoal();
    if (focusedPoint !== undefined) find(`[data-ix-point="${focusedPoint}"]`)?.focus();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  showView(views.find((button) => button.getAttribute('aria-selected') === 'true')?.dataset.ixView || 'progress');
  renderProgress();
  renderTraining();
  renderMatches();
  renderGoal();
  demo.dataset.ixReady = '';
})();
