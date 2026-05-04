import OpenAI from "openai";
import { getOpenAIKey } from "@/lib/env";

let client: OpenAI | null = null;

export function getOpenAIClient() {
  client ??= new OpenAI({
    apiKey: getOpenAIKey()
  });

  return client;
}
