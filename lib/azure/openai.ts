import { AzureOpenAI } from "openai";
import { azureConfigSync } from "./config";

let _client: AzureOpenAI | null = null;

function normalizeAzureOpenAIEndpoint(endpoint: string): string {
  const raw = (endpoint ?? "").trim().replace(/\/+$/, "");
  // AzureOpenAI client expects resource endpoint; avoid duplicated path segments.
  return raw.replace(/\/openai(\/v1)?$/i, "");
}

export function getOpenAIClient(): AzureOpenAI {
  if (_client) return _client;
  const endpoint = normalizeAzureOpenAIEndpoint(azureConfigSync.openai.endpoint);
  _client = new AzureOpenAI({
    endpoint,
    apiKey: azureConfigSync.openai.apiKey,
    apiVersion: azureConfigSync.openai.apiVersion,
  });
  return _client;
}

export const CHAT_DEPLOYMENT = azureConfigSync.openai.chatDeployment;
export const EMBEDDING_DEPLOYMENT = azureConfigSync.openai.embeddingDeployment;
export const IMAGE_DEPLOYMENT = azureConfigSync.openai.imageDeployment;
