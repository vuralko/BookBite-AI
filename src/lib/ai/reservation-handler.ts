import { createClient } from "@supabase/supabase-js";

/**
 * Get Supabase client with service role key (bypasses RLS)
 */
function getSupabaseClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!supabaseUrl) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL");
  }

  if (!serviceRoleKey) {
    throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY");
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

/**
 * Update customer profile with preferences and notes.
 * Merges new preferences with existing ones (never overwrites).
 * Appends notes chronologically.
 */
export async function updateCustomerProfile(
  customerId: string,
  preferences: any,
  notes: string
) {
  const supabase = getSupabaseClient();

  const { data: current } = await supabase
    .from("chat_customers")
    .select(
      "preferences, notes, preferred_services, dietary_preferences, allergies, favorite_dishes, preferred_seating"
    )
    .eq("id", customerId)
    .single();

  // Merge preferences (keep old, add new)
  const existingPrefs =
    current?.preferences && typeof current.preferences === "object"
      ? current.preferences
      : {};
  const mergedPreferences = { ...existingPrefs, ...preferences };

  // Append notes chronologically
  const timestamp = new Date().toLocaleDateString("tr-TR");
  let mergedNotes = current?.notes || "";
  if (notes) {
    mergedNotes = mergedNotes
      ? `${mergedNotes}\n[${timestamp}] ${notes}`
      : `[${timestamp}] ${notes}`;
  }

  // Extract dietary preferences if mentioned
  let dietaryPreferences = current?.dietary_preferences || [];
  if (
    preferences?.dietary &&
    !dietaryPreferences.includes(preferences.dietary)
  ) {
    dietaryPreferences = [...dietaryPreferences, preferences.dietary];
  }

  // Extract allergies if mentioned
  let allergies = current?.allergies || [];
  if (preferences?.allergy && !allergies.includes(preferences.allergy)) {
    allergies = [...allergies, preferences.allergy];
  }
  if (preferences?.allergen && !allergies.includes(preferences.allergen)) {
    allergies = [...allergies, preferences.allergen];
  }

  // Extract favorite dishes if mentioned
  let favoriteDishes = current?.favorite_dishes || [];
  if (
    preferences?.favorite_dish &&
    !favoriteDishes.includes(preferences.favorite_dish)
  ) {
    favoriteDishes = [...favoriteDishes, preferences.favorite_dish];
  }

  // Extract seating preference
  let preferredSeating = current?.preferred_seating;
  if (preferences?.seating) {
    preferredSeating = preferences.seating;
  }

  // Extract preferred services
  let preferredServices = current?.preferred_services || [];
  if (
    preferences?.preferred_service &&
    !preferredServices.includes(preferences.preferred_service)
  ) {
    preferredServices = [...preferredServices, preferences.preferred_service];
  }

  const updateData: any = {
    preferences: mergedPreferences,
    notes: mergedNotes || null,
    updated_at: new Date().toISOString(),
  };

  if (dietaryPreferences.length > 0)
    updateData.dietary_preferences = dietaryPreferences;
  if (allergies.length > 0) updateData.allergies = allergies;
  if (favoriteDishes.length > 0)
    updateData.favorite_dishes = favoriteDishes;
  if (preferredSeating) updateData.preferred_seating = preferredSeating;
  if (preferredServices.length > 0)
    updateData.preferred_services = preferredServices;

  const { data, error } = await supabase
    .from("chat_customers")
    .update(updateData)
    .eq("id", customerId)
    .select()
    .single();

  if (error) {
    console.error("Error updating customer profile:", error);
    throw error;
  }

  return data;
}

/**
 * Get customer's upcoming reservations.
 * Searches by chat_customer_id first, then by phone as fallback.
 */
export async function getCustomerReservations(
  customerId: string,
  businessId: string
) {
  const supabase = getSupabaseClient();

  // Get customer's phone for fallback matching
  const { data: customer } = await supabase
    .from("chat_customers")
    .select("phone")
    .eq("id", customerId)
    .single();

  // Search by chat_customer_id (primary)
  const { data: byChat, error: chatErr } = await supabase
    .from("reservations")
    .select("*")
    .eq("business_id", businessId)
    .eq("chat_customer_id", customerId)
    .in("status", ["pending", "confirmed"])
    .gte("start_time", new Date().toISOString())
    .order("start_time", { ascending: true });

  if (chatErr) {
    console.log(
      "chat_customer_id column may not exist yet, falling back to phone search"
    );
  }

  let reservations = byChat || [];

  // Also search by phone as fallback
  if (customer?.phone) {
    const { data: byPhone } = await supabase
      .from("reservations")
      .select("*")
      .eq("business_id", businessId)
      .eq("customer_phone", customer.phone)
      .in("status", ["pending", "confirmed"])
      .gte("start_time", new Date().toISOString())
      .order("start_time", { ascending: true });

    if (byPhone && byPhone.length > 0) {
      const existingIds = new Set(reservations.map((r) => r.id));
      for (const r of byPhone) {
        if (!existingIds.has(r.id)) {
          reservations.push(r);
        }
      }
    }
  }

  return reservations;
}

/**
 * Modify an existing reservation.
 * Only allows changes up to 12 hours before the reservation.
 * Accepts either UUID or reservation_code.
 */
export async function modifyReservation(
  reservationId: string,
  businessId: string,
  newDate?: string,
  newTime?: string,
  newPartySize?: number,
  newNotes?: string
) {
  const supabase = getSupabaseClient();

  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      reservationId
    );

  // Get current reservation
  let query = supabase
    .from("reservations")
    .select("*")
    .eq("business_id", businessId);

  if (isUuid) {
    query = query.eq("id", reservationId);
  } else {
    query = query.eq("reservation_code", reservationId);
  }

  let { data: currentReservation, error: fetchError } = await query.single();

  // If not found by exact code, try case-insensitive match
  if ((fetchError || !currentReservation) && !isUuid) {
    const { data: allRes } = await supabase
      .from("reservations")
      .select("*")
      .eq("business_id", businessId)
      .in("status", ["pending", "confirmed"]);

    if (allRes) {
      const match = allRes.find(
        (r: any) =>
          r.reservation_code?.toLowerCase() ===
            reservationId.toLowerCase() ||
          r.customer_name?.toLowerCase().includes(reservationId.toLowerCase())
      );
      if (match) {
        currentReservation = match;
        fetchError = null;
      }
    }
  }

  if (fetchError || !currentReservation) {
    throw new Error("Reservation not found");
  }

  // Check 12-hour modification window
  const appointmentDateTime = new Date(currentReservation.start_time);
  const now = new Date();
  const hoursUntilAppointment =
    (appointmentDateTime.getTime() - now.getTime()) / (1000 * 60 * 60);

  if (hoursUntilAppointment < 12) {
    throw new Error(
      "Sorry, reservations can only be modified up to 12 hours before the reservation. Please call us directly for last-minute changes."
    );
  }

  const updateData: any = {
    updated_at: new Date().toISOString(),
  };

  // Update party size
  if (newPartySize !== undefined) {
    updateData.party_size = newPartySize;

    // Re-assign tables if party size changed
    const { data: availableTables } = await supabase
      .from("tables")
      .select("id, name, capacity")
      .eq("business_id", businessId)
      .eq("is_active", true)
      .gte("capacity", newPartySize)
      .order("capacity", { ascending: true });

    if (availableTables && availableTables.length > 0) {
      updateData.table_ids = [availableTables[0].id];
    }
  }

  // Update notes
  if (newNotes !== undefined) {
    updateData.notes = newNotes;
  }

  // Calculate new start_time and end_time if date or time changed
  if (newDate || newTime) {
    const currentStart = new Date(currentReservation.start_time);
    let targetDate = currentStart;

    if (newDate) {
      targetDate = parseTurkishDate(newDate, currentStart);
    }

    let hours = currentStart.getHours();
    let minutes = currentStart.getMinutes();

    if (newTime) {
      const timeMatch = newTime.match(/(\d{1,2}):(\d{2})/);
      if (timeMatch) {
        hours = parseInt(timeMatch[1]);
        minutes = parseInt(timeMatch[2]);
      }
    }

    const newStartTime = new Date(
      targetDate.getFullYear(),
      targetDate.getMonth(),
      targetDate.getDate(),
      hours,
      minutes,
      0,
      0
    );

    const duration = currentReservation.duration_minutes || 120;
    const newEndTime = new Date(
      newStartTime.getTime() + duration * 60 * 1000
    );

    updateData.start_time = newStartTime.toISOString();
    updateData.end_time = newEndTime.toISOString();
    updateData.reservation_date = newStartTime.toISOString().split("T")[0];
  }

  // Update reservation
  let updateQuery = supabase.from("reservations").update(updateData);

  if (isUuid) {
    updateQuery = updateQuery.eq("id", reservationId);
  } else {
    updateQuery = updateQuery.eq("reservation_code", reservationId);
  }

  const { data: updatedReservation, error: updateError } = await updateQuery
    .eq("business_id", businessId)
    .select("*")
    .single();

  if (updateError) {
    console.error("Error updating reservation:", updateError);
    throw updateError;
  }

  return updatedReservation;
}

/**
 * Parse Turkish date expressions into a Date object.
 * Handles: bugün, yarın, day names, DD.MM.YYYY, DD/MM/YYYY, DD Month YYYY, YYYY-MM-DD
 */
function parseTurkishDate(dateStr: string, fallback: Date): Date {
  const turkishMonths: Record<string, number> = {
    ocak: 0,
    şubat: 1,
    mart: 2,
    nisan: 3,
    mayıs: 4,
    haziran: 5,
    temmuz: 6,
    ağustos: 7,
    eylül: 8,
    ekim: 9,
    kasım: 10,
    aralık: 11,
  };

  const turkishDays: Record<string, number> = {
    pazartesi: 1,
    salı: 2,
    çarşamba: 3,
    perşembe: 4,
    cuma: 5,
    cumartesi: 6,
    pazar: 0,
  };

  const now = new Date();
  const istanbulNow = new Date(
    now.toLocaleString("en-US", { timeZone: "Europe/Istanbul" })
  );
  const lower = dateStr.toLowerCase().trim();

  if (lower.includes("bugün") || lower === "today") {
    return istanbulNow;
  }

  if (lower.includes("yarın") || lower === "tomorrow") {
    return new Date(istanbulNow.getTime() + 24 * 60 * 60 * 1000);
  }

  // DD.MM.YYYY
  const dotFormat = dateStr.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/);
  if (dotFormat) {
    return new Date(
      parseInt(dotFormat[3]),
      parseInt(dotFormat[2]) - 1,
      parseInt(dotFormat[1])
    );
  }

  // DD/MM/YYYY
  const slashFormat = dateStr.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (slashFormat) {
    return new Date(
      parseInt(slashFormat[3]),
      parseInt(slashFormat[2]) - 1,
      parseInt(slashFormat[1])
    );
  }

  // DD Month YYYY or DD Month
  const monthMatch = lower.match(/(\d{1,2})\s+(\w+)(?:\s+(\d{4}))?/);
  if (monthMatch && turkishMonths[monthMatch[2]] !== undefined) {
    return new Date(
      monthMatch[3]
        ? parseInt(monthMatch[3])
        : istanbulNow.getFullYear(),
      turkishMonths[monthMatch[2]],
      parseInt(monthMatch[1])
    );
  }

  // Turkish day names (pazartesi, salı, etc.)
  const dayNum = turkishDays[lower];
  if (dayNum !== undefined) {
    const currentDay = istanbulNow.getDay();
    let daysAhead = dayNum - currentDay;
    if (daysAhead <= 0) daysAhead += 7;
    return new Date(
      istanbulNow.getTime() + daysAhead * 24 * 60 * 60 * 1000
    );
  }

  // YYYY-MM-DD
  const isoFormat = dateStr.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoFormat) {
    return new Date(
      parseInt(isoFormat[1]),
      parseInt(isoFormat[2]) - 1,
      parseInt(isoFormat[3])
    );
  }

  return fallback;
}

/**
 * Extract booking details from AI tool response
 */
export function extractBookingDetails(bookingData: any) {
  return {
    party_size: bookingData.party_size || 2,
    date: bookingData.date || null,
    time: bookingData.time || null,
    customerName: bookingData.customerName || null,
    customerPhone: bookingData.customerPhone || null,
    customerEmail: bookingData.customerEmail || null,
    specialRequests: bookingData.specialRequests || null,
    dietaryNotes: bookingData.dietaryNotes || null,
    occasion: bookingData.occasion || null,
    preferredSeating: bookingData.preferredSeating || null,
    preferredBranch: bookingData.preferredBranch || null,
  };
}

/**
 * Create a restaurant reservation from booking confirmation.
 * Handles table assignment, reservation code generation,
 * Turkish date parsing, availability checking, and customer profile updates.
 */
export async function createReservationFromBooking(
  businessId: string,
  customerId: string,
  bookingDetails: any
) {
  try {
    const supabase = getSupabaseClient();

    // Get customer info
    const { data: customer } = await supabase
      .from("chat_customers")
      .select(
        "name, phone, email, platform_type, platform_user_id, total_bookings, total_spent, lifecycle_stage, value_tier, engagement_level, created_at"
      )
      .eq("id", customerId)
      .single();

    if (!customer) {
      throw new Error("Customer not found");
    }

    // Parse date
    let bookingDate = bookingDetails.date;
    const now = new Date();
    const istanbulNow = new Date(
      now.toLocaleString("en-US", { timeZone: "Europe/Istanbul" })
    );

    if (bookingDate) {
      const parsed = parseTurkishDate(bookingDate, istanbulNow);
      bookingDate = parsed.toISOString().split("T")[0];
    }

    const bookingTime = bookingDetails.time;

    if (!bookingDate) throw new Error("Booking date is required");
    if (!bookingTime) throw new Error("Booking time is required");

    const partySize = bookingDetails.party_size || 2;
    const durationMinutes = 120;

    // Resolve preferred branch
    let preferredBranchId: string | null = null;
    if (bookingDetails.preferredBranch) {
      const { data: branchMatches } = await supabase
        .from("branches")
        .select("id, name")
        .eq("business_id", businessId);

      if (branchMatches && branchMatches.length > 0) {
        const normalizedInput = bookingDetails.preferredBranch
          .toLowerCase()
          .trim();
        const exactMatch = branchMatches.find(
          (b: any) => b.name.toLowerCase().trim() === normalizedInput
        );
        const partialMatch = branchMatches.find(
          (b: any) =>
            b.name.toLowerCase().includes(normalizedInput) ||
            normalizedInput.includes(b.name.toLowerCase())
        );

        if (exactMatch) {
          preferredBranchId = exactMatch.id;
        } else if (partialMatch) {
          preferredBranchId = partialMatch.id;
        }
      }
    }

    // If no branch selected and single branch exists, use it
    if (!preferredBranchId) {
      const { data: branches } = await supabase
        .from("branches")
        .select("id")
        .eq("business_id", businessId)
        .limit(1);

      if (branches && branches.length === 1) {
        preferredBranchId = branches[0].id;
      }
    }

    // Calculate start and end times
    const startTime = new Date(`${bookingDate}T${bookingTime}:00`);
    if (isNaN(startTime.getTime())) {
      throw new Error(`Invalid date/time: ${bookingDate} ${bookingTime}`);
    }
    const endTime = new Date(
      startTime.getTime() + durationMinutes * 60 * 1000
    );

    // Find suitable tables based on party_size
    let tableQuery = supabase
      .from("tables")
      .select("id, name, capacity, section")
      .eq("business_id", businessId)
      .eq("is_active", true)
      .eq("status", "available")
      .gte("capacity", partySize)
      .order("capacity", { ascending: true });

    if (preferredBranchId) {
      tableQuery = tableQuery.eq("branch_id", preferredBranchId);
    }

    const { data: availableTables } = await tableQuery;

    // Check for double-booking on each candidate table
    let assignedTableIds: string[] = [];

    if (availableTables && availableTables.length > 0) {
      for (const table of availableTables) {
        const { data: conflicts } = await supabase
          .from("reservation_tables")
          .select(
            "reservation_id, reservations!inner(start_time, end_time, status)"
          )
          .eq("table_id", table.id);

        const hasConflict = (conflicts || []).some((c: any) => {
          const res = c.reservations;
          if (!res || res.status === "cancelled" || res.status === "no_show")
            return false;
          const resStart = new Date(res.start_time);
          const resEnd = new Date(res.end_time);
          return startTime < resEnd && endTime > resStart;
        });

        if (!hasConflict) {
          assignedTableIds = [table.id];
          break;
        }
      }

      // If single table didn't work, try combining smaller tables
      if (assignedTableIds.length === 0) {
        const smallerTables = (availableTables || []).filter(
          (t: any) => t.capacity < partySize
        );
        let combinedCapacity = 0;
        const combinedIds: string[] = [];

        for (const table of smallerTables) {
          const { data: conflicts } = await supabase
            .from("reservation_tables")
            .select(
              "reservation_id, reservations!inner(start_time, end_time, status)"
            )
            .eq("table_id", table.id);

          const hasConflict = (conflicts || []).some((c: any) => {
            const res = c.reservations;
            if (!res || res.status === "cancelled" || res.status === "no_show")
              return false;
            const resStart = new Date(res.start_time);
            const resEnd = new Date(res.end_time);
            return startTime < resEnd && endTime > resStart;
          });

          if (!hasConflict) {
            combinedIds.push(table.id);
            combinedCapacity += table.capacity;
            if (combinedCapacity >= partySize) break;
          }
        }

        if (combinedCapacity >= partySize) {
          assignedTableIds = combinedIds;
        }
      }
    }

    // Generate reservation code
    const phoneNumber = bookingDetails.customerPhone || customer.phone;
    if (!phoneNumber) {
      throw new Error("Phone number is required for booking");
    }

    const reservationPersonName = bookingDetails.customerName || "Misafir";
    const nameChars = (reservationPersonName || "RES")
      .replace(/[^a-zA-Z]/g, "")
      .toUpperCase()
      .slice(0, 3) || "RES";
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    const reservationCode = `${nameChars}${randomNum}`.slice(0, 10);

    const bookedByName = customer.name || "Unknown";
    const bookedByPlatform = customer.platform_type || "whatsapp";

    // Build reservation data
    const reservationData: any = {
      business_id: businessId,
      branch_id: preferredBranchId || null,
      chat_customer_id: customerId,
      customer_name: reservationPersonName,
      customer_phone: phoneNumber,
      customer_email: bookingDetails.customerEmail || null,
      party_size: partySize,
      reservation_date: bookingDate,
      start_time: startTime.toISOString(),
      end_time: endTime.toISOString(),
      duration_minutes: durationMinutes,
      status: "confirmed",
      table_ids: assignedTableIds,
      special_requests: bookingDetails.specialRequests || null,
      dietary_notes: bookingDetails.dietaryNotes || null,
      occasion: bookingDetails.occasion || null,
      source: bookedByPlatform === "instagram" ? "instagram" : bookedByPlatform === "whatsapp" ? "whatsapp" : "manual",
      reservation_code: reservationCode,
      booked_by: bookedByName,
      booked_by_platform: bookedByPlatform,
      notes: bookingDetails.specialRequests || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    // Insert reservation
    const { data: reservation, error } = await supabase
      .from("reservations")
      .insert(reservationData)
      .select("*")
      .single();

    if (error) {
      console.error("Error creating reservation:", error);
      throw error;
    }

    // Insert reservation-table junction records
    if (assignedTableIds.length > 0) {
      const junctionRows = assignedTableIds.map((tableId) => ({
        reservation_id: reservation.id,
        table_id: tableId,
      }));

      const { error: junctionError } = await supabase
        .from("reservation_tables")
        .insert(junctionRows);

      if (junctionError) {
        console.error("Error creating reservation_tables records:", junctionError);
      }
    }

    // Update customer profile with booking stats
    const newTotalBookings = (customer.total_bookings || 0) + 1;
    const newTotalSpent = customer.total_spent || 0;

    let newLifecycleStage = customer.lifecycle_stage || "new";
    if (newTotalBookings >= 10) newLifecycleStage = "vip";
    else if (newTotalBookings >= 5) newLifecycleStage = "loyal";
    else if (newTotalBookings >= 2) newLifecycleStage = "returning";
    else newLifecycleStage = "new";

    let newValueTier = "bronze";
    if (newTotalSpent >= 5000) newValueTier = "platinum";
    else if (newTotalSpent >= 2000) newValueTier = "gold";
    else if (newTotalSpent >= 500) newValueTier = "silver";

    const chatCustomerUpdate: any = {
      total_bookings: newTotalBookings,
      last_booking_date: new Date().toISOString(),
      lifecycle_stage: newLifecycleStage,
      value_tier: newValueTier,
      updated_at: new Date().toISOString(),
    };

    if (!customer.phone && phoneNumber) {
      chatCustomerUpdate.phone = phoneNumber;
    }
    if (!customer.email && bookingDetails.customerEmail) {
      chatCustomerUpdate.email = bookingDetails.customerEmail;
    }

    // Save dietary preferences and seating from booking
    if (bookingDetails.dietaryNotes) {
      const existing = await supabase
        .from("chat_customers")
        .select("dietary_preferences")
        .eq("id", customerId)
        .single();

      const currentDietary = existing.data?.dietary_preferences || [];
      if (!currentDietary.includes(bookingDetails.dietaryNotes)) {
        chatCustomerUpdate.dietary_preferences = [
          ...currentDietary,
          bookingDetails.dietaryNotes,
        ];
      }
    }

    if (bookingDetails.preferredSeating) {
      chatCustomerUpdate.preferred_seating = bookingDetails.preferredSeating;
    }

    await supabase
      .from("chat_customers")
      .update(chatCustomerUpdate)
      .eq("id", customerId);

    return reservation;
  } catch (error) {
    console.error("Error in createReservationFromBooking:", error);
    throw error;
  }
}
