import React, { useEffect, useRef, useState } from 'react';
import { Braces, ChevronDown } from 'lucide-react';
import type {
  ActivityBucket,
  CampaignAudience,
  CampaignDraft,
  CampaignStatus,
  MarketingVariable,
} from '@/services/emailCampaign.service';

export const PINK = '#D73870';

export const STATUS_STYLES: Record<CampaignStatus, { label: string; cls: string }> = {
  draft: { label: 'Draft', cls: 'bg-gray-100 text-gray-700' },
  scheduled: { label: 'Scheduled', cls: 'bg-blue-50 text-blue-700' },
  sending: { label: 'Sending', cls: 'bg-amber-50 text-amber-700' },
  sent: { label: 'Sent', cls: 'bg-green-50 text-green-700' },
  cancelled: { label: 'Stopped', cls: 'bg-gray-100 text-gray-500' },
  failed: { label: 'Failed', cls: 'bg-red-50 text-red-700' },
};

export const StatusBadge: React.FC<{ status: CampaignStatus }> = ({ status }) => {
  const s = STATUS_STYLES[status] || STATUS_STYLES.draft;
  return (
    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium ${s.cls}`}>
      {status === 'sending' && <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />}
      {s.label}
    </span>
  );
};

export const ACTIVITY_OPTIONS: Array<{ key: ActivityBucket; label: string }> = [
  { key: 'active7', label: 'Active in last 7 days' },
  { key: 'd7to30', label: 'Last active 7–30 days ago' },
  { key: 'd30to90', label: 'Last active 30–90 days ago' },
  { key: 'over90', label: 'Quiet for 90+ days' },
  { key: 'never', label: 'Never active' },
];

export const KYC_OPTIONS = [
  { key: 'approved', label: 'KYC approved' },
  { key: 'pending', label: 'KYC pending' },
  { key: 'rejected', label: 'KYC rejected' },
  { key: 'not_submitted', label: 'KYC not submitted' },
];

export const audienceLabel = (a: CampaignAudience | undefined): string => {
  if (!a) return 'Everyone';
  if (a.type === 'specific') return `${a.emails?.length || 0} specific ${a.emails?.length === 1 ? 'person' : 'people'}`;
  const base = a.type === 'clients' ? 'Clients' : a.type === 'vendors' ? 'Vendors' : 'Everyone';
  const extras: string[] = [];
  if (a.type === 'vendors' && a.kycStatuses?.length) extras.push(a.kycStatuses.map((k) => k.replace('_', ' ')).join('/'));
  if (a.activity?.length) extras.push(`${a.activity.length} activity filter${a.activity.length > 1 ? 's' : ''}`);
  if (a.cities?.length) extras.push(a.cities.join(', '));
  return extras.length ? `${base} · ${extras.join(' · ')}` : base;
};

export const defaultAudience = (): CampaignAudience => ({
  type: 'all',
  kycStatuses: [],
  activity: [],
  cities: [],
  verifiedOnly: true,
  emails: [],
});

// ── Starter templates ─────────────────────────────────────────────────────

export const STARTERS: Array<{ id: string; title: string; blurb: string; draft: Omit<CampaignDraft, 'name'> }> = [
  {
    id: 'blank',
    title: 'Blank',
    blurb: 'Start from an empty email.',
    draft: { subject: '', preheader: '', content: { heading: '', body: '' }, audience: defaultAudience() },
  },
  {
    id: 'announcement',
    title: 'Announcement',
    blurb: 'Share news or a new feature with everyone.',
    draft: {
      subject: 'Something new on LookReal, {{firstName|there}} ✨',
      preheader: 'Here is what changed and why you will love it.',
      content: {
        heading: 'Hi {{firstName|there}}, we have news!',
        body:
          "We've been working on something to make LookReal even better for you.\n\n" +
          '- **What is new:** describe the update here\n- **Why it matters:** one line on the benefit\n\n' +
          'Open the app to try it today.',
        buttonText: 'Open LookReal',
        buttonUrl: 'https://lookreal.beauty',
      },
      audience: defaultAudience(),
    },
  },
  {
    id: 'vendors',
    title: 'Vendor tips',
    blurb: 'Help vendors get more bookings.',
    draft: {
      subject: '{{businessName|Your business}} could be getting more bookings',
      preheader: 'Three quick changes that help clients pick you.',
      content: {
        heading: 'Hi {{firstName|there}}, quick tips for {{businessName|your business}}',
        body:
          'Clients choose vendors who look ready to serve. These three things make the biggest difference:\n\n' +
          '- Add clear photos of your best work\n- Keep your prices and services up to date\n- Reply to messages and offers quickly\n\n' +
          'It only takes a few minutes in the app.',
        buttonText: 'Update my profile',
        buttonUrl: 'https://lookreal.beauty',
      },
      audience: { ...defaultAudience(), type: 'vendors' },
    },
  },
  {
    id: 'winback',
    title: 'We miss you',
    blurb: 'Bring back people who have gone quiet.',
    draft: {
      subject: 'We miss you, {{firstName|there}}',
      preheader: 'A lot has changed since your last visit.',
      content: {
        heading: "It's been a while, {{firstName|there}}",
        body:
          "We noticed you haven't been on LookReal lately, and we'd love to have you back.\n\n" +
          'New vendors are joining near {{city|you}} every week. Come and see what is new.',
        buttonText: 'Come back to LookReal',
        buttonUrl: 'https://lookreal.beauty',
      },
      audience: { ...defaultAudience(), activity: ['d30to90', 'over90'] },
    },
  },
];

// ── Inserting variables at the cursor ─────────────────────────────────────

type Field = HTMLInputElement | HTMLTextAreaElement;

export const insertAtCursor = (
  el: Field | null,
  value: string,
  setValue: (v: string) => void,
  text: string,
  selectInserted = false
) => {
  if (!el) {
    setValue(value + text);
    return;
  }
  const start = el.selectionStart ?? value.length;
  const end = el.selectionEnd ?? value.length;
  const next = value.slice(0, start) + text + value.slice(end);
  setValue(next);
  requestAnimationFrame(() => {
    el.focus();
    if (selectInserted) el.setSelectionRange(start, start + text.length);
    else el.setSelectionRange(start + text.length, start + text.length);
  });
};

/** Wrap the current selection, e.g. **bold** */
export const wrapSelection = (
  el: Field | null,
  value: string,
  setValue: (v: string) => void,
  before: string,
  after: string,
  placeholder: string
) => {
  if (!el) return;
  const start = el.selectionStart ?? value.length;
  const end = el.selectionEnd ?? value.length;
  const selected = value.slice(start, end) || placeholder;
  const next = value.slice(0, start) + before + selected + after + value.slice(end);
  setValue(next);
  requestAnimationFrame(() => {
    el.focus();
    el.setSelectionRange(start + before.length, start + before.length + selected.length);
  });
};

export const VariableMenu: React.FC<{
  variables: MarketingVariable[];
  onPick: (token: string) => void;
  compact?: boolean;
}> = ({ variables, onPick, compact }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((o) => !o)}
        className={`flex items-center gap-1 text-xs font-medium border border-gray-200 rounded-md hover:bg-gray-50 text-gray-700 ${
          compact ? 'px-2 py-1' : 'px-2.5 py-1.5'
        }`}
        title="Insert a personal detail like the person's name"
      >
        <Braces className="w-3.5 h-3.5" />
        Variable
        <ChevronDown className="w-3 h-3" />
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-72 bg-white border border-gray-200 rounded-lg shadow-lg py-1">
          {variables.map((v) => (
            <button
              key={v.key}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                const fallback =
                  v.key === 'firstName' || v.key === 'fullName'
                    ? '|there'
                    : v.key === 'businessName'
                    ? '|your business'
                    : '';
                onPick(`{{${v.key}${fallback}}}`);
                setOpen(false);
              }}
              className="w-full text-left px-3 py-2 hover:bg-gray-50"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-gray-900">{v.label}</span>
                <code className="text-[11px] text-gray-500">{`{{${v.key}}}`}</code>
              </div>
              <div className="text-xs text-gray-500">e.g. {v.example}</div>
              {v.hint && <div className="text-[11px] text-amber-700 mt-0.5">{v.hint}</div>}
            </button>
          ))}
          <div className="px-3 py-2 border-t border-gray-100 text-[11px] text-gray-500 leading-snug">
            Text after <code>|</code> is used when the detail is missing: <code>{'{{firstName|there}}'}</code> shows "there"
            if we don't have a first name.
          </div>
        </div>
      )}
    </div>
  );
};

export const useDebounced = <T,>(value: T, ms: number): T => {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
};

export const Banner: React.FC<{ kind: 'error' | 'success' | 'info'; children: React.ReactNode; onClose?: () => void }> = ({
  kind,
  children,
  onClose,
}) => {
  const cls =
    kind === 'error'
      ? 'bg-red-50 border-red-200 text-red-800'
      : kind === 'success'
      ? 'bg-green-50 border-green-200 text-green-800'
      : 'bg-blue-50 border-blue-200 text-blue-800';
  return (
    <div className={`flex items-start justify-between gap-3 border rounded-lg px-4 py-3 text-sm ${cls}`}>
      <div>{children}</div>
      {onClose && (
        <button onClick={onClose} className="opacity-60 hover:opacity-100 text-lg leading-none" aria-label="Dismiss">
          ×
        </button>
      )}
    </div>
  );
};
