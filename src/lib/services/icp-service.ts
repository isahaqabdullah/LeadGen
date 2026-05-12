import { prisma } from "@/lib/db/prisma";
import { icpInputSchema } from "@/types/domain";
import { HttpError } from "@/lib/utils/http";

export class IcpService {
  list() {
    return prisma.iCP.findMany({
      orderBy: {
        updatedAt: "desc"
      }
    });
  }

  async create(input: unknown) {
    const parsed = icpInputSchema.parse(input);

    return prisma.iCP.create({
      data: parsed
    });
  }

  async update(id: string, input: unknown) {
    const parsed = icpInputSchema.parse(input);
    const existing = await prisma.iCP.findUnique({
      where: { id }
    });

    if (!existing) {
      throw new HttpError(404, "ICP not found");
    }

    return prisma.iCP.update({
      where: { id },
      data: parsed
    });
  }
}

export const icpService = new IcpService();
