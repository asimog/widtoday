/** Says only that the server can be reached. It asks for nothing and tells nothing. */
export function GET() {
  return new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
}
