import type { IndexFundDTO } from "../types/FundDTOs";

export async function fetchAllFunds(): Promise<IndexFundDTO[]> {
  const response = await fetch("/api/v1/funds");
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as IndexFundDTO[];
}
