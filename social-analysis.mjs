// All periods use the calendar days from the synchronized training history.
// No training statistic substitutes for a VALORANT match metric.
const dayMs = 86400000;
function validDay(day) {
  return typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)
    && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0,10) === day;
}
export function shiftDay(day, offset) {
  return new Date(Date.parse(day) + offset * dayMs).toISOString().slice(0,10);
}
export function rangeFor(period, today, start, end) {
  if (!validDay(today)) throw Error('invalid_date');
  if (period === 'all') return {from:'0001-01-01', to:today};
  if (period === 'custom') {
    if (!validDay(start) || !validDay(end) || start > end || end > today) throw Error('invalid_date');
    return {from:start, to:end};
  }
  if (![1,7,14,30,90].includes(Number(period))) throw Error('invalid_date');
  return {from:shiftDay(today, 1 - Number(period)), to:today};
}
export function previousRange({from, to}) {
  if (from === '0001-01-01') return null;
  const span = (Date.parse(to)-Date.parse(from))/dayMs + 1;
  return {from:shiftDay(from,-span), to:shiftDay(from,-1)};
}
export function scenarioKey(row) {
  return JSON.stringify([row.software, row.exercise?.trim(), row.durationSeconds, row.difficulty ?? null, row.protocol ?? null]);
}

export function trainingDays(rows) {
  const values = new Map();
  for (const row of rows) {
    const day = values.get(row.date) ?? {date:row.date, seconds:0, sessions:0};
    day.seconds += row.durationSeconds;
    day.sessions++;
    values.set(row.date,day);
  }
  return [...values.values()].sort((a,b)=>a.date.localeCompare(b.date));
}

function mean(values) {
  return values.length ? values.reduce((total,x)=>total+x,0)/values.length : null;
}

function measure(measured, metric) {
  const values = measured.map(row=>row[metric]);
  const recent = measured.slice(-6);
  const average = mean(values);
  const recentDays = new Set(recent.map(row=>row.date)).size;
  // The feed has UTC dates, but no reliable order within a day. Never
  // assign tied attempts to different windows based on an arbitrary ID.
  const splitDay = recent.length === 6 && (recent[2].date === recent[3].date ||
    measured.at(-7)?.date === recent[0].date);
  const comparable = recent.length === 6 && recentDays >= 3 && !splitDay;
  const previousMean = comparable ? mean(values.slice(-6,-3)) : null;
  const recentMean = comparable ? mean(values.slice(-3)) : null;
  const daily = [];
  for (const row of measured) {
    if (daily.at(-1)?.date !== row.date) daily.push({date:row.date, value:0, count:0});
    const day = daily.at(-1);
    day.value += row[metric];
    day.count++;
  }
  for (const day of daily) day.value /= day.count;
  return {
    metric, daily, recentDays, splitDay, previousMean, recentMean,
    record:values.length ? Math.max(...values) : null,
    average, count:values.length, change:comparable ? recentMean - previousMean : null,
    variation:values.length >= 3 ? Math.sqrt(mean(values.map(x=>(x-average)**2))) : null,
    recent:recent.map(row=>({date:row.date, value:row[metric]})),
  };
}

function scenarioStats(rows) {
  const {software,exercise,durationSeconds,difficulty,protocol} = rows[0];
  const score = measure(rows.filter(row=>Number.isFinite(row.score)), 'score');
  const accuracy = measure(rows.filter(row=>Number.isFinite(row.accuracy) && row.accuracy >= 0 && row.accuracy <= 100), 'accuracy');
  const useScore = score.count >= 6 || accuracy.count < 6 && (score.count || !accuracy.count);
  const alternate = useScore ? accuracy : score;
  return {
    key:scenarioKey(rows[0]),software,exercise,durationSeconds,difficulty,protocol,
    ...(useScore ? score : accuracy), alternate:alternate.count ? alternate : null,
  };
}

export function summarize(history, range) {
  const rows = history.filter(row=>validDay(row.date) && Number.isFinite(row.durationSeconds)
    && row.durationSeconds > 0 && (!range || (row.date >= range.from && row.date <= range.to)))
    .sort((a,b)=>a.date.localeCompare(b.date));
  const byDay = trainingDays(rows);
  let longest=0, streak=0, last;
  for (const {date} of byDay) {
    streak = last && shiftDay(last,1) === date ? streak + 1 : 1;
    last = date;
    longest = Math.max(longest,streak);
  }
  const groups = new Map();
  for (const row of rows) {
    if (!row.exercise?.trim() || !row.software || row.software === 'Non précisé') continue;
    const key = scenarioKey(row);
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(row);
  }
  const scenarios = [...groups.values()].map(scenarioStats).sort((a,b)=>b.count-a.count);
  return {rows, scenarios, longest, byDay, days:byDay.length, seconds:byDay.reduce((n, d)=>n+d.seconds,0)};
}

// A future authorized source must supply per-match aggregates. Never infer
// these from an aim exercise or a user's declared training rank.
function matchStats(rows) {
  function ratio(keys, numerator, denominator, scale=1) {
    const complete=rows.filter(row=>keys.every(key=>Number.isFinite(row[key])&&row[key]>=0));
    const divisor=complete.reduce((n,row)=>n+denominator(row),0);
    return divisor ? scale*complete.reduce((n,row)=>n+numerator(row),0)/divisor : null;
  }
  const wins=rows.filter(row=>typeof row.win==='boolean');
  return {count:rows.length,
    kd:ratio(['kills','deaths'],r=>r.kills,r=>r.deaths),
    adr:ratio(['damage','rounds'],r=>r.damage,r=>r.rounds),
    acs:ratio(['combatScore','rounds'],r=>r.combatScore,r=>r.rounds),
    hs:ratio(['headshots','bodyshots','legshots'],r=>r.headshots,r=>r.headshots+r.bodyshots+r.legshots,100),
    winRate:wins.length ? 100*wins.filter(r=>r.win).length/wins.length : null
  };
}
export function impact(matches, start) {
  if (!validDay(start)) throw Error('invalid_date');
  const groups = new Map();
  for (const row of matches) {
    if (!validDay(row.date) || !row.agent || !row.map || !row.mode || !row.tier) continue;
    const key = JSON.stringify([row.agent,row.map,row.mode,row.tier]);
    if (!groups.has(key)) groups.set(key, {agent:row.agent,map:row.map,mode:row.mode,tier:row.tier,before:[],after:[]});
    groups.get(key)[row.date < start ? 'before' : 'after'].push(row);
  }
  return [...groups.values()].map(group=>({...group,before:matchStats(group.before),after:matchStats(group.after),
    comparable:Math.min(group.before.length, group.after.length)>=5}));
}

export function coachingCsv(rows) {
  return '\ufeff'+rows.map(row=>row.map(value=>{
    let text=String(value ?? '');
    if (typeof value === 'string' && /^(?:[\t\n\r]|[\s\u0000-\u001f]*[=+@\-＝＋＠－])/.test(text)) text="'"+text;
    return '"'+text.replaceAll('"','""')+'"';
  }).join(';')).join('\r\n');
}
