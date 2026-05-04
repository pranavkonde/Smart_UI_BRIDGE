type BridgeProtocol = "flyover" | "powpeg";

type RouteQuote = {
  protocol: BridgeProtocol;
  label: string;
  etaMinutes: number;
  feeBtc: number;
  totalCostBtc: number;
  details?: string;
};

type RouteResult = {
  routes: RouteQuote[];
  recommended: BridgeProtocol;
};

function satsToBtcNumber(sats: bigint): number {
  return Number(sats) / 1e8;
}

function btcToSats(amountBtc: number): bigint {
  return BigInt(Math.round(amountBtc * 1e8));
}

function readRequiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

async function importFlyoverSdk() {
  const dynamicImport = new Function("m", "return import(m)") as (
    moduleName: string,
  ) => Promise<unknown>;
  return (await dynamicImport("@rsksmart/flyover-sdk")) as {
    Flyover: new (config: {
      network: "Mainnet" | "Testnet" | "Development" | "Regtest";
      captchaTokenResolver: () => Promise<string>;
      rskConnection?: unknown;
      disableChecksum?: boolean;
    }) => {
      getLiquidityProviders: () => Promise<Array<{ status: boolean }>>;
      useLiquidityProvider: (provider: { status: boolean }) => void;
      getQuotes: (request: {
        callContractArguments: string;
        callEoaOrContractAddress: string;
        rskRefundAddress: string;
        valueToTransfer: bigint;
      }) => Promise<
        Array<{
          quote: {
            callFee: bigint;
            gasFee: bigint;
            productFeeAmount: bigint;
            timeForDeposit: number;
            lpCallTime: number;
          };
          quoteHash: string;
        }>
      >;
      acceptQuote: (quote: { quoteHash: string }) => Promise<{ bitcoinDepositAddressHash: string }>;
      getPeginStatus: (quoteHash: string) => Promise<{
        status: { depositAddress?: string };
      }>;
    };
  };
}

async function importPowpegSdk() {
  const dynamicImport = new Function("m", "return import(m)") as (
    moduleName: string,
  ) => Promise<unknown>;
  return (await dynamicImport("@rsksmart/powpeg-sdk")) as {
    PowPegSDK: new (
      signer: null,
      bitcoinDataSource: null,
      network: "MAIN" | "TEST",
      rpcProviderUrl?: string,
      apiUrl?: string,
    ) => {
      estimatePegoutFees: (
        amount: string,
        fromAddress?: string,
      ) => Promise<{ rootstockFee: bigint; bitcoinFee: bigint }>;
      bridge?: {
        getFederationAddress?: () => Promise<string>;
      };
    };
  };
}

async function getFlyoverClient() {
  const { Flyover } = await importFlyoverSdk();
  const bridgesCore = (await new Function("m", "return import(m)")(
    "@rsksmart/bridges-core-sdk",
  )) as {
    BlockchainReadOnlyConnection: {
      createUsingRpc: (url: string) => Promise<unknown>;
    };
    isRskAddress: (address: string) => boolean;
    rskChecksum: (address: string, chainId: 30 | 31 | 33) => string;
  };

  const network = (process.env.FLYOVER_NETWORK ?? "Testnet") as
    | "Mainnet"
    | "Testnet"
    | "Development"
    | "Regtest";

  const defaultRpcByNetwork: Record<typeof network, string> = {
    Mainnet: "https://public-node.rsk.co",
    Testnet: "https://public-node.testnet.rsk.co",
    Development: "https://public-node.testnet.rsk.co",
    Regtest: "https://public-node.testnet.rsk.co",
  };

  const flyoverRpcUrl =
    process.env.FLYOVER_RSK_RPC_URL?.trim() || defaultRpcByNetwork[network];
  const rskConnection =
    await bridgesCore.BlockchainReadOnlyConnection.createUsingRpc(flyoverRpcUrl);

  const client = new Flyover({
    network,
    captchaTokenResolver: async () => "",
    rskConnection,
    disableChecksum: true,
  });
  const providers = await client.getLiquidityProviders();
  const activeProvider = providers.find((provider) => provider.status) ?? providers[0];

  if (!activeProvider) {
    throw new Error(`No active Flyover liquidity provider found for network ${network}`);
  }

  client.useLiquidityProvider(activeProvider);
  return { client, network, bridgesCore };
}

function getPowpegClientConfig() {
  const network = (process.env.POWPEG_NETWORK ?? "TEST") as "MAIN" | "TEST";
  const rpcUrl =
    process.env.POWPEG_RPC_URL?.trim() ||
    (network === "MAIN" ? "https://public-node.rsk.co" : "https://public-node.testnet.rsk.co");
  const apiUrl = process.env.POWPEG_API_URL?.trim() || undefined;
  return { network, rpcUrl, apiUrl };
}

async function getPowpegClient() {
  const { PowPegSDK } = await importPowpegSdk();
  const { network, rpcUrl, apiUrl } = getPowpegClientConfig();
  return new PowPegSDK(null, null, network, rpcUrl, apiUrl);
}

export async function getRoutesFromSdks(amountBtc: number): Promise<RouteResult> {
  if (!Number.isFinite(amountBtc) || amountBtc <= 0) {
    throw new Error("amountBtc must be greater than zero");
  }

  const flyoverPromise = (async (): Promise<RouteQuote> => {
    const { client: flyover, network, bridgesCore } = await getFlyoverClient();
    const chainId: 30 | 31 | 33 = network === "Mainnet" ? 30 : network === "Regtest" ? 33 : 31;
    const destinationRaw = readRequiredEnv("BRIDGE_RSK_DESTINATION_ADDRESS");
    const refundRaw = readRequiredEnv("BRIDGE_RSK_REFUND_ADDRESS");
    if (!bridgesCore.isRskAddress(destinationRaw) || !bridgesCore.isRskAddress(refundRaw)) {
      throw new Error("BRIDGE_RSK_DESTINATION_ADDRESS and BRIDGE_RSK_REFUND_ADDRESS must be valid RSK addresses");
    }
    const destinationAddress = bridgesCore.rskChecksum(destinationRaw, chainId);
    const refundAddress = bridgesCore.rskChecksum(refundRaw, chainId);

    const valueToTransfer = btcToSats(amountBtc);
    const quotes = await flyover.getQuotes({
      callContractArguments: "0x",
      callEoaOrContractAddress: destinationAddress,
      rskRefundAddress: refundAddress,
      valueToTransfer,
    });

    const selected = quotes[0];
    if (!selected) {
      throw new Error("Flyover did not return any quote");
    }

    const feeSats =
      selected.quote.callFee + selected.quote.gasFee + selected.quote.productFeeAmount;
    const feeBtc = Number(satsToBtcNumber(feeSats).toFixed(8));
    const etaMinutes = Math.ceil((selected.quote.timeForDeposit + selected.quote.lpCallTime) / 60);

    return {
      protocol: "flyover",
      label: "Flyover",
      etaMinutes,
      feeBtc,
      totalCostBtc: Number((amountBtc + feeBtc).toFixed(8)),
      details: "Quoted from Flyover LP",
    };
  })();

  const powpegPromise = (async (): Promise<RouteQuote> => {
    const powpeg = await getPowpegClient();
    const fromAddress = process.env.POWPEG_FROM_RSK_ADDRESS?.trim() || undefined;
    const fees = await powpeg.estimatePegoutFees(amountBtc.toString(), fromAddress);
    // PowPeg fees come in different base units:
    // - bitcoinFee: satoshis
    // - rootstockFee: wei (RBTC)
    const bitcoinFeeBtc = Number(fees.bitcoinFee) / 1e8;
    const rootstockFeeBtc = Number(fees.rootstockFee) / 1e18;
    const feeBtc = Number((bitcoinFeeBtc + rootstockFeeBtc).toFixed(8));
    const etaMinutes = Number(process.env.POWPEG_ETA_MINUTES ?? 210);

    return {
      protocol: "powpeg",
      label: "PowPeg",
      etaMinutes,
      feeBtc,
      totalCostBtc: Number((amountBtc + feeBtc).toFixed(8)),
      details: "Fee estimation from PowPeg SDK",
    };
  })();

  const [flyoverResult, powpegResult] = await Promise.allSettled([flyoverPromise, powpegPromise]);

  const routes: RouteQuote[] = [];
  const errors: string[] = [];

  if (flyoverResult.status === "fulfilled") {
    routes.push(flyoverResult.value);
  } else {
    errors.push(`Flyover: ${flyoverResult.reason instanceof Error ? flyoverResult.reason.message : "quote failed"}`);
  }

  if (powpegResult.status === "fulfilled") {
    routes.push(powpegResult.value);
  } else {
    errors.push(`PowPeg: ${powpegResult.reason instanceof Error ? powpegResult.reason.message : "quote failed"}`);
  }

  if (routes.length === 0) {
    throw new Error(errors.join(" | "));
  }

  const hasFlyover = routes.some((route) => route.protocol === "flyover");
  const hasPowpeg = routes.some((route) => route.protocol === "powpeg");
  const recommended: BridgeProtocol =
    hasFlyover && hasPowpeg ? (amountBtc < 1 ? "flyover" : "powpeg") : routes[0].protocol;

  return { routes, recommended };
}

export async function generateDepositAddress(
  protocol: BridgeProtocol,
  amountBtc: number,
): Promise<string> {
  if (protocol === "flyover") {
    const { client: flyover, network, bridgesCore } = await getFlyoverClient();
    const chainId: 30 | 31 | 33 = network === "Mainnet" ? 30 : network === "Regtest" ? 33 : 31;
    const destinationRaw = readRequiredEnv("BRIDGE_RSK_DESTINATION_ADDRESS");
    const refundRaw = readRequiredEnv("BRIDGE_RSK_REFUND_ADDRESS");
    if (!bridgesCore.isRskAddress(destinationRaw) || !bridgesCore.isRskAddress(refundRaw)) {
      throw new Error("BRIDGE_RSK_DESTINATION_ADDRESS and BRIDGE_RSK_REFUND_ADDRESS must be valid RSK addresses");
    }
    const destinationAddress = bridgesCore.rskChecksum(destinationRaw, chainId);
    const refundAddress = bridgesCore.rskChecksum(refundRaw, chainId);

    const quotes = await flyover.getQuotes({
      callContractArguments: "0x",
      callEoaOrContractAddress: destinationAddress,
      rskRefundAddress: refundAddress,
      valueToTransfer: btcToSats(amountBtc),
    });
    const selected = quotes[0];
    if (!selected) {
      throw new Error("Flyover did not return any quote for deposit address generation");
    }

    await flyover.acceptQuote(selected);
    const status = await flyover.getPeginStatus(selected.quoteHash);
    const depositAddress = status.status.depositAddress;
    if (!depositAddress) {
      throw new Error("Flyover quote accepted but deposit address is unavailable");
    }
    return depositAddress;
  }

  const powpeg = await getPowpegClient();
  const federationAddress = await powpeg.bridge?.getFederationAddress?.();
  if (!federationAddress) {
    throw new Error(
      "PowPeg SDK could not provide federation address. Check POWPEG_NETWORK/POWPEG_RPC_URL/POWPEG_API_URL configuration.",
    );
  }
  return federationAddress;
}
