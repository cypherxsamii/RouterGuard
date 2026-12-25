export interface CampaignAiDraft {
  subject: string;
  message: string;
  fallback: boolean;
}
export function normalizeCampaignAiDraft(raw: unknown, concept: string): CampaignAiDraft;
