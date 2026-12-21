import type { MarketStateDTO } from "../types/MarketDTOs";
import type { StockBasicDTO } from "../types/StockDTOs";

export interface MarketStreamPayload {
  timestamp: number;
  market: MarketStateDTO;
  stocks: StockBasicDTO[];
}

export function subscribeMarketStream(
  onPayload: (payload: MarketStreamPayload) => void,
  onError?: (error: Event) => void
): () => void {
  const eventSource = new EventSource("/api/v1/market/stream");

  const handleUpdate = (event: MessageEvent<string>) => {
    try {
      onPayload(JSON.parse(event.data) as MarketStreamPayload);
    } catch {
      // Ignore malformed server-sent events.
    }
  };

  eventSource.addEventListener("market-update", handleUpdate as EventListener);
  eventSource.onerror = (event) => onError?.(event);

  return () => {
    eventSource.removeEventListener("market-update", handleUpdate as EventListener);
    eventSource.close();
  };
}
