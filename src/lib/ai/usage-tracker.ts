import { createWebhookClient } from "@/lib/supabase/webhook";

// Claude pricing (per 1M tokens)
const PRICING: Record<string, { input: number; output: number }> = {
  "claude-haiku-4-5-20251001": { input: 1.0, output: 5.0 },
  "claude-3-5-haiku-20241022": { input: 1.0, output: 5.0 },
  "claude-sonnet-4-20250514": { input: 3.0, output: 15.0 },
  default: { input: 1.0, output: 5.0 },
};

export interface AIUsageData {
  businessId: string;
  customerId?: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  estimatedCostUsd: number;
  messageType: "chat_response" | "tool_use" | "system";
}

/**
 * Calculate estimated cost for an AI API call
 */
export function calculateCost(
  model: string,
  inputTokens: number,
  outputTokens: number
): number {
  const pricing = PRICING[model] || PRICING.default;
  const inputCost = (inputTokens / 1_000_000) * pricing.input;
  const outputCost = (outputTokens / 1_000_000) * pricing.output;
  return Math.round((inputCost + outputCost) * 1_000_000) / 1_000_000;
}

/**
 * Record AI usage for a business.
 * Tries to insert into ai_usage_logs table. If table doesn't exist, logs a warning.
 */
export async function recordAIUsage(usage: AIUsageData): Promise<void> {
  try {
    const supabase = createWebhookClient();

    const { error } = await supabase.from("ai_usage_logs").insert({
      business_id: usage.businessId,
      customer_id: usage.customerId || null,
      model: usage.model,
      input_tokens: usage.inputTokens,
      output_tokens: usage.outputTokens,
      total_tokens: usage.totalTokens,
      estimated_cost_usd: usage.estimatedCostUsd,
      message_type: usage.messageType,
      created_at: new Date().toISOString(),
    });

    if (error) {
      if (
        error.message?.includes("does not exist") ||
        error.code === "42P01"
      ) {
        console.warn(
          "[AI Usage] ai_usage_logs table not found. Run the migration SQL to enable tracking."
        );
      } else {
        console.error("[AI Usage] Failed to record usage:", error.message);
      }
    }
  } catch (err) {
    console.error("[AI Usage] Exception recording usage:", err);
  }
}

/**
 * Get aggregated AI usage stats for the admin panel.
 * Returns per-business breakdown.
 */
export async function getAIUsageStats(): Promise<{
  totalTokens: number;
  totalCostUsd: number;
  totalMessages: number;
  perBusiness: {
    businessId: string;
    businessName: string;
    totalTokens: number;
    totalCostUsd: number;
    messageCount: number;
  }[];
} | null> {
  try {
    const supabase = createWebhookClient();

    const { data: logs, error } = await supabase
      .from("ai_usage_logs")
      .select(
        "business_id, input_tokens, output_tokens, total_tokens, estimated_cost_usd"
      )
      .order("created_at", { ascending: false });

    if (error) {
      if (
        error.message?.includes("does not exist") ||
        error.code === "42P01"
      ) {
        return null;
      }
      console.error("[AI Usage] Failed to get stats:", error);
      return null;
    }

    if (!logs || logs.length === 0) {
      return {
        totalTokens: 0,
        totalCostUsd: 0,
        totalMessages: 0,
        perBusiness: [],
      };
    }

    const businessMap = new Map<
      string,
      { totalTokens: number; totalCostUsd: number; messageCount: number }
    >();

    let totalTokens = 0;
    let totalCostUsd = 0;

    for (const log of logs) {
      totalTokens += log.total_tokens || 0;
      totalCostUsd += log.estimated_cost_usd || 0;

      const existing = businessMap.get(log.business_id) || {
        totalTokens: 0,
        totalCostUsd: 0,
        messageCount: 0,
      };
      existing.totalTokens += log.total_tokens || 0;
      existing.totalCostUsd += log.estimated_cost_usd || 0;
      existing.messageCount += 1;
      businessMap.set(log.business_id, existing);
    }

    // Get business names
    const businessIds = Array.from(businessMap.keys());
    const { data: businesses } = await supabase
      .from("businesses")
      .select("id, name")
      .in("id", businessIds);

    const businessNameMap = new Map<string, string>();
    (businesses || []).forEach((b: any) =>
      businessNameMap.set(b.id, b.name)
    );

    const perBusiness = Array.from(businessMap.entries()).map(
      ([businessId, stats]) => ({
        businessId,
        businessName: businessNameMap.get(businessId) || "Unknown",
        ...stats,
      })
    );

    perBusiness.sort((a, b) => b.totalCostUsd - a.totalCostUsd);

    return {
      totalTokens,
      totalCostUsd,
      totalMessages: logs.length,
      perBusiness,
    };
  } catch (err) {
    console.error("[AI Usage] Exception getting stats:", err);
    return null;
  }
}
