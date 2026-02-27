import { NextRequest, NextResponse } from "next/server";
import { createWebhookClient } from "@/lib/supabase/webhook";
import { sendTextMessage } from "@/lib/whatsapp/client";

const META_APP_SECRET = process.env.META_APP_SECRET || "";

async function verifySignature(
  request: NextRequest,
  rawBody: string,
): Promise<boolean> {
  const signature = request.headers.get("x-hub-signature-256");
  if (!signature || !META_APP_SECRET) return false;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(META_APP_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(rawBody));
  const digest = Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return signature === `sha256=${digest}`;
}

async function getOrCreateChatCustomer(
  supabase: ReturnType<typeof createWebhookClient>,
  businessId: string,
  platformType: "whatsapp" | "instagram",
  platformUserId: string,
  customerName?: string,
) {
  const { data: existing } = await supabase
    .from("chat_customers")
    .select("*")
    .eq("business_id", businessId)
    .eq("platform_type", platformType)
    .eq("platform_user_id", platformUserId)
    .single();

  if (existing) return existing;

  const { data: created, error } = await supabase
    .from("chat_customers")
    .insert({
      business_id: businessId,
      platform_type: platformType,
      platform_user_id: platformUserId,
      name: customerName || null,
      preferences: {},
      total_bookings: 0,
      total_spent: 0,
      churn_risk_score: 0,
    })
    .select()
    .single();

  if (error) throw error;
  return created!;
}

async function getOrCreateConversation(
  supabase: ReturnType<typeof createWebhookClient>,
  customerId: string,
  businessId: string,
  platform: "whatsapp" | "instagram",
) {
  const { data: existing } = await supabase
    .from("conversations")
    .select("*")
    .eq("customer_id", customerId)
    .eq("business_id", businessId)
    .eq("platform", platform)
    .eq("status", "active")
    .single();

  if (existing) return existing;

  const { data: created, error } = await supabase
    .from("conversations")
    .insert({
      customer_id: customerId,
      business_id: businessId,
      platform,
      status: "active",
      auto_mode: true,
      last_message_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (error) throw error;
  return created!;
}

async function sendInstagramReply(
  pageId: string,
  accessToken: string,
  recipientId: string,
  text: string,
) {
  const res = await fetch(
    `https://graph.facebook.com/v21.0/${pageId}/messages`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recipient: { id: recipientId },
        message: { text },
        access_token: accessToken,
      }),
    },
  );
  if (!res.ok) {
    const err = await res.text();
    console.error("[Instagram] Send failed:", err);
  }
}

async function getPlatformCredentials(
  supabase: ReturnType<typeof createWebhookClient>,
  businessId: string,
  platformType: "whatsapp" | "instagram",
) {
  const { data } = await supabase
    .from("messaging_platforms")
    .select("platform_details")
    .eq("business_id", businessId)
    .eq("platform_type", platformType)
    .eq("is_connected", true)
    .single();

  if (!data) return null;

  const details = data.platform_details as Record<string, string>;
  return details;
}

type RouteContext = { params: Promise<{ platform: string; businessId: string }> };

export async function GET(request: NextRequest, context: RouteContext) {
  const { searchParams } = request.nextUrl;
  const mode = searchParams.get("hub.mode");
  const challenge = searchParams.get("hub.challenge");
  const verifyToken = searchParams.get("hub.verify_token");

  const expectedToken = process.env.WEBHOOK_VERIFY_TOKEN;

  if (mode === "subscribe" && verifyToken === expectedToken) {
    console.log("[Webhook] Verification successful");
    return new NextResponse(challenge, { status: 200 });
  }

  return NextResponse.json({ error: "Verification failed" }, { status: 403 });
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { platform, businessId } = await context.params;
  const rawBody = await request.text();

  if (META_APP_SECRET) {
    const valid = await verifySignature(request, rawBody);
    if (!valid) {
      console.error("[Webhook] Invalid signature");
      return NextResponse.json(
        { error: "Invalid signature" },
        { status: 401 },
      );
    }
  }

  const body = JSON.parse(rawBody);
  const supabase = createWebhookClient();
  const platformType = platform as "whatsapp" | "instagram";

  try {
    if (platformType === "whatsapp") {
      await handleWhatsAppMessage(supabase, businessId, body);
    } else if (platformType === "instagram") {
      await handleInstagramMessage(supabase, businessId, body);
    }
  } catch (err) {
    console.error(`[Webhook] Error processing ${platform} message:`, err);
  }

  return NextResponse.json({ success: true }, { status: 200 });
}

async function handleWhatsAppMessage(
  supabase: ReturnType<typeof createWebhookClient>,
  businessId: string,
  body: any,
) {
  const entries = body.entry || [];
  for (const entry of entries) {
    const changes = entry.changes || [];
    for (const change of changes) {
      if (change.field !== "messages") continue;
      const value = change.value;
      const messages = value.messages || [];
      const contacts = value.contacts || [];
      const metadata = value.metadata || {};

      for (const message of messages) {
        if (message.type !== "text") continue;

        const customerPhone = message.from;
        const messageText = message.text?.body || "";
        const contactName = contacts[0]?.profile?.name || customerPhone;
        const phoneNumberId = metadata.phone_number_id;

        const customer = await getOrCreateChatCustomer(
          supabase,
          businessId,
          "whatsapp",
          customerPhone,
          contactName,
        );

        const conversation = await getOrCreateConversation(
          supabase,
          customer.id,
          businessId,
          "whatsapp",
        );

        await supabase.from("chat_messages").insert({
          customer_id: customer.id,
          business_id: businessId,
          content: messageText,
          is_from_business: false,
          platform_type: "whatsapp",
        });

        await supabase
          .from("conversations")
          .update({ last_message_at: new Date().toISOString() })
          .eq("id", conversation.id);

        if (conversation.auto_mode) {
          try {
            const { processMessageWithAI } = await import("@/lib/ai/agent");
            const aiResult = await processMessageWithAI({
              businessId,
              customerId: customer.id,
              conversationId: conversation.id,
              message: messageText,
              platform: "whatsapp",
            });

            if (aiResult.bookingConfirmed && aiResult.bookingData) {
              const { createReservationFromBooking } = await import(
                "@/lib/ai/reservation-handler"
              );
              await createReservationFromBooking(
                supabase,
                businessId,
                customer.id,
                aiResult.bookingData,
              );
            }

            const responseText =
              aiResult.response || "Thank you for your message!";

            const creds = await getPlatformCredentials(
              supabase,
              businessId,
              "whatsapp",
            );
            if (creds?.phone_number_id && creds?.access_token) {
              await sendTextMessage(
                creds.phone_number_id,
                creds.access_token,
                customerPhone,
                responseText,
              );
            }

            await supabase.from("chat_messages").insert({
              customer_id: customer.id,
              business_id: businessId,
              content: responseText,
              is_from_business: true,
              platform_type: "whatsapp",
            });
          } catch (aiError) {
            console.error("[Webhook] AI processing failed:", aiError);
            const fallback =
              "Thanks for reaching out! A team member will respond shortly.";
            const creds = await getPlatformCredentials(
              supabase,
              businessId,
              "whatsapp",
            );
            if (creds?.phone_number_id && creds?.access_token) {
              await sendTextMessage(
                creds.phone_number_id,
                creds.access_token,
                customerPhone,
                fallback,
              );
            }
            await supabase.from("chat_messages").insert({
              customer_id: customer.id,
              business_id: businessId,
              content: fallback,
              is_from_business: true,
              platform_type: "whatsapp",
            });
          }
        }
      }
    }
  }
}

async function handleInstagramMessage(
  supabase: ReturnType<typeof createWebhookClient>,
  businessId: string,
  body: any,
) {
  const entries = body.entry || [];
  for (const entry of entries) {
    const messaging = entry.messaging || [];
    for (const event of messaging) {
      if (!event.message?.text) continue;

      const senderId = event.sender?.id;
      const messageText = event.message.text;

      if (!senderId) continue;

      const customer = await getOrCreateChatCustomer(
        supabase,
        businessId,
        "instagram",
        senderId,
      );

      const conversation = await getOrCreateConversation(
        supabase,
        customer.id,
        businessId,
        "instagram",
      );

      await supabase.from("chat_messages").insert({
        customer_id: customer.id,
        business_id: businessId,
        content: messageText,
        is_from_business: false,
        platform_type: "instagram",
      });

      await supabase
        .from("conversations")
        .update({ last_message_at: new Date().toISOString() })
        .eq("id", conversation.id);

      if (conversation.auto_mode) {
        try {
          const { processMessageWithAI } = await import("@/lib/ai/agent");
          const aiResult = await processMessageWithAI({
            businessId,
            customerId: customer.id,
            conversationId: conversation.id,
            message: messageText,
            platform: "instagram",
          });

          if (aiResult.bookingConfirmed && aiResult.bookingData) {
            const { createReservationFromBooking } = await import(
              "@/lib/ai/reservation-handler"
            );
            await createReservationFromBooking(
              supabase,
              businessId,
              customer.id,
              aiResult.bookingData,
            );
          }

          const responseText =
            aiResult.response || "Thank you for your message!";

          const creds = await getPlatformCredentials(
            supabase,
            businessId,
            "instagram",
          );
          if (creds?.page_id && creds?.access_token) {
            await sendInstagramReply(
              creds.page_id,
              creds.access_token,
              senderId,
              responseText,
            );
          }

          await supabase.from("chat_messages").insert({
            customer_id: customer.id,
            business_id: businessId,
            content: responseText,
            is_from_business: true,
            platform_type: "instagram",
          });
        } catch (aiError) {
          console.error("[Webhook] AI processing failed:", aiError);
          const fallback =
            "Thanks for reaching out! A team member will respond shortly.";
          const creds = await getPlatformCredentials(
            supabase,
            businessId,
            "instagram",
          );
          if (creds?.page_id && creds?.access_token) {
            await sendInstagramReply(
              creds.page_id,
              creds.access_token,
              senderId,
              fallback,
            );
          }
          await supabase.from("chat_messages").insert({
            customer_id: customer.id,
            business_id: businessId,
            content: fallback,
            is_from_business: true,
            platform_type: "instagram",
          });
        }
      }
    }
  }
}
