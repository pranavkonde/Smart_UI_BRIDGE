export type BridgeProtocol = "flyover" | "powpeg";

export interface QuoteRequest {
  amountBtc: number;
}

export interface RouteQuote {
  protocol: BridgeProtocol;
  label: string;
  etaMinutes: number;
  feeBtc: number;
  totalCostBtc: number;
  details?: string;
}

export interface ProtocolAdapter {
  getQuote(request: QuoteRequest): Promise<RouteQuote>;
  createDepositAddress(amountBtc: number): Promise<string>;
}

export interface RouteResult {
  routes: RouteQuote[];
  recommended: BridgeProtocol;
}

export interface BridgeRouteProps {
  amountBtc?: number;
  apiBaseUrl?: string;
  onDepositAddressGenerated?: (payload: {
    protocol: BridgeProtocol;
    address: string;
  }) => void;
}
