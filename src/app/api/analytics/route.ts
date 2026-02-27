import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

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
    const startDate = searchParams.get("startDate");
    const endDate = searchParams.get("endDate");

    if (!businessId || !startDate || !endDate) {
      return NextResponse.json(
        { success: false, error: "businessId, startDate, and endDate are required" },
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

    const { supabase } = access;

    const { data: reservations, error: resError } = await supabase
      .from("reservations")
      .select("*")
      .eq("business_id", businessId)
      .gte("reservation_date", startDate)
      .lte("reservation_date", endDate);

    if (resError) throw resError;

    const allReservations = reservations || [];

    const totalReservations = allReservations.length;
    const totalCovers = allReservations.reduce(
      (sum, r) => sum + r.party_size,
      0,
    );
    const avgPartySize =
      totalReservations > 0
        ? Math.round((totalCovers / totalReservations) * 10) / 10
        : 0;
    const noShows = allReservations.filter(
      (r) => r.status === "no_show",
    ).length;
    const noShowRate =
      totalReservations > 0
        ? Math.round((noShows / totalReservations) * 100 * 10) / 10
        : 0;
    const confirmed = allReservations.filter(
      (r) => r.status === "confirmed",
    ).length;
    const completed = allReservations.filter(
      (r) => r.status === "completed",
    ).length;
    const cancelled = allReservations.filter(
      (r) => r.status === "cancelled",
    ).length;
    const seated = allReservations.filter(
      (r) => r.status === "seated",
    ).length;
    const pending = allReservations.filter(
      (r) => r.status === "pending",
    ).length;

    const dailyMap = new Map<
      string,
      { date: string; reservations: number; covers: number }
    >();
    for (const r of allReservations) {
      const d = r.reservation_date;
      const existing = dailyMap.get(d) || { date: d, reservations: 0, covers: 0 };
      existing.reservations += 1;
      existing.covers += r.party_size;
      dailyMap.set(d, existing);
    }
    const dailyTrends = Array.from(dailyMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date),
    );

    const sourceMap = new Map<string, number>();
    for (const r of allReservations) {
      sourceMap.set(r.source, (sourceMap.get(r.source) || 0) + 1);
    }
    const sourceBreakdown = Array.from(sourceMap.entries()).map(
      ([source, count]) => ({ source, count }),
    );

    const hourMap = new Map<number, number>();
    for (const r of allReservations) {
      const hour = parseInt(r.start_time.split(":")[0], 10);
      hourMap.set(hour, (hourMap.get(hour) || 0) + 1);
    }
    const peakHours = Array.from(hourMap.entries())
      .map(([hour, count]) => ({ hour, count }))
      .sort((a, b) => a.hour - b.hour);

    const { data: tables } = await supabase
      .from("tables")
      .select("id, status, capacity")
      .eq("business_id", businessId)
      .eq("is_active", true);

    const totalTables = tables?.length || 0;
    const totalCapacity =
      tables?.reduce((sum, t) => sum + t.capacity, 0) || 0;
    const occupiedTables =
      tables?.filter((t) => t.status === "occupied" || t.status === "reserved")
        .length || 0;
    const tableUtilization =
      totalTables > 0
        ? Math.round((occupiedTables / totalTables) * 100 * 10) / 10
        : 0;

    const { count: totalCustomers } = await supabase
      .from("chat_customers")
      .select("id", { count: "exact", head: true })
      .eq("business_id", businessId);

    const { count: newCustomers } = await supabase
      .from("chat_customers")
      .select("id", { count: "exact", head: true })
      .eq("business_id", businessId)
      .gte("created_at", startDate)
      .lte("created_at", endDate);

    return NextResponse.json({
      success: true,
      data: {
        summary: {
          totalReservations,
          totalCovers,
          avgPartySize,
          noShowRate,
          statusBreakdown: { pending, confirmed, seated, completed, cancelled, noShows },
        },
        dailyTrends,
        sourceBreakdown,
        peakHours,
        tableMetrics: {
          totalTables,
          totalCapacity,
          occupiedTables,
          tableUtilization,
        },
        customerMetrics: {
          totalCustomers: totalCustomers || 0,
          newCustomers: newCustomers || 0,
        },
      },
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to fetch analytics";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 },
    );
  }
}
