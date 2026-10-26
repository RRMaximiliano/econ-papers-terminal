import { NextResponse, type NextRequest } from "next/server";
import paperIds from "@/generated/paper-ids.json";

const knownPaperIds = new Set(paperIds);

export function proxy(request: NextRequest) {
  try {
    const id = decodeURIComponent(request.nextUrl.pathname.split("/").at(-1) ?? "");
    if (knownPaperIds.has(id)) {
      return NextResponse.next();
    }
  } catch {
    // Malformed URL encoding is an unknown paper id.
  }

  // Respond before rendering so unknown ids cannot create paper ISR entries.
  return NextResponse.rewrite(new URL("/__unknown-paper", request.url));
}

export const config = {
  matcher: "/papers/:id",
};
