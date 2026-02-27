"use client";

import { useState, useEffect, useCallback } from "react";
import { useSelectedBusiness } from "@/contexts/business-context";
import { createClient } from "@/lib/supabase/client";
import { format, startOfWeek, endOfWeek } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CalendarDays,
  Plus,
  Search,
  Users,
  Phone,
  Clock,
  Filter,
} from "lucide-react";

interface Reservation {
  id: string;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  party_size: number;
  reservation_date: string;
  start_time: string;
  end_time: string;
  duration_minutes: number;
  status: string;
  source: string;
  special_requests: string | null;
  dietary_notes: string | null;
  occasion: string | null;
  reservation_code: string;
  table_ids: string[];
  notes: string | null;
}

interface TableOption {
  id: string;
  name: string;
  capacity: number;
  section: string | null;
}

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-yellow-100 text-yellow-800",
  confirmed: "bg-blue-100 text-blue-800",
  seated: "bg-green-100 text-green-800",
  completed: "bg-gray-100 text-gray-800",
  cancelled: "bg-red-100 text-red-800",
  no_show: "bg-red-200 text-red-900",
};

const SOURCE_LABELS: Record<string, string> = {
  manual: "Manual",
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  website: "Website",
  phone: "Phone",
  walk_in: "Walk-in",
};

export default function ReservationsPage() {
  const { selectedBusiness } = useSelectedBusiness();
  const supabase = createClient();

  const [reservations, setReservations] = useState<Reservation[]>([]);
  const [tables, setTables] = useState<TableOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [dateRange, setDateRange] = useState({
    start: format(startOfWeek(new Date(), { weekStartsOn: 1 }), "yyyy-MM-dd"),
    end: format(endOfWeek(new Date(), { weekStartsOn: 1 }), "yyyy-MM-dd"),
  });
  const [dialogOpen, setDialogOpen] = useState(false);

  const [form, setForm] = useState({
    customerName: "",
    customerPhone: "",
    customerEmail: "",
    partySize: 2,
    date: format(new Date(), "yyyy-MM-dd"),
    time: "19:00",
    duration: 90,
    specialRequests: "",
    dietaryNotes: "",
    occasion: "",
    tableIds: [] as string[],
  });

  const fetchReservations = useCallback(async () => {
    if (!selectedBusiness) return;
    setLoading(true);
    try {
      let query = supabase
        .from("reservations")
        .select("*")
        .eq("business_id", selectedBusiness.id)
        .gte("reservation_date", dateRange.start)
        .lte("reservation_date", dateRange.end)
        .order("reservation_date")
        .order("start_time");

      if (statusFilter !== "all") query = query.eq("status", statusFilter);
      if (sourceFilter !== "all") query = query.eq("source", sourceFilter);

      const { data } = await query;
      setReservations(data || []);
    } finally {
      setLoading(false);
    }
  }, [selectedBusiness, dateRange, statusFilter, sourceFilter]);

  const fetchTables = useCallback(async () => {
    if (!selectedBusiness) return;
    const { data } = await supabase
      .from("tables")
      .select("id, name, capacity, section")
      .eq("business_id", selectedBusiness.id)
      .eq("is_active", true)
      .order("name");
    setTables(data || []);
  }, [selectedBusiness]);

  useEffect(() => {
    fetchReservations();
    fetchTables();
  }, [fetchReservations, fetchTables]);

  const handleCreateReservation = async () => {
    if (!selectedBusiness) return;
    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId: selectedBusiness.id,
          customerName: form.customerName,
          customerPhone: form.customerPhone,
          customerEmail: form.customerEmail || undefined,
          partySize: form.partySize,
          date: form.date,
          time: form.time,
          duration: form.duration,
          specialRequests: form.specialRequests || undefined,
          dietaryNotes: form.dietaryNotes || undefined,
          occasion: form.occasion || undefined,
          tableIds: form.tableIds,
        }),
      });
      if (res.ok) {
        setDialogOpen(false);
        setForm({
          customerName: "",
          customerPhone: "",
          customerEmail: "",
          partySize: 2,
          date: format(new Date(), "yyyy-MM-dd"),
          time: "19:00",
          duration: 90,
          specialRequests: "",
          dietaryNotes: "",
          occasion: "",
          tableIds: [],
        });
        fetchReservations();
      }
    } catch (err) {
      console.error("Failed to create reservation:", err);
    }
  };

  const handleStatusChange = async (id: string, newStatus: string) => {
    if (!selectedBusiness) return;
    try {
      await fetch("/api/reservations", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          businessId: selectedBusiness.id,
          status: newStatus,
        }),
      });
      fetchReservations();
    } catch (err) {
      console.error("Failed to update status:", err);
    }
  };

  const filtered = reservations.filter((r) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      r.customer_name.toLowerCase().includes(q) ||
      r.customer_phone.includes(q) ||
      r.reservation_code.toLowerCase().includes(q)
    );
  });

  if (!selectedBusiness) {
    return (
      <div className="flex items-center justify-center h-64 text-muted-foreground">
        Select a business to manage reservations.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Reservations</h1>
          <p className="text-sm text-muted-foreground">
            Manage your restaurant reservations
          </p>
        </div>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button className="bg-orange-600 hover:bg-orange-700">
              <Plus className="mr-2 h-4 w-4" />
              New Reservation
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Create Reservation</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Customer Name *</Label>
                  <Input
                    id="name"
                    value={form.customerName}
                    onChange={(e) =>
                      setForm({ ...form, customerName: e.target.value })
                    }
                    placeholder="John Doe"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone *</Label>
                  <Input
                    id="phone"
                    value={form.customerPhone}
                    onChange={(e) =>
                      setForm({ ...form, customerPhone: e.target.value })
                    }
                    placeholder="+1 234 567 8900"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={form.customerEmail}
                  onChange={(e) =>
                    setForm({ ...form, customerEmail: e.target.value })
                  }
                  placeholder="john@example.com"
                />
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="partySize">Party Size *</Label>
                  <Input
                    id="partySize"
                    type="number"
                    min={1}
                    max={20}
                    value={form.partySize}
                    onChange={(e) =>
                      setForm({ ...form, partySize: parseInt(e.target.value) || 2 })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="date">Date *</Label>
                  <Input
                    id="date"
                    type="date"
                    value={form.date}
                    onChange={(e) =>
                      setForm({ ...form, date: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="time">Time *</Label>
                  <Input
                    id="time"
                    type="time"
                    value={form.time}
                    onChange={(e) =>
                      setForm({ ...form, time: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="duration">Duration (min)</Label>
                  <Select
                    value={String(form.duration)}
                    onValueChange={(v) =>
                      setForm({ ...form, duration: parseInt(v) })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="60">60 min</SelectItem>
                      <SelectItem value="90">90 min</SelectItem>
                      <SelectItem value="120">120 min</SelectItem>
                      <SelectItem value="150">150 min</SelectItem>
                      <SelectItem value="180">180 min</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="occasion">Occasion</Label>
                  <Select
                    value={form.occasion || "none"}
                    onValueChange={(v) =>
                      setForm({ ...form, occasion: v === "none" ? "" : v })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select occasion" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      <SelectItem value="birthday">Birthday</SelectItem>
                      <SelectItem value="anniversary">Anniversary</SelectItem>
                      <SelectItem value="date_night">Date Night</SelectItem>
                      <SelectItem value="business">Business</SelectItem>
                      <SelectItem value="celebration">Celebration</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              {tables.length > 0 && (
                <div className="space-y-2">
                  <Label>Table Assignment</Label>
                  <div className="flex flex-wrap gap-2">
                    {tables.map((table) => (
                      <Button
                        key={table.id}
                        type="button"
                        variant={
                          form.tableIds.includes(table.id)
                            ? "default"
                            : "outline"
                        }
                        size="sm"
                        onClick={() => {
                          setForm((prev) => ({
                            ...prev,
                            tableIds: prev.tableIds.includes(table.id)
                              ? prev.tableIds.filter((t) => t !== table.id)
                              : [...prev.tableIds, table.id],
                          }));
                        }}
                        className={
                          form.tableIds.includes(table.id)
                            ? "bg-orange-600 hover:bg-orange-700"
                            : ""
                        }
                      >
                        {table.name} ({table.capacity}p)
                      </Button>
                    ))}
                  </div>
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="specialRequests">Special Requests</Label>
                <Input
                  id="specialRequests"
                  value={form.specialRequests}
                  onChange={(e) =>
                    setForm({ ...form, specialRequests: e.target.value })
                  }
                  placeholder="Window seat, high chair..."
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="dietaryNotes">Dietary Notes</Label>
                <Input
                  id="dietaryNotes"
                  value={form.dietaryNotes}
                  onChange={(e) =>
                    setForm({ ...form, dietaryNotes: e.target.value })
                  }
                  placeholder="Vegetarian, gluten-free..."
                />
              </div>
              <Button
                onClick={handleCreateReservation}
                className="w-full bg-orange-600 hover:bg-orange-700"
                disabled={
                  !form.customerName || !form.customerPhone || !form.date || !form.time
                }
              >
                Create Reservation
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by name, phone, or code..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10"
              />
            </div>
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-muted-foreground" />
              <Input
                type="date"
                value={dateRange.start}
                onChange={(e) =>
                  setDateRange((prev) => ({ ...prev, start: e.target.value }))
                }
                className="w-36"
              />
              <span className="text-muted-foreground">to</span>
              <Input
                type="date"
                value={dateRange.end}
                onChange={(e) =>
                  setDateRange((prev) => ({ ...prev, end: e.target.value }))
                }
                className="w-36"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-36">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="confirmed">Confirmed</SelectItem>
                <SelectItem value="seated">Seated</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
                <SelectItem value="no_show">No Show</SelectItem>
              </SelectContent>
            </Select>
            <Select value={sourceFilter} onValueChange={setSourceFilter}>
              <SelectTrigger className="w-36">
                <SelectValue placeholder="Source" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Sources</SelectItem>
                <SelectItem value="manual">Manual</SelectItem>
                <SelectItem value="whatsapp">WhatsApp</SelectItem>
                <SelectItem value="instagram">Instagram</SelectItem>
                <SelectItem value="website">Website</SelectItem>
                <SelectItem value="phone">Phone</SelectItem>
                <SelectItem value="walk_in">Walk-in</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="flex items-center justify-center py-12 text-muted-foreground">
          Loading reservations...
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <CalendarDays className="h-12 w-12 text-muted-foreground/40 mb-4" />
            <p className="text-muted-foreground">No reservations found</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => (
            <Card key={r.id} className="hover:shadow-md transition-shadow">
              <CardContent className="py-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className="flex flex-col">
                      <span className="font-semibold text-gray-900">
                        {r.customer_name}
                      </span>
                      <div className="flex items-center gap-3 text-sm text-muted-foreground mt-1">
                        <span className="flex items-center gap-1">
                          <Phone className="h-3 w-3" />
                          {r.customer_phone}
                        </span>
                        <span className="flex items-center gap-1">
                          <Users className="h-3 w-3" />
                          {r.party_size} guests
                        </span>
                        <span className="flex items-center gap-1">
                          <CalendarDays className="h-3 w-3" />
                          {r.reservation_date}
                        </span>
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {r.start_time} - {r.end_time}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Badge variant="outline" className="text-xs">
                      {SOURCE_LABELS[r.source] || r.source}
                    </Badge>
                    <Badge
                      className={`${STATUS_COLORS[r.status] || "bg-gray-100 text-gray-800"} border-0`}
                    >
                      {r.status.replace("_", " ")}
                    </Badge>
                    <span className="text-xs text-muted-foreground font-mono">
                      {r.reservation_code}
                    </span>
                    {r.status === "pending" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleStatusChange(r.id, "confirmed")}
                        className="text-blue-600 border-blue-200 hover:bg-blue-50"
                      >
                        Confirm
                      </Button>
                    )}
                    {r.status === "confirmed" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleStatusChange(r.id, "seated")}
                        className="text-green-600 border-green-200 hover:bg-green-50"
                      >
                        Seat
                      </Button>
                    )}
                    {r.status === "seated" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleStatusChange(r.id, "completed")}
                        className="text-gray-600 border-gray-200 hover:bg-gray-50"
                      >
                        Complete
                      </Button>
                    )}
                    {(r.status === "pending" || r.status === "confirmed") && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleStatusChange(r.id, "cancelled")}
                        className="text-red-500 hover:text-red-700 hover:bg-red-50"
                      >
                        Cancel
                      </Button>
                    )}
                  </div>
                </div>
                {(r.special_requests || r.dietary_notes || r.occasion) && (
                  <div className="mt-2 flex gap-2 flex-wrap text-xs text-muted-foreground">
                    {r.occasion && (
                      <Badge variant="secondary" className="text-xs">
                        {r.occasion}
                      </Badge>
                    )}
                    {r.dietary_notes && (
                      <span className="italic">Diet: {r.dietary_notes}</span>
                    )}
                    {r.special_requests && (
                      <span className="italic">
                        Note: {r.special_requests}
                      </span>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
