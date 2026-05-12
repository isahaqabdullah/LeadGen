import { AuditActorType } from "@prisma/client";

import { prisma } from "@/lib/db/prisma";

type AuditInput = {
  actorType: AuditActorType;
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  metadataJson?: unknown;
};

export class AuditService {
  async log(input: AuditInput) {
    return prisma.auditLog.create({
      data: {
        actorType: input.actorType,
        actorUserId: input.actorUserId ?? null,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        metadataJson: input.metadataJson as never
      }
    });
  }
}

export const auditService = new AuditService();
