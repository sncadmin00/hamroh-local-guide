import { APICallError, generateText, Output, RetryError, type LanguageModel } from "ai";
import { z } from "zod";

/** The HTTP status the AI gateway really answered with, or null. Never read from the words of the message. */
export function aiStatus(e: unknown): number | null {
  if (RetryError.isInstance(e)) return aiStatus(e.lastError);
  return APICallError.isInstance(e) ? (e.statusCode ?? null) : null;
}
/** Too many requests or no credit: asking again at once does not help. */
export const aiBusy = (e: unknown) => [402, 429].includes(aiStatus(e) ?? 0);

/** The JSON object in a plain answer, with or without a fence or words around it. */
export function extractJsonObject(text: string): unknown {
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/i)?.[1];
  for (const part of [text, fence, text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)]) {
    if (!part) continue;
    try { return JSON.parse(part); } catch { /* the next form */ }
  }
  throw new Error("No JSON object found in model output");
}

/**
 * An answer of the given shape. The format is sent with the request; if the gateway or the model does not
 * keep to it, the same question is asked once more in words. `loose` reads that second answer.
 */
export async function askJson<T>(ask: { model: LanguageModel; schema: z.ZodType<T>; loose?: z.ZodType<T>; system?: string; prompt: string }): Promise<T> {
  const { model, schema, loose = schema, system, prompt } = ask;
  try {
    const { output } = await generateText({ model, system, prompt, output: Output.object({ schema }) });
    return output as T;
  } catch (e) {
    if (aiBusy(e)) throw e;
    console.warn("[ai-json] asked again in words:", aiStatus(e) ?? "", e instanceof Error ? e.message : e);
  }
  const { text } = await generateText({
    model, prompt,
    system: `${system ? `${system}\n\n` : ""}Reply with ONLY one JSON object that fits this JSON schema, no markdown fences, no commentary:\n${JSON.stringify(z.toJSONSchema(schema))}`,
  });
  return loose.parse(extractJsonObject(text));
}
