import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const body = await request.json();

  // TODO: Integrate Gemini AI for brain-dump processing
  return NextResponse.json({ message: "Brain dump endpoint", data: body });
}
