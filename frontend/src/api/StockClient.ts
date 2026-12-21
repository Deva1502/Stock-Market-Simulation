import type { StockBasicDTO, StockFullDTO } from "../types/StockDTOs";

export async function fetchAllStocks(): Promise<StockBasicDTO[]> {
  const response = await fetch("/api/v1/stocks");
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as StockBasicDTO[];
}

export async function fetchFullStockByTicker(ticker: string): Promise<StockFullDTO> {
  const response = await fetch(`/api/v1/stocks/${encodeURIComponent(ticker)}?view=full`);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as StockFullDTO;
}
