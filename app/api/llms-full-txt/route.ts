import { generateLlmsFullTxt } from "@/lib/llms-txt";

export const dynamic = "force-static";

export async function GET() {
  return new Response(generateLlmsFullTxt(), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
