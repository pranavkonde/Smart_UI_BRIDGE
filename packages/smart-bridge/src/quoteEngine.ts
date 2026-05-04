import type { BridgeProtocol, RouteResult } from "./types";

function buildApiUrl(path: string, apiBaseUrl?: string): string {
  const base = apiBaseUrl?.replace(/\/$/, "") ?? "";
  return `${base}${path}`;
}

async function parseApiResponse<T>(response: Response): Promise<T> {
  const payload = (await response.json()) as T & { error?: string };
  if (!response.ok) {
    throw new Error(payload.error ?? "Bridge API request failed");
  }
  return payload;
}

export async function getBridgeRoutes(amountBtc: number, apiBaseUrl?: string): Promise<RouteResult> {
  const response = await fetch(buildApiUrl("/api/bridge/quote", apiBaseUrl), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ amountBtc }),
  });
  return parseApiResponse<RouteResult>(response);
}

export async function createBridgeDepositAddress(
  protocol: BridgeProtocol,
  amountBtc: number,
  apiBaseUrl?: string,
): Promise<string> {
  const response = await fetch(buildApiUrl("/api/bridge/deposit-address", apiBaseUrl), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ protocol, amountBtc }),
  });

  const payload = await parseApiResponse<{ address: string }>(response);
  return payload.address;
}
