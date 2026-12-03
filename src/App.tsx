import { useMemo, useRef, useState } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart,
  Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  Activity, CalendarDays, Check, ChevronDown, CircleAlert,
  FileSpreadsheet, Filter, Headphones, LoaderCircle,
  ShieldCheck, SlidersHorizontal, Star, Upload, Users, X,
} from 'lucide-react';

type CellValue = string | number | Date | null | undefined;
type WeeklyRow = {
  week: string; start: string; received: number; answered: number; lost: number;
  answerRate: number | null; csat: number | null; csatCount: number;
  ratings: [number, number, number, number, number];
};
type QueueRow = { name: string; received: number; answered: number; rate: number | null; lost: number };
type GenericRow = {
  period: string; date: string; label: string; group: string; service: string;
  received: number | null; answered: number | null; lost: number | null; csat: number | null;
};
type DashboardData = {
  fileName: string; sheetNames: string[]; weekly: WeeklyRow[]; queues: QueueRow[];
  generic: GenericRow[]; missing: string[]; loadedAt: Date; genericSheet?: string; weeklySource?: string;
};
type Indexes = Record<string, number>;

const COLORS = ['#e67d54', '#f2bf56', '#91a3ba', '#73a98a', '#39735f'];
const norm = (v: unknown) => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const asNumber = (v: CellValue): number | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim()) {
    const percent = v.includes('%');
    const n = Number(v.trim().replace(/\s/g, '').replace(',', '.').replace('%', ''));
    return Number.isFinite(n) ? (percent ? n / 100 : n) : null;
  }
  return null;
};
const asText = (v: CellValue) => v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? '').trim();
const formatNumber = (n: number, digits = 0) => new Intl.NumberFormat('fr-FR', { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(n);
const formatPct = (n: number | null) => n === null ? '—' : `${formatNumber(n * 100, 1)} %`;
const dateText = (v: CellValue) => {
  if (v instanceof Date && Number.isFinite(v.getTime())) return v.toISOString().slice(0, 10);
  if (typeof v === 'number') {
    const d = new Date(Date.UTC(1899, 11, 30) + Math.round(v * 86_400_000));
    if (Number.isFinite(d.getTime())) return d.toISOString().slice(0, 10);
  }
  const text = String(v ?? '').trim();
  const iso = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  const fr = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
  return fr ? `${fr[3]}-${fr[2].padStart(2, '0')}-${fr[1].padStart(2, '0')}` : '';
};
const findHeader = (rows: CellValue[][], required: string[], max = 50) => {
  for (let r = 0; r < Math.min(rows.length, max); r++) {
    const cells = rows[r].map(norm);
    if (required.every((key) => cells.includes(norm(key)))) return r;
  }
  return -1;
};
const indexes = (header: CellValue[]): Indexes => Object.fromEntries(header.map((v, i) => [norm(v), i]));
const column = (idx: Indexes, ...names: string[]) => {
  for (const name of names) if (idx[norm(name)] !== undefined) return idx[norm(name)];
  return -1;
};
const get = (row: CellValue[], i: number): CellValue => i >= 0 ? row[i] : null;
const numberAt = (row: CellValue[], idx: Indexes, ...names: string[]) => asNumber(get(row, column(idx, ...names)));
const textAt = (row: CellValue[], idx: Indexes, ...names: string[]) => asText(get(row, column(idx, ...names)));

function readWeekly(rows: CellValue[][]): WeeklyRow[] {
  const hr = findHeader(rows, ['Semaine', 'Appels reçus']);
  if (hr < 0) return [];
  const ix = indexes(rows[hr]);
  if (column(ix, 'Appels décrochés', 'Appels répondus') < 0) return [];
  return rows.slice(hr + 1).flatMap((r) => {
    const week = textAt(r, ix, 'Semaine');
    if (!week || !/^20\d\d[- ]S\d+/i.test(week)) return [];
    const received = numberAt(r, ix, 'Appels reçus');
    const answered = numberAt(r, ix, 'Appels décrochés', 'Appels répondus');
    if (received === null || answered === null) return [];
    const lost = numberAt(r, ix, 'Appels perdus');
    const csat = numberAt(r, ix, 'CSAT moyen');
    const csatCount = numberAt(r, ix, 'Total notes CSAT') ?? 0;
    const rate = numberAt(r, ix, 'Taux de décroché', 'Taux de reponse');
    const ratings = [5, 4, 3, 2, 1].map((rating) => numberAt(r, ix, `Notes ${rating}`) ?? 0) as WeeklyRow['ratings'];
    return [{ week, start: dateText(get(r, column(ix, 'Début'))), received, answered,
      lost: lost ?? Math.max(received - answered, 0),
      answerRate: rate ?? (received ? answered / received : null), csat, csatCount, ratings }];
  });
}
function readQueues(rows: CellValue[][]): QueueRow[] {
  const hr = findHeader(rows, ['Files', 'Appels reçus']);
  if (hr < 0) return [];
  const ix = indexes(rows[hr]);
  if (column(ix, 'Appels répondus', 'Appels décrochés') < 0) return [];
  return rows.slice(hr + 1).flatMap((r) => {
    const name = textAt(r, ix, 'Files');
    if (!name || norm(name).startsWith('total')) return [];
    const received = numberAt(r, ix, 'Appels reçus');
    const answered = numberAt(r, ix, 'Appels répondus', 'Appels décrochés');
    if (received === null || answered === null) return [];
    const lost = numberAt(r, ix, 'Appels abandonnés', 'Appels perdus');
    const rate = numberAt(r, ix, 'Taux de réponse', 'Taux de reponse');
    return [{ name, received, answered, lost: lost ?? Math.max(received - answered, 0), rate: rate ?? (received ? answered / received : null) }];
  });
}
function isoWeekKey(value: CellValue): string {
  const match = dateText(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return '';
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7) + 3);
  const isoYear = date.getUTCFullYear();
  const firstThursday = new Date(Date.UTC(isoYear, 0, 4));
  firstThursday.setUTCDate(firstThursday.getUTCDate() - ((firstThursday.getUTCDay() + 6) % 7) + 3);
  const week = 1 + Math.round((date.getTime() - firstThursday.getTime()) / 604_800_000);
  return `${isoYear}-S${String(week).padStart(2, '0')}`;
}
function emptyWeek(week: string): WeeklyRow {
  return { week, start: '', received: 0, answered: 0, lost: 0, answerRate: null, csat: null, csatCount: 0, ratings: [0, 0, 0, 0, 0] };
}
function readSourceCalls(rows: CellValue[][]): { weekly: WeeklyRow[]; queues: QueueRow[] } {
  const hr = findHeader(rows, ['Jour', 'Appels reçus']);
  if (hr < 0) return { weekly: [], queues: [] };
  const ix = indexes(rows[hr]);
  const dateIx = column(ix, 'Jour');
  const receivedIx = column(ix, 'Appels reçus');
  const answeredIx = column(ix, 'Appels répondus', 'Appels décrochés');
  const fileIx = column(ix, 'Files');
  if (dateIx < 0 || receivedIx < 0 || answeredIx < 0) return { weekly: [], queues: [] };

  const weeks = new Map<string, WeeklyRow>();
  const files = new Map<string, { received: number; answered: number }>();
  for (const row of rows.slice(hr + 1)) {
    const week = isoWeekKey(get(row, dateIx));
    if (!week) continue;
    const received = asNumber(get(row, receivedIx));
    const answered = asNumber(get(row, answeredIx));
    if (received === null && answered === null) continue;
    const current = weeks.get(week) ?? emptyWeek(week);
    current.received += received ?? 0;
    current.answered += answered ?? 0;
    weeks.set(week, current);

    const name = asText(get(row, fileIx));
    if (name) {
      const total = files.get(name) ?? { received: 0, answered: 0 };
      total.received += received ?? 0;
      total.answered += answered ?? 0;
      files.set(name, total);
    }
  }
  const weekly = [...weeks.values()].sort((a, b) => a.week.localeCompare(b.week)).map((row) => ({
    ...row,
    lost: Math.max(row.received - row.answered, 0),
    answerRate: row.received ? row.answered / row.received : null,
  }));
  const queues = [...files.entries()].map(([name, total]) => ({
    name, ...total, lost: Math.max(total.received - total.answered, 0),
    rate: total.received ? total.answered / total.received : null,
  }));
  return { weekly, queues };
}
function applyRawCsat(weekly: WeeklyRow[], rows: CellValue[][]): WeeklyRow[] {
  const hr = findHeader(rows, ['Date fin (+00:00 GMT)', 'Enquête valide']);
  if (hr < 0) return weekly;
  const ix = indexes(rows[hr]);
  const dateIx = column(ix, 'Date fin (+00:00 GMT)', 'Date de Réponse (+00:00 GMT)');
  const scoreIx = column(ix, 'Q1_ETO_Satisfaction du contact', 'Note', 'CSAT');
  const validIx = column(ix, 'Enquête valide');
  if (dateIx < 0 || scoreIx < 0 || validIx < 0) return weekly;

  const scores = new Map<string, { sum: number; count: number; ratings: number[] }>();
  for (const row of rows.slice(hr + 1)) {
    const valid = norm(get(row, validIx));
    if (!['oui', 'yes', 'true', '1'].includes(valid)) continue;
    const score = asNumber(get(row, scoreIx));
    const week = isoWeekKey(get(row, dateIx));
    if (!week || score === null || score < 1 || score > 5 || !Number.isInteger(score)) continue;
    const total = scores.get(week) ?? { sum: 0, count: 0, ratings: [0, 0, 0, 0, 0] };
    total.sum += score;
    total.count += 1;
    total.ratings[5 - score] += 1;
    scores.set(week, total);
  }
  if (!scores.size) return weekly;
  const result = new Map(weekly.map((row) => [row.week, row]));
  for (const [week, score] of scores) {
    const row = result.get(week) ?? emptyWeek(week);
    row.csat = score.sum / score.count;
    row.csatCount = score.count;
    row.ratings = score.ratings as WeeklyRow['ratings'];
    result.set(week, row);
  }
  return [...result.values()].sort((a, b) => a.week.localeCompare(b.week));
}
function readGeneric(rows: CellValue[][]): GenericRow[] {
  let hr = -1;
  const max = Math.min(rows.length, 50);
  for (let r = 0; r < max; r++) {
    const h = rows[r].map(norm).join(' | ');
    if (/date|jour|semaine|period|periode/.test(h) && /appel|call|recu|received|repondu|answered|score|csat|satisfaction/.test(h)) { hr = r; break; }
  }
  if (hr < 0) hr = rows.findIndex((r) => r.filter((x) => typeof x === 'string' && x.trim()).length >= 2);
  if (hr < 0) return [];
  const ix = indexes(rows[hr]);
  const dateIx = column(ix, 'Date', 'Début', 'Jour', 'Semaine', 'Période', 'Date réponse');
  const receivedIx = column(ix, 'Appels reçus', 'Appels présentés', 'Appels présentés', 'Received calls', 'Présentés', 'Entrants');
  const answeredIx = column(ix, 'Appels décrochés', 'Appels répondus', 'Appels traités', 'Answered calls', 'Répondus');
  const lostIx = column(ix, 'Appels perdus', 'Appels abandonnés', 'Lost calls', 'Abandonnés');
  const csatIx = column(ix, 'CSAT moyen', 'CSAT', 'Note', 'Score', 'Satisfaction');
  const labelIx = column(ix, 'Conseiller', 'Agent', 'File', 'Files', 'Nom', 'Service');
  const groupIx = column(ix, 'Groupe', 'Group');
  const serviceIx = column(ix, 'Service', 'Queue');
  return rows.slice(hr + 1, hr + 100001).flatMap((r) => {
    const received = asNumber(get(r, receivedIx));
    const answered = asNumber(get(r, answeredIx));
    const lost = asNumber(get(r, lostIx));
    const csat = asNumber(get(r, csatIx));
    if (received === null && answered === null && lost === null && csat === null) return [];
    const date = dateText(get(r, dateIx));
    return [{ period: date.slice(0, 7) || asText(get(r, dateIx)) || 'Sans période', date,
      label: asText(get(r, labelIx)), group: asText(get(r, groupIx)), service: asText(get(r, serviceIx)),
      received, answered, lost: lost ?? (received !== null && answered !== null ? Math.max(received - answered, 0) : null), csat }];
  });
}

async function parseWorkbook(file: File): Promise<DashboardData> {
  if (!/\.xlsx?$/i.test(file.name)) throw new Error('Choisissez un fichier .xlsx ou .xls.');
  if (file.size > 40 * 1024 * 1024) throw new Error('Ce fichier dépasse la limite de 40 Mo.');
  const XLSX = await import('xlsx');
  const buffer = await file.arrayBuffer();
  const metadata = XLSX.read(buffer, { type: 'array', bookSheets: true });
  const names: string[] = metadata.SheetNames ?? [];
  if (!names.length) throw new Error('Aucune feuille Excel lisible dans ce fichier.');
  const known = ['Synthèse_hebdo', 'Synthèse Files H3'].filter((n) => names.includes(n));
  const callSourceName = names.find((n) => norm(n) === norm('H3 Données_parAgent'))
    ?? names.find((n) => norm(n) === norm('H3 Donnée'));
  const csatSourceName = names.find((n) => norm(n) === 'csat');
  const rawNames = /detail|détail|donnee|donnée|donnees|données|connexion|activite|activité|evaluation auto/i;
  const genericName = names.find((n) => !rawNames.test(n) && !known.includes(n) && n !== callSourceName && n !== csatSourceName) ?? names[0];
  const selected = [...new Set([
    ...known,
    ...(callSourceName ? [callSourceName] : []),
    ...(csatSourceName ? [csatSourceName] : []),
    ...(!known.length && !callSourceName ? [genericName] : []),
  ])];
  const wb = XLSX.read(buffer, { type: 'array', sheets: selected, cellDates: true, dense: true, cellFormula: false });
  const rowsFor = (name: string): CellValue[][] => {
    const sheet = wb.Sheets[name];
    return sheet ? XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null, raw: true, blankrows: false }) as CellValue[][] : [];
  };
  const weeklyName = names.includes('Synthèse_hebdo') ? 'Synthèse_hebdo' : '';
  const queueName = names.includes('Synthèse Files H3') ? 'Synthèse Files H3' : '';
  const missing: string[] = [];
  const weeklySource = weeklyName ? rowsFor(weeklyName) : [];
  const weeklyHeader = findHeader(weeklySource, ['Semaine', 'Appels reçus']);
  if (weeklyName && weeklyHeader < 0) missing.push('Synthèse_hebdo : colonnes Semaine / Appels reçus absentes.');
  else if (weeklyName && column(indexes(weeklySource[weeklyHeader]), 'Appels décrochés', 'Appels répondus') < 0) missing.push('Synthèse_hebdo : colonne Appels décrochés/répondus absente.');
  const queueSource = queueName ? rowsFor(queueName) : [];
  const queueHeader = findHeader(queueSource, ['Files', 'Appels reçus']);
  if (queueName && queueHeader < 0) missing.push('Synthèse Files H3 : colonnes Files / Appels reçus absentes.');
  else if (queueName && column(indexes(queueSource[queueHeader]), 'Appels répondus', 'Appels décrochés') < 0) missing.push('Synthèse Files H3 : colonne Appels répondus/décrochés absente.');
  const summaryWeekly = weeklyName ? readWeekly(weeklySource) : [];
  const summaryHasActivity = summaryWeekly.some((row) => row.received > 0 || row.answered > 0);
  const rawCalls = callSourceName ? readSourceCalls(rowsFor(callSourceName)) : null;
  const useRawCalls = !!rawCalls?.weekly.length && (rawCalls.weekly.some((row) => row.received > 0 || row.answered > 0) || !summaryHasActivity);
  let weekly = useRawCalls ? rawCalls.weekly : summaryWeekly;
  const queues = useRawCalls && rawCalls.queues.length ? rawCalls.queues : queueName ? readQueues(queueSource) : [];
  if (csatSourceName) weekly = applyRawCsat(weekly, rowsFor(csatSourceName));
  const weeklySourceLabel = useRawCalls ? callSourceName : weeklyName;
  const expectedWeeks = weeklyHeader < 0 ? 0 : weeklySource.slice(weeklyHeader + 1).filter((r) => /^20\d\d[- ]S\d+/i.test(asText(get(r, column(indexes(weeklySource[weeklyHeader]), 'Semaine'))))).length;
  if (!useRawCalls && expectedWeeks > weekly.length) missing.push(`${expectedWeeks - weekly.length} ligne(s) hebdomadaire(s) incomplète(s) ignorée(s).`);
  const expectedQueues = queueHeader < 0 ? 0 : queueSource.slice(queueHeader + 1).filter((r) => {
    const ix = indexes(queueSource[queueHeader]);
    const name = asText(get(r, column(ix, 'Files')));
    return name && !norm(name).startsWith('total');
  }).length;
  if (!useRawCalls && expectedQueues > queues.length) missing.push(`${expectedQueues - queues.length} ligne(s) de file sans valeurs complètes ignorée(s).`);
  if (weeklyHeader >= 0) {
    const weeklyIx = indexes(weeklySource[weeklyHeader]);
    if (column(weeklyIx, 'CSAT moyen') < 0 || column(weeklyIx, 'Total notes CSAT') < 0) missing.push('Colonnes CSAT moyen / Total notes CSAT absentes : le CSAT ne peut pas être calculé.');
  }
  let generic: GenericRow[] = [];
  if (!known.length && !useRawCalls) generic = readGeneric(rowsFor(genericName));
  if (!weekly.length && !queues.length && !generic.length) {
    throw new Error(missing.length ? missing.join(' ') : `Aucune table reconnue dans « ${selected.join(', ')} ». Vérifiez qu’il y a une ligne d’en-têtes et des colonnes de date, appels ou CSAT.`);
  }
  if (!weekly.length && !generic.some((r) => r.received !== null || r.answered !== null)) missing.push('Données d’appels non reconnues');
  if (!weekly.some((r) => r.csatCount > 0) && !generic.some((r) => r.csat !== null)) missing.push('CSAT absent ou non calculable');
  return { fileName: file.name, sheetNames: names, weekly, queues, generic, missing, loadedAt: new Date(), genericSheet: genericName, weeklySource: weeklySourceLabel };
}

function MetricCard({ label, value, detail, icon: Icon, tone = 'blue' }: {
  label: string; value: string; detail: string; icon: typeof Activity; tone?: string;
}) {
  return <article className="metric-card">
    <div className={`metric-icon ${tone}`}><Icon size={18} strokeWidth={1.8} /></div>
    <p className="metric-label">{label}</p>
    <div className="metric-value">{value}</div>
    <p className="metric-detail">{detail}</p>
  </article>;
}

export default function App() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [year, setYear] = useState('Tous');
  const [range, setRange] = useState<'12' | '26' | 'tous'>('26');

  const chooseFile = async (file?: File) => {
    if (!file) return;
    setError(''); setLoading(true);
    try {
      const next = await parseWorkbook(file);
      setData(next); setQuery(''); setYear('Tous'); setRange('26');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Impossible de lire ce fichier.');
    } finally {
      setLoading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };
  const years = useMemo(() => [...new Set((data?.weekly ?? []).map((r) => r.week.slice(0, 4)))].sort(), [data]);
  const weeklyFiltered = useMemo(() => {
    if (!data) return [];
    const q = norm(query);
    let rows = data.weekly.filter((r) => (year === 'Tous' || r.week.startsWith(year)) && (data.queues.length > 0 || !q || norm(r.week).includes(q)));
    if (range !== 'tous' && rows.length > Number(range)) rows = rows.slice(-Number(range));
    return rows;
  }, [data, query, year, range]);
  const queueFiltered = useMemo(() => (data?.queues ?? []).filter((r) => !query || norm(r.name).includes(norm(query))).sort((a, b) => b.received - a.received), [data, query]);
  const genericFiltered = useMemo(() => (data?.generic ?? []).filter((r) => {
    const q = norm(query);
    return (!q || [r.label, r.group, r.service, r.period].some((x) => norm(x).includes(q))) && (year === 'Tous' || r.period.startsWith(year));
  }), [data, query, year]);

  const totals = useMemo(() => {
    if (data?.weekly.length) {
      const received = weeklyFiltered.reduce((a, r) => a + r.received, 0);
      const answered = weeklyFiltered.reduce((a, r) => a + r.answered, 0);
      const lost = weeklyFiltered.reduce((a, r) => a + r.lost, 0);
      const n = weeklyFiltered.reduce((a, r) => a + r.csatCount, 0);
      const score = weeklyFiltered.reduce((a, r) => a + (r.csat ?? 0) * r.csatCount, 0);
      const ratings = [5, 4, 3, 2, 1].map((_, i) => weeklyFiltered.reduce((a, r) => a + r.ratings[i], 0));
      return { received, answered, lost, rate: received ? answered / received : null, csat: n ? score / n : null, csatCount: n, ratings };
    }
    if (genericFiltered.length) {
      const received = genericFiltered.reduce((a, r) => a + (r.received ?? 0), 0);
      const answered = genericFiltered.reduce((a, r) => a + (r.answered ?? 0), 0);
      const lost = genericFiltered.reduce((a, r) => a + (r.lost ?? 0), 0);
      const scored = genericFiltered.filter((r) => r.csat !== null);
      return { received, answered, lost, rate: received ? answered / received : null,
        csat: scored.length ? scored.reduce((a, r) => a + (r.csat ?? 0), 0) / scored.length : null,
        csatCount: scored.length, ratings: [0, 0, 0, 0, 0] };
    }
    const received = queueFiltered.reduce((a, r) => a + r.received, 0);
    const answered = queueFiltered.reduce((a, r) => a + r.answered, 0);
    const lost = queueFiltered.reduce((a, r) => a + r.lost, 0);
    return { received, answered, lost, rate: received ? answered / received : null, csat: null, csatCount: 0, ratings: [0, 0, 0, 0, 0] };
  }, [data, weeklyFiltered, genericFiltered, queueFiltered]);

  const weeksChart = weeklyFiltered.map((r) => ({ ...r, shortWeek: r.week.replace(/^\d{4}-/, '') }));
  const queueChart = queueFiltered.slice(0, 9);
  const genericChart = genericFiltered.slice(-16);
  const ratingData = totals.ratings.map((n, i) => ({ name: `${5 - i} étoiles`, value: n })).filter((r) => r.value > 0);
  const hasWeekly = !!data?.weekly.length;
  const hasQueue = !!data?.queues.length;
  const hasGeneric = !!data?.generic.length;
  const visibleRows = hasWeekly ? weeklyFiltered.length : hasGeneric ? genericFiltered.length : queueFiltered.length;
  const periodText = hasWeekly ? `${weeklyFiltered.length} semaines` : hasGeneric ? `${genericFiltered.length} lignes retenues` : 'Période du fichier';

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand-mark"><Headphones size={20} /><span>HNO</span></div>
      <div className="side-rule" />
      <div className="side-caption">ESPACE DE PILOTAGE</div>
      <div className="side-item active"><Activity size={17} /><span>Vue d’activité</span></div>
      <div className="side-meta"><span className="pulse" /> Fichier local</div>
      <div className="sidebar-bottom"><ShieldCheck size={16} /><span>Vos données restent sur cet appareil</span></div>
    </aside>

    <main className="main-content">
      <header className="topbar">
        <div className="breadcrumb">Tableaux de bord <span>/</span> <b>HNO</b></div>
        <div className="topbar-right"><span className="secure-pill"><span className="secure-dot" /> Calcul local</span>
          <button className="upload-button" onClick={() => fileRef.current?.click()} disabled={loading}>
            {loading ? <LoaderCircle className="spin" size={16} /> : <Upload size={16} />}
            {data ? 'Remplacer le fichier' : 'Importer un Excel'}
          </button>
          <input ref={fileRef} type="file" accept=".xlsx,.xls" hidden onChange={(e) => void chooseFile(e.target.files?.[0])} />
        </div>
      </header>

      <section className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" /> SUIVI OPÉRATIONNEL</div>
          <h1>Vue d’activité <span>HNO</span></h1>
          <p className="subtitle">Un regard clair sur les appels, la satisfaction et les tendances de votre équipe.</p>
        </div>
        {data && <div className="file-chip"><FileSpreadsheet size={17} /><div><b>{data.fileName}</b><span>Actualisé à {data.loadedAt.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span></div><button title="Retirer le fichier" onClick={() => { setData(null); setError(''); }}><X size={15} /></button></div>}
      </section>

      {error && <div className="alert error" role="alert"><CircleAlert size={18} /><span>{error}</span><button onClick={() => setError('')} aria-label="Fermer"><X size={16} /></button></div>}
      {data?.missing.map((m) => <div className="alert notice" key={m}><CircleAlert size={17} /><span>{m} — les valeurs concernées restent vides plutôt que d’être estimées.</span></div>)}

      {!data ? <section className="welcome-card">
        <div className="welcome-art"><div className="art-ring ring-one" /><div className="art-ring ring-two" /><div className="art-center"><FileSpreadsheet size={32} /></div><span className="art-dot dot-one" /><span className="art-dot dot-two" /><span className="art-dot dot-three" /></div>
        <div className="welcome-copy"><div className="eyebrow"><span className="eyebrow-line" /> PRÊT POUR VOS DONNÉES</div><h2>Votre activité,<br /><em>en un coup d’œil.</em></h2><p>Importez votre classeur Excel pour afficher les indicateurs et graphiques calculés à partir de ses données. Remplacez le fichier quand vous voulez : les vues se recalculent automatiquement.</p>
          <button className="primary-button" onClick={() => fileRef.current?.click()} disabled={loading}>{loading ? <LoaderCircle className="spin" size={17} /> : <Upload size={17} />} {loading ? 'Lecture du classeur…' : 'Choisir un fichier Excel'} <span>↗</span></button>
          <div className="privacy-note"><ShieldCheck size={15} /> Lecture dans votre navigateur, aucun téléversement du classeur.</div>
        </div>
        <div className="supported-note"><span className="file-ext">XLSX</span><span>Excel pris en charge jusqu’à 40 Mo</span><span className="supported-divider" /><span>Déposez un fichier .xlsx ou .xls</span></div>
      </section> : <>
        <section className="filters-panel">
          <div className="filter-title"><SlidersHorizontal size={16} /><span>Filtres</span><span className="filter-sub">Les cartes et graphiques se recalculent à chaque sélection</span></div>
          <div className="filter-controls">
            <label className="select-control"><span>ANNÉE</span><span className="select-wrap"><CalendarDays size={15} /><select value={year} onChange={(e) => setYear(e.target.value)}><option>Tous</option>{years.map((y) => <option key={y}>{y}</option>)}</select><ChevronDown size={14} /></span></label>
            {hasWeekly && <label className="select-control"><span>PÉRIODE AFFICHÉE</span><span className="select-wrap"><Filter size={15} /><select value={range} onChange={(e) => setRange(e.target.value as typeof range)}><option value="12">12 dernières semaines</option><option value="26">26 dernières semaines</option><option value="tous">Toutes les semaines</option></select><ChevronDown size={14} /></span></label>}
            <label className="search-control"><span>{hasWeekly && hasQueue ? 'RECHERCHER UNE FILE' : hasWeekly ? 'RECHERCHER UNE SEMAINE' : 'RECHERCHER UN AGENT / UNE FILE'}</span><span className="search-wrap"><Users size={15} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={hasWeekly && hasQueue ? 'Nom de file…' : 'Nom, service, semaine…'} /><button title="Effacer" onClick={() => setQuery('')}><X size={14} /></button></span></label>
          </div>
          {hasWeekly && hasQueue && <p className="filter-note">L’année et la période filtrent les KPI hebdomadaires ; la recherche par file filtre uniquement le graphique des files, faute de clé de rapprochement fiable.</p>}
        </section>

        <section className="metrics-grid">
          <MetricCard label="Appels présentés" value={formatNumber(totals.received)} detail={periodText} icon={Headphones} tone="blue" />
          <MetricCard label="Appels répondus" value={formatNumber(totals.answered)} detail={formatPct(totals.rate) + ' de décroché'} icon={Check} tone="green" />
          <MetricCard label="Appels perdus" value={formatNumber(totals.lost)} detail={totals.received ? formatPct(totals.lost / totals.received) + ' des appels présentés' : 'Donnée absente'} icon={Activity} tone="orange" />
          <MetricCard label="CSAT moyen" value={totals.csat === null ? '—' : `${formatNumber(totals.csat, 2)} / 5`} detail={totals.csatCount ? `${formatNumber(totals.csatCount)} réponses valides` : 'Aucune note exploitable'} icon={Star} tone="gold" />
        </section>

        <section className="section-title-row"><div><div className="eyebrow"><span className="eyebrow-line" /> TENDANCES & QUALITÉ</div><h2>Indicateurs de performance</h2></div><div className="period-tag"><CalendarDays size={14} /> {periodText}</div></section>
        <section className="chart-grid">
          {(hasWeekly || hasGeneric) && <article className="chart-card trend-card"><div className="chart-head"><div><h3>Évolution de l’activité</h3><p>Appels présentés et répondus par période</p></div><span className="chart-icon"><Activity size={17} /></span></div>
            <div className="chart-legend"><span><i className="legend-dot dot-navy" /> Présentés</span><span><i className="legend-dot dot-coral" /> Répondus</span></div>
            <ResponsiveContainer width="100%" height={245}><AreaChart data={hasWeekly ? weeksChart : genericChart} margin={{ top: 12, right: 12, left: -16, bottom: 2 }}>
              <defs><linearGradient id="receivedFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#233d59" stopOpacity={0.38} /><stop offset="95%" stopColor="#233d59" stopOpacity={0.03} /></linearGradient><linearGradient id="answeredFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#d98261" stopOpacity={0.42} /><stop offset="95%" stopColor="#d98261" stopOpacity={0.03} /></linearGradient></defs>
              <CartesianGrid stroke="#e8edf1" vertical={false} /><XAxis dataKey={hasWeekly ? 'shortWeek' : 'period'} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#8793a0' }} minTickGap={24} /><YAxis tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: '#8793a0' }} /><Tooltip formatter={(v: number, name: string) => [formatNumber(v), name]} contentStyle={{ border: '1px solid #e6eaee', borderRadius: 10, fontSize: 12 }} /><Area isAnimationActive={false} type="monotone" dataKey={hasWeekly ? 'received' : 'received'} name="Présentés" stroke="#28435e" strokeWidth={3.5} fill="url(#receivedFill)" dot={{ r: 2.5 }} /><Area isAnimationActive={false} type="monotone" dataKey="answered" name="Répondus" stroke="#d98261" strokeWidth={3.5} fill="url(#answeredFill)" dot={{ r: 2.5 }} />
            </AreaChart></ResponsiveContainer>
          </article>}
          {hasQueue && <article className="chart-card queue-card"><div className="chart-head"><div><h3>Appels par file</h3><p>Files les plus sollicitées du fichier importé</p></div><span className="chart-icon orange-soft"><Headphones size={17} /></span></div><div className="bar-chart-wrap"><ResponsiveContainer width="100%" height={266}><BarChart data={queueChart} layout="vertical" margin={{ top: 2, right: 14, left: 10, bottom: 2 }} barCategoryGap={9}><CartesianGrid stroke="#e8edf1" horizontal={false} /><XAxis type="number" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8793a0' }} /><YAxis type="category" dataKey="name" width={150} tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#657282' }} /><Tooltip formatter={(v: number) => formatNumber(v)} contentStyle={{ border: '1px solid #e6eaee', borderRadius: 10, fontSize: 12 }} /><Bar isAnimationActive={false} barSize={9} dataKey="received" name="Présentés" fill="#28435e" radius={[0, 5, 5, 0]} /><Bar isAnimationActive={false} barSize={9} dataKey="answered" name="Répondus" fill="#d98261" radius={[0, 5, 5, 0]} /></BarChart></ResponsiveContainer></div></article>}
          {hasWeekly && <article className="chart-card satisfaction-card"><div className="chart-head"><div><h3>Satisfaction client</h3><p>Répartition des notes valides</p></div><span className="chart-icon gold-soft"><Star size={17} /></span></div>{ratingData.length ? <div className="donut-wrap"><ResponsiveContainer width="58%" height={205}><PieChart><Pie isAnimationActive={false} data={ratingData} dataKey="value" nameKey="name" innerRadius={57} outerRadius={82} paddingAngle={3} stroke="none">{ratingData.map((_, i) => <Cell key={i} fill={COLORS[i]} />)}</Pie><Tooltip formatter={(v: number) => formatNumber(v)} contentStyle={{ border: '1px solid #e6eaee', borderRadius: 10, fontSize: 12 }} /></PieChart></ResponsiveContainer><div className="rating-legend">{ratingData.map((r, i) => <div key={r.name}><span><i style={{ background: COLORS[i] }} />{r.name}</span><b>{formatNumber(r.value)}</b></div>)}</div></div> : <div className="chart-empty"><Star size={20} /><span>Les colonnes « Notes 5 » à « Notes 1 » ne sont pas disponibles dans cette feuille.</span></div>}</article>}
          {hasWeekly && <article className="chart-card rate-card"><div className="chart-head"><div><h3>Taux de décroché</h3><p>Évolution hebdomadaire</p></div><span className="chart-icon green-soft"><Activity size={17} /></span></div><ResponsiveContainer width="100%" height={205}><ComposedChart data={weeksChart} margin={{ top: 12, right: 8, left: -20, bottom: 0 }}><CartesianGrid stroke="#e8edf1" vertical={false} /><XAxis dataKey="shortWeek" tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8793a0' }} minTickGap={25} /><YAxis domain={[0, 1]} tickFormatter={(v) => `${Math.round(v * 100)}%`} tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: '#8793a0' }} /><Tooltip formatter={(v: number) => formatPct(v)} contentStyle={{ border: '1px solid #e6eaee', borderRadius: 10, fontSize: 12 }} /><Line isAnimationActive={false} connectNulls type="monotone" dataKey="answerRate" name="Taux de décroché" stroke="#4a8b70" strokeWidth={3.5} dot={{ r: 3, fill: "#4a8b70", stroke: "#fff", strokeWidth: 1 }} activeDot={{ r: 4 }} /></ComposedChart></ResponsiveContainer></article>}
          {hasGeneric && !hasWeekly && <article className="chart-card generic-card"><div className="chart-head"><div><h3>Résumé des données importées</h3><p>Les graphiques affichent uniquement les champs reconnus</p></div><span className="chart-icon"><SlidersHorizontal size={17} /></span></div><div className="generic-list">{genericFiltered.slice(0, 8).map((r, i) => <div className="generic-row" key={`${r.period}-${i}`}><span>{r.date || r.period}</span><b>{r.label || r.service || r.group || 'Ligne'}</b><span>{r.received === null ? '—' : formatNumber(r.received)} présentés</span><span>{r.csat === null ? '—' : `${formatNumber(r.csat, 1)} CSAT`}</span></div>)}</div></article>}
        </section>

        {hasWeekly && <section className="table-card"><div className="table-head"><div><h3>Détail hebdomadaire</h3><p>{data.weeklySource ? `Valeurs calculées depuis « ${data.weeklySource} »` : 'Valeurs issues de la feuille « Synthèse_hebdo »'}</p></div><span className="row-count">{formatNumber(visibleRows)} semaines</span></div><div className="table-scroll"><table><thead><tr><th>Semaine</th><th>Appels présentés</th><th>Répondus</th><th>Perdus</th><th>Décroché</th><th>CSAT</th><th>Notes CSAT</th></tr></thead><tbody>{weeklyFiltered.slice().reverse().slice(0, 12).map((r) => <tr key={r.week}><td><b>{r.week}</b></td><td>{formatNumber(r.received)}</td><td>{formatNumber(r.answered)}</td><td>{formatNumber(r.lost)}</td><td><span className={`rate-pill ${r.answerRate !== null && r.answerRate > 0.8 ? 'good' : ''}`}>{formatPct(r.answerRate)}</span></td><td>{r.csat === null ? '—' : `${formatNumber(r.csat, 2)} / 5`}</td><td>{formatNumber(r.csatCount)}</td></tr>)}</tbody></table></div></section>}
        <footer className="dashboard-footer"><span><ShieldCheck size={14} /> Les classeurs sont analysés localement et ne sont pas téléversés.</span><span>{data.sheetNames.length} feuilles détectées <i /> Import {data.loadedAt.toLocaleDateString('fr-FR')}</span></footer>
      </>}
    </main>
  </div>;
}
