import { env } from "@/lib/config/env";
import { HttpError, sleep } from "@/lib/utils/http";

const SMARTLEAD_BASE_URL = "https://server.smartlead.ai/api/v1";

type SmartleadLeadInput = {
  email: string;
  first_name?: string;
  last_name?: string;
  company_name?: string;
  location?: string;
  linkedin_profile?: string;
  company_url?: string;
  custom_fields?: Record<string, string>;
};

export class SmartleadService {
  private async request<T>(path: string, init?: RequestInit, attempt = 0): Promise<T> {
    const url = new URL(`${SMARTLEAD_BASE_URL}${path}`);
    url.searchParams.set("api_key", env.SMARTLEAD_API_KEY);

    const response = await fetch(url.toString(), {
      ...init,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json"
      }
    });

    if ((response.status === 429 || response.status >= 500) && attempt < 3) {
      await sleep(1000 * 2 ** attempt);
      return this.request<T>(path, init, attempt + 1);
    }

    if (!response.ok) {
      throw new HttpError(response.status, `Smartlead request failed for ${path}`, await response.text());
    }

    return response.json() as Promise<T>;
  }

  async getCampaigns() {
    return this.request<Array<Record<string, unknown>>>("/campaigns/");
  }

  async addLeadsToCampaign(campaignId: number, leadList: SmartleadLeadInput[]) {
    return this.request<{
      success: boolean;
      added_count: number;
      skipped_count: number;
      lead_ids?: number[];
      skipped_leads?: unknown[];
      message?: string;
    }>(`/campaigns/${campaignId}/leads`, {
      method: "POST",
      body: JSON.stringify({
        lead_list: leadList,
        settings: {
          ignore_duplicate_leads_in_other_campaign: false,
          return_lead_ids: true
        }
      })
    });
  }
}

export const smartleadService = new SmartleadService();
