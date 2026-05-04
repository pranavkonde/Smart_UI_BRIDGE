import { NextResponse } from "next/server";
import { getRoutesFromSdks } from "../../../../lib/bridgeServer";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { amountBtc?: number };
    const amountBtc = Number(body.amountBtc);
    const result = await getRoutesFromSdks(amountBtc);
    return NextResponse.json(result);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to fetch bridge quotes";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
