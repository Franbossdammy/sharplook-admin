import { apiService } from './api.service';
import { API_ENDPOINTS } from '@/utils/constants';

export type CampaignStatus = 'draft' | 'scheduled' | 'sending' | 'sent' | 'cancelled' | 'failed';
export type AudienceType = 'all' | 'clients' | 'vendors' | 'specific';
export type ActivityBucket = 'active7' | 'd7to30' | 'd30to90' | 'over90' | 'never';

export interface CampaignContent {
  heading?: string;
  body: string;
  imageUrl?: string;
  buttonText?: string;
  buttonUrl?: string;
}

export interface CampaignAudience {
  type: AudienceType;
  kycStatuses?: string[];
  activity?: ActivityBucket[];
  cities?: string[];
  verifiedOnly?: boolean;
  emails?: string[];
}

export interface EmailCampaign {
  _id: string;
  name: string;
  subject: string;
  preheader?: string;
  content: CampaignContent;
  audience: CampaignAudience;
  status: CampaignStatus;
  scheduledAt?: string;
  startedAt?: string;
  completedAt?: string;
  stats: { total: number; sent: number; failed: number };
  lastError?: string;
  createdBy?: { firstName?: string; lastName?: string } | null;
  sentBy?: { firstName?: string; lastName?: string } | null;
  createdAt: string;
  updatedAt: string;
}

export interface CampaignDraft {
  name: string;
  subject: string;
  preheader?: string;
  content: CampaignContent;
  audience: CampaignAudience;
}

export interface MarketingVariable {
  key: string;
  label: string;
  example: string;
  hint?: string;
}

export interface AudiencePreview {
  count: number;
  vendors: number;
  clients: number;
  unsubscribedTotal: number;
  missingEmails: string[];
  sample: Array<{ _id: string; name: string; email: string; businessName: string | null; role: 'client' | 'vendor' }>;
}

export interface EmailPreview {
  subject: string;
  html: string;
  recipient: { name: string; email: string; sample: boolean };
  problems: string[];
}

export interface CampaignDetail {
  campaign: EmailCampaign;
  progress: { pending: number; sent: number; failed: number; skipped: number };
  failures: Array<{ _id: string; email: string; status: string; error?: string; updatedAt: string }>;
  /** How many people this campaign never reached (excludes unsubscribed/removed) */
  missed?: number;
}

type Res<T> = { success: boolean; message: string; data: T };

class EmailCampaignService {
  list(params: { status?: string; page?: number; limit?: number } = {}) {
    return apiService.get<Res<{ items: EmailCampaign[]; total: number; page: number; totalPages: number }>>(
      API_ENDPOINTS.EMAIL_CAMPAIGNS,
      { params }
    );
  }
  get(id: string) {
    return apiService.get<Res<CampaignDetail>>(API_ENDPOINTS.EMAIL_CAMPAIGN(id));
  }
  create(data: Partial<CampaignDraft>) {
    return apiService.post<Res<EmailCampaign>>(API_ENDPOINTS.EMAIL_CAMPAIGNS, data);
  }
  update(id: string, data: Partial<CampaignDraft>) {
    return apiService.patch<Res<EmailCampaign>>(API_ENDPOINTS.EMAIL_CAMPAIGN(id), data);
  }
  remove(id: string) {
    return apiService.delete<Res<null>>(API_ENDPOINTS.EMAIL_CAMPAIGN(id));
  }
  /** onlyMissed: the copy goes only to people the original didn't reach */
  duplicate(id: string, onlyMissed = false) {
    return apiService.post<Res<EmailCampaign>>(
      API_ENDPOINTS.EMAIL_CAMPAIGN_DUPLICATE(id),
      onlyMissed ? { onlyMissed: true } : undefined
    );
  }
  variables() {
    return apiService.get<Res<MarketingVariable[]>>(API_ENDPOINTS.EMAIL_CAMPAIGN_VARIABLES);
  }
  preview(data: Partial<CampaignDraft> & { userId?: string }) {
    return apiService.post<Res<EmailPreview>>(API_ENDPOINTS.EMAIL_CAMPAIGN_PREVIEW, data);
  }
  audience(audience: CampaignAudience) {
    return apiService.post<Res<AudiencePreview>>(API_ENDPOINTS.EMAIL_CAMPAIGN_AUDIENCE, { audience });
  }
  sendTest(id: string, emails: string[]) {
    return apiService.post<Res<Array<{ email: string; ok: boolean; error?: string }>>>(
      API_ENDPOINTS.EMAIL_CAMPAIGN_TEST(id),
      { emails }
    );
  }
  send(id: string, scheduledAt?: string) {
    return apiService.post<Res<EmailCampaign>>(API_ENDPOINTS.EMAIL_CAMPAIGN_SEND(id), scheduledAt ? { scheduledAt } : {});
  }
  cancel(id: string) {
    return apiService.post<Res<EmailCampaign>>(API_ENDPOINTS.EMAIL_CAMPAIGN_CANCEL(id));
  }
}

export const emailCampaignService = new EmailCampaignService();

export const errorMessage = (e: any, fallback = 'Something went wrong') =>
  e?.response?.data?.message || e?.response?.data?.error?.message || e?.message || fallback;
