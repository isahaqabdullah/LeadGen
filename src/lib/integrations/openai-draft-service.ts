import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import { PromptKind } from "@prisma/client";
import type { ZodTypeAny } from "zod";

import { env } from "@/lib/config/env";
import { promptRegistry } from "@/lib/prompts/registry";

const openai = new OpenAI({
  apiKey: env.OPENAI_API_KEY
});

type StructuredPromptInput<TSchema extends ZodTypeAny> = {
  kind: PromptKind;
  schemaName: string;
  schema: TSchema;
  model?: string;
  payload: unknown;
  additionalInstructions?: string;
};

export class OpenAIDraftService {
  async runStructuredPrompt<TSchema extends ZodTypeAny>({
    kind,
    schemaName,
    schema,
    model = "gpt-5.4-mini",
    payload,
    additionalInstructions
  }: StructuredPromptInput<TSchema>): Promise<{ parsed: ReturnType<TSchema["parse"]>; promptVersionId: string; model: string }> {
    const promptVersion = await promptRegistry.getActivePrompt(kind);

    const response = await openai.responses.parse({
      model,
      input: [
        {
          role: "system",
          content: [promptVersion.content, additionalInstructions].filter(Boolean).join("\n\n")
        },
        {
          role: "user",
          content: JSON.stringify(payload, null, 2)
        }
      ],
      text: {
        format: zodTextFormat(schema, schemaName)
      }
    });

    return {
      parsed: response.output_parsed as ReturnType<TSchema["parse"]>,
      promptVersionId: promptVersion.id,
      model
    };
  }
}

export const openaiDraftService = new OpenAIDraftService();
