"use client";

import { useState } from "react";
import { BridgeRoute } from "@rootstock-kits/smart-bridge";

export default function Page() {
  const [eventLog, setEventLog] = useState<string[]>([]);

  return (
    <main
      style={{
        maxWidth: 1100,
        margin: "36px auto",
        padding: "0 16px 40px",
      }}
    >
      <h1 style={{ marginBottom: 8, fontSize: 42, letterSpacing: -0.8 }}>
        Rootstock <span style={{ color: "#ffb347" }}>Smart-Bridge</span>
      </h1>
      <p style={{ color: "#a7a7a7", marginTop: 0, marginBottom: 22 }}>
        One widget to compare and route between Flyover and PowPeg.
      </p>

      <BridgeRoute
        amountBtc={0.15}
        onDepositAddressGenerated={(payload) => {
          setEventLog((prev) => [
            `Address generated via ${payload.protocol}: ${payload.address}`,
            ...prev,
          ]);
        }}
      />

      <section
        style={{
          marginTop: 18,
          background: "#0c0c0c",
          border: "1px solid #2b2b2b",
          borderRadius: 14,
          padding: 12,
        }}
      >
        <h3 style={{ marginTop: 0, color: "#ffb347" }}>Event Log</h3>
        {eventLog.length === 0 ? (
          <p style={{ color: "#8f8f8f", marginBottom: 0 }}>No events yet.</p>
        ) : (
          <ul style={{ marginBottom: 0 }}>
            {eventLog.slice(0, 6).map((entry) => (
              <li key={entry}>{entry}</li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
