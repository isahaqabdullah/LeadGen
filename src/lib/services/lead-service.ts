import { AuditActorType, ImportStatus, LeadSource, LeadStatus, type ICP, type Lead, type Prisma } from "@prisma/client";
import { addDays } from "date-fns";

import { apolloService } from "@/lib/integrations/apollo-service";
import { prisma } from "@/lib/db/prisma";
import { auditService } from "@/lib/services/audit-service";
import { defaultCsvCleaningRules, evaluateCsvLeadHygiene, mapCsvRowToLead, type CsvCleaningRule } from "@/lib/utils/csv";
import { buildFullName, companyDomainFromEmail, normalizeEmail, normalizeText, normalizeUrl } from "@/lib/utils/text";
import { HttpError } from "@/lib/utils/http";

type ImportOptions = {
  importId: string;
  pages: number;
  perPage: number;
  manualCompanyNotes?: string;
  revealPhoneNumber: boolean;
  revealPersonalEmails: boolean;
};

type CsvImportOptions = {
  importId: string;
  enrichWithApollo: boolean;
  manualCompanyNotes?: string;
  cleanImport?: boolean;
  cleaningRules?: CsvCleaningRule[];
};

type CsvRow = Record<string, string>;

function safeImportedStatus(status: LeadStatus) {
  if (
    status === LeadStatus.REPLIED ||
    status === LeadStatus.BOUNCED ||
    status === LeadStatus.SUPPRESSED ||
    status === LeadStatus.UNSUBSCRIBED ||
    status === LeadStatus.PUSHED_TO_SMARTLEAD ||
    status === LeadStatus.APPROVED
  ) {
    return status;
  }

  return LeadStatus.IMPORTED;
}

export class LeadService {
  private buildLeadIdentity(input: {
    firstName?: string | null;
    lastName?: string | null;
    fullName?: string | null;
    workEmail?: string | null;
    linkedinUrl?: string | null;
    companyDomain?: string | null;
  }) {
    const normalizedWorkEmail = normalizeEmail(input.workEmail);
    const normalizedLinkedinUrl = normalizeUrl(input.linkedinUrl);
    const normalizedFullName = normalizeText(buildFullName(input.firstName, input.lastName, input.fullName));
    const normalizedCompanyDomain = normalizeText(input.companyDomain ?? companyDomainFromEmail(input.workEmail));

    return {
      normalizedWorkEmail,
      normalizedLinkedinUrl,
      normalizedFullName,
      normalizedCompanyDomain
    };
  }

  private async findExistingLead(identity: ReturnType<LeadService["buildLeadIdentity"]>, apolloPersonId?: string | null) {
    if (identity.normalizedWorkEmail) {
      const byEmail = await prisma.lead.findUnique({
        where: { normalizedWorkEmail: identity.normalizedWorkEmail }
      });
      if (byEmail) return byEmail;
    }

    if (identity.normalizedLinkedinUrl) {
      const byLinkedIn = await prisma.lead.findUnique({
        where: { normalizedLinkedinUrl: identity.normalizedLinkedinUrl }
      });
      if (byLinkedIn) return byLinkedIn;
    }

    if (identity.normalizedFullName && identity.normalizedCompanyDomain) {
      const byNameAndDomain = await prisma.lead.findUnique({
        where: {
          normalizedFullName_normalizedCompanyDomain: {
            normalizedFullName: identity.normalizedFullName,
            normalizedCompanyDomain: identity.normalizedCompanyDomain
          }
        }
      });
      if (byNameAndDomain) return byNameAndDomain;
    }

    if (apolloPersonId) {
      return prisma.lead.findUnique({
        where: { apolloPersonId }
      });
    }

    return null;
  }

  private buildEnrichmentFingerprint(person: Record<string, unknown>) {
    const values = [
      person.id,
      person.name,
      person.first_name,
      person.last_name,
      person.title,
      person.organization?.toString()
    ].filter(Boolean);

    return normalizeText(values.join("|"));
  }

  private async upsertCompanyFromApollo(person: Record<string, unknown>) {
    const organization = typeof person.organization === "object" && person.organization ? (person.organization as Record<string, unknown>) : null;
    const domain = typeof organization?.primary_domain === "string" ? organization.primary_domain : typeof person.organization_website_url === "string" ? person.organization_website_url : null;

    if (!organization && !domain) {
      return null;
    }

    const normalizedDomain = domain?.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "") ?? null;
    const existing = normalizedDomain
      ? await prisma.company.findUnique({
          where: { domain: normalizedDomain }
        })
      : null;

    const companyData = {
      name:
        (typeof organization?.name === "string" ? organization.name : typeof person.organization_name === "string" ? person.organization_name : "Unknown Company"),
      domain: normalizedDomain,
      location: typeof organization?.city === "string" ? organization.city : null,
      industry: typeof organization?.industry === "string" ? organization.industry : null,
      employeeCount: typeof organization?.estimated_num_employees === "number" ? organization.estimated_num_employees : null,
      apolloOrganizationId: typeof organization?.id === "string" ? organization.id : null,
      rawApolloData: organization as Prisma.InputJsonValue
    };

    if (existing) {
      return prisma.company.update({
        where: { id: existing.id },
        data: companyData
      });
    }

    return prisma.company.create({
      data: companyData
    });
  }

  private async upsertCompanyFromLeadData(input: {
    companyName?: string | null;
    companyDomain?: string | null;
    location?: string | null;
    industry?: string | null;
    employeeCount?: number | null;
    linkedinUrl?: string | null;
    rawData?: Prisma.InputJsonValue;
  }) {
    const normalizedDomain = input.companyDomain?.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "") ?? null;
    const existing = normalizedDomain
      ? await prisma.company.findUnique({
          where: { domain: normalizedDomain }
        })
      : null;

    if (existing) {
      return prisma.company.update({
        where: { id: existing.id },
        data: {
          name: input.companyName ?? existing.name,
          domain: normalizedDomain ?? existing.domain,
          location: input.location ?? existing.location,
          industry: input.industry ?? existing.industry,
          employeeCount: input.employeeCount ?? existing.employeeCount,
          linkedinUrl: input.linkedinUrl ?? existing.linkedinUrl,
          rawApolloData: input.rawData
        }
      });
    }

    if (!input.companyName && !normalizedDomain) {
      return null;
    }

    return prisma.company.create({
      data: {
        name: input.companyName ?? normalizedDomain ?? "Unknown Company",
        domain: normalizedDomain,
        location: input.location,
        industry: input.industry,
        employeeCount: input.employeeCount,
        linkedinUrl: input.linkedinUrl,
        source: "MANUAL",
        rawApolloData: input.rawData
      }
    });
  }

  private shouldRefreshEnrichment(existingLead: Lead | null, fingerprint: string) {
    if (!existingLead) return true;
    if (!existingLead.lastEnrichedAt) return true;
    if (!existingLead.enrichmentFingerprint) return true;
    if (existingLead.enrichmentFingerprint !== fingerprint) return true;
    return existingLead.lastEnrichedAt < addDays(new Date(), -30);
  }

  private mapApolloPersonToLead(person: Record<string, unknown>) {
    const firstName = typeof person.first_name === "string" ? person.first_name : null;
    const lastName = typeof person.last_name === "string" ? person.last_name : null;
    const fullName =
      typeof person.name === "string" ? person.name : buildFullName(firstName, lastName, typeof person.name === "string" ? person.name : null);
    const title = typeof person.title === "string" ? person.title : null;
    const workEmail =
      typeof person.email === "string"
        ? person.email
        : Array.isArray(person.email_statuses) && typeof person.email_statuses[0] === "string"
          ? (person.email_statuses[0] as string)
          : null;
    const linkedinUrl = typeof person.linkedin_url === "string" ? person.linkedin_url : null;
    const companyName = typeof person.organization_name === "string" ? person.organization_name : null;
    const companyDomain =
      typeof person.organization_website_url === "string"
        ? person.organization_website_url.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "")
        : companyDomainFromEmail(workEmail);

    return {
      firstName,
      lastName,
      fullName,
      workEmail,
      title,
      linkedinUrl,
      companyName,
      companyDomain,
      location: typeof person.city === "string" ? person.city : null,
      apolloPersonId: typeof person.id === "string" ? person.id : null
    };
  }

  async list(filters?: { search?: string | null; status?: LeadStatus | null }) {
    const search = filters?.search?.trim();
    return prisma.lead.findMany({
      where: {
        status: filters?.status ?? undefined,
        OR: search
          ? [
              { fullName: { contains: search, mode: "insensitive" } },
              { companyName: { contains: search, mode: "insensitive" } },
              { workEmail: { contains: search, mode: "insensitive" } }
            ]
          : undefined
      },
      include: {
        company: true,
        drafts: {
          orderBy: { createdAt: "desc" },
          take: 2
        },
        contexts: {
          orderBy: { createdAt: "desc" },
          take: 1
        },
        icpFitScores: {
          orderBy: { createdAt: "desc" },
          take: 1
        },
        suppressions: {
          where: { active: true }
        },
        campaignLeads: {
          include: {
            campaign: true
          }
        },
        icp: true
      },
      orderBy: {
        updatedAt: "desc"
      }
    });
  }

  async getById(id: string) {
    const lead = await prisma.lead.findUnique({
      where: { id },
      include: {
        company: true,
        contexts: {
          include: {
            researchPromptVersion: true
          },
          orderBy: { createdAt: "desc" }
        },
        icpFitScores: {
          orderBy: { createdAt: "desc" },
          take: 5
        },
        drafts: {
          include: {
            validation: true,
            promptVersion: true,
            approvedByUser: true
          },
          orderBy: { createdAt: "desc" }
        },
        suppressions: {
          where: { active: true },
          include: {
            createdByUser: true
          },
          orderBy: { createdAt: "desc" }
        },
        campaignLeads: {
          include: {
            campaign: true
          },
          orderBy: { createdAt: "desc" }
        },
        icp: true
      }
    });

    if (!lead) {
      throw new HttpError(404, "Lead not found");
    }

    return lead;
  }

  async approveDraft(leadId: string, draftId: string, approvedByUserId: string) {
    const lead = await prisma.lead.findUnique({ where: { id: leadId } });
    if (!lead) throw new HttpError(404, "Lead not found");

    const draft = await prisma.draft.findFirst({
      where: {
        id: draftId,
        leadId
      }
    });
    if (!draft) throw new HttpError(404, "Draft not found");

    await prisma.draft.update({
      where: { id: draftId },
      data: {
        approvedByUserId,
        approvedAt: new Date()
      }
    });

    await prisma.lead.update({
      where: { id: leadId },
      data: { status: LeadStatus.APPROVED }
    });

    await auditService.log({
      actorType: AuditActorType.USER,
      actorUserId: approvedByUserId,
      action: "lead.approved",
      entityType: "Lead",
      entityId: leadId,
      metadataJson: { draftId }
    });

    return prisma.lead.findUnique({
      where: { id: leadId },
      include: {
        drafts: {
          include: {
            validation: true
          },
          orderBy: { createdAt: "desc" }
        }
      }
    });
  }

  async suppressLead(leadId: string, input: { reason: string; notes?: string; createdByUserId?: string | null }) {
    const lead = await prisma.lead.findUnique({
      where: { id: leadId }
    });
    if (!lead) throw new HttpError(404, "Lead not found");

    await prisma.suppression.create({
      data: {
        leadId,
        email: lead.workEmail,
        companyDomain: lead.companyDomain,
        reason: input.reason as never,
        notes: input.notes,
        source: "user",
        createdByUserId: input.createdByUserId ?? null
      }
    });

    await prisma.lead.update({
      where: { id: leadId },
      data: { status: LeadStatus.SUPPRESSED }
    });

    await prisma.campaignLead.updateMany({
      where: { leadId },
      data: { status: "SUPPRESSED" as never }
    });

    return this.getById(leadId);
  }

  async deleteLead(leadId: string, actorUserId?: string | null) {
    const lead = await prisma.lead.findUnique({
      where: { id: leadId },
      select: {
        id: true,
        fullName: true,
        workEmail: true,
        companyDomain: true
      }
    });
    if (!lead) throw new HttpError(404, "Lead not found");

    await prisma.$transaction([
      prisma.suppression.deleteMany({
        where: { leadId }
      }),
      prisma.lead.delete({
        where: { id: leadId }
      })
    ]);

    await auditService.log({
      actorType: AuditActorType.USER,
      actorUserId: actorUserId ?? null,
      action: "lead.deleted",
      entityType: "Lead",
      entityId: leadId,
      metadataJson: {
        fullName: lead.fullName,
        workEmail: lead.workEmail,
        companyDomain: lead.companyDomain
      }
    });

    return lead;
  }

  async processApolloImport({ importId, pages, perPage, manualCompanyNotes, revealPhoneNumber, revealPersonalEmails }: ImportOptions) {
    const importRecord = await prisma.leadSourceImport.findUnique({
      where: { id: importId },
      include: { icp: true }
    });

    if (!importRecord || !importRecord.icp) {
      throw new HttpError(404, "Import record or ICP not found");
    }

    await prisma.leadSourceImport.update({
      where: { id: importId },
      data: { status: ImportStatus.RUNNING }
    });

    const responsePages: Record<string, unknown>[] = [];
    let importedCount = 0;
    let dedupedCount = 0;
    let failedCount = 0;

    for (let page = 1; page <= pages; page += 1) {
      const searchResponse = await apolloService.searchPeople(importRecord.icp, page, perPage);
      responsePages.push(searchResponse);
      const people = Array.isArray((searchResponse as { people?: unknown[] }).people)
        ? ((searchResponse as { people?: unknown[] }).people as Record<string, unknown>[])
        : Array.isArray((searchResponse as { contacts?: unknown[] }).contacts)
          ? ((searchResponse as { contacts?: unknown[] }).contacts as Record<string, unknown>[])
          : [];

      for (const person of people) {
        const mapped = this.mapApolloPersonToLead(person);
        const identity = this.buildLeadIdentity(mapped);
        const existingLead = await this.findExistingLead(identity, mapped.apolloPersonId);
        const enrichmentFingerprint = this.buildEnrichmentFingerprint(person);

        let enrichmentPayload = person;
        if (this.shouldRefreshEnrichment(existingLead, enrichmentFingerprint)) {
          try {
            const enrichmentResponse = await apolloService.enrichPerson(
              {
                apolloPersonId: mapped.apolloPersonId,
                workEmail: mapped.workEmail,
                firstName: mapped.firstName,
                lastName: mapped.lastName,
                fullName: mapped.fullName,
                linkedinUrl: mapped.linkedinUrl,
                companyDomain: mapped.companyDomain
              },
              {
                revealPhoneNumber,
                revealPersonalEmails
              }
            );

            const enrichedPerson = enrichmentResponse?.person;
            if (enrichedPerson && typeof enrichedPerson === "object") {
              enrichmentPayload = { ...person, ...enrichedPerson };
            }
          } catch {
            failedCount += 1;
          }
        }

        const normalized = this.buildLeadIdentity({
          ...mapped,
          workEmail: typeof enrichmentPayload.email === "string" ? enrichmentPayload.email : mapped.workEmail,
          linkedinUrl: typeof enrichmentPayload.linkedin_url === "string" ? enrichmentPayload.linkedin_url : mapped.linkedinUrl,
          companyDomain:
            typeof enrichmentPayload.organization_website_url === "string"
              ? enrichmentPayload.organization_website_url.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "")
              : mapped.companyDomain
        });

        const company = await this.upsertCompanyFromApollo(enrichmentPayload);
        const leadData = {
          firstName: mapped.firstName,
          lastName: mapped.lastName,
          fullName: mapped.fullName,
          workEmail: typeof enrichmentPayload.email === "string" ? enrichmentPayload.email : mapped.workEmail,
          title: typeof enrichmentPayload.title === "string" ? enrichmentPayload.title : mapped.title,
          linkedinUrl: typeof enrichmentPayload.linkedin_url === "string" ? enrichmentPayload.linkedin_url : mapped.linkedinUrl,
          companyName:
            typeof enrichmentPayload.organization_name === "string" ? enrichmentPayload.organization_name : mapped.companyName,
          companyDomain:
            typeof enrichmentPayload.organization_website_url === "string"
              ? enrichmentPayload.organization_website_url.replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "")
              : mapped.companyDomain,
          location: typeof enrichmentPayload.city === "string" ? enrichmentPayload.city : mapped.location,
          apolloPersonId: mapped.apolloPersonId,
          rawApolloData: enrichmentPayload as Prisma.InputJsonValue,
          normalizedWorkEmail: normalized.normalizedWorkEmail,
          normalizedLinkedinUrl: normalized.normalizedLinkedinUrl,
          normalizedFullName: normalized.normalizedFullName,
          normalizedCompanyDomain: normalized.normalizedCompanyDomain,
          enrichmentFingerprint,
          lastEnrichedAt: new Date(),
          companyId: company?.id ?? existingLead?.companyId ?? null,
          icpId: importRecord.icpId ?? existingLead?.icpId ?? null,
          sourceImportId: importId
        };

        if (existingLead) {
          await prisma.lead.update({
            where: { id: existingLead.id },
            data: {
              ...leadData,
              status: safeImportedStatus(existingLead.status)
            }
          });
          dedupedCount += 1;
        } else {
          await prisma.lead.create({
            data: {
              ...leadData,
              status: LeadStatus.IMPORTED
            }
          });
          importedCount += 1;
        }
      }
    }

    await prisma.leadSourceImport.update({
      where: { id: importId },
      data: {
        status: ImportStatus.COMPLETED,
        responsePagesJson: responsePages as Prisma.InputJsonValue,
        importedCount,
        dedupedCount,
        failedCount,
        totalPages: pages
      }
    });

    if (manualCompanyNotes) {
      await auditService.log({
        actorType: AuditActorType.SYSTEM,
        action: "apollo.import.completed",
        entityType: "LeadSourceImport",
        entityId: importId,
        metadataJson: {
          manualCompanyNotes
        }
      });
    }

    return prisma.leadSourceImport.findUnique({
      where: { id: importId }
    });
  }

  async createApolloImport(icp: ICP, requestPayload: Prisma.InputJsonValue) {
    return prisma.leadSourceImport.create({
      data: {
        icpId: icp.id,
        requestPayload,
        status: ImportStatus.PENDING
      }
    });
  }

  async createCsvImport(input: {
    icpId: string;
    requestPayload: Prisma.InputJsonValue;
    rawRows: Prisma.InputJsonValue;
  }) {
    return prisma.leadSourceImport.create({
      data: {
        icpId: input.icpId,
        requestPayload: input.requestPayload,
        responsePagesJson: input.rawRows,
        status: ImportStatus.PENDING
      }
    });
  }

  async processCsvImport({ importId, enrichWithApollo, manualCompanyNotes, cleanImport = false, cleaningRules }: CsvImportOptions) {
    const importRecord = await prisma.leadSourceImport.findUnique({
      where: { id: importId },
      include: { icp: true }
    });

    if (!importRecord) {
      throw new HttpError(404, "CSV import record not found");
    }

    const rawRows = Array.isArray(importRecord.responsePagesJson) ? (importRecord.responsePagesJson as unknown as CsvRow[]) : [];
    if (rawRows.length === 0) {
      throw new HttpError(400, "CSV import has no parsed rows");
    }

    await prisma.leadSourceImport.update({
      where: { id: importId },
      data: { status: ImportStatus.RUNNING }
    });

    const activeCleaningRules = cleanImport ? (cleaningRules?.length ? cleaningRules : defaultCsvCleaningRules) : [];
    const seenImportKeys = new Set<string>();
    const skippedReasonCounts: Partial<Record<CsvCleaningRule, number>> = {};
    let importedCount = 0;
    let dedupedCount = 0;
    let failedCount = 0;
    let skippedCount = 0;

    for (const row of rawRows) {
      try {
        const mapped = mapCsvRowToLead(row);
        const hygiene = evaluateCsvLeadHygiene(mapped, {
          activeRules: activeCleaningRules,
          seenKeys: seenImportKeys
        });

        if (hygiene.shouldSkip) {
          skippedCount += 1;
          for (const reason of hygiene.skipReasons) {
            skippedReasonCounts[reason.code] = (skippedReasonCounts[reason.code] ?? 0) + 1;
          }
          continue;
        }

        if (hygiene.importKey) {
          seenImportKeys.add(hygiene.importKey);
        }

        const identity = this.buildLeadIdentity(mapped);
        const existingLead = await this.findExistingLead(identity, mapped.apolloContactId);
        let enrichmentPayload: Record<string, unknown> | null = null;

        if (enrichWithApollo) {
          const enrichmentFingerprint = normalizeText(
            [mapped.workEmail, mapped.linkedinUrl, mapped.fullName, mapped.companyDomain, mapped.title].filter(Boolean).join("|")
          );

          if (this.shouldRefreshEnrichment(existingLead, enrichmentFingerprint)) {
            try {
              const enrichmentResponse = await apolloService.enrichPerson(
                {
                  apolloPersonId: existingLead?.apolloPersonId ?? null,
                  workEmail: mapped.workEmail,
                  firstName: mapped.firstName,
                  lastName: mapped.lastName,
                  fullName: mapped.fullName,
                  linkedinUrl: mapped.linkedinUrl,
                  companyDomain: mapped.companyDomain
                },
                {
                  revealPhoneNumber: false,
                  revealPersonalEmails: false
                }
              );

              if (enrichmentResponse?.person && typeof enrichmentResponse.person === "object") {
                enrichmentPayload = enrichmentResponse.person as Record<string, unknown>;
              }
            } catch {
              failedCount += 1;
            }
          }
        }

        const company = enrichmentPayload
          ? await this.upsertCompanyFromApollo(enrichmentPayload)
          : await this.upsertCompanyFromLeadData({
              companyName: mapped.companyName,
              companyDomain: mapped.companyDomain,
              location: mapped.companyLocation ?? mapped.location,
              industry: mapped.companyIndustry,
              employeeCount: mapped.employeeCount,
              linkedinUrl: mapped.companyLinkedinUrl,
              rawData: {
                source: "csv",
                rawRow: row,
                apolloCsvSignals: mapped.apolloCsvSignals
              } as Prisma.InputJsonValue
            });

        const normalized = this.buildLeadIdentity({
          firstName: mapped.firstName,
          lastName: mapped.lastName,
          fullName: mapped.fullName,
          workEmail: typeof enrichmentPayload?.email === "string" ? (enrichmentPayload.email as string) : mapped.workEmail,
          linkedinUrl:
            typeof enrichmentPayload?.linkedin_url === "string" ? (enrichmentPayload.linkedin_url as string) : mapped.linkedinUrl,
          companyDomain:
            typeof enrichmentPayload?.organization_website_url === "string"
              ? (enrichmentPayload.organization_website_url as string).replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "")
              : mapped.companyDomain
        });

        const leadData = {
          firstName: mapped.firstName,
          lastName: mapped.lastName,
          fullName: mapped.fullName,
          workEmail: typeof enrichmentPayload?.email === "string" ? (enrichmentPayload.email as string) : mapped.workEmail,
          title: typeof enrichmentPayload?.title === "string" ? (enrichmentPayload.title as string) : mapped.title,
          linkedinUrl:
            typeof enrichmentPayload?.linkedin_url === "string" ? (enrichmentPayload.linkedin_url as string) : mapped.linkedinUrl,
          companyName:
            typeof enrichmentPayload?.organization_name === "string"
              ? (enrichmentPayload.organization_name as string)
              : mapped.companyName,
          companyDomain:
            typeof enrichmentPayload?.organization_website_url === "string"
              ? (enrichmentPayload.organization_website_url as string).replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/$/, "")
              : mapped.companyDomain,
          location: typeof enrichmentPayload?.city === "string" ? (enrichmentPayload.city as string) : mapped.location,
          apolloPersonId:
            typeof enrichmentPayload?.id === "string"
              ? (enrichmentPayload.id as string)
              : mapped.apolloContactId ?? existingLead?.apolloPersonId ?? null,
          rawApolloData: (enrichmentPayload
            ? {
                source: "apollo_enrichment",
                rawRow: row,
                apolloCsvSignals: mapped.apolloCsvSignals,
                enrichment: enrichmentPayload
              }
            : {
                source: "csv",
                rawRow: row,
                apolloCsvSignals: mapped.apolloCsvSignals
              }) as Prisma.InputJsonValue,
          normalizedWorkEmail: normalized.normalizedWorkEmail,
          normalizedLinkedinUrl: normalized.normalizedLinkedinUrl,
          normalizedFullName: normalized.normalizedFullName,
          normalizedCompanyDomain: normalized.normalizedCompanyDomain,
          enrichmentFingerprint: normalizeText(
            [
              typeof enrichmentPayload?.id === "string" ? enrichmentPayload.id : mapped.apolloContactId ?? mapped.workEmail,
              mapped.linkedinUrl,
              mapped.fullName,
              mapped.companyDomain
            ]
              .filter(Boolean)
              .join("|")
          ),
          lastEnrichedAt: enrichmentPayload ? new Date() : existingLead?.lastEnrichedAt ?? null,
          companyId: company?.id ?? existingLead?.companyId ?? null,
          icpId: importRecord.icpId ?? existingLead?.icpId ?? null,
          sourceImportId: importId,
          source: LeadSource.MANUAL
        };

        if (existingLead) {
          await prisma.lead.update({
            where: { id: existingLead.id },
            data: {
              ...leadData,
              status: safeImportedStatus(existingLead.status)
            }
          });
          dedupedCount += 1;
        } else {
          await prisma.lead.create({
            data: {
              ...leadData,
              status: LeadStatus.IMPORTED
            }
          });
          importedCount += 1;
        }
      } catch {
        failedCount += 1;
      }
    }

    const requestPayload =
      importRecord.requestPayload && typeof importRecord.requestPayload === "object" && !Array.isArray(importRecord.requestPayload)
        ? (importRecord.requestPayload as Record<string, unknown>)
        : {};
    const cleaningSummary = {
      enabled: cleanImport,
      rules: activeCleaningRules,
      skippedCount,
      reasonCounts: skippedReasonCounts
    };

    await prisma.leadSourceImport.update({
      where: { id: importId },
      data: {
        status: ImportStatus.COMPLETED,
        requestPayload: {
          ...requestPayload,
          cleanImport,
          cleaningRules: activeCleaningRules,
          cleaningSummary
        } as Prisma.InputJsonValue,
        importedCount,
        dedupedCount,
        failedCount,
        totalPages: 1
      }
    });

    await auditService.log({
      actorType: AuditActorType.SYSTEM,
      action: "csv.import.completed",
      entityType: "LeadSourceImport",
      entityId: importId,
      metadataJson: {
        enrichWithApollo,
        manualCompanyNotes,
        importedCount,
        dedupedCount,
        failedCount,
        skippedCount,
        skippedReasonCounts
      }
    });

    return prisma.leadSourceImport.findUnique({
      where: { id: importId }
    });
  }
}

export const leadService = new LeadService();
