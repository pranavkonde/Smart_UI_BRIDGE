# Rootstock Smart-Bridge UI

Route optimizer UI for Rootstock bridging that compares **Flyover** and **PowPeg** and provides one unified flow for generating BTC deposit addresses.

This repo now uses a **server-side SDK architecture**:

- SDK calls run in Next.js API routes
- UI package calls API endpoints (`/api/bridge/quote`, `/api/bridge/deposit-address`)
- no mock address fallback
- real, explicit errors are returned when SDK/config/runtime cannot produce results

## Monorepo structure

- `packages/smart-bridge` - publishable component package (`@rootstock-kits/smart-bridge`)
- `apps/demo` - Next.js demo app with API routes and server-side SDK integration

## What changed (proper wiring)

### 1) Actual Flyover + PowPeg SDK initialization

Implemented in `apps/demo/lib/bridgeServer.ts`:

- Flyover:
  - dynamic runtime import of `@rsksmart/flyover-sdk`
  - `Flyover.createForNetwork(...)`
  - liquidity provider discovery + selection
  - real quote retrieval using `getQuotes(...)`
- PowPeg:
  - dynamic runtime import of `@rsksmart/powpeg-sdk`
  - `new PowPegSDK(...)` with env-based network/rpc/api config
  - real fee estimation using `estimatePegoutFees(...)`

### 2) Quote and address logic moved to Next.js API routes

- `apps/demo/app/api/bridge/quote/route.ts`
  - returns normalized quote comparison for both protocols
- `apps/demo/app/api/bridge/deposit-address/route.ts`
  - generates deposit address per selected protocol

### 3) Frontend package now consumes API endpoints

`packages/smart-bridge/src/quoteEngine.ts` now performs HTTP calls:

- `POST /api/bridge/quote`
- `POST /api/bridge/deposit-address`

No browser-side direct SDK calls, which avoids runtime/WASM issues in client bundles.

### 4) Real errors instead of mock strings

There is no `flyover_mock_*` / `powpeg_mock_*` fallback anymore.

When generation fails, API returns real errors, e.g.:

- missing required environment variables
- no available Flyover LP on configured network
- SDK quote/deposit address unavailable
- invalid request payload

## Environment configuration

Copy and edit:

```bash
cp apps/demo/.env.example apps/demo/.env.local
```

Required for Flyover:

- `BRIDGE_RSK_DESTINATION_ADDRESS` - destination RSK address for quote request
- `BRIDGE_RSK_REFUND_ADDRESS` - RSK refund address for quote request

Optional / configurable:

- `FLYOVER_NETWORK` - `Mainnet | Testnet | Development | Regtest` (default: `Testnet`)
- `POWPEG_NETWORK` - `MAIN | TEST` (default: `TEST`)
- `POWPEG_RPC_URL` - custom Rootstock RPC URL
- `POWPEG_API_URL` - custom PowPeg API URL
- `POWPEG_FROM_RSK_ADDRESS` - optional sender context for fee estimation
- `POWPEG_ETA_MINUTES` - UI ETA override for PowPeg (default: `210`)

## Local run

Install:

```bash
npm install
```

Run demo:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000)

## Build

Build all workspaces:

```bash
npm run build
```

Build package only:

```bash
npm run build -w @rootstock-kits/smart-bridge
```

## Package API

```ts
import { BridgeRoute } from "@rootstock-kits/smart-bridge";
```

Optional props:

- `amountBtc?: number`
- `apiBaseUrl?: string` (useful when API lives on another domain)
- `onDepositAddressGenerated?: ({ protocol, address }) => void`

## Notes

- Flyover deposit address generation is quote-based and provider-dependent.
- PowPeg address generation currently returns the federation address through SDK internals when available.
- If any protocol cannot produce an address, the API returns a real error response (HTTP 400 with `error` message), surfaced directly in UI.
