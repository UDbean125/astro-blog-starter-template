import { defineMiddleware } from "astro:middleware";

const COOKIE_NAME = "hh_auth";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30;

function makeToken(pw: string): string {
  let h = 0;
  const s = pw + ":huddle_sign";
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) - h) + s.charCodeAt(i);
    h = h & h;
  }
  return Math.abs(h).toString(36);
}

function loginHTML(err: string): string {
  const errBlock = err ? '<p style="color:#DC2626;font-size:0.85rem;margin-top:0.5rem">' + err + "</p>" : "";
  return [
    "<!DOCTYPE html><html><head>",
    '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
    "<title>Sign In</title>",
    "<style>",
    "*{margin:0;padding:0;box-sizing:border-box}",
    "body{font-family:system-ui,sans-serif;background:linear-gradient(135deg,#1a1033,#2d1b4e 40%,#4a2040 70%,#C75B3A);min-height:100vh;display:flex;align-items:center;justify-content:center}",
    ".c{background:#fff;border-radius:16px;padding:2.5rem;width:100%;max-width:400px;box-shadow:0 20px 60px rgba(0,0,0,.3)}",
    ".l{width:48px;height:48px;background:#1B4332;color:#C5A24D;border-radius:12px;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:1.4rem;margin-bottom:1.5rem}",
    "h1{font-size:1.5rem;color:#1A1A1A;margin-bottom:.25rem}",
    ".s{color:#6B7280;font-size:.9rem;margin-bottom:1.75rem}",
    "label{display:block;font-size:.85rem;font-weight:600;color:#374151;margin-bottom:.4rem}",
    "input{width:100%;padding:.75rem 1rem;font-size:1rem;border:2px solid #E5E7EB;border-radius:10px;outline:none}",
    "input:focus{border-color:#C75B3A}",
    "button{width:100%;padding:.85rem;margin-top:1.25rem;font-size:1rem;font-weight:600;color:#fff;background:#C75B3A;border:none;border-radius:999px;cursor:pointer}",
    "button:hover{background:#A84A2E}",
    ".f{text-align:center;margin-top:1.5rem;font-size:.75rem;color:#9CA3AF}",
    "</style></head><body>",
    '<div class="c">',
    '<div class="l">H</div>',
    "<h1>Hennigan&#39;s Huddle</h1>",
    '<p class="s">Private dashboard. Enter your password to continue.</p>',
    '<form method="POST" action="/__auth">',
    "<label>Password</label>",
    '<input type="password" name="password" placeholder="Enter password" autofocus required>',
    errBlock,
    "<button type=\"submit\">Sign In</button>",
    "</form>",
    '<p class="f">Hen Solutions LLC</p>',
    "</div></body></html>",
  ].join("\n");
}

export const onRequest = defineMiddleware(async (context, next) => {
  const url = new URL(context.request.url);
  const path = url.pathname;

  if (
    path.startsWith("/api/") ||
    path.startsWith("/_astro/") ||
    path.startsWith("/fonts/") ||
    path.endsWith(".xml") ||
    path.endsWith(".ico") ||
    path.endsWith(".png") ||
    path.endsWith(".svg") ||
    path.endsWith(".woff") ||
    path.endsWith(".css") ||
    path.endsWith(".js")
  ) {
    return next();
  }

  const runtime = (context.locals as any).runtime;
  const AUTH_PASSWORD = runtime?.env?.AUTH_PASSWORD as string | undefined;

  if (!AUTH_PASSWORD) {
    return next();
  }

  if (path === "/__auth" && context.request.method === "POST") {
    const form = await context.request.formData();
    const pw = (form.get("password") || "").toString();

    if (pw === AUTH_PASSWORD) {
      const token = makeToken(AUTH_PASSWORD);
      return new Response(null, {
        status: 302,
        headers: {
          Location: "/",
          "Set-Cookie": COOKIE_NAME + "=" + token + "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=" + COOKIE_MAX_AGE,
        },
      });
    }
    return new Response(loginHTML("Incorrect password."), {
      status: 401,
      headers: { "Content-Type": "text/html" },
    });
  }

  const ck = context.request.headers.get("Cookie") || "";
  const token = makeToken(AUTH_PASSWORD);
  const hasAuth = ck.split(";").some(function (c) {
    return c.trim().indexOf(COOKIE_NAME + "=" + token) === 0;
  });

  if (hasAuth) {
    return next();
  }

  return new Response(loginHTML(""), {
    status: 401,
    headers: { "Content-Type": "text/html" },
  });
});
