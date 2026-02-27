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
      .from("chat_customers")
      .select("*")
      .eq("business_id", businessId)
      .order("updated_at", { ascending: false });

    const search = searchParams.get("search");
    const segment = searchParams.get("segment");

    if (search) {
      query = query.or(
        `name.ilike.%${search}%,phone.ilike.%${search}%,email.ilike.%${search}%`,
      );
    }
    if (segment) {
      query = query.eq("lifecycle_stage", segment);
    }

    const { data, error } = await query;
    if (error) throw error;

    return NextResponse.json({ success: true, data });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to fetch customers";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { businessId, name, phone, email, platformType, platformUserId, dietaryPreferences, allergies, notes } = body;

    if (!businessId || !platformType || !platformUserId) {
      return NextResponse.json(
        { success: false, error: "businessId, platformType, and platformUserId are required" },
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
      .from("chat_customers")
      .insert({
        business_id: businessId,
        name: name || null,
        phone: phone || null,
        email: email || null,
        platform_type: platformType,
        platform_user_id: platformUserId,
        dietary_preferences: dietaryPreferences || null,
        allergies: allergies || null,
        notes: notes || null,
        preferences: {},
        total_bookings: 0,
        total_spent: 0,
        churn_risk_score: 0,
      })
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to create customer";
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
    if (updates.name !== undefined) updatePayload.name = updates.name;
    if (updates.phone !== undefined) updatePayload.phone = updates.phone;
    if (updates.email !== undefined) updatePayload.email = updates.email;
    if (updates.dietaryPreferences !== undefined)
      updatePayload.dietary_preferences = updates.dietaryPreferences;
    if (updates.allergies !== undefined)
      updatePayload.allergies = updates.allergies;
    if (updates.notes !== undefined) updatePayload.notes = updates.notes;
    if (updates.lifecycleStage !== undefined)
      updatePayload.lifecycle_stage = updates.lifecycleStage;
    if (updates.preferredSeating !== undefined)
      updatePayload.preferred_seating = updates.preferredSeating;

    const { data, error } = await access.supabase
      .from("chat_customers")
      .update(updatePayload)
      .eq("id", id)
      .eq("business_id", businessId)
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ success: true, data });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to update customer";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 },
    );
  }
}
