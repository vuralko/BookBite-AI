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

    const { data, error } = await access.supabase
      .from("tables")
      .select("*")
      .eq("business_id", businessId)
      .eq("is_active", true)
      .order("section", { ascending: true })
      .order("name", { ascending: true });

    if (error) throw error;

    return NextResponse.json({ success: true, data });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to fetch tables";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 },
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { businessId, name, capacity, section, branchId } = body;

    if (!businessId || !name || !capacity) {
      return NextResponse.json(
        { success: false, error: "businessId, name, and capacity are required" },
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
      .from("tables")
      .insert({
        business_id: businessId,
        branch_id: branchId || null,
        name,
        capacity,
        section: section || null,
        status: "available",
        position_x: 0,
        position_y: 0,
        rotation: 0,
        is_active: true,
      })
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to create table";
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
    if (updates.capacity !== undefined) updatePayload.capacity = updates.capacity;
    if (updates.section !== undefined) updatePayload.section = updates.section;
    if (updates.status !== undefined) updatePayload.status = updates.status;
    if (updates.positionX !== undefined) updatePayload.position_x = updates.positionX;
    if (updates.positionY !== undefined) updatePayload.position_y = updates.positionY;
    if (updates.rotation !== undefined) updatePayload.rotation = updates.rotation;

    const { data, error } = await access.supabase
      .from("tables")
      .update(updatePayload)
      .eq("id", id)
      .eq("business_id", businessId)
      .select()
      .single();

    if (error) throw error;

    return NextResponse.json({ success: true, data });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to update table";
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

    const { error } = await access.supabase
      .from("tables")
      .update({ is_active: false })
      .eq("id", id)
      .eq("business_id", businessId);

    if (error) throw error;

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to delete table";
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 },
    );
  }
}
