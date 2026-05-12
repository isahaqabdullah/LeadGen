import type { ICP, Lead } from "@prisma/client";

import { env } from "@/lib/config/env";
import { HttpError, sleep } from "@/lib/utils/http";

type ApolloAuthStrategy = "bearer" | "x-api-key";

const APOLLO_BASE_URL = "https://api.apollo.io/api/v1";

function appendArray(params: URLSearchParams, key: string, values: string[]) {
  for (const value of values) {
    if (value) {
      params.append(key, value);
    }
  }
}

export class ApolloService {
  private buildHeaders(strategy: ApolloAuthStrategy) {
    const headers = new Headers({
      Accept: "application/json",
      "Content-Type": "application/json"
    });

    if (strategy === "bearer") {
      headers.set("Authorization", `Bearer ${env.APOLLO_API_KEY}`);
    } else {
      headers.set("X-Api-Key", env.APOLLO_API_KEY);
    }

    return headers;
  }

  private async request<T>(path: string, init?: RequestInit, strategy: ApolloAuthStrategy = "bearer", attempt = 0): Promise<T> {
    const response = await fetch(`${APOLLO_BASE_URL}${path}`, {
      ...init,
      headers: this.buildHeaders(strategy)
    });

    if ((response.status === 401 || response.status === 403) && strategy === "bearer") {
      return this.request<T>(path, init, "x-api-key", attempt);
    }

    if ((response.status === 429 || response.status >= 500) && attempt < 3) {
      await sleep(800 * 2 ** attempt);
      return this.request<T>(path, init, strategy, attempt + 1);
    }

    if (!response.ok) {
      throw new HttpError(response.status, `Apollo request failed for ${path}`, await response.text());
    }

    return response.json() as Promise<T>;
  }

  mapIcpToSearchParams(icp: ICP, page: number, perPage: number) {
    const params = new URLSearchParams();

    appendArray(params, "person_titles[]", icp.titles);
    appendArray(params, "person_seniorities[]", icp.seniorities);
    appendArray(params, "person_locations[]", icp.personLocations);
    appendArray(params, "organization_locations[]", icp.companyLocations);
    appendArray(params, "organization_num_employees_ranges[]", icp.employeeCountRanges);

    if (icp.keywords.length > 0) {
      params.set("q_keywords", icp.keywords.join(" "));
    }

    params.set("include_similar_titles", "false");
    params.set("page", String(page));
    params.set("per_page", String(perPage));

    return params;
  }

  async searchPeople(icp: ICP, page: number, perPage: number) {
    const params = this.mapIcpToSearchParams(icp, page, perPage);
    return this.request<Record<string, unknown>>(`/mixed_people/api_search?${params.toString()}`, {
      method: "POST"
    });
  }

  async enrichPerson(lead: Pick<Lead, "apolloPersonId" | "workEmail" | "firstName" | "lastName" | "fullName" | "linkedinUrl" | "companyDomain">, options: { revealPhoneNumber: boolean; revealPersonalEmails: boolean }) {
    const params = new URLSearchParams();

    if (lead.apolloPersonId) params.set("person_id", lead.apolloPersonId);
    if (lead.workEmail) params.set("email", lead.workEmail);
    if (lead.firstName) params.set("first_name", lead.firstName);
    if (lead.lastName) params.set("last_name", lead.lastName);
    if (!lead.firstName && !lead.lastName && lead.fullName) params.set("name", lead.fullName);
    if (lead.linkedinUrl) params.set("linkedin_url", lead.linkedinUrl);
    if (lead.companyDomain) params.set("organization_domain", lead.companyDomain);
    if (options.revealPhoneNumber) params.set("reveal_phone_number", "true");
    if (options.revealPersonalEmails) params.set("reveal_personal_emails", "true");

    if ([...params.keys()].length === 0) {
      return null;
    }

    return this.request<Record<string, unknown>>(`/people/match?${params.toString()}`, {
      method: "POST"
    });
  }
}

export const apolloService = new ApolloService();
