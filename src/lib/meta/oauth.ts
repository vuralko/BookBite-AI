const META_APP_ID = process.env.META_APP_ID || "";
const META_APP_SECRET = process.env.META_APP_SECRET || "";
const GRAPH_API_BASE = "https://graph.facebook.com/v21.0";

export function generateOAuthState(businessId: string): string {
  const payload = {
    businessId,
    timestamp: Date.now(),
    nonce: crypto.randomUUID(),
  };
  return Buffer.from(JSON.stringify(payload)).toString("base64url");
}

export function verifyOAuthState(
  state: string,
): { businessId: string; timestamp: number } | null {
  try {
    const decoded = Buffer.from(state, "base64url").toString("utf-8");
    const payload = JSON.parse(decoded);

    const age = Date.now() - payload.timestamp;
    if (age > 10 * 60 * 1000) {
      console.warn("[Meta OAuth] State expired");
      return null;
    }

    return { businessId: payload.businessId, timestamp: payload.timestamp };
  } catch {
    console.error("[Meta OAuth] Invalid state");
    return null;
  }
}

export async function exchangeCodeForToken(
  code: string,
  redirectUri: string,
): Promise<{
  accessToken: string;
  tokenType: string;
  expiresIn: number;
} | null> {
  const params = new URLSearchParams({
    client_id: META_APP_ID,
    client_secret: META_APP_SECRET,
    redirect_uri: redirectUri,
    code,
  });

  const response = await fetch(
    `${GRAPH_API_BASE}/oauth/access_token?${params}`,
  );

  if (!response.ok) {
    const error = await response.text();
    console.error("[Meta OAuth] Token exchange failed:", error);
    return null;
  }

  const data = await response.json();

  return {
    accessToken: data.access_token,
    tokenType: data.token_type || "bearer",
    expiresIn: data.expires_in || 0,
  };
}

export async function getConnectedPages(
  accessToken: string,
): Promise<
  Array<{
    id: string;
    name: string;
    accessToken: string;
    category: string;
  }>
> {
  const response = await fetch(
    `${GRAPH_API_BASE}/me/accounts?fields=id,name,access_token,category&access_token=${accessToken}`,
  );

  if (!response.ok) {
    const error = await response.text();
    console.error("[Meta OAuth] Failed to get pages:", error);
    return [];
  }

  const data = await response.json();
  return (data.data || []).map(
    (page: { id: string; name: string; access_token: string; category: string }) => ({
      id: page.id,
      name: page.name,
      accessToken: page.access_token,
      category: page.category,
    }),
  );
}

export async function subscribeWebhook(
  pageId: string,
  accessToken: string,
): Promise<boolean> {
  const response = await fetch(
    `${GRAPH_API_BASE}/${pageId}/subscribed_apps`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subscribed_fields: ["messages", "messaging_postbacks", "feed"],
        access_token: accessToken,
      }),
    },
  );

  if (!response.ok) {
    const error = await response.text();
    console.error("[Meta OAuth] Webhook subscription failed:", error);
    return false;
  }

  const data = await response.json();
  return data.success === true;
}
