/**
 * Cloudflare Worker CORS bridge for GitHub Pages -> Google Apps Script.
 * Set Script Property / Worker secret GAS_URL to the deployed Apps Script /exec URL.
 * In Cloudflare: Settings > Variables > add secret GAS_URL.
 */
export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGIN || "*");
    const corsOrigin = allowed === "*" ? "*" : (origin === allowed ? origin : "null");
    const headers = {
      "Access-Control-Allow-Origin": corsOrigin,
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type,Authorization",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin"
    };
    if (request.method === "OPTIONS") return new Response(null,{status:204,headers});
    if (!env.GAS_URL) return new Response(JSON.stringify({ok:false,error:"GAS_URL secret is not configured"}),{status:500,headers:{...headers,"Content-Type":"application/json"}});
    const incoming = new URL(request.url);
    const target = new URL(env.GAS_URL);
    if (request.method === "GET") incoming.searchParams.forEach((v,k)=>target.searchParams.set(k,v));
    const init = {method:request.method,headers:{"Content-Type":"application/json"},redirect:"follow"};
    if (request.method === "POST") init.body = await request.text();
    try {
      const upstream = await fetch(target.toString(),init);
      const body = await upstream.text();
      return new Response(body,{status:upstream.status,headers:{...headers,"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
    } catch(e) {
      return new Response(JSON.stringify({ok:false,error:"Backend request failed: "+e.message}),{status:502,headers:{...headers,"Content-Type":"application/json"}});
    }
  }
};
