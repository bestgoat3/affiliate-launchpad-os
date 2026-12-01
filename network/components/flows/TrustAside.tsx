import { IconClock, IconPerson, IconTag, IconLock, IconCalendar, IconLink } from './Icons';

const ITEMS = [
  { Icon: IconClock, title: 'About 3 minutes', body: 'Answers save as you go. Leave and come back any time.' },
  { Icon: IconPerson, title: 'Reviewed by a person', body: 'The partnerships team reads every application.' },
  { Icon: IconTag, title: 'Free to join', body: 'No fees, no minimums, no exclusivity.' },
  { Icon: IconLock, title: 'Private by default', body: 'Your answers are only seen by our team.' },
];

const NEXT = [
  { Icon: IconCalendar, t: 'Book a 15-minute call' },
  { Icon: IconPerson, t: 'Get approved by the team' },
  { Icon: IconLink, t: 'Your links go live' },
];

/** Side panel of trust cues and what happens after applying. Sits under the form on mobile. */
export default function TrustAside({ spotsLine }: { spotsLine?: string }) {
  return (
    <div className="space-y-5 lg:sticky lg:top-24">
      <div className="flow-card rounded-[22px] p-5">
        <ul className="space-y-4">
          {ITEMS.map(({ Icon, title, body }) => (
            <li key={title} className="flex gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-ink text-pearl"><Icon size={17} /></span>
              <div><div className="text-[14px] font-semibold">{title}</div><p className="text-[13px] leading-snug text-muted">{body}</p></div>
            </li>
          ))}
        </ul>
      </div>
      <div className="rounded-[22px] border border-line/[0.08] bg-card/40 p-5">
        <div className="label">After you apply</div>
        <ol className="relative mt-4 space-y-4 before:absolute before:bottom-2 before:left-[13px] before:top-2 before:w-px before:bg-line/15">
          {NEXT.map(({ Icon, t }, i) => (
            <li key={t} className="relative flex items-center gap-3 text-[13.5px]">
              <span className="relative grid h-7 w-7 place-items-center rounded-full border border-line/15 bg-card text-uv"><Icon size={14} /></span>
              <span><span className="num mr-1 text-muted">0{i + 1}</span> {t}</span>
            </li>
          ))}
        </ol>
        {spotsLine && <p className="mt-5 border-t border-line/[0.08] pt-4 text-[13px] text-muted">{spotsLine}</p>}
      </div>
    </div>
  );
}
