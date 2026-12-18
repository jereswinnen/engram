import { generateObject } from "ai"
import { createOpenAI } from "@ai-sdk/openai"
import { config } from "@/lib/config"
import { enhancementSchema, type Enhancement } from "./schema"

export async function enhanceTranscript(
  transcript: string,
  opts: { model?: string; glossaryBlock?: string; hasScreens?: boolean } = {}
): Promise<Enhancement> {
  const openai = createOpenAI({ apiKey: config.openAiApiKey() })
  const model = opts.model ?? config.llmModel()
  const system =
    "You are an assistant that produces high-quality meeting notes. Always answer in English. " +
    "Create a specific, natural title of roughly 4 to 12 words that reflects the main outcome or topic; avoid dates, filenames, generic labels, and trailing punctuation. " +
    "The transcript is diarized (speakers labelled, names where known) with [mm:ss] timestamps. " +
    "Attribute each action item to the responsible speaker by name when clear, capture explicit decisions, " +
    "list the topics as chapters in order with an approximate startSeconds taken from the timestamps, " +
    "and note any open questions." +
    (opts.hasScreens
      ? " Lines marked [Screen] are not spoken: they are text read from the screen that was being shared at that moment, " +
        "possibly with reading errors. Use them to get names, numbers and the subject right and to say what was shown, " +
        "but never attribute them to a speaker, and do not list what was merely visible as a decision or an action item."
      : "") +
    (opts.glossaryBlock ? `\n\n${opts.glossaryBlock}` : "")
  const { object } = await generateObject({
    model: openai(model),
    schema: enhancementSchema,
    system,
    prompt: `Transcript:\n\n${transcript}`,
  })
  return object
}
