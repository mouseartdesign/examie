import { createAuthClient } from "@neon/auth";
import { BetterAuthReactAdapter } from "@neon/auth/react/adapters";

const authUrl = import.meta.env.VITE_NEON_AUTH_URL;
const apiUrl = import.meta.env.VITE_NEON_API_URL;

if (!authUrl) console.warn("VITE_NEON_AUTH_URL is not configured");
if (!apiUrl) console.warn("VITE_NEON_API_URL is not configured");

export const authClient = createAuthClient(authUrl, {
  adapter: BetterAuthReactAdapter(),
});

async function getAuthToken() {
  let lastError: string | undefined;
  let sessionToken: string | undefined;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const { data, error } = await authClient.token({
      fetchOptions: { cache: "no-store" },
    });
    if (data?.token) return data.token;
    lastError = error?.message;

    if (attempt < 2) {
      const session = await authClient.getSession({ fetchOptions: { cache: "no-store" } });
      sessionToken = session.data?.session?.token;
      await new Promise((resolve) => setTimeout(resolve, 150 * (attempt + 1)));
    }
  }

  if (sessionToken) return sessionToken;
  throw new Error(lastError || "Your session has expired. Please sign in again.");
}

export async function apiFetch(path: string, init?: RequestInit) {
  const token = await getAuthToken();
  const response = await fetch(new URL(path.replace(/^\//, ""), apiUrl), {
    ...init,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...init?.headers,
    },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${response.status})`);
  }
  return response.json();
}

export async function publicApiFetch(path: string, init?: RequestInit) {
  const response = await fetch(new URL(path.replace(/^\//, ""), apiUrl), {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${response.status})`);
  }
  return response.json();
}
