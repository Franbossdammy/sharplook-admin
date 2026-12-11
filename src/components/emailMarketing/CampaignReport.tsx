import React, { useEffect, useState } from 'react';
import { ArrowLeft, Copy, Loader2, StopCircle, Send, CheckCircle2, XCircle, Clock, Users, MinusCircle } from 'lucide-react';
import {
  emailCampaignService,
  errorMessage,
  CampaignDetail,
  EmailPreview,
} from '@/services/emailCampaign.service';
import { Banner, StatusBadge, audienceLabel } from './shared';

interface Props {
  campaignId: string;
  onBack: () => void;
  onDuplicated: (id: string) => void;
  /** Open another campaign's report (used after sending to the people who missed it) */
  onOpenReport: (id: string) => void;
}

const fmt = (d?: string) => (d ? new Date(d).toLocaleString() : '—');

export const CampaignReport: React.FC<Props> = ({ campaignId, onBack, onDuplicated, onOpenReport }) => {
  const [detail, setDetail] = useState<CampaignDetail | null>(null);
  const [preview, setPreview] = useState<EmailPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const res = await emailCampaignService.get(campaignId);
      setDetail(res.data);
      return res.data;
    } catch (e) {
      setError(errorMessage(e, 'Could not load this campaign'));
      return null;
    }
  };

  useEffect(() => {
    load().then((d) => {
      if (!d) return;
      const c = d.campaign;
      emailCampaignService
        .preview({ subject: c.subject, preheader: c.preheader, content: c.content })
        .then((r) => setPreview(r.data))
        .catch(() => undefined);
    });
  }, [campaignId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Live progress while sending or waiting for the schedule
  const status = detail?.campaign.status;
  useEffect(() => {
    if (status !== 'sending' && status !== 'scheduled') return;
    const t = setInterval(load, status === 'sending' ? 4000 : 20000);
    return () => clearInterval(t);
  }, [status]); // eslint-disable-line react-hooks/exhaustive-deps

  const cancel = async () => {
    const c = detail?.campaign;
    if (!c) return;
    const msg =
      c.status === 'scheduled'
        ? 'Cancel the schedule? The campaign goes back to a draft you can edit.'
        : 'Stop sending? People who already got it keep it; nobody else will be sent it.';
    if (!window.confirm(msg)) return;
    setBusy(true);
    try {
      await emailCampaignService.cancel(c._id);
      if (c.status === 'scheduled') onBack();
      else await load();
    } catch (e) {
      setError(errorMessage(e, 'Could not cancel'));
    } finally {
      setBusy(false);
    }
  };

  // Sends straight away to the people this campaign didn't reach, then shows the new campaign's progress
  const sendToMissed = async (count: number) => {
    if (!window.confirm(`Send this email now to the ${count} ${count === 1 ? 'person' : 'people'} who didn't get it? Nobody who already got it will be emailed again.`)) return;
    setBusy(true);
    let newId: string | null = null;
    try {
      const copy = await emailCampaignService.duplicate(campaignId, true);
      newId = copy.data._id;
      await emailCampaignService.send(newId);
      onOpenReport(newId);
    } catch (e) {
      if (newId) {
        // The draft exists but sending failed: open it so the problem can be fixed there
        window.alert(`${errorMessage(e, 'Could not send')}\n\nThe draft for these people was saved, opening it now.`);
        onDuplicated(newId);
      } else {
        setError(errorMessage(e, 'Could not send to the people who missed it'));
      }
    } finally {
      setBusy(false);
    }
  };

  const duplicate = async (onlyMissed = false) => {
    setBusy(true);
    try {
      const res = await emailCampaignService.duplicate(campaignId, onlyMissed);
      onDuplicated(res.data._id);
    } catch (e) {
      setError(errorMessage(e, 'Could not duplicate'));
    } finally {
      setBusy(false);
    }
  };

  if (!detail) {
    return (
      <div className="p-6 space-y-4">
        <button onClick={onBack} className="flex items-center gap-2 text-sm text-gray-600 hover:text-gray-900">
          <ArrowLeft className="w-4 h-4" /> Back to campaigns
        </button>
        {error ? (
          <Banner kind="error">{error}</Banner>
        ) : (
          <div className="flex items-center gap-2 text-gray-500">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading…
          </div>
        )}
      </div>
    );
  }

  const { campaign: c, progress, failures } = detail;
  const total = c.stats.total || progress.pending + progress.sent + progress.failed + progress.skipped;
  const done = progress.sent + progress.failed + progress.skipped;
  const pct = total ? Math.round((done / total) * 100) : 0;

  // People this campaign never reached (not counting those who unsubscribed or were removed)
  const missedCount = detail.missed ?? failures.filter((f) => !/unsubscribed|removed/i.test(f.error || '')).length;
  const canSendRest = (c.status === 'cancelled' || c.status === 'sent' || c.status === 'failed') && missedCount > 0;
  const hitLimit = /limit|quota/i.test(c.lastError || '');

  const cards = [
    { label: 'Recipients', value: total, icon: Users, cls: 'text-gray-900' },
    { label: 'Sent', value: progress.sent, icon: CheckCircle2, cls: 'text-green-700' },
    { label: 'Waiting', value: progress.pending, icon: Clock, cls: 'text-amber-700' },
    { label: 'Failed', value: progress.failed, icon: XCircle, cls: 'text-red-700' },
    { label: 'Skipped', value: progress.skipped, icon: MinusCircle, cls: 'text-gray-500' },
  ];

  return (
    <div className="p-4 md:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button onClick={onBack} className="p-2 rounded-lg hover:bg-gray-100" title="Back to campaigns">
            <ArrowLeft className="w-5 h-5 text-gray-600" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-semibold text-gray-900 truncate">{c.name}</h1>
              <StatusBadge status={c.status} />
            </div>
            <p className="text-sm text-gray-500 truncate">{c.subject}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {(c.status === 'sending' || c.status === 'scheduled') && (
            <button
              onClick={cancel}
              disabled={busy}
              className="flex items-center gap-2 px-3 py-2 text-sm border border-red-200 text-red-700 rounded-lg hover:bg-red-50 disabled:opacity-50"
            >
              <StopCircle className="w-4 h-4" />
              {c.status === 'scheduled' ? 'Cancel schedule' : 'Stop sending'}
            </button>
          )}
          {canSendRest && (
            <button
              onClick={() => sendToMissed(missedCount)}
              disabled={busy}
              className="flex items-center gap-2 px-3 py-2 text-sm bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50"
              title="Sends this email now, only to the people who didn't get it"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Send to the {missedCount} who missed it
            </button>
          )}
          <button
            onClick={() => duplicate()}
            disabled={busy}
            className="flex items-center gap-2 px-3 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-50"
          >
            <Copy className="w-4 h-4" /> Duplicate to edit
          </button>
        </div>
      </div>

      {error && (
        <Banner kind="error" onClose={() => setError(null)}>
          {error}
        </Banner>
      )}
      {c.lastError && c.status === 'sending' && hitLimit && (
        <Banner kind="info">
          The daily sending limit was reached. Leave this running: it carries on by itself when the limit resets. Pressing
          "Stop sending" would skip everyone who hasn't got it yet.
        </Banner>
      )}
      {c.lastError && ((c.status === 'sending' && !hitLimit) || c.status === 'failed') && <Banner kind="error">{c.lastError}</Banner>}
      {canSendRest && (
        <Banner kind="info">
          {missedCount} {missedCount === 1 ? 'person' : 'people'} didn't get this email. Press <b>Send to the {missedCount} who missed it</b> to
          send it to just them right away. Nobody gets it twice.
        </Banner>
      )}
      {c.status === 'scheduled' && (
        <Banner kind="info">
          Scheduled for <b>{fmt(c.scheduledAt)}</b>. The audience is worked out at that moment, so new sign-ups who match will be
          included.
        </Banner>
      )}

      {c.status !== 'scheduled' && (
        <div className="bg-white rounded-2xl border border-gray-100 p-5 space-y-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-gray-600">
              {c.status === 'sending' ? 'Sending… this page updates by itself.' : 'Delivery'}
            </span>
            <span className="font-medium text-gray-900">{pct}%</span>
          </div>
          <div className="h-2.5 bg-gray-100 rounded-full overflow-hidden flex">
            <div className="h-full bg-green-500" style={{ width: `${total ? (progress.sent / total) * 100 : 0}%` }} />
            <div className="h-full bg-red-400" style={{ width: `${total ? (progress.failed / total) * 100 : 0}%` }} />
            <div className="h-full bg-gray-300" style={{ width: `${total ? (progress.skipped / total) * 100 : 0}%` }} />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {cards.map((k) => (
              <div key={k.label} className="bg-gray-50 rounded-xl p-3">
                <div className="flex items-center gap-1.5 text-xs text-gray-500">
                  <k.icon className="w-3.5 h-3.5" /> {k.label}
                </div>
                <div className={`text-2xl font-semibold mt-1 ${k.cls}`}>{k.value}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
        <div className="space-y-5 min-w-0">
          <div className="bg-white rounded-2xl border border-gray-100 p-5">
            <h2 className="font-semibold text-gray-900 mb-3">Details</h2>
            <dl className="grid grid-cols-[auto,1fr] gap-x-6 gap-y-2 text-sm">
              <dt className="text-gray-500">Audience</dt>
              <dd className="text-gray-900">{audienceLabel(c.audience)}</dd>
              <dt className="text-gray-500">Created</dt>
              <dd className="text-gray-900">
                {fmt(c.createdAt)}
                {c.createdBy?.firstName ? ` by ${c.createdBy.firstName} ${c.createdBy.lastName || ''}` : ''}
              </dd>
              {c.scheduledAt && (
                <>
                  <dt className="text-gray-500">Scheduled for</dt>
                  <dd className="text-gray-900">{fmt(c.scheduledAt)}</dd>
                </>
              )}
              <dt className="text-gray-500">Started</dt>
              <dd className="text-gray-900">
                {fmt(c.startedAt)}
                {c.sentBy?.firstName ? ` by ${c.sentBy.firstName} ${c.sentBy.lastName || ''}` : ''}
              </dd>
              <dt className="text-gray-500">Finished</dt>
              <dd className="text-gray-900">{fmt(c.completedAt)}</dd>
            </dl>
          </div>

          {failures.length > 0 && (
            <div className="bg-white rounded-2xl border border-gray-100 p-5">
              <h2 className="font-semibold text-gray-900 mb-1">Not delivered</h2>
              <p className="text-xs text-gray-500 mb-3">
                Failed = the email provider refused it. Skipped = the person unsubscribed, was removed, or sending was stopped.
              </p>
              <div className="divide-y divide-gray-100 max-h-96 overflow-auto">
                {failures.map((f) => (
                  <div key={f._id} className="py-2 flex items-start justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <div className="text-gray-900 truncate">{f.email}</div>
                      {f.error && <div className="text-xs text-gray-500">{f.error}</div>}
                    </div>
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full ${
                        f.status === 'failed' ? 'bg-red-50 text-red-700' : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {f.status === 'failed' ? 'Failed' : 'Skipped'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden min-w-0">
          <div className="px-4 py-3 border-b border-gray-100 text-sm font-medium text-gray-900">
            What people received <span className="text-gray-400 font-normal">(shown with sample details)</span>
          </div>
          <div className="bg-gray-100 p-3">
            {preview ? (
              <iframe
                title="Email preview"
                sandbox=""
                srcDoc={preview.html}
                className="bg-white rounded-md w-full"
                style={{ height: 640, border: 0 }}
              />
            ) : (
              <div className="h-40 flex items-center justify-center text-gray-400">
                <Loader2 className="w-5 h-5 animate-spin" />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
