export interface StockBasicDTO {
  ticker: string;
  companyName: string;
  price: number;
}

export interface PriceRecordDTO {
  marketDate: string;
  stockPrice: number;
}

export interface NewsReleaseDTO {
  ticker: string;
  eventType: string;
  template: string;
  dateReleased: string;
}

export interface StockFullDTO extends StockBasicDTO {
  sector: string;
  marketCap: string;
  volatility: string;
  investorRating: string;
  priceRecords: PriceRecordDTO[];
  newsReleases: NewsReleaseDTO[];
}

export interface LiveStock extends StockBasicDTO {
  openPrice: number;
  prevPrice: number;
  change: number;
  changePct: number;
  history: number[];
}
