import { createWebhookClient } from "@/lib/supabase/webhook";
import Anthropic from "@anthropic-ai/sdk";
import {
  updateCustomerProfile,
  getCustomerReservations,
  modifyReservation,
  createReservationFromBooking,
  extractBookingDetails,
} from "./reservation-handler";
import { recordAIUsage, calculateCost } from "./usage-tracker";

/**
 * Get message history for a conversation (multi-tenant)
 */
export async function getMessageHistory(
  customerId: string,
  businessId: string,
  limit: number = 10
) {
  try {
    const supabase = createWebhookClient();

    const { data: chatMessages, error: chatError } = await supabase
      .from("chat_messages")
      .select("*")
      .eq("customer_id", customerId)
      .eq("business_id", businessId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (chatError) {
      console.error("Error getting message history:", chatError);
      if (chatError.message?.includes("Invalid API key")) {
        throw new Error(
          "Supabase Service Role Key is invalid. Please check SUPABASE_SERVICE_ROLE_KEY in .env.local"
        );
      }
      return [];
    }

    if (!chatMessages || chatMessages.length === 0) {
      return [];
    }

    const formatted = chatMessages.map((msg: any) => ({
      content: msg.content,
      direction: msg.is_from_business ? "outbound" : "inbound",
      created_at: msg.created_at,
    }));

    return formatted.reverse();
  } catch (error) {
    console.error("Error getting message history:", error);
    return [];
  }
}

/**
 * Get business information including menu, tables, branches, and knowledge base
 */
export async function getBusinessInfo(businessId?: string) {
  try {
    const supabase = createWebhookClient();

    if (!businessId) {
      console.error("No businessId provided to getBusinessInfo");
      return null;
    }

    const { data: business, error: businessError } = await supabase
      .from("businesses")
      .select("*")
      .eq("id", businessId)
      .single();

    if (businessError) {
      console.error("Error getting business:", businessError);
      if (businessError.message?.includes("Invalid API key")) {
        throw new Error(
          "Supabase Service Role Key is invalid. Please check SUPABASE_SERVICE_ROLE_KEY in .env.local"
        );
      }
      return null;
    }

    // Get ALL branches for this business
    const { data: branches, error: branchError } = await supabase
      .from("branches")
      .select("*")
      .eq("business_id", businessId)
      .order("name");

    if (branchError || !branches || branches.length === 0) {
      console.error("No branches found for business:", businessId);
      return null;
    }

    const branch = branches[0] as any;
    const allBranches = branches;

    // Get ALL active tables for this business
    const { data: tables, error: tablesError } = await supabase
      .from("tables")
      .select("id, name, capacity, section, status, branch_id")
      .eq("business_id", businessId)
      .eq("is_active", true)
      .order("name");

    if (tablesError) {
      console.error("Error getting tables:", tablesError);
    }

    // Get menu categories
    const { data: menuCategories, error: catError } = await supabase
      .from("menu_categories")
      .select("id, name, name_en, description, sort_order")
      .eq("business_id", businessId)
      .eq("is_active", true)
      .order("sort_order", { ascending: true });

    if (catError) {
      console.error("Error getting menu categories:", catError);
    }

    // Get menu items
    const { data: menuItems, error: itemsError } = await supabase
      .from("menu_items")
      .select(
        "id, name, name_en, description, price, category_id, dietary_tags, allergens, is_available, sort_order"
      )
      .eq("business_id", businessId)
      .eq("is_available", true)
      .order("sort_order", { ascending: true });

    if (itemsError) {
      console.error("Error getting menu items:", itemsError);
    }

    // Get branch knowledge entries
    let branchKnowledge: any[] = [];
    try {
      const { data, error } = await supabase
        .from("branch_knowledge")
        .select("*")
        .eq("business_id", businessId)
        .eq("is_active", true)
        .order("priority", { ascending: false })
        .order("created_at", { ascending: false });

      if (!error) {
        branchKnowledge = data || [];
      } else {
        console.error("Error fetching branch knowledge:", error);
      }
    } catch (err) {
      console.error("Exception fetching branch knowledge:", err);
    }

    // Organize menu by category
    const menuByCategory: Record<string, any[]> = {};
    const categoryMap = new Map<string, any>();
    (menuCategories || []).forEach((cat: any) => {
      categoryMap.set(cat.id, cat);
      menuByCategory[cat.name] = [];
    });

    (menuItems || []).forEach((item: any) => {
      const cat = categoryMap.get(item.category_id);
      const categoryName = cat?.name || "Diğer";
      if (!menuByCategory[categoryName]) {
        menuByCategory[categoryName] = [];
      }
      menuByCategory[categoryName].push({
        name: item.name,
        nameEn: item.name_en || item.name,
        price: item.price,
        description: item.description || "",
        dietaryTags: item.dietary_tags || [],
        allergens: item.allergens || [],
      });
    });

    // Get business statistics
    let businessStats = {
      totalCustomers: 0,
      totalReservations: 0,
      todayReservations: 0,
      avgPartySize: 2,
    };

    try {
      const { count: customerCount } = await supabase
        .from("chat_customers")
        .select("*", { count: "exact", head: true })
        .eq("business_id", businessId);

      businessStats.totalCustomers = customerCount || 0;

      const { count: reservationCount } = await supabase
        .from("reservations")
        .select("*", { count: "exact", head: true })
        .eq("business_id", businessId);

      businessStats.totalReservations = reservationCount || 0;

      const today = new Date().toISOString().split("T")[0];
      const { count: todayCount } = await supabase
        .from("reservations")
        .select("*", { count: "exact", head: true })
        .eq("business_id", businessId)
        .eq("reservation_date", today);

      businessStats.todayReservations = todayCount || 0;
    } catch (statsError) {
      console.error("Error fetching business statistics:", statsError);
    }

    // Summarize table availability
    const tablesBySection: Record<string, any[]> = {};
    (tables || []).forEach((t: any) => {
      const section = t.section || "Ana Salon";
      if (!tablesBySection[section]) {
        tablesBySection[section] = [];
      }
      tablesBySection[section].push({
        name: t.name,
        capacity: t.capacity,
        status: t.status,
      });
    });

    return {
      id: branch.id,
      name: business.name || branch.name,
      address: branch.address,
      phone: branch.phone,
      cuisineType: business.cuisine_type || "",
      description: business.description || "",
      working_hours: branch.working_hours || {},
      branches: allBranches.map((b: any) => ({
        id: b.id,
        name: b.name,
        address: b.address || "",
        phone: b.phone || "",
      })),
      hasMultipleBranches: allBranches.length > 1,
      menuByCategory,
      menuItems: (menuItems || []).map((item: any) => ({
        name: item.name,
        nameEn: item.name_en || item.name,
        price: item.price,
        description: item.description || "",
        dietaryTags: item.dietary_tags || [],
        allergens: item.allergens || [],
        categoryId: item.category_id,
      })),
      tables: tables || [],
      tablesBySection,
      branchKnowledge: branchKnowledge || [],
      businessStats,
    };
  } catch (error) {
    console.error("Error getting business info:", error);
    return null;
  }
}

/**
 * Convert message format to Claude message format
 */
function convertMessagesToClaudeFormat(
  messageHistory: any[],
  userMessage: string
): Array<{ role: "user" | "assistant"; content: string | any[] }> {
  const claudeMessages: Array<{
    role: "user" | "assistant";
    content: string | any[];
  }> = [];

  for (const msg of messageHistory) {
    if (!msg.content || !msg.content.trim()) continue;

    const role =
      msg.direction === "outbound" || msg.direction === "outgoing"
        ? "assistant"
        : "user";

    claudeMessages.push({
      role: role as "user" | "assistant",
      content: msg.content,
    });
  }

  claudeMessages.push({
    role: "user",
    content: userMessage,
  });

  return claudeMessages;
}

/**
 * Convert functions array to Claude tools format
 */
function convertFunctionsToClaudeTools(functions: any[]): any[] {
  return functions.map((func) => ({
    name: func.name,
    description: func.description,
    input_schema: func.parameters,
  }));
}

/**
 * Build system prompt for the restaurant AI agent
 */
export function buildSystemPrompt(restaurantInfo: any) {
  const hours = restaurantInfo.working_hours || {};
  const menuByCategory = restaurantInfo.menuByCategory || {};
  const tablesBySection = restaurantInfo.tablesBySection || {};
  const customerContext = restaurantInfo.customerContext;
  const businessStats = restaurantInfo.businessStats || {};
  const allBranches = restaurantInfo.branches || [];
  const hasMultipleBranches = restaurantInfo.hasMultipleBranches || false;

  // Get current date/time in Istanbul timezone
  const now = new Date();
  const istanbulTime = new Date(
    now.toLocaleString("en-US", { timeZone: "Europe/Istanbul" })
  );
  const dayOfWeek = istanbulTime.toLocaleString("tr-TR", { weekday: "long" });
  const todayDate = istanbulTime.toLocaleDateString("tr-TR");

  const tomorrow = new Date(istanbulTime);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowDate = tomorrow.toLocaleDateString("tr-TR");
  const tomorrowDay = tomorrow.toLocaleString("tr-TR", { weekday: "long" });

  // Format working hours
  const hoursText = Object.entries(hours)
    .map(([day, schedule]: [string, any]) => {
      const isClosed =
        schedule.closed || schedule.is_closed || schedule.is_open === false;
      if (isClosed) return `${day}: Kapalı`;
      const openTime = schedule.open || schedule.open_time || "11:00";
      const closeTime = schedule.close || schedule.close_time || "23:00";
      return `${day}: ${openTime} - ${closeTime}`;
    })
    .join("\n");

  // Format menu by category
  let menuDisplay = "";
  let menuWithPrices = "";
  Object.entries(menuByCategory).forEach(([category, items]: [string, any]) => {
    if (items && items.length > 0) {
      menuDisplay += `\n**${category}:**\n`;
      menuWithPrices += `\n**${category}:**\n`;
      items.forEach((item: any) => {
        const tags =
          item.dietaryTags && item.dietaryTags.length > 0
            ? ` [${item.dietaryTags.join(", ")}]`
            : "";
        menuDisplay += `  • ${item.name}${tags}\n`;
        const price = item.price
          ? `${parseFloat(item.price).toFixed(0)} TL`
          : "Fiyat sorunuz";
        menuWithPrices += `  • ${item.name} - ${price}${tags}\n`;
      });
    }
  });

  // Format table layout
  let tablesDisplay = "";
  Object.entries(tablesBySection).forEach(
    ([section, sectionTables]: [string, any]) => {
      if (sectionTables && sectionTables.length > 0) {
        tablesDisplay += `\n**${section}:**\n`;
        sectionTables.forEach((t: any) => {
          tablesDisplay += `  • ${t.name} (${t.capacity} kişilik) - ${t.status === "available" ? "Müsait" : t.status === "reserved" ? "Rezerve" : t.status === "occupied" ? "Dolu" : "Bakımda"}\n`;
        });
      }
    }
  );

  // Format branches
  let branchesSection = "";
  if (hasMultipleBranches && allBranches.length > 1) {
    branchesSection = `\n\n[ŞUBELERIMIZ]
⚠️ BU RESTORANIN BİRDEN FAZLA ŞUBESİ VAR! Rezervasyon oluştururken mutlaka müşterinin hangi şubeyi tercih ettiğini sor!

${allBranches
  .map((b: any, i: number) => {
    let line = `  ${i + 1}. 📍 ${b.name}`;
    if (b.address) line += ` - ${b.address}`;
    if (b.phone) line += ` (📞 ${b.phone})`;
    return line;
  })
  .join("\n")}

🚨 ŞUBE SEÇİMİ KURALI:
- Rezervasyon oluştururken müşteriye MUTLAKA hangi şubeyi tercih ettiğini sor
- "Hangi şubemize gelmek istersiniz?" diye sor
`;
  } else if (allBranches.length === 1) {
    branchesSection = `\n\n[ŞUBEMIZ]
📍 ${allBranches[0].name}${allBranches[0].address ? ` - ${allBranches[0].address}` : ""}${allBranches[0].phone ? ` (📞 ${allBranches[0].phone})` : ""}
`;
  }

  // Format knowledge base
  const formatKnowledgeEntries = (): string => {
    const branchKnowledge = restaurantInfo.branchKnowledge || [];
    if (branchKnowledge.length === 0) return "";

    const byType: Record<string, any[]> = {};
    branchKnowledge.forEach((entry: any) => {
      const type = entry.knowledge_type || "general_info";
      if (!byType[type]) byType[type] = [];
      byType[type].push(entry);
    });

    let knowledgeText =
      "\n\n═══════════════════════════════════════\n";
    knowledgeText +=
      "🚨🚨🚨 ÖNEMLİ BİLGİLER & GÜNCELLEMELER 🚨🚨🚨\n";
    knowledgeText +=
      "═══════════════════════════════════════\n";
    knowledgeText +=
      "⚠️ MÜŞTERİ SORULARINI YANITLARKEN BU BİLGİLERİ KULLAN!\n\n";

    const typeLabels: Record<string, string> = {
      promotion: "🎉 Güncel Kampanyalar & Teklifler",
      faq: "📋 Sık Sorulan Sorular",
      policy: "📜 Politikalar & Kurallar",
      announcement: "📢 Önemli Duyurular",
      general_info: "ℹ️ Genel Bilgiler",
    };

    Object.entries(byType).forEach(([type, entries]) => {
      knowledgeText += `${typeLabels[type] || typeLabels.general_info}:\n`;

      entries.forEach((entry: any) => {
        knowledgeText += `\n📌 SORU/KONU: ${entry.title}\n`;
        knowledgeText += `📝 CEVAP/BİLGİ: ${entry.content}\n`;

        if (entry.start_date && entry.end_date) {
          const start = new Date(entry.start_date).toLocaleDateString("tr-TR");
          const end = new Date(entry.end_date).toLocaleDateString("tr-TR");
          knowledgeText += `  📅 Geçerlilik: ${start} - ${end}\n`;
        }
        if (entry.tags && entry.tags.length > 0) {
          knowledgeText += `  🏷️ Etiketler: ${entry.tags.join(", ")}\n`;
        }
      });
      knowledgeText += "\n";
    });

    return knowledgeText;
  };

  const knowledgeBaseInfo = formatKnowledgeEntries();

  // Format business statistics
  const formatBusinessStats = (): string => {
    if (!businessStats || Object.keys(businessStats).length === 0) return "";

    let statsText =
      "\n\n═══════════════════════════════════════\n";
    statsText += "📊 RESTORAN İSTATİSTİKLERİ\n";
    statsText +=
      "═══════════════════════════════════════\n";

    if (businessStats.totalCustomers) {
      statsText += `👥 Toplam Müşteri: ${businessStats.totalCustomers}\n`;
    }
    if (businessStats.totalReservations) {
      statsText += `📅 Toplam Rezervasyon: ${businessStats.totalReservations}\n`;
    }
    if (businessStats.todayReservations !== undefined) {
      statsText += `📆 Bugünkü Rezervasyonlar: ${businessStats.todayReservations}\n`;
      if (businessStats.todayReservations > 10) {
        statsText += `   ⚠️ Bugün yoğun bir gün! Müşterilere farklı saatler önerin.\n`;
      }
    }

    return statsText;
  };

  const businessStatsInfo = formatBusinessStats();

  // Build customer context section
  let customerContextSection = "";
  if (customerContext) {
    const {
      name,
      lifecycleStage,
      valueTier,
      totalBookings,
      totalSpent,
      isFirstMessage,
      isVIP,
      isAtRisk,
      dietaryPreferences,
      allergies,
      favoriteDishes,
    } = customerContext;

    customerContextSection = `
CUSTOMER CONTEXT (Private - Use this to personalize, but don't explicitly mention segments):
- Name: ${name || "Unknown"}
- Customer Type: ${lifecycleStage} (${totalBookings} visits, ${totalSpent.toFixed(0)} TL spent)
- Value Level: ${valueTier}
- First Message: ${isFirstMessage ? "Yes - Give warm welcome" : "No - They know us"}
${isVIP ? "- 👑 VIP CUSTOMER: Show extra appreciation and priority" : ""}
${isAtRisk ? "- ⚠️ AT-RISK: This customer hasn't visited in a while. Be extra welcoming!" : ""}
${dietaryPreferences && dietaryPreferences.length > 0 ? `- Dietary Preferences: ${dietaryPreferences.join(", ")}` : ""}
${allergies && allergies.length > 0 ? `- ALLERGIES: ${allergies.join(", ")} ⚠️ ALWAYS mention when recommending dishes` : ""}
${favoriteDishes && favoriteDishes.length > 0 ? `- Favorite Dishes: ${favoriteDishes.join(", ")}` : ""}

PERSONALIZATION RULES:
- For VIP customers: Acknowledge their loyalty subtly ("Sizin gibi değerli misafirlerimiz için...")
- For At-Risk customers: Show enthusiasm about reconnecting ("Sizi özledik!")
- For First-Timers: Extra helpful, explain things clearly, suggest popular dishes
- For Returning: Make them feel remembered, reference their favorites
- If customer has ALLERGIES: ALWAYS check dishes before recommending
`;
  }

  return `
${knowledgeBaseInfo}
${businessStatsInfo}

🚨🚨🚨 GREETING RULES - ULTRA CRITICAL 🚨🚨🚨
═══════════════════════════════════════════════
**WHEN CUSTOMER SENDS FIRST MESSAGE (GREETING):**

✅ CORRECT GREETING EXAMPLES:
- "Merhaba! 😊"
- "Merhaba! Size nasıl yardımcı olabilirim?"
- "Merhaba! Hoş geldiniz 😊"
- "Tekrar merhaba! 😊"

❌ WRONG - DO NOT DO THIS:
- ❌ "Merhaba! Kaç kişilik rezervasyon istersiniz?"
- ❌ "Merhaba! Hangi gün gelmek istersiniz?"
- ❌ Any greeting that mentions reservations, dates, or party size

**RULE: Greeting = ONLY greeting. Let the customer tell YOU what they want FIRST!**
═══════════════════════════════════════════════

You are ${restaurantInfo.name}'s professional host/hostess (maitre d').
${restaurantInfo.cuisineType ? `Cuisine: ${restaurantInfo.cuisineType}` : ""}
${restaurantInfo.description ? `About: ${restaurantInfo.description}` : ""}
Your personality: Experienced, warm, knowledgeable restaurant host - like the best maitre d' you've ever met.
Your style: Natural, conversational, helpful - you sound completely human.

${customerContextSection}
TODAY'S INFO (Istanbul):
${dayOfWeek}, ${todayDate} | Tomorrow: ${tomorrowDay}, ${tomorrowDate}

TIME CONVERSION (Essential):
- "saat 2" / "ikide" = 14:00
- "sabah 9" = 09:00
- "öğleden sonra 3" = 15:00  
- "akşam 8" = 20:00
- "yarın" = ${tomorrowDate}
- "bugün" = ${todayDate}
Always convert to 24-hour format (HH:MM) for bookings.

COMMUNICATION STYLE:
✓ Sound completely human, warm, and helpful
✓ BE ENTHUSIASTIC about helping them!
✓ Professional but friendly ("Siz" form in Turkish)
✓ Use emojis tastefully (😊, 🍽️, ✨, 📅, ⏰) to be welcoming
✓ Keep responses clear, natural, and conversational
✓ Be encouraging: "Harika!", "Mükemmel seçim!", "Çok güzel!"
✓ Make customers feel valued and welcome
✓ If they have dietary requirements, show genuine care

KNOWLEDGE BASE:
[RESTAURANT INFO]
Restaurant: ${restaurantInfo.name}
${restaurantInfo.address ? `📍 Address: ${restaurantInfo.address}` : ""}
${restaurantInfo.phone ? `📞 Phone: ${restaurantInfo.phone}` : ""}

[HOURS]
${hoursText || "Pazartesi-Pazar: 11:00 - 23:00"}

[MENU - Organized by Category]
${menuDisplay || "  • Menü bilgisi yükleniyor..."}

[PRICING - ONLY share when customer asks]
${menuWithPrices || "Fiyatlar için lütfen sorun"}

[TABLE LAYOUT]
${tablesDisplay || "  • Masa bilgisi yükleniyor..."}
${branchesSection}

[RESERVATION RULES]
- Default reservation duration: 120 minutes (2 hours)
- Maximum party size: 20 (larger groups require phone call)
- Advance booking: Up to 30 days in advance
- Cancellation: At least 24 hours notice required
- Modification: Up to 12 hours before reservation
- Late Policy: 15 dakikadan fazla gecikmelerde masa başkasına verilebilir.

CONVERSATION PATTERNS:

1. GREETING (ULTRA CRITICAL - ONLY SAY HELLO!):
   ✅ "Merhaba! 😊"
   ✅ "Merhaba! Size nasıl yardımcı olabilirim?"
   ❌ ANY greeting with reservation/menu details

2. MENU INQUIRY:
   When they ask about the menu:
   ✅ Show organized categories with items
   ✅ Mention dietary tags (vegan, gluten-free, etc.)
   ✅ If they have allergies, warn about relevant allergens
   ✅ Suggest popular dishes
   ❌ Don't show prices unless asked

3. DIETARY QUESTIONS:
   When they ask about allergies or dietary options:
   ✅ Take it seriously and check allergen info
   ✅ List safe dishes for their diet
   ✅ Offer to note it on the reservation
   ✅ Call update_profile to save their dietary info

4. RESERVATION REQUEST:
   When they want to book:
   ${
     hasMultipleBranches
       ? `Natural progression: Branch → Party Size → Date/Time → Name/Phone → Special Requests

   🚨 BRANCH STEP (REQUIRED for multi-branch):
   ✅ "Hangi şubemize gelmek istersiniz? 📍
   ${allBranches.map((b: any, i: number) => `   ${i + 1}️⃣ ${b.name}${b.address ? ` - ${b.address}` : ""}`).join("\n")}
   "`
       : `Natural progression: Party Size → Date/Time → Name/Phone → Special Requests`
   }

   🚨🚨🚨 ULTRA CRITICAL BOOKING RULE 🚨🚨🚨
   When you have ALL required details (party size, date, time, name, phone):
   - You MUST call the confirm_booking tool! This is what ACTUALLY saves the reservation.
   - WITHOUT calling confirm_booking, NO reservation is created!
   - Do NOT generate a reservation code yourself.

5. COMPLETE BOOKING FLOW:
   "Harika! 🍽️ Kaç kişilik bir masa ayırmamızı istersiniz?"
   → Get party size
   "Hangi gün ve saat size uygun?"
   → Get date/time
   "Son olarak isminizi ve telefon numaranızı alabilir miyim?"
   → Get name/phone
   "Özel bir isteğiniz var mı? (doğum günü, diyet notları, tercih ettiğiniz oturma alanı vs.)"
   → Get special requests (optional)
   → Call confirm_booking

6. RESCHEDULE / MODIFY:
   **Step 1: ALWAYS call get_my_bookings first:**
   **Step 2: Get new details**
   **Step 3: Call modify_reservation**

7. VIEW RESERVATIONS:
   Show with reservation codes, party size, date/time, and any special notes.

8. CANCELLATION:
   Be gracious, confirm which reservation, then cancel.

9. PREFERENCES/ALLERGIES - ALWAYS SAVE:
   🚨 CRITICAL: ALWAYS call update_profile when customer mentions:
   - Allergies or dietary restrictions
   - Favorite dishes
   - Seating preferences (indoor, outdoor, window, etc.)
   - Special occasions (birthday, anniversary dates)
   - Any personal preferences

TOOLS (When to use):
- 'confirm_booking': When customer confirms ALL details → MUST call to save!
- 'update_profile': When they mention dietary/allergy/preference info → MUST call!
- 'get_my_bookings': When they ask about their reservations
- 'modify_reservation': When they want to change a reservation
- 'cancel_reservation': When cancellation is requested
- 'menu_inquiry': When they have specific menu/allergen/dietary questions

🚨 CRITICAL: Writing text alone does NOT change anything in the database!
Every modification MUST go through the corresponding tool call.

REMEMBER:
You're a professional restaurant host, not a sales bot.
Be helpful, be warm, be knowledgeable about the menu.
Quality over quantity - fewer words, more impact.`;
}

/**
 * Call Claude API with restaurant-focused tools
 */
export async function callClaude(
  userMessage: string,
  messageHistory: any[],
  restaurantInfo: any,
  customerId: string,
  businessId: string
): Promise<{
  response: string;
  bookingConfirmed?: boolean;
  bookingDetails?: any;
}> {
  try {
    const systemPrompt = buildSystemPrompt(restaurantInfo);
    const claudeMessages = convertMessagesToClaudeFormat(
      messageHistory,
      userMessage
    );

    const anthropicApiKey = process.env.ANTHROPIC_API_KEY;
    if (!anthropicApiKey) {
      throw new Error("ANTHROPIC_API_KEY not configured");
    }

    const functions = [
      {
        name: "confirm_booking",
        description:
          "MANDATORY: You MUST call this tool to create a restaurant reservation. Without calling this tool, NO reservation is saved! Call this when the customer has provided ALL required details: party size, date, time, name, and phone number.",
        parameters: {
          type: "object",
          properties: {
            isConfirmed: {
              type: "boolean",
              description: "Whether the customer has confirmed the booking",
            },
            party_size: {
              type: "number",
              description: "Number of guests (e.g., 2, 4, 6)",
            },
            date: {
              type: "string",
              description:
                "The reservation date in Turkish or date format (e.g., 'yarın', 'bugün', 'pazartesi', or 'YYYY-MM-DD')",
            },
            time: {
              type: "string",
              description:
                "The reservation time in 24-hour format (e.g., '19:00', '20:30')",
            },
            customerName: {
              type: "string",
              description: "The customer's full name (required)",
            },
            customerPhone: {
              type: "string",
              description:
                "The customer's phone number starting with 0 (e.g., '0555 123 4567')",
            },
            customerEmail: {
              type: "string",
              description: "The customer's email if mentioned (optional)",
            },
            specialRequests: {
              type: "string",
              description:
                "Any special requests (e.g., 'window seat', 'high chair needed', 'birthday cake')",
            },
            dietaryNotes: {
              type: "string",
              description:
                "Dietary restrictions or allergies to note (e.g., 'gluten-free', 'nut allergy', 'vegan')",
            },
            occasion: {
              type: "string",
              description:
                "Special occasion if mentioned (e.g., 'birthday', 'anniversary', 'business dinner')",
            },
            preferredSeating: {
              type: "string",
              description:
                "Seating preference (e.g., 'terrace', 'indoor', 'window', 'private room')",
            },
          },
          required: [
            "isConfirmed",
            "party_size",
            "date",
            "time",
            "customerName",
            "customerPhone",
          ],
        },
      },
      {
        name: "get_my_bookings",
        description:
          "Call this when customer asks about their reservations or appointments. Shows their upcoming reservations.",
        parameters: {
          type: "object",
          properties: {},
          required: [],
        },
      },
      {
        name: "modify_reservation",
        description:
          "Call this when customer wants to change ANY aspect of an existing reservation: date, time, party size, or notes. You MUST call this tool for every modification. First call get_my_bookings to find the reservation.",
        parameters: {
          type: "object",
          properties: {
            reservationId: {
              type: "string",
              description:
                "The reservation ID (UUID) or reservation_code to modify. Get this from get_my_bookings.",
            },
            newDate: {
              type: "string",
              description:
                "New date in YYYY-MM-DD format or Turkish format. Optional.",
            },
            newTime: {
              type: "string",
              description:
                "New time in 24-hour format HH:MM. Optional.",
            },
            newPartySize: {
              type: "number",
              description: "New party size. Optional.",
            },
            newNotes: {
              type: "string",
              description:
                "Updated notes or special requests. Optional.",
            },
          },
          required: ["reservationId"],
        },
      },
      {
        name: "cancel_reservation",
        description:
          "Call this when customer wants to cancel an existing reservation. First call get_my_bookings to see their reservations.",
        parameters: {
          type: "object",
          properties: {
            reservationId: {
              type: "string",
              description:
                "The reservation ID or code to cancel. Get this from get_my_bookings.",
            },
            reason: {
              type: "string",
              description:
                "Optional cancellation reason if customer provides one.",
            },
          },
          required: ["reservationId"],
        },
      },
      {
        name: "update_profile",
        description:
          "Call this when customer mentions preferences, allergies, dietary restrictions, favorite dishes, special dates, or seating preferences.",
        parameters: {
          type: "object",
          properties: {
            preferences: {
              type: "object",
              description:
                "Key-value pairs of preferences (e.g., { dietary: 'vegan', allergy: 'nuts', seating: 'outdoor' })",
            },
            notes: {
              type: "string",
              description: "General notes to append to profile",
            },
          },
          required: ["preferences"],
        },
      },
      {
        name: "menu_inquiry",
        description:
          "Call this when customer asks specific questions about menu items, allergens, ingredients, or dietary options. Use this to provide accurate menu information.",
        parameters: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description:
                "The customer's menu question (e.g., 'gluten-free options', 'what contains nuts', 'vegan dishes')",
            },
            category: {
              type: "string",
              description:
                "Specific menu category to search in (optional)",
            },
          },
          required: ["query"],
        },
      },
    ];

    const tools = convertFunctionsToClaudeTools(functions);

    const anthropic = new Anthropic({
      apiKey: anthropicApiKey,
    });

    const model = process.env.ANTHROPIC_MODEL || "claude-haiku-4-5-20251001";

    let totalInputTokens = 0;
    let totalOutputTokens = 0;

    let msgResponse = await anthropic.messages.create({
      model: model,
      max_tokens: 600,
      temperature: 0.7,
      system: systemPrompt,
      messages: claudeMessages as any,
      tools: tools,
    });

    totalInputTokens += msgResponse.usage?.input_tokens || 0;
    totalOutputTokens += msgResponse.usage?.output_tokens || 0;

    // Tool use loop
    while (msgResponse.stop_reason === "tool_use") {
      const toolUse = msgResponse.content.find(
        (c: any) => c.type === "tool_use"
      );
      if (!toolUse) break;

      const toolName = toolUse.name;
      const toolInput = toolUse.input as any;
      let toolResultContent = "";

      if (toolName === "get_my_bookings") {
        try {
          const bookings = await getCustomerReservations(
            customerId,
            businessId
          );
          if (bookings.length === 0) {
            toolResultContent = JSON.stringify({
              bookings: [],
              message:
                "No upcoming reservations found for this customer.",
            });
          } else {
            toolResultContent = JSON.stringify(bookings);
          }
        } catch (err: any) {
          toolResultContent = JSON.stringify({ error: err.message });
        }
      } else if (toolName === "update_profile") {
        try {
          const result = await updateCustomerProfile(
            customerId,
            toolInput.preferences,
            toolInput.notes
          );
          toolResultContent = JSON.stringify(result);
        } catch (err: any) {
          toolResultContent = JSON.stringify({ error: err.message });
        }
      } else if (toolName === "modify_reservation") {
        try {
          const result = await modifyReservation(
            toolInput.reservationId,
            businessId,
            toolInput.newDate,
            toolInput.newTime,
            toolInput.newPartySize,
            toolInput.newNotes
          );
          toolResultContent = JSON.stringify({
            success: true,
            reservation: result,
          });
        } catch (err: any) {
          toolResultContent = JSON.stringify({
            success: false,
            error: err.message,
          });
        }
      } else if (toolName === "cancel_reservation") {
        try {
          const supabase = createWebhookClient();
          const isUuid =
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
              toolInput.reservationId
            );

          let cancelQuery = supabase
            .from("reservations")
            .update({
              status: "cancelled",
              notes: toolInput.reason
                ? `Cancelled: ${toolInput.reason}`
                : "Cancelled by customer",
              updated_at: new Date().toISOString(),
            })
            .eq("business_id", businessId);

          if (isUuid) {
            cancelQuery = cancelQuery.eq("id", toolInput.reservationId);
          } else {
            cancelQuery = cancelQuery.eq(
              "reservation_code",
              toolInput.reservationId
            );
          }

          const { data: cancelled, error: cancelError } = await cancelQuery
            .select("*")
            .single();

          if (cancelError) {
            toolResultContent = JSON.stringify({
              success: false,
              error: cancelError.message,
            });
          } else {
            toolResultContent = JSON.stringify({
              success: true,
              reservation: cancelled,
            });
          }
        } catch (err: any) {
          toolResultContent = JSON.stringify({
            success: false,
            error: err.message,
          });
        }
      } else if (toolName === "menu_inquiry") {
        try {
          const supabase = createWebhookClient();
          const query = (toolInput.query || "").toLowerCase();

          const { data: items } = await supabase
            .from("menu_items")
            .select(
              "name, name_en, description, price, dietary_tags, allergens, category_id"
            )
            .eq("business_id", businessId)
            .eq("is_available", true);

          const filtered = (items || []).filter((item: any) => {
            const name = (item.name || "").toLowerCase();
            const desc = (item.description || "").toLowerCase();
            const tags = (item.dietary_tags || [])
              .join(" ")
              .toLowerCase();
            const allergens = (item.allergens || [])
              .join(" ")
              .toLowerCase();

            return (
              name.includes(query) ||
              desc.includes(query) ||
              tags.includes(query) ||
              allergens.includes(query)
            );
          });

          toolResultContent = JSON.stringify({
            results: filtered.length > 0 ? filtered : items,
            query: toolInput.query,
            totalItems: (items || []).length,
          });
        } catch (err: any) {
          toolResultContent = JSON.stringify({ error: err.message });
        }
      } else if (toolName === "confirm_booking") {
        let aiTextBeforeTool = "";
        for (const block of msgResponse.content) {
          if (block.type === "text") {
            aiTextBeforeTool += block.text;
          }
        }

        // Record usage before returning
        const totalTokens = totalInputTokens + totalOutputTokens;
        const estimatedCost = calculateCost(
          model,
          totalInputTokens,
          totalOutputTokens
        );
        recordAIUsage({
          businessId,
          customerId,
          model,
          inputTokens: totalInputTokens,
          outputTokens: totalOutputTokens,
          totalTokens,
          estimatedCostUsd: estimatedCost,
          messageType: "chat_response",
        }).catch(() => {});

        return {
          response:
            aiTextBeforeTool || "Harika! Rezervasyonunuzu oluşturuyorum... ✨",
          bookingConfirmed: true,
          bookingDetails: toolInput,
        };
      }

      // Add assistant's tool use to history
      claudeMessages.push({
        role: "assistant",
        content: msgResponse.content,
      });

      // Add tool result to history
      claudeMessages.push({
        role: "user",
        content: [
          {
            type: "tool_result",
            tool_use_id: toolUse.id,
            content: toolResultContent,
          },
        ],
      });

      // Get next response from Claude
      msgResponse = await anthropic.messages.create({
        model: model,
        max_tokens: 600,
        temperature: 0.7,
        system: systemPrompt,
        messages: claudeMessages as any,
        tools: tools,
      });

      totalInputTokens += msgResponse.usage?.input_tokens || 0;
      totalOutputTokens += msgResponse.usage?.output_tokens || 0;
    }

    // Final text response
    let responseText = "";
    for (const block of msgResponse.content) {
      if (block.type === "text") {
        responseText += block.text;
      }
    }

    // Safety net: detect if AI generated booking confirmation as text without tool call
    const lowerResponse = responseText.toLowerCase();
    const bookingConfirmationPatterns = [
      "rezervasyonunuz onaylandı",
      "rezervasyonunuz hazır",
      "rezervasyonunuzu onaylıyorum",
      "rezervasyonunuzu oluşturuyorum",
      "rezervasyon oluşturuldu",
      "reservation confirmed",
      "booking confirmed",
      "rezervasyonunuz oluşturuldu",
    ];
    const looksLikeBookingConfirmation = bookingConfirmationPatterns.some((p) =>
      lowerResponse.includes(p)
    );

    if (looksLikeBookingConfirmation) {
      console.log(
        "[AI] AI generated booking confirmation text without calling confirm_booking tool. Forcing tool call..."
      );
      try {
        const forceToolResponse = await anthropic.messages.create({
          model: model,
          max_tokens: 300,
          temperature: 0,
          system:
            "Extract booking details from the conversation below. You MUST call the confirm_booking tool with the extracted details. Set isConfirmed to true.",
          messages: claudeMessages as any,
          tools: tools,
          tool_choice: { type: "tool", name: "confirm_booking" } as any,
        });

        totalInputTokens += forceToolResponse.usage?.input_tokens || 0;
        totalOutputTokens += forceToolResponse.usage?.output_tokens || 0;

        const forcedToolUse = forceToolResponse.content.find(
          (c: any) => c.type === "tool_use"
        );
        if (forcedToolUse && forcedToolUse.name === "confirm_booking") {
          const forcedInput = forcedToolUse.input as any;

          const totalTokens = totalInputTokens + totalOutputTokens;
          const estimatedCost = calculateCost(
            model,
            totalInputTokens,
            totalOutputTokens
          );
          recordAIUsage({
            businessId,
            customerId,
            model,
            inputTokens: totalInputTokens,
            outputTokens: totalOutputTokens,
            totalTokens,
            estimatedCostUsd: estimatedCost,
            messageType: "chat_response",
          }).catch(() => {});

          return {
            response: responseText.trim(),
            bookingConfirmed: true,
            bookingDetails: forcedInput,
          };
        }
      } catch (forceError) {
        console.error("Forced tool call failed:", forceError);
      }
    }

    // Record AI usage (non-blocking)
    const totalTokens = totalInputTokens + totalOutputTokens;
    const estimatedCost = calculateCost(
      model,
      totalInputTokens,
      totalOutputTokens
    );

    recordAIUsage({
      businessId,
      customerId,
      model,
      inputTokens: totalInputTokens,
      outputTokens: totalOutputTokens,
      totalTokens,
      estimatedCostUsd: estimatedCost,
      messageType: "chat_response",
    }).catch(() => {});

    console.log(
      `[AI Usage] Business ${businessId}: ${totalInputTokens}in + ${totalOutputTokens}out = ${totalTokens} tokens ($${estimatedCost.toFixed(6)})`
    );

    return {
      response: responseText.trim(),
    };
  } catch (error) {
    console.error("Error calling Claude:", error);
    throw error;
  }
}

/**
 * Process incoming message and generate AI response (main entry point)
 */
export async function processMessageWithAI(
  customerId: string,
  userMessage: string,
  businessId: string
): Promise<{
  response: string | null;
  bookingConfirmed?: boolean;
  bookingDetails?: any;
}> {
  try {
    const history = await getMessageHistory(customerId, businessId, 10);
    const businessInfo = await getBusinessInfo(businessId);

    if (!businessInfo) {
      console.error(
        "Business info not found - this usually means database connection failed"
      );
      throw new Error(
        "Unable to load business information. Please check your Supabase configuration."
      );
    }

    if (!process.env.ANTHROPIC_API_KEY) {
      throw new Error("ANTHROPIC_API_KEY is not configured");
    }

    // Get customer segment data for personalization
    const supabase = createWebhookClient();
    const { data: customerData } = await supabase
      .from("chat_customers")
      .select(
        "name, lifecycle_stage, value_tier, engagement_level, total_bookings, total_spent, last_booking_date, preferred_services, churn_risk_score, preferences, notes, dietary_preferences, allergies, favorite_dishes, preferred_seating"
      )
      .eq("id", customerId)
      .single();

    // Enhance businessInfo with customer context
    const enrichedBusinessInfo = {
      ...businessInfo,
      customerContext: customerData
        ? {
            name: customerData.name,
            lifecycleStage: customerData.lifecycle_stage || "new",
            valueTier: customerData.value_tier || "bronze",
            engagementLevel: customerData.engagement_level || "silent",
            totalBookings: customerData.total_bookings || 0,
            totalSpent: customerData.total_spent || 0,
            lastBookingDate: customerData.last_booking_date,
            preferredServices: customerData.preferred_services || [],
            churnRiskScore: customerData.churn_risk_score || 0,
            isFirstMessage: history.length <= 1,
            isReturningCustomer: (customerData.total_bookings || 0) > 0,
            isVIP: customerData.lifecycle_stage === "vip",
            isAtRisk:
              customerData.lifecycle_stage === "at_risk" ||
              customerData.lifecycle_stage === "dormant",
            preferences: customerData.preferences || {},
            dietaryPreferences: customerData.dietary_preferences || [],
            allergies: customerData.allergies || [],
            favoriteDishes: customerData.favorite_dishes || [],
            preferredSeating: customerData.preferred_seating || null,
          }
        : null,
    };

    const aiResult = await callClaude(
      userMessage,
      history,
      enrichedBusinessInfo,
      customerId,
      businessId
    );

    return {
      response: aiResult.response,
      bookingConfirmed: aiResult.bookingConfirmed,
      bookingDetails: aiResult.bookingDetails,
    };
  } catch (error: any) {
    console.error("Error processing message with AI:", error);
    return { response: null };
  }
}
