import { useEffect, useMemo, useState } from "react";
import { createBridgeDepositAddress, getBridgeRoutes } from "./quoteEngine";
import type { BridgeProtocol, BridgeRouteProps, RouteQuote } from "./types";

function toBtc(value: number): string {
  return `${value.toFixed(8)} BTC`;
}

export function BridgeRoute({
  amountBtc = 0.1,
  apiBaseUrl,
  onDepositAddressGenerated,
}: BridgeRouteProps) {
  const [amount, setAmount] = useState(amountBtc);
  const [routes, setRoutes] = useState<RouteQuote[]>([]);
  const [recommended, setRecommended] = useState<BridgeProtocol>("flyover");
  const [selectedProtocol, setSelectedProtocol] = useState<BridgeProtocol | null>(null);
  const [address, setAddress] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    setLoading(true);
    setError("");

    getBridgeRoutes(amount, apiBaseUrl)
      .then((result) => {
        setRoutes(result.routes);
        setRecommended(result.recommended);
        setSelectedProtocol(result.recommended);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Failed to fetch bridge routes");
      })
      .finally(() => setLoading(false));
  }, [amount, apiBaseUrl]);

  const fastest = useMemo(
    () =>
      routes.reduce<RouteQuote | null>(
        (best, current) => (!best || current.etaMinutes < best.etaMinutes ? current : best),
        null,
      )?.protocol,
    [routes],
  );

  const cheapest = useMemo(
    () =>
      routes.reduce<RouteQuote | null>(
        (best, current) => (!best || current.feeBtc < best.feeBtc ? current : best),
        null,
      )?.protocol,
    [routes],
  );

  async function onGenerateAddress() {
    if (!selectedProtocol) {
      return;
    }
    setLoading(true);
    setError("");
    try {
      const nextAddress = await createBridgeDepositAddress(selectedProtocol, amount, apiBaseUrl);
      setAddress(nextAddress);
      onDepositAddressGenerated?.({ protocol: selectedProtocol, address: nextAddress });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to generate deposit address");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      style={{
        border: "1px solid #2a2a2a",
        borderRadius: 24,
        padding: 24,
        maxWidth: 980,
        margin: "0 auto",
        background:
          "radial-gradient(1200px 380px at 50% -30%, rgba(255,175,32,0.16), transparent 65%), #090909",
        color: "#f5f5f5",
        boxShadow: "0 20px 60px rgba(0,0,0,0.45)",
      }}
    >
      <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 10 }}>
        <span
          style={{
            color: "#ffb347",
            border: "1px solid #523101",
            background: "rgba(255,175,32,0.14)",
            borderRadius: 999,
            padding: "5px 12px",
            fontSize: 12,
            letterSpacing: 0.2,
          }}
        >
          ROOTSTOCK SMART BRIDGE
        </span>
      </div>
      <h2 style={{ margin: 0, fontSize: 34, lineHeight: 1.06 }}>
        Bitcoin <span style={{ color: "#ffb347" }}>Bridging</span> Simplified
      </h2>
      <p style={{ color: "#b6b6b6", marginBottom: 18 }}>
        Compare Flyover and PowPeg, then continue with one unified deposit flow.
      </p>

      <label style={{ display: "block", marginBottom: 12, color: "#e8e8e8", fontSize: 13 }}>
        BTC Amount to Bridge
        <input
          type="number"
          min={0.0001}
          step={0.0001}
          value={amount}
          onChange={(e) => setAmount(Number(e.target.value))}
          style={{
            display: "block",
            marginTop: 8,
            padding: "11px 12px",
            width: 260,
            borderRadius: 999,
            border: "1px solid #3c3c3c",
            background: "#101010",
            color: "#f5f5f5",
            outline: "none",
          }}
        />
      </label>

      {loading && routes.length === 0 && <p style={{ color: "#b6b6b6" }}>Loading routes...</p>}
      {error && <p style={{ color: "#ff8e8e" }}>{error}</p>}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))",
          gap: 12,
          marginTop: 10,
        }}
      >
        {routes.map((route) => {
          const isSelected = selectedProtocol === route.protocol;
          return (
            <button
              key={route.protocol}
              type="button"
              onClick={() => setSelectedProtocol(route.protocol)}
              style={{
                border: isSelected ? "2px solid #2563eb" : "1px solid #d1d5db",
                borderRadius: 14,
                padding: 14,
                textAlign: "left",
                background: isSelected ? "rgba(255,175,32,0.08)" : "#111111",
                borderColor: isSelected ? "#ffb347" : "#2f2f2f",
                color: "#f5f5f5",
                cursor: "pointer",
              }}
            >
              <strong>{route.label}</strong>
              <p style={{ margin: "8px 0 0", color: "#d2d2d2" }}>ETA: ~{route.etaMinutes} minutes</p>
              <p style={{ margin: "4px 0 0", color: "#d2d2d2" }}>Fee: {toBtc(route.feeBtc)}</p>
              <p style={{ margin: "4px 0 0", color: "#f7f7f7" }}>Total: {toBtc(route.totalCostBtc)}</p>
              <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                {recommended === route.protocol && <Tag text="Recommended" tone="#ffb347" />}
                {fastest === route.protocol && <Tag text="Fastest" tone="#66f4c8" />}
                {cheapest === route.protocol && <Tag text="Best Value" tone="#e19bff" />}
              </div>
            </button>
          );
        })}
      </div>

      <div style={{ marginTop: 16 }}>
        <button
          type="button"
          disabled={!selectedProtocol || loading}
          onClick={onGenerateAddress}
          style={{
            padding: "12px 18px",
            borderRadius: 999,
            border: "1px solid #ffb347",
            background: "#ffb347",
            color: "#101010",
            fontWeight: 700,
          }}
        >
          Generate BTC Deposit Address →
        </button>
      </div>

      {address && (
        <div
          style={{
            marginTop: 14,
            background: "#101010",
            border: "1px solid #2f2f2f",
            padding: 12,
            borderRadius: 12,
          }}
        >
          <p style={{ margin: 0 }}>
            <strong>Protocol:</strong> {selectedProtocol}
          </p>
          <p style={{ margin: "4px 0 0" }}>
            <strong>Deposit Address:</strong> {address}
          </p>
        </div>
      )}
    </section>
  );
}

function Tag({ text, tone }: { text: string; tone: string }) {
  return (
    <span
      style={{
        border: `1px solid ${tone}`,
        color: tone,
        borderRadius: 999,
        background: "rgba(255,255,255,0.03)",
        padding: "3px 9px",
        fontSize: 12,
      }}
    >
      {text}
    </span>
  );
}
