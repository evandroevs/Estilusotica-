import { createClient } from "@supabase/supabase-js";
import { getWorkspaceHeader } from "./workspace";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !key) {
  console.error("Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env.local");
}

// A empresa ativa entra em cada request na hora em que ele sai — vale para
// PostgREST e para as Edge Functions. Quem precisa falar de OUTRA empresa
// (visão geral da agência) define o header no próprio request
// (`.setHeader("x-workspace-id", id)`), e ele é respeitado aqui.
function fetchComEmpresa(input, init = {}) {
  const headers = new Headers(init.headers ?? (input instanceof Request ? input.headers : undefined));
  if (!headers.has("x-workspace-id")) {
    const id = getWorkspaceHeader();
    if (id) headers.set("x-workspace-id", id);
  }
  return fetch(input, { ...init, headers });
}

export const supabase = createClient(url ?? "", key ?? "", {
  global: { fetch: fetchComEmpresa },
});
