import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";

import { PromptKind, type PromptVersion } from "@prisma/client";

import { prisma } from "@/lib/db/prisma";
import { promptManifestSchema } from "@/types/domain";

const ROOT_DIR = process.cwd();
const MANIFEST_PATH = path.join(ROOT_DIR, "prompts", "manifest.json");

async function loadManifest() {
  const raw = await readFile(MANIFEST_PATH, "utf8");
  return promptManifestSchema.parse(JSON.parse(raw));
}

export class PromptRegistry {
  async syncPromptVersions() {
    const manifest = await loadManifest();
    const activeKinds = new Set<string>();

    for (const kind of Object.values(PromptKind)) {
      const entry = manifest[kind];
      if (!entry) {
        throw new Error(`Prompt manifest entry missing for ${kind}`);
      }
      activeKinds.add(kind);
      const filePath = path.join(ROOT_DIR, entry.filePath);
      const content = await readFile(filePath, "utf8");
      const checksum = createHash("sha256").update(content).digest("hex");

      await prisma.promptVersion.upsert({
        where: {
          key_version: {
            key: kind,
            version: entry.version
          }
        },
        update: {
          content,
          checksum,
          filePath: entry.filePath,
          isActive: true
        },
        create: {
          key: kind,
          kind,
          version: entry.version,
          checksum,
          filePath: entry.filePath,
          content,
          isActive: true
        }
      });

      await prisma.promptVersion.updateMany({
        where: {
          key: kind,
          NOT: {
            version: entry.version
          }
        },
        data: {
          isActive: false
        }
      });
    }

    return activeKinds;
  }

  async getActivePrompt(kind: PromptKind): Promise<PromptVersion> {
    await this.syncPromptVersions();

    const promptVersion = await prisma.promptVersion.findFirst({
      where: {
        kind,
        isActive: true
      },
      orderBy: {
        createdAt: "desc"
      }
    });

    if (!promptVersion) {
      throw new Error(`Active prompt not found for kind ${kind}`);
    }

    return promptVersion;
  }
}

export const promptRegistry = new PromptRegistry();
