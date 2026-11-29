import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { reportsApi } from '../../api/client';
import LoadingSpinner from '../../components/UI/LoadingSpinner';

const FUNNEL = [
  ['new_leads', 'New leads'], ['calls_booked', 'Calls booked'], ['pages_opened', 'Personal pages opened'],
  ['videos_finished', 'Prep video finished'], ['done_tapped', 'Tapped DONE'], ['answered', 'Answered the questions'],
  ['calls_completed', 'Calls completed'], ['closed', 'Closed'],
];

const rate = (v) => (v === null || v === undefined ? '—' : `${v}%`);
const day = (iso) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

function Section({ title, children }) {
  return (
    <div className="bg-dark-card border border-dark-border rounded-xl p-5">
      <h3 className="text-white font-semibold text-sm mb-3">{title}</h3>
      {children}
    </div>
  );
}

function Table({ head, rows }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr>{head.map((h, i) => (
            <th key={h} className={`py-2 pr-4 text-gray-500 font-medium ${i ? 'text-right' : 'text-left'}`}>{h}</th>
          ))}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className="border-t border-dark-border">
              {r.map((c, j) => (
                <td key={j} className={`py-2 pr-4 ${j ? 'text-right text-gray-300 tabular-nums' : 'text-white'}`}>{c ?? '—'}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function WeeklyReport() {
  const [picked, setPicked] = useState('live');
  const [sendState, setSendState] = useState('');
  const live = useQuery({ queryKey: ['weekly-report'], queryFn: () => reportsApi.weekly().then(r => r.data.report) });
  const history = useQuery({ queryKey: ['weekly-report-history'], queryFn: () => reportsApi.history().then(r => r.data.reports) });

  if (live.isLoading) return <LoadingSpinner />;
  if (live.error) return <p className="text-red-400 p-6">Couldn't load the report.</p>;

  const stored = (history.data || []).find(h => String(h.id) === picked);
  const r = stored ? stored.report : live.data;

  const sendNow = async () => {
    setSendState('Sending…');
    try {
      const res = await reportsApi.sendNow();
      setSendState(res.data.emailed ? 'Emailed and saved.' : 'Saved. Email is not set up, so nothing was sent.');
      history.refetch();
    } catch (e) {
      setSendState('Could not send. Admins only.');
    }
  };

  return (
    <div className="space-y-4 max-w-5xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-white text-xl font-bold">Lead Insights</h1>
          <p className="text-gray-400 text-sm">{day(r.period.from)} – {day(r.period.to)} · emailed every Sunday at 9 PM</p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={picked}
            onChange={(e) => setPicked(e.target.value)}
            className="bg-dark-card border border-dark-border rounded-lg px-3 py-2 text-sm text-white"
          >
            <option value="live">Last 7 days (live)</option>
            {(history.data || []).map(h => (
              <option key={h.id} value={String(h.id)}>Week ending {day(h.period_end)}</option>
            ))}
          </select>
          <button onClick={sendNow} className="px-3 py-2 rounded-lg border border-dark-border text-sm text-white hover:bg-white/5">
            Send now
          </button>
        </div>
      </div>
      {sendState && <p className="text-gray-400 text-sm">{sendState}</p>}

      <Section title="What stood out">
        <ul className="space-y-2 text-sm text-gray-200 list-disc pl-5">
          {r.highlights.map((h, i) => <li key={i}>{h}</li>)}
        </ul>
      </Section>

      <Section title="Funnel">
        <Table head={['', 'This week', 'Last week']} rows={FUNNEL.map(([k, l]) => [l, r.funnel.this_week[k], r.funnel.last_week[k]])} />
      </Section>

      <Section title="What leads told us this week">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {r.new_answers.map(q => (
            <div key={q.key}>
              <p className="text-gray-300 text-sm font-medium mb-1">{q.label}</p>
              {q.rows.length
                ? <Table head={['Answer', 'Leads']} rows={q.rows.map(x => [x.value, x.leads])} />
                : <p className="text-gray-500 text-sm">No answers yet.</p>}
            </div>
          ))}
        </div>
      </Section>

      <Section title="In their own words, and notes from DMs and calls">
        {r.verbatims.length === 0 && <p className="text-gray-500 text-sm">Nothing recorded this week.</p>}
        <ul className="space-y-3">
          {r.verbatims.map((v, i) => (
            <li key={i} className="text-sm">
              <span className="text-white">{v.value}</span>
              <span className="block text-gray-500 text-xs mt-0.5">{v.name} · {v.stage} · {v.label} · via {v.source}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Who books, shows up and buys (all time)">
        <div className="space-y-6">
          {r.segments.filter(s => s.rows.length).map(s => (
            <div key={s.key}>
              <p className="text-gray-300 text-sm font-medium mb-1">{s.label}</p>
              <Table
                head={['Answer', 'Leads', 'Booked', 'Showed', 'Closed', 'Show rate', 'Close rate']}
                rows={s.rows.map(x => [x.value, x.leads, x.booked, x.showed, x.closed, rate(x.show_rate), rate(x.close_rate)])}
              />
            </div>
          ))}
        </div>
      </Section>

      {r.ready_score.length > 0 && (
        <Section title="Ready score vs. outcome (booked leads, all time)">
          <Table
            head={['Ready score', 'Booked', 'Showed', 'Closed', 'Show rate', 'Close rate']}
            rows={r.ready_score.map(x => [x.value, x.booked, x.showed, x.closed, rate(x.show_rate), rate(x.close_rate)])}
          />
        </Section>
      )}
    </div>
  );
}
