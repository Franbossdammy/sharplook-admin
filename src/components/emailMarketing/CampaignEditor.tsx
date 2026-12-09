import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bold,
  Italic,
  Link2,
  List,
  Monitor,
  Smartphone,
  Send,
  Clock,
  FlaskConical,
  Users,
  AlertTriangle,
  Loader2,
  Check,
  X,
} from 'lucide-react';
import {
  emailCampaignService,
  errorMessage,
  AudiencePreview,
  CampaignAudience,
  CampaignDraft,
  EmailCampaign,
  EmailPreview,
  MarketingVariable,
} from '@/services/emailCampaign.service';
import {
  ACTIVITY_OPTIONS,
  Banner,
  KYC_OPTIONS,
  PINK,
  StatusBadge,
  VariableMenu,
  defaultAudience,
  insertAtCursor,
  useDebounced,
  wrapSelection,
} from './shared';

interface Props {
  campaignId: string;
  onBack: () => void;
  onSent: (id: string) => void;
}

type SaveState = 'saved' | 'dirty' | 'saving' | 'error';

const toDraft = (c: EmailCampaign): CampaignDraft => ({
  name: c.name,
  subject: c.subject || '',
  preheader: c.preheader || '',
  content: {
    heading: c.content?.heading || '',
    body: c.content?.body || '',
    imageUrl: c.content?.imageUrl || '',
    buttonText: c.content?.buttonText || '',
    buttonUrl: c.content?.buttonUrl || '',
  },
  audience: { ...defaultAudience(), ...(c.audience || {}) },
});

const parseList = (s: string) =>
  s
    .split(/[\n,;]+/)
    .map((x) => x.trim())
    .filter(Boolean);

export const CampaignEditor: React.FC<Props> = ({ campaignId, onBack, onSent }) => {
  const [campaign, setCampaign] = useState<EmailCampaign | null>(null);
  const [draft, setDraft] = useState<CampaignDraft | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [variables, setVariables] = useState<MarketingVariable[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'error' | 'success' | 'info'; text: string } | null>(null);

  const [preview, setPreview] = useState<EmailPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [previewUserId, setPreviewUserId] = useState<string>('');

  const [audience, setAudience] = useState<AudiencePreview | null>(null);
  const [audienceLoading, setAudienceLoading] = useState(false);
  const [citiesText, setCitiesText] = useState('');
  const [emailsText, setEmailsText] = useState('');

  const [testEmails, setTestEmails] = useState('');
  const [testing, setTesting] = useState(false);
  const [scheduleAt, setScheduleAt] = useState('');
  const [confirm, setConfirm] = useState<null | 'now' | 'schedule'>(null);
  const [sending, setSending] = useState(false);

  const subjectRef = useRef<HTMLInputElement>(null);
  const preheaderRef = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const lastSaved = useRef<string>('');

  // ── Load ────────────────────────────────────────────────────────────────
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const [c, v] = await Promise.all([emailCampaignService.get(campaignId), emailCampaignService.variables()]);
        if (!alive) return;
        const camp = c.data.campaign;
        if (camp.status !== 'draft') {
          onSent(camp._id); // not editable — show the report instead
          return;
        }
        const d = toDraft(camp);
        setCampaign(camp);
        setDraft(d);
        setCitiesText((d.audience.cities || []).join(', '));
        setEmailsText((d.audience.emails || []).join('\n'));
        lastSaved.current = JSON.stringify(d);
        setVariables(v.data || []);
      } catch (e) {
        if (alive) setLoadError(errorMessage(e, 'Could not load this campaign'));
      }
    })();
    return () => {
      alive = false;
    };
  }, [campaignId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Editing helpers ─────────────────────────────────────────────────────
  const patch = (p: Partial<CampaignDraft>) => {
    setDraft((d) => (d ? { ...d, ...p } : d));
    setSaveState('dirty');
  };
  const patchContent = (p: Partial<CampaignDraft['content']>) => {
    setDraft((d) => (d ? { ...d, content: { ...d.content, ...p } } : d));
    setSaveState('dirty');
  };
  const patchAudience = (p: Partial<CampaignAudience>) => {
    setDraft((d) => (d ? { ...d, audience: { ...d.audience, ...p } } : d));
    setSaveState('dirty');
  };
  const toggleIn = <T,>(list: T[] | undefined, v: T) =>
    (list || []).includes(v) ? (list || []).filter((x) => x !== v) : [...(list || []), v];

  // ── Autosave ────────────────────────────────────────────────────────────
  const save = useCallback(async (): Promise<boolean> => {
    if (!draft) return false;
    const snapshot = JSON.stringify(draft);
    if (snapshot === lastSaved.current) {
      setSaveState('saved');
      return true;
    }
    if (!draft.name.trim()) {
      setSaveState('error');
      setNotice({ kind: 'error', text: 'Give the campaign a name before saving.' });
      return false;
    }
    setSaveState('saving');
    try {
      const res = await emailCampaignService.update(campaignId, draft);
      lastSaved.current = snapshot;
      setCampaign(res.data);
      setSaveState('saved');
      return true;
    } catch (e) {
      setSaveState('error');
      setNotice({ kind: 'error', text: errorMessage(e, 'Could not save') });
      return false;
    }
  }, [draft, campaignId]);

  const debouncedDraft = useDebounced(draft, 1500);
  useEffect(() => {
    if (debouncedDraft && saveState === 'dirty') save();
  }, [debouncedDraft]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Live preview ────────────────────────────────────────────────────────
  const previewKey = useDebounced(
    draft ? JSON.stringify({ s: draft.subject, p: draft.preheader, c: draft.content, u: previewUserId }) : '',
    500
  );
  useEffect(() => {
    if (!draft) return;
    let alive = true;
    setPreviewLoading(true);
    emailCampaignService
      .preview({
        subject: draft.subject,
        preheader: draft.preheader,
        content: draft.content,
        userId: previewUserId || undefined,
      })
      .then((r) => alive && setPreview(r.data))
      .catch(() => undefined)
      .finally(() => alive && setPreviewLoading(false));
    return () => {
      alive = false;
    };
  }, [previewKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Live audience count ─────────────────────────────────────────────────
  const audienceKey = useDebounced(draft ? JSON.stringify(draft.audience) : '', 600);
  useEffect(() => {
    if (!draft) return;
    let alive = true;
    setAudienceLoading(true);
    emailCampaignService
      .audience(draft.audience)
      .then((r) => alive && setAudience(r.data))
      .catch((e) => alive && setNotice({ kind: 'error', text: errorMessage(e, 'Could not count the audience') }))
      .finally(() => alive && setAudienceLoading(false));
    return () => {
      alive = false;
    };
  }, [audienceKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const problems = preview?.problems || [];
  const canSend = !!draft && problems.length === 0 && (audience?.count || 0) > 0 && !sending;

  // ── Actions ─────────────────────────────────────────────────────────────
  const handleTest = async () => {
    const list = parseList(testEmails);
    if (!list.length) {
      setNotice({ kind: 'error', text: 'Type at least one email address to send the test to.' });
      return;
    }
    if (!(await save())) return;
    setTesting(true);
    try {
      const res = await emailCampaignService.sendTest(campaignId, list);
      const failed = res.data.filter((r) => !r.ok);
      setNotice(
        failed.length
          ? { kind: 'error', text: `Test failed for ${failed.map((f) => `${f.email} (${f.error})`).join(', ')}` }
          : { kind: 'success', text: `Test sent to ${list.join(', ')}. Check the inbox (and spam folder).` }
      );
    } catch (e) {
      setNotice({ kind: 'error', text: errorMessage(e, 'Could not send the test') });
    } finally {
      setTesting(false);
    }
  };

  const openConfirm = async (kind: 'now' | 'schedule') => {
    if (kind === 'schedule') {
      if (!scheduleAt) {
        setNotice({ kind: 'error', text: 'Pick a date and time to schedule.' });
        return;
      }
      if (new Date(scheduleAt).getTime() < Date.now() + 60_000) {
        setNotice({ kind: 'error', text: 'Pick a time at least a minute from now.' });
        return;
      }
    }
    if (!(await save())) return;
    setConfirm(kind);
  };

  const doSend = async () => {
    setSending(true);
    try {
      const at = confirm === 'schedule' ? new Date(scheduleAt).toISOString() : undefined;
      await emailCampaignService.send(campaignId, at);
      setConfirm(null);
      onSent(campaignId);
    } catch (e) {
      setNotice({ kind: 'error', text: errorMessage(e, 'Could not send') });
      setConfirm(null);
    } finally {
      setSending(false);
    }
  };

  const handleBack = async () => {
    if (saveState === 'dirty') await save();
    onBack();
  };

  // Warn before closing the tab with unsaved changes
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (saveState === 'dirty' || saveState === 'saving') {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [saveState]);

  const minSchedule = useMemo(() => {
    const d = new Date(Date.now() + 5 * 60_000);
    d.setSeconds(0, 0);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }, []);

  if (loadError) {
    return (
      <div className="p-6 space-y-4">
        <button onClick={onBack} className="flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900">
          <ArrowLeft className="w-4 h-4" /> Back to campaigns
        </button>
        <Banner kind="error">{loadError}</Banner>
      </div>
    );
  }
  if (!draft || !campaign) {
    return (
      <div className="p-10 flex items-center justify-center text-gray-500 gap-2">
        <Loader2 className="w-5 h-5 animate-spin" /> Loading campaign…
      </div>
    );
  }

  const a = draft.audience;
  const inputCls =
    'w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-200 focus:border-pink-300';
  const labelCls = 'block text-sm font-medium text-gray-700 mb-1';
  const sectionCls = 'bg-white rounded-2xl border border-gray-100 p-5 space-y-4';

  return (
    <div className="p-4 md:p-6 space-y-4">
      {/* Top bar */}
      <div className="flex flex-wrap items-center gap-3 justify-between">
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <button onClick={handleBack} className="p-2 rounded-lg hover:bg-gray-100" title="Back to campaigns">
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </button>
          <input
            value={draft.name}
            onChange={(e) => patch({ name: e.target.value })}
            placeholder="Campaign name (only admins see this)"
            className="text-xl font-semibold text-gray-900 bg-transparent border-b border-transparent hover:border-gray-200 focus:border-pink-300 focus:outline-none min-w-0 flex-1 max-w-xl"
          />
          <StatusBadge status={campaign.status} />
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-gray-500 flex items-center gap-1">
            {saveState === 'saving' && (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving…
              </>
            )}
            {saveState === 'saved' && (
              <>
                <Check className="w-3.5 h-3.5 text-green-600" /> Saved
              </>
            )}
            {saveState === 'dirty' && 'Unsaved changes'}
            {saveState === 'error' && <span className="text-red-600">Not saved</span>}
          </span>
          <button
            onClick={save}
            className="px-3 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50"
            disabled={saveState === 'saving'}
          >
            Save draft
          </button>
        </div>
      </div>

      {notice && (
        <Banner kind={notice.kind} onClose={() => setNotice(null)}>
          {notice.text}
        </Banner>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
        {/* ── Left: compose ─────────────────────────────────────────── */}
        <div className="space-y-5 min-w-0">
          {/* 1. Subject */}
          <section className={sectionCls}>
            <h2 className="font-semibold text-gray-900">1. Subject line</h2>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className={labelCls + ' mb-0'}>Subject</label>
                <VariableMenu
                  compact
                  variables={variables}
                  onPick={(t) => insertAtCursor(subjectRef.current, draft.subject, (v) => patch({ subject: v }), t)}
                />
              </div>
              <input
                ref={subjectRef}
                value={draft.subject}
                onChange={(e) => patch({ subject: e.target.value })}
                placeholder="e.g. {{firstName|Hi there}}, new looks are waiting for you"
                className={inputCls}
                maxLength={200}
              />
              <p className="text-xs text-gray-400 mt-1">{draft.subject.length}/200 · Keep it under ~60 characters so it isn't cut off on phones.</p>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className={labelCls + ' mb-0'}>
                  Preview text <span className="text-gray-400 font-normal">(optional)</span>
                </label>
                <VariableMenu
                  compact
                  variables={variables}
                  onPick={(t) =>
                    insertAtCursor(preheaderRef.current, draft.preheader || '', (v) => patch({ preheader: v }), t)
                  }
                />
              </div>
              <input
                ref={preheaderRef}
                value={draft.preheader || ''}
                onChange={(e) => patch({ preheader: e.target.value })}
                placeholder="The grey line shown after the subject in most inboxes"
                className={inputCls}
                maxLength={200}
              />
            </div>
          </section>

          {/* 2. Content */}
          <section className={sectionCls}>
            <h2 className="font-semibold text-gray-900">2. Email content</h2>
            <div>
              <label className={labelCls}>
                Banner image link <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <input
                value={draft.content.imageUrl || ''}
                onChange={(e) => patchContent({ imageUrl: e.target.value })}
                placeholder="https://… (a wide image, about 1200×600)"
                className={inputCls}
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className={labelCls + ' mb-0'}>Heading</label>
                <VariableMenu
                  compact
                  variables={variables}
                  onPick={(t) =>
                    insertAtCursor(headingRef.current, draft.content.heading || '', (v) => patchContent({ heading: v }), t)
                  }
                />
              </div>
              <input
                ref={headingRef}
                value={draft.content.heading || ''}
                onChange={(e) => patchContent({ heading: e.target.value })}
                placeholder="e.g. Hi {{firstName|there}}, this one's for you"
                className={inputCls}
              />
            </div>
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                <label className={labelCls + ' mb-0'}>Message</label>
                <div className="flex items-center gap-1">
                  {[
                    {
                      icon: Bold,
                      title: 'Bold',
                      run: () =>
                        wrapSelection(bodyRef.current, draft.content.body, (v) => patchContent({ body: v }), '**', '**', 'bold text'),
                    },
                    {
                      icon: Italic,
                      title: 'Italic',
                      run: () =>
                        wrapSelection(bodyRef.current, draft.content.body, (v) => patchContent({ body: v }), '_', '_', 'italic text'),
                    },
                    {
                      icon: Link2,
                      title: 'Link',
                      run: () =>
                        wrapSelection(
                          bodyRef.current,
                          draft.content.body,
                          (v) => patchContent({ body: v }),
                          '[',
                          '](https://lookreal.beauty)',
                          'link text'
                        ),
                    },
                    {
                      icon: List,
                      title: 'Bullet point',
                      run: () =>
                        insertAtCursor(bodyRef.current, draft.content.body, (v) => patchContent({ body: v }), '\n- '),
                    },
                  ].map((b) => (
                    <button
                      key={b.title}
                      type="button"
                      title={b.title}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={b.run}
                      className="p-1.5 border border-gray-200 rounded-md hover:bg-gray-50 text-gray-700"
                    >
                      <b.icon className="w-3.5 h-3.5" />
                    </button>
                  ))}
                  <VariableMenu
                    compact
                    variables={variables}
                    onPick={(t) =>
                      insertAtCursor(bodyRef.current, draft.content.body, (v) => patchContent({ body: v }), t)
                    }
                  />
                </div>
              </div>
              <textarea
                ref={bodyRef}
                value={draft.content.body}
                onChange={(e) => patchContent({ body: e.target.value })}
                rows={12}
                placeholder={'Write your message here.\n\nLeave an empty line to start a new paragraph.\n- Start a line with a dash for bullet points'}
                className={inputCls + ' font-mono text-[13px] leading-relaxed'}
              />
              <p className="text-xs text-gray-400 mt-1">
                <code>**bold**</code> · <code>_italic_</code> · <code>[text](https://link)</code> · lines starting with{' '}
                <code>- </code> become bullets · empty line = new paragraph
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>
                  Button text <span className="text-gray-400 font-normal">(optional)</span>
                </label>
                <input
                  value={draft.content.buttonText || ''}
                  onChange={(e) => patchContent({ buttonText: e.target.value })}
                  placeholder="e.g. Book now"
                  className={inputCls}
                  maxLength={80}
                />
              </div>
              <div>
                <label className={labelCls}>Button link</label>
                <input
                  value={draft.content.buttonUrl || ''}
                  onChange={(e) => patchContent({ buttonUrl: e.target.value })}
                  placeholder="https://lookreal.beauty"
                  className={inputCls}
                />
              </div>
            </div>
          </section>

          {/* 3. Audience */}
          <section className={sectionCls}>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">3. Who gets it</h2>
              <span className="text-sm text-gray-600 flex items-center gap-1.5">
                {audienceLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Users className="w-4 h-4" />}
                <b className="text-gray-900">{audience?.count ?? '—'}</b> {audience?.count === 1 ? 'person' : 'people'}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  ['all', 'Everyone'],
                  ['clients', 'Clients'],
                  ['vendors', 'Vendors'],
                  ['specific', 'Specific people'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => patchAudience({ type: key })}
                  className={`px-3 py-2 text-sm rounded-lg border ${
                    a.type === key ? 'text-white border-transparent' : 'border-gray-200 text-gray-700 hover:bg-gray-50'
                  }`}
                  style={a.type === key ? { backgroundColor: PINK } : undefined}
                >
                  {label}
                </button>
              ))}
            </div>

            {a.type === 'specific' ? (
              <div>
                <label className={labelCls}>Email addresses</label>
                <textarea
                  value={emailsText}
                  onChange={(e) => {
                    setEmailsText(e.target.value);
                    patchAudience({ emails: parseList(e.target.value).map((x) => x.toLowerCase()) });
                  }}
                  rows={5}
                  placeholder={'One per line, or separated by commas\nada@example.com\nchidi@example.com'}
                  className={inputCls + ' font-mono text-[13px]'}
                />
                <p className="text-xs text-gray-400 mt-1">Only people with a LookReal account get it, so their name can be filled in.</p>
                {!!audience?.missingEmails?.length && (
                  <p className="text-xs text-amber-700 mt-1">
                    Won't be sent (no account, or unsubscribed): {audience.missingEmails.slice(0, 10).join(', ')}
                    {audience.missingEmails.length > 10 ? ` and ${audience.missingEmails.length - 10} more` : ''}
                  </p>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {a.type === 'vendors' && (
                  <div>
                    <label className={labelCls}>
                      KYC status <span className="text-gray-400 font-normal">(none ticked = all vendors)</span>
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {KYC_OPTIONS.map((k) => (
                        <Chip
                          key={k.key}
                          active={(a.kycStatuses || []).includes(k.key)}
                          onClick={() => patchAudience({ kycStatuses: toggleIn(a.kycStatuses, k.key) })}
                        >
                          {k.label}
                        </Chip>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <label className={labelCls}>
                    Activity <span className="text-gray-400 font-normal">(none ticked = everyone)</span>
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {ACTIVITY_OPTIONS.map((o) => (
                      <Chip
                        key={o.key}
                        active={(a.activity || []).includes(o.key)}
                        onClick={() => patchAudience({ activity: toggleIn(a.activity, o.key) })}
                      >
                        {o.label}
                      </Chip>
                    ))}
                  </div>
                </div>
                <div>
                  <label className={labelCls}>
                    Cities <span className="text-gray-400 font-normal">(optional, separate with commas)</span>
                  </label>
                  <input
                    value={citiesText}
                    onChange={(e) => {
                      setCitiesText(e.target.value);
                      patchAudience({ cities: parseList(e.target.value) });
                    }}
                    placeholder="e.g. Ikeja, Lekki, Ibadan"
                    className={inputCls}
                  />
                </div>
                <label className="flex items-center gap-2 text-sm text-gray-700">
                  <input
                    type="checkbox"
                    checked={a.verifiedOnly !== false}
                    onChange={(e) => patchAudience({ verifiedOnly: e.target.checked })}
                    className="rounded"
                  />
                  Only people who verified their email address <span className="text-gray-400">(recommended)</span>
                </label>
              </div>
            )}

            {audience && (
              <div className="bg-gray-50 rounded-xl p-3 text-sm">
                <div className="flex flex-wrap gap-x-4 gap-y-1 text-gray-600">
                  <span>
                    <b className="text-gray-900">{audience.clients}</b> clients
                  </span>
                  <span>
                    <b className="text-gray-900">{audience.vendors}</b> vendors
                  </span>
                  {audience.unsubscribedTotal > 0 && (
                    <span>{audience.unsubscribedTotal} unsubscribed people are always left out</span>
                  )}
                </div>
                {audience.sample.length > 0 && (
                  <div className="mt-2">
                    <p className="text-xs text-gray-500 mb-1">Some of the people who will get it (click to preview as them):</p>
                    <div className="flex flex-wrap gap-1.5">
                      {audience.sample.slice(0, 12).map((s) => (
                        <button
                          key={s._id}
                          type="button"
                          onClick={() => setPreviewUserId(s._id)}
                          className={`px-2 py-1 rounded-md text-xs border ${
                            previewUserId === s._id ? 'border-pink-300 bg-pink-50' : 'border-gray-200 bg-white hover:bg-gray-50'
                          }`}
                          title={s.email}
                        >
                          {s.businessName || s.name || s.email}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 4. Test & send */}
          <section className={sectionCls}>
            <h2 className="font-semibold text-gray-900">4. Test and send</h2>

            {problems.length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-sm text-amber-800 space-y-1">
                <div className="flex items-center gap-2 font-medium">
                  <AlertTriangle className="w-4 h-4" /> Fix before sending
                </div>
                <ul className="list-disc pl-5">
                  {problems.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </div>
            )}

            <div>
              <label className={labelCls}>Send a test first</label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  value={testEmails}
                  onChange={(e) => setTestEmails(e.target.value)}
                  placeholder="your@email.com (up to 5, separated by commas)"
                  className={inputCls}
                />
                <button
                  onClick={handleTest}
                  disabled={testing || problems.length > 0}
                  className="flex items-center justify-center gap-2 px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50 whitespace-nowrap"
                >
                  {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <FlaskConical className="w-4 h-4" />}
                  Send test
                </button>
              </div>
              <p className="text-xs text-gray-400 mt-1">The subject starts with [TEST]. Names are filled in from that person's account, or yours.</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-gray-100">
              <div className="space-y-2">
                <label className={labelCls}>Schedule for later</label>
                <input
                  type="datetime-local"
                  value={scheduleAt}
                  min={minSchedule}
                  onChange={(e) => setScheduleAt(e.target.value)}
                  className={inputCls}
                />
                <button
                  onClick={() => openConfirm('schedule')}
                  disabled={!canSend || !scheduleAt}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm border rounded-lg disabled:opacity-50"
                  style={{ borderColor: PINK, color: PINK }}
                >
                  <Clock className="w-4 h-4" /> Schedule
                </button>
              </div>
              <div className="space-y-2 flex flex-col justify-end">
                <button
                  onClick={() => openConfirm('now')}
                  disabled={!canSend}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm text-white rounded-lg disabled:opacity-50"
                  style={{ backgroundColor: PINK }}
                >
                  <Send className="w-4 h-4" /> Send now to {audience?.count ?? 0} {audience?.count === 1 ? 'person' : 'people'}
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* ── Right: live preview ─────────────────────────────────── */}
        <div className="xl:sticky xl:top-4 min-w-0">
          <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-gray-100">
              <div className="flex items-center gap-2 text-sm font-medium text-gray-900">
                Preview {previewLoading && <Loader2 className="w-3.5 h-3.5 animate-spin text-gray-400" />}
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={previewUserId}
                  onChange={(e) => setPreviewUserId(e.target.value)}
                  className="text-xs border border-gray-200 rounded-md px-2 py-1 max-w-[180px]"
                  title="See the email the way this person will see it"
                >
                  <option value="">Sample person (Ada)</option>
                  {(audience?.sample || []).map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.businessName || s.name || s.email}
                    </option>
                  ))}
                </select>
                <div className="flex border border-gray-200 rounded-md overflow-hidden">
                  <button
                    onClick={() => setDevice('desktop')}
                    className={`p-1.5 ${device === 'desktop' ? 'bg-gray-100' : ''}`}
                    title="Desktop"
                  >
                    <Monitor className="w-4 h-4 text-gray-600" />
                  </button>
                  <button
                    onClick={() => setDevice('mobile')}
                    className={`p-1.5 ${device === 'mobile' ? 'bg-gray-100' : ''}`}
                    title="Phone"
                  >
                    <Smartphone className="w-4 h-4 text-gray-600" />
                  </button>
                </div>
              </div>
            </div>

            {/* Inbox line */}
            <div className="px-4 py-3 border-b border-gray-100 bg-gray-50">
              <div className="text-xs text-gray-500">
                To: {preview?.recipient.name || 'Ada Okafor'} &lt;{preview?.recipient.email || 'ada@example.com'}&gt;
                {preview?.recipient.sample && <span className="ml-1">(sample)</span>}
              </div>
              <div className="text-sm font-semibold text-gray-900 truncate mt-0.5">
                {preview?.subject || <span className="text-gray-400 font-normal">No subject yet</span>}
              </div>
              {draft.preheader && <div className="text-xs text-gray-500 truncate">{draft.preheader}</div>}
            </div>

            <div className="bg-gray-100 p-3 flex justify-center">
              <iframe
                title="Email preview"
                sandbox=""
                srcDoc={preview?.html || ''}
                className="bg-white rounded-md shadow-sm transition-all"
                style={{ width: device === 'mobile' ? 375 : '100%', maxWidth: '100%', height: 680, border: 0 }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Confirm send */}
      {confirm && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-start justify-between">
              <h3 className="text-lg font-semibold text-gray-900">
                {confirm === 'now' ? 'Send this email now?' : 'Schedule this email?'}
              </h3>
              <button onClick={() => setConfirm(null)} className="p-1 rounded hover:bg-gray-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-sm text-gray-600 space-y-2">
              <p>
                <b className="text-gray-900">{audience?.count}</b> {audience?.count === 1 ? 'person' : 'people'} (
                {audience?.clients} clients, {audience?.vendors} vendors) will get:
              </p>
              <p className="bg-gray-50 rounded-lg px-3 py-2 text-gray-900">{preview?.subject}</p>
              {confirm === 'schedule' && (
                <p>
                  Sending on <b className="text-gray-900">{new Date(scheduleAt).toLocaleString()}</b>. You can cancel any time before
                  then.
                </p>
              )}
              {confirm === 'now' && <p>This can't be undone, but you can stop it part-way through.</p>}
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setConfirm(null)} className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">
                Go back
              </button>
              <button
                onClick={doSend}
                disabled={sending}
                className="flex items-center gap-2 px-4 py-2 text-sm text-white rounded-lg disabled:opacity-60"
                style={{ backgroundColor: PINK }}
              >
                {sending && <Loader2 className="w-4 h-4 animate-spin" />}
                {confirm === 'now' ? 'Yes, send it' : 'Yes, schedule it'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const Chip: React.FC<{ active: boolean; onClick: () => void; children: React.ReactNode }> = ({ active, onClick, children }) => (
  <button
    type="button"
    onClick={onClick}
    className={`px-3 py-1.5 text-xs rounded-full border ${
      active ? 'bg-pink-50 border-pink-300 text-pink-800' : 'border-gray-200 text-gray-600 hover:bg-gray-50'
    }`}
  >
    {active && '✓ '}
    {children}
  </button>
);
