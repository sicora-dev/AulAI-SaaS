/**
 * AulAI — Application Insights
 * Inicializar solo en servidor (no en edge/browser).
 */

let initialized = false;

export function initAppInsights() {
  if (initialized || typeof window !== "undefined") return;
  const connStr = process.env.APPLICATIONINSIGHTS_CONNECTION_STRING;
  if (!connStr) return;

  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const appInsights = require("applicationinsights");
    appInsights.setup(connStr).setAutoCollectRequests(true).setAutoCollectExceptions(true).start();
    initialized = true;
    console.log("[AulAI] Application Insights inicializado");
  } catch (e) {
    console.warn("[AulAI] Application Insights no disponible:", e);
  }
}

export function trackException(error: Error, properties?: Record<string, string>) {
  if (!initialized) return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const appInsights = require("applicationinsights");
    appInsights.defaultClient?.trackException({ exception: error, properties });
  } catch {}
}

export function trackEvent(name: string, properties?: Record<string, string>) {
  if (!initialized) return;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const appInsights = require("applicationinsights");
    appInsights.defaultClient?.trackEvent({ name, properties });
  } catch {}
}
