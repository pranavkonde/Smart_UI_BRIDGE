import { NextResponse } from "next/server";
import { generateDepositAddress } from "../../../../lib/bridgeServer";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      protocol?: "flyover" | "powpeg";
      amountBtc?: number;
    };
    const protocol = body.protocol;
    const amountBtc = Number(body.amountBtc);

    if (!protocol || (protocol !== "flyover" && protocol !== "powpeg")) {
      return NextResponse.json({ error: "protocol must be 'flyover' or 'powpeg'" }, { status: 400 });
    }
    if (!Number.isFinite(amountBtc) || amountBtc <= 0) {
      return NextResponse.json({ error: "amountBtc must be greater than zero" }, { status: 400 });
    }

    const address = await generateDepositAddress(protocol, amountBtc);
    return NextResponse.json({ address });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Failed to generate deposit address";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
