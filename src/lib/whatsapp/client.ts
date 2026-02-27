const GRAPH_API_BASE = "https://graph.facebook.com/v21.0";

interface WhatsAppResponse {
  messaging_product: string;
  contacts?: { input: string; wa_id: string }[];
  messages?: { id: string }[];
  error?: {
    message: string;
    type: string;
    code: number;
    fbtrace_id: string;
  };
}

export async function sendTextMessage(
  phoneNumberId: string,
  accessToken: string,
  to: string,
  text: string,
): Promise<WhatsAppResponse> {
  const url = `${GRAPH_API_BASE}/${phoneNumberId}/messages`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "text",
      text: { preview_url: false, body: text },
    }),
  });

  const data: WhatsAppResponse = await response.json();

  if (!response.ok) {
    console.error("[WhatsApp] Send text failed:", data.error);
    throw new Error(
      data.error?.message || `WhatsApp API error: ${response.status}`,
    );
  }

  return data;
}

export async function sendTemplateMessage(
  phoneNumberId: string,
  accessToken: string,
  to: string,
  templateName: string,
  components?: Array<{
    type: string;
    parameters: Array<{
      type: string;
      text?: string;
      currency?: { fallback_value: string; code: string; amount_1000: number };
      date_time?: { fallback_value: string };
    }>;
  }>,
  languageCode = "en",
): Promise<WhatsAppResponse> {
  const url = `${GRAPH_API_BASE}/${phoneNumberId}/messages`;

  const template: Record<string, unknown> = {
    name: templateName,
    language: { code: languageCode },
  };

  if (components && components.length > 0) {
    template.components = components;
  }

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "template",
      template,
    }),
  });

  const data: WhatsAppResponse = await response.json();

  if (!response.ok) {
    console.error("[WhatsApp] Send template failed:", data.error);
    throw new Error(
      data.error?.message || `WhatsApp API error: ${response.status}`,
    );
  }

  return data;
}
