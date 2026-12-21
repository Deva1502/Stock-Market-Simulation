import type { MarketStateDTO } from "../types/MarketDTOs";

export async function fetchMarketState(): Promise<MarketStateDTO> {
  const response = await fetch("/api/v1/market");
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as MarketStateDTO;
}

export async function fetchPauseMarket(): Promise<MarketStateDTO> {
  const response = await fetch("/api/v1/market/pause", { method: "PUT" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as MarketStateDTO;
}

export async function fetchResumeMarket(): Promise<MarketStateDTO> {
  const response = await fetch("/api/v1/market/resume", { method: "PUT" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as MarketStateDTO;
}

export async function fetchUpdateInterval(interval: number): Promise<MarketStateDTO> {
  const response = await fetch(`/api/v1/market/interval?millis=${interval}`, {
    method: "PUT",
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as MarketStateDTO;
}
