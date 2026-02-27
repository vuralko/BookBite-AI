"use client";

import { useState, useEffect, useCallback } from "react";
import { useSelectedBusiness } from "@/contexts/business-context";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Users,
  Search,
  Phone,
  Mail,
  Calendar,
  DollarSign,
  Star,
  UserCheck,
  AlertTriangle,
} from "lucide-react";

interface Customer {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  platform_type: "whatsapp" | "instagram";
  dietary_preferences: string[] | null;
  allergies: string[] | null;
  lifecycle_stage: string | null;
  value_tier: string | null;
  total_bookings: number;
  total_spent: number;
  last_booking_date: string | null;
  notes: string | null;
  preferred_seating: string | null;
  churn_risk_score: number;
  created_at: string;
}

const LIFECYCLE_COLORS: Record<string, string> = {
  new: "bg-blue-100 text-blue-800",
  regular: "bg-green-100 text-green-800",
  vip: "bg-purple-100 text-purple-800",
  "at-risk": "bg-red-100 text-red-800",
};

export default function CustomersPage() {
  const { selectedBusiness } = useSelectedBusiness();
  const supabase = createClient();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [segmentFilter, setSegmentFilter] = useState("all");
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(
    null,
  );
  const [detailOpen, setDetailOpen] = useState(false);

  const fetchCustomers = useCallback(async () => {
    if (!selectedBusiness) return;
    setLoading(true);
    try {
      let query = supabase
        .from("chat_customers")
        .select("*")
        .eq("business_id", selectedBusiness.id)
        .order("updated_at", { ascending: false });

      if (segmentFilter !== "all") {
        query = query.eq("lifecycle_stage", segmentFilter);
      }

      const { data } = await query;
      setCustomers(data || []);
    } finally {
      setLoading(false);
    }
  }, [selectedBusiness, segmentFilter]);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  const filtered = customers.filter((c) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      c.name?.toLowerCase().includes(q) ||
      c.phone?.includes(q) ||
      c.email?.toLowerCase().includes(q)
    );
  });

  const openDetail = (customer: Customer) => {
    setSelectedCustomer(customer);
    setDetailOpen(true);
  };

  if (!selectedBusiness) {
    return (
      <div className="flex items-center justify-center h-64 text-muted-foreground">
        Select a business to manage customers.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Customers</h1>
        <p className="text-sm text-muted-foreground">
          View and manage your customer database
        </p>
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-wrap items-center gap-4">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by name, phone, or email..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={segmentFilter} onValueChange={setSegmentFilter}>
              <SelectTrigger className="w-40">
                <SelectValue placeholder="Segment" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Segments</SelectItem>
                <SelectItem value="new">New</SelectItem>
                <SelectItem value="regular">Regular</SelectItem>
                <SelectItem value="vip">VIP</SelectItem>
                <SelectItem value="at-risk">At Risk</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="flex items-center justify-center py-12 text-muted-foreground">
          Loading customers...
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Users className="h-12 w-12 text-muted-foreground/40 mb-4" />
            <p className="text-muted-foreground">No customers found</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((customer) => (
            <Card
              key={customer.id}
              className="cursor-pointer hover:shadow-md transition-shadow"
              onClick={() => openDetail(customer)}
            >
              <CardContent className="pt-5 pb-4">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex-1 min-w-0">
                    <h3 className="font-semibold text-gray-900 truncate">
                      {customer.name || "Unknown"}
                    </h3>
                    <div className="flex items-center gap-1 text-xs text-muted-foreground mt-0.5">
                      <Badge variant="outline" className="text-xs px-1.5">
                        {customer.platform_type === "whatsapp"
                          ? "WhatsApp"
                          : "Instagram"}
                      </Badge>
                    </div>
                  </div>
                  {customer.lifecycle_stage && (
                    <Badge
                      className={`text-xs border-0 ${LIFECYCLE_COLORS[customer.lifecycle_stage] || "bg-gray-100 text-gray-800"}`}
                    >
                      {customer.lifecycle_stage.toUpperCase()}
                    </Badge>
                  )}
                </div>
                <div className="space-y-1 text-sm text-muted-foreground">
                  {customer.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="h-3 w-3" />
                      <span>{customer.phone}</span>
                    </div>
                  )}
                  {customer.email && (
                    <div className="flex items-center gap-2">
                      <Mail className="h-3 w-3" />
                      <span className="truncate">{customer.email}</span>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-4 mt-3 pt-3 border-t text-xs text-muted-foreground">
                  <span className="flex items-center gap-1">
                    <Calendar className="h-3 w-3" />
                    {customer.total_bookings} visits
                  </span>
                  <span className="flex items-center gap-1">
                    <DollarSign className="h-3 w-3" />$
                    {customer.total_spent.toFixed(0)}
                  </span>
                  {customer.churn_risk_score > 50 && (
                    <span className="flex items-center gap-1 text-red-500">
                      <AlertTriangle className="h-3 w-3" />
                      Churn risk
                    </span>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Customer Details</DialogTitle>
          </DialogHeader>
          {selectedCustomer && (
            <div className="space-y-4 pt-2">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-orange-100">
                  <Users className="h-6 w-6 text-orange-600" />
                </div>
                <div>
                  <h3 className="font-semibold text-lg">
                    {selectedCustomer.name || "Unknown"}
                  </h3>
                  {selectedCustomer.lifecycle_stage && (
                    <Badge
                      className={`text-xs border-0 ${LIFECYCLE_COLORS[selectedCustomer.lifecycle_stage] || "bg-gray-100 text-gray-800"}`}
                    >
                      {selectedCustomer.lifecycle_stage.toUpperCase()}
                    </Badge>
                  )}
                </div>
              </div>

              <div className="space-y-2 text-sm">
                {selectedCustomer.phone && (
                  <div className="flex items-center gap-3">
                    <Phone className="h-4 w-4 text-muted-foreground" />
                    <span>{selectedCustomer.phone}</span>
                  </div>
                )}
                {selectedCustomer.email && (
                  <div className="flex items-center gap-3">
                    <Mail className="h-4 w-4 text-muted-foreground" />
                    <span>{selectedCustomer.email}</span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <Card>
                  <CardContent className="pt-3 pb-3">
                    <p className="text-xs text-muted-foreground">Visits</p>
                    <p className="text-xl font-bold">
                      {selectedCustomer.total_bookings}
                    </p>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="pt-3 pb-3">
                    <p className="text-xs text-muted-foreground">
                      Total Spent
                    </p>
                    <p className="text-xl font-bold">
                      ${selectedCustomer.total_spent.toFixed(0)}
                    </p>
                  </CardContent>
                </Card>
              </div>

              {(selectedCustomer.dietary_preferences?.length ||
                selectedCustomer.allergies?.length) && (
                <div className="space-y-2">
                  {selectedCustomer.dietary_preferences &&
                    selectedCustomer.dietary_preferences.length > 0 && (
                      <div>
                        <p className="text-xs font-medium text-muted-foreground mb-1">
                          Dietary Preferences
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {selectedCustomer.dietary_preferences.map((pref) => (
                            <Badge key={pref} variant="secondary" className="text-xs">
                              {pref}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  {selectedCustomer.allergies &&
                    selectedCustomer.allergies.length > 0 && (
                      <div>
                        <p className="text-xs font-medium text-muted-foreground mb-1">
                          Allergies
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {selectedCustomer.allergies.map((allergy) => (
                            <Badge
                              key={allergy}
                              variant="destructive"
                              className="text-xs"
                            >
                              {allergy}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                </div>
              )}

              {selectedCustomer.preferred_seating && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1">
                    Preferred Seating
                  </p>
                  <p className="text-sm">{selectedCustomer.preferred_seating}</p>
                </div>
              )}

              {selectedCustomer.notes && (
                <div>
                  <p className="text-xs font-medium text-muted-foreground mb-1">
                    Notes
                  </p>
                  <p className="text-sm text-gray-700">
                    {selectedCustomer.notes}
                  </p>
                </div>
              )}

              {selectedCustomer.last_booking_date && (
                <p className="text-xs text-muted-foreground">
                  Last visit: {selectedCustomer.last_booking_date}
                </p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
