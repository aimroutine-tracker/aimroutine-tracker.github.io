const DAY_MS = 86_400_000;

function calendarDay(timestamp) {
  const offsetMinutes = new Date(timestamp).getTimezoneOffset();
  return Math.floor((timestamp - offsetMinutes * 60_000) / DAY_MS);
}

// Bucket boundaries represent local calendar dates encoded at UTC midnight.
export function progressPeriod(history, days, now = new Date()) {
  const today = calendarDay(now.getTime());
  const firstVisibleDay = days ? today - days + 1 : -Infinity;
  const dated = [];
  for (const session of history) {
    const timestamp = Date.parse(session.date);
    if (!Number.isFinite(timestamp) || timestamp > now.getTime()) continue;
    const day = calendarDay(timestamp);
    if (day >= firstVisibleDay) dated.push({session, day});
  }
  if (!dated.length) return {sessions: [], buckets: []};

  const dates = dated.map(entry => entry.day);
  const startDay = days ? firstVisibleDay : Math.min(...dates);
  const endDay = days ? today : Math.max(...dates);
  const span = endDay - startDay + 1;
  const bucketSize = Math.ceil(span / 7);
  const buckets = Array.from({length: Math.ceil(span / bucketSize)}, (_, index) => {
    const start = startDay + index * bucketSize;
    return {
      start: new Date(start * DAY_MS),
      end: new Date(Math.min(start + bucketSize - 1, endDay) * DAY_MS),
      count: 0
    };
  });
  for (const {day} of dated) buckets[Math.floor((day - startDay) / bucketSize)].count++;
  return {sessions: dated.map(entry => entry.session), buckets};
}

function scenarioValue(tool, name) {
  return JSON.stringify([tool, name]);
}

export function progressScenarioOptions(history, tool = '') {
  const options = new Map();
  for (const session of history) {
    const name = session.scenario?.trim();
    if (!name || (tool && session.tool !== tool)) continue;
    const value = scenarioValue(session.tool, name);
    options.set(value, {value, name, tool: session.tool});
  }
  return [...options.values()];
}

export function filterProgressSessions(history, tool, scenario) {
  return history.filter(session =>
    (!tool || session.tool === tool) &&
    (!scenario || scenarioValue(session.tool, session.scenario?.trim()) === scenario)
  );
}

// Compare six chronological, scored sessions from exactly one named tool/scenario.
// Returns no trend until the selection supports a like-for-like comparison.
// A trend is descriptive, not proof of improved in-game skill.
export function progressComparison(sessions, scenario) {
  if (!scenario) return {status:'select'};
  const eligible = sessions.filter(s =>
    typeof s.scenario === 'string' && s.scenario.trim() &&
    scenarioValue(s.tool, s.scenario.trim()) === scenario &&
    s.tool !== 'Non précisé' && Number.isFinite(s.accuracy) &&
    s.accuracy >= 0 && s.accuracy <= 100 && Number.isFinite(Date.parse(s.date))
  ).sort((a,b) => Date.parse(a.date)-Date.parse(b.date));
  if (eligible.length < 6) return {status:'insufficient', count:eligible.length};
  const latest = eligible.slice(-6);
  if (new Set(latest.map(s=>s.focus)).size !== 1)
    return {status:'mixed', count:eligible.length};
  const mean = group => group.reduce((sum,s)=>sum+s.accuracy,0)/group.length;
  const previous = mean(latest.slice(0,3)), recent = mean(latest.slice(3));
  return {status:'ready', count:eligible.length, previous, recent, delta:recent-previous};
}
