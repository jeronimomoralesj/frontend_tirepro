/**
 * Retired fleet workspace. Keep existing bookmarks and preserve an explicit
 * locale without rendering or loading the former Analyst page at all.
 */
export function GET(request: Request) {
  const lang = new URL(request.url).searchParams.get("lang");
  const location = lang === "en" || lang === "es" ? `/dashboard/resumen?lang=${lang}` : "/dashboard/resumen";
  return new Response(null, {
    status: 307,
    headers: { Location: location, "Cache-Control": "no-store" },
  });
}
