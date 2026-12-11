import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Mail, Plus, RefreshCw, Copy, Trash2, Pencil, BarChart3, Loader2, X } from 'lucide-react';
import { emailCampaignService, errorMessage, EmailCampaign } from '@/services/emailCampaign.service';
import { CampaignEditor } from '@/components/emailMarketing/CampaignEditor';
import { CampaignReport } from '@/components/emailMarketing/CampaignReport';
import { Banner, PINK, STARTERS, StatusBadge, audienceLabel } from '@/components/emailMarketing/shared';

const FILTERS: Array<{ key: string; label: string }> = [
  { key: '', label: 'All' },
  { key: 'draft', label: 'Drafts' },
  { key: 'scheduled', label: 'Scheduled' },
  { key: 'sending', label: 'Sending' },
  { key: 'sent', label: 'Sent' },
];

export const EmailMarketingPage: React.FC = () => {
  // ?edit=<id> or ?report=<id> keeps the current view on refresh / back button
  const [params, setParams] = useSearchParams();
  const editId = params.get('edit');
  const reportId = params.get('report');

  const openEditor = (id: string) => setParams({ edit: id });
  const openReport = (id: string) => setParams({ report: id });
  const openList = () => setParams({});

  if (editId) return <CampaignEditor key={editId} campaignId={editId} onBack={openList} onSent={openReport} />;
  if (reportId) return <CampaignReport key={reportId} campaignId={reportId} onBack={openList} onDuplicated={openEditor} onOpenReport={openReport} />;
  return <CampaignList onEdit={openEditor} onReport={openReport} />;
};

const CampaignList: React.FC<{ onEdit: (id: string) => void; onReport: (id: string) => void }> = ({ onEdit, onReport }) => {
  const [items, setItems] = useState<EmailCampaign[]>([]);
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [newName, setNewName] = useState('');
  const [starter, setStarter] = useState('blank');
  const [creating, setCreating] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const res = await emailCampaignService.list({ status: filter || undefined, page, limit: 20 });
      setItems(res.data.items);
      setTotalPages(res.data.totalPages);
      setError(null);
    } catch (e) {
      setError(errorMessage(e, 'Could not load campaigns'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [filter, page]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep "Sending" rows moving
  useEffect(() => {
    if (!items.some((c) => c.status === 'sending')) return;
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [items]); // eslint-disable-line react-hooks/exhaustive-deps

  const create = async () => {
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const s = STARTERS.find((x) => x.id === starter) || STARTERS[0];
      const res = await emailCampaignService.create({ name: newName.trim(), ...s.draft });
      setShowNew(false);
      setNewName('');
      onEdit(res.data._id);
    } catch (e) {
      setError(errorMessage(e, 'Could not create the campaign'));
    } finally {
      setCreating(false);
    }
  };

  const duplicate = async (c: EmailCampaign) => {
    try {
      const res = await emailCampaignService.duplicate(c._id);
      onEdit(res.data._id);
    } catch (e) {
      setError(errorMessage(e, 'Could not duplicate'));
    }
  };

  const remove = async (c: EmailCampaign) => {
    if (!window.confirm(`Delete "${c.name}"? This can't be undone.`)) return;
    try {
      await emailCampaignService.remove(c._id);
      await load();
    } catch (e) {
      setError(errorMessage(e, 'Could not delete'));
    }
  };

  return (
    <div className="p-4 md:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Mail className="w-6 h-6" style={{ color: PINK }} />
            Email Marketing
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            Write personalised emails, preview them, choose who gets them, then send now or schedule.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={load}
            className="flex items-center gap-2 px-3 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={() => setShowNew(true)}
            className="flex items-center gap-2 px-4 py-2 text-sm text-white rounded-lg"
            style={{ backgroundColor: PINK }}
          >
            <Plus className="w-4 h-4" />
            New campaign
          </button>
        </div>
      </div>

      {error && (
        <Banner kind="error" onClose={() => setError(null)}>
          {error}
        </Banner>
      )}

      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            onClick={() => {
              setFilter(f.key);
              setPage(1);
            }}
            className={`px-3 py-1.5 text-sm rounded-full border ${
              filter === f.key ? 'text-white border-transparent' : 'border-gray-200 text-gray-600 hover:bg-gray-50'
            }`}
            style={filter === f.key ? { backgroundColor: PINK } : undefined}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
        {loading && !items.length ? (
          <div className="p-10 flex items-center justify-center text-gray-500 gap-2">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading…
          </div>
        ) : !items.length ? (
          <div className="p-10 text-center">
            <Mail className="w-10 h-10 mx-auto text-gray-300" />
            <p className="mt-3 text-gray-900 font-medium">No campaigns yet</p>
            <p className="text-sm text-gray-500">Create your first email to clients and vendors.</p>
            <button
              onClick={() => setShowNew(true)}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-sm text-white rounded-lg"
              style={{ backgroundColor: PINK }}
            >
              <Plus className="w-4 h-4" /> New campaign
            </button>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {items.map((c) => {
              const open = () => (c.status === 'draft' ? onEdit(c._id) : onReport(c._id));
              return (
                <div key={c._id} className="p-4 flex flex-col md:flex-row md:items-center gap-3 hover:bg-gray-50/60">
                  <button onClick={open} className="flex-1 min-w-0 text-left">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-gray-900 truncate">{c.name}</span>
                      <StatusBadge status={c.status} />
                    </div>
                    <div className="text-sm text-gray-600 truncate">{c.subject || <i className="text-gray-400">No subject</i>}</div>
                    <div className="text-xs text-gray-400 mt-0.5">
                      {audienceLabel(c.audience)} ·{' '}
                      {c.status === 'scheduled' && c.scheduledAt
                        ? `Sends ${new Date(c.scheduledAt).toLocaleString()}`
                        : c.completedAt
                        ? `Sent ${new Date(c.completedAt).toLocaleString()}`
                        : `Edited ${new Date(c.updatedAt).toLocaleString()}`}
                    </div>
                  </button>
                  {(c.status === 'sent' || c.status === 'sending' || c.status === 'cancelled' || c.status === 'failed') && (
                    <div className="text-sm text-gray-600 md:text-right md:w-36">
                      <b className="text-gray-900">{c.stats.sent}</b> / {c.stats.total} sent
                      {c.stats.failed > 0 && <div className="text-xs text-red-600">{c.stats.failed} failed</div>}
                    </div>
                  )}
                  <div className="flex items-center gap-1">
                    <IconBtn title={c.status === 'draft' ? 'Edit' : 'View report'} onClick={open}>
                      {c.status === 'draft' ? <Pencil className="w-4 h-4" /> : <BarChart3 className="w-4 h-4" />}
                    </IconBtn>
                    <IconBtn title="Duplicate" onClick={() => duplicate(c)}>
                      <Copy className="w-4 h-4" />
                    </IconBtn>
                    {c.status !== 'sending' && c.status !== 'scheduled' && (
                      <IconBtn title="Delete" onClick={() => remove(c)} danger>
                        <Trash2 className="w-4 h-4" />
                      </IconBtn>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 text-sm">
          <button
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="px-3 py-1.5 border border-gray-200 rounded-lg disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-gray-600">
            Page {page} of {totalPages}
          </span>
          <button
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="px-3 py-1.5 border border-gray-200 rounded-lg disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}

      {showNew && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-2xl p-6 space-y-5 max-h-[90vh] overflow-auto">
            <div className="flex items-start justify-between">
              <h3 className="text-lg font-semibold text-gray-900">New email campaign</h3>
              <button onClick={() => setShowNew(false)} className="p-1 rounded hover:bg-gray-100">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Campaign name</label>
              <input
                autoFocus
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && create()}
                placeholder="e.g. December vendor tips (only admins see this)"
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-pink-200"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Start from</label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {STARTERS.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setStarter(s.id)}
                    className={`text-left p-4 rounded-xl border ${
                      starter === s.id ? 'border-pink-300 bg-pink-50' : 'border-gray-200 hover:bg-gray-50'
                    }`}
                  >
                    <div className="font-medium text-gray-900">{s.title}</div>
                    <div className="text-sm text-gray-500">{s.blurb}</div>
                    {s.draft.subject && <div className="text-xs text-gray-400 mt-2 truncate">Subject: {s.draft.subject}</div>}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={() => setShowNew(false)} className="px-4 py-2 text-sm border border-gray-200 rounded-lg hover:bg-gray-50">
                Cancel
              </button>
              <button
                onClick={create}
                disabled={!newName.trim() || creating}
                className="flex items-center gap-2 px-4 py-2 text-sm text-white rounded-lg disabled:opacity-50"
                style={{ backgroundColor: PINK }}
              >
                {creating && <Loader2 className="w-4 h-4 animate-spin" />}
                Create and edit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const IconBtn: React.FC<{ title: string; onClick: () => void; danger?: boolean; children: React.ReactNode }> = ({
  title,
  onClick,
  danger,
  children,
}) => (
  <button
    title={title}
    onClick={onClick}
    className={`p-2 rounded-lg ${danger ? 'text-red-600 hover:bg-red-50' : 'text-gray-600 hover:bg-gray-100'}`}
  >
    {children}
  </button>
);
