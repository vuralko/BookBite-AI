import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

function generateReservationCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "BB-";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function computeEndTime(startTime: string, durationMinutes: number): string {
  const [h, m] = startTime.split(":").map(Number);
  const totalMinutes = h * 60 + m + durationMinutes;
  const endH = Math.floor(totalMinutes / 60) % 24;
  const endM = totalMinutes % 60;
  return `${String(endH).padStart(2, "0")}:${String(endM).padStart(2, "0")}`;
}

async function validateBusinessAccess(businessId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: "Unauthorized", status: 401 } as const;

  const { data: businessUser } = await supabase
    .from("business_users")
    .select("role")
    .eq("user_id", user.id)
    .eq("business_id", businessId)
    .single();

  if (!businessUser) return { error: "Forbidden", status: 403 } as const;

  return { user, role: businessUser.role, supabase } as const;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const businessId = searchParams.get("businessId");
    if (!businessId) {
      return NextResponse.json(
        { success: false, error: "businessId is required" },
        { status: 400 },
      );
    }

    const access = await validateBusinessAccess(businessId);
    if ("error" in access) {
      return NextResponse.json(
        { success: false, error: access.error },
        { status: access.status },
      );
    }

    let query = access.supabase
      .from("reservations")
      .select("*")
      .eq("business_id", businessId)
      .order("reservation_date", { ascending: true })
      .order("start_time", { ascending: true });

    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");
    const status = searchParams.get("status");
    const source = searchParams.get("source");

    if (startDate) query = query.gte("reservation_date", startDate);
    if (endDate) query = query.lte("reservation_date", endDate);
    if (status) query = query.eq("status", status);
    if (source) query = query.eq("source", source);

    const { data, error } = await query;
    if (error) throw error;

    return NextResponse.json({ success: true, data });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to fetch reservations";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      businessId,
      customerName,
      customerPhone,
      customerEmail,
      partySize,
      date,
      time,
      duration = 90,
      specialRequests,
      dietaryNotes,
      occasion,
      source = "manual",
      tableIds = [],
    } = body;

    if (!businessId || !customerName || !customerPhone || !partySize || !date || !time) {
      return NextResponse.json(
        { success: false, error: "Missing required fields: businessId, customerName, customerPhone, partySize, date, time" },
        { status: 400 },
      );
    }

    const access = await validateBusinessAccess(businessId);
    if ("error" in access) {
      return NextResponse.json(
        { success: false, error: access.error },
        { status: access.status },
      );
    }

    const endTime = computeEndTime(time, duration);
    const reservationCode = generateReservationCode();

    const { data, error } = await access.supabase
      .from("reservations")
      .insert({
        business_id: businessId,
        customer_name: customerName,
        customer_phone: customerPhone,
        customer_email: customerEmail || null,
        party_size: partySize,
        reservation_date: date,
        start_time: time,
        end_time: endTime,
        duration_minutes: duration,
        status: "pending",
        special_requests: specialRequests || null,
        dietary_notes: dietaryNotes || null,
        occasion: occasion || null,
        source,
        reservation_code: reservationCode,
        table_ids: tableIds,
        booked_by: access.user.id,
      })
      .select()
      .single();

    if (error) throw error;

    if (tableIds.length > 0) {
      const tableLinks = tableIds.map((tableId: string) => ({
        reservation_id: data.id,
        table_id: tableId,
      }));
      await access.supabase.from("reservation_tables").insert(tableLinks);
    }

    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to create reservation";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, businessId, ...updates } = body;

    if (!id || !businessId) {
      return NextResponse.json(
        { success: false, error: "id and businessId are required" },
        { status: 400 },
      );
    }

    const access = await validateBusinessAccess(businessId);
    if ("error" in access) {
      return NextResponse.json(
        { success: false, error: access.error },
        { status: access.status },
      );
    }

    const updatePayload: Record<string, unknown> = {};
    if (updates.status) updatePayload.status = updates.status;
    if (updates.notes !== undefined) updatePayload.notes = updates.notes;
    if (updates.specialRequests !== undefined)
      updatePayload.special_requests = updates.specialRequests;
    if (updates.dietaryNotes !== undefined)
      updatePayload.dietary_notes = updates.dietaryNotes;
    if (updates.partySize) updatePayload.party_size = updates.partySize;
    if (updates.date) updatePayload.reservation_date = updates.date;
    if (updates.time) {
      updatePayload.start_time = updates.time;
      const duration = updates.duration || 90;
      updatePayload.end_time = computeEndTime(updates.time, duration);
      updatePayload.duration_minutes = duration;
    }
    if (updates.tableIds) updatePayload.table_ids = updates.tableIds;

    const { data, error } = await access.supabase
      .from("reservations")
      .update(updatePayload)
      .eq("id", id)
      .eq("business_id", businessId)
      .select()
      .single();

    if (error) throw error;

    if (updates.tableIds) {
      await access.supabase
        .from("reservation_tables")
        .delete()
        .eq("reservation_id", id);

      if (updates.tableIds.length > 0) {
        const tableLinks = updates.tableIds.map((tableId: string) => ({
          reservation_id: id,
          table_id: tableId,
        }));
        await access.supabase.from("reservation_tables").insert(tableLinks);
      }
    }

    return NextResponse.json({ success: true, data });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to update reservation";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const id = searchParams.get("id");
    const businessId = searchParams.get("businessId");

    if (!id || !businessId) {
      return NextResponse.json(
        { success: false, error: "id and businessId are required" },
        { status: 400 },
      );
    }

    const access = await validateBusinessAccess(businessId);
    if ("error" in access) {
      return NextResponse.json(
        { success: false, error: access.error },
        { status: access.status },
      );
    }

    const { data, error } = await access.supabase
      .from("reservations")
      .update({ status: "cancelled" })
      .eq("id", id)
      .eq("business_id", businessId)
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ success: true, data });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to cancel reservation";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 },
    );
  }
}
