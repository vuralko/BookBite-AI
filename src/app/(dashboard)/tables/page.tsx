"use client";

import { useState, useEffect, useCallback } from "react";
import { useSelectedBusiness } from "@/contexts/business-context";
import { createClient } from "@/lib/supabase/client";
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
  Grid3X3,
  Plus,
  Users,
  CheckCircle2,
  AlertCircle,
  Wrench,
} from "lucide-react";

interface Table {
  id: string;
  name: string;
  capacity: number;
  section: string | null;
  status: "available" | "reserved" | "occupied" | "maintenance";
  is_active: boolean;
}

const STATUS_CONFIG: Record<
  string,
  { label: string; color: string; icon: typeof CheckCircle2; bg: string }
> = {
  available: {
    label: "Available",
    color: "text-green-700",
    icon: CheckCircle2,
    bg: "bg-green-50 border-green-200",
  },
  reserved: {
    label: "Reserved",
    color: "text-blue-700",
    icon: AlertCircle,
    bg: "bg-blue-50 border-blue-200",
  },
  occupied: {
    label: "Occupied",
    color: "text-orange-700",
    icon: Users,
    bg: "bg-orange-50 border-orange-200",
  },
  maintenance: {
    label: "Maintenance",
    color: "text-gray-700",
    icon: Wrench,
    bg: "bg-gray-50 border-gray-200",
  },
};

export default function TablesPage() {
  const { selectedBusiness } = useSelectedBusiness();
  const supabase = createClient();

  const [tables, setTables] = useState<Table[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTable, setEditTable] = useState<Table | null>(null);

  const [form, setForm] = useState({
    name: "",
    capacity: 4,
    section: "",
  });

  const fetchTables = useCallback(async () => {
    if (!selectedBusiness) return;
    setLoading(true);
    try {
      const { data } = await supabase
        .from("tables")
        .select("*")
        .eq("business_id", selectedBusiness.id)
        .eq("is_active", true)
        .order("section")
        .order("name");
      setTables(data || []);
    } finally {
      setLoading(false);
    }
  }, [selectedBusiness]);

  useEffect(() => {
    fetchTables();
  }, [fetchTables]);

  const handleSave = async () => {
    if (!selectedBusiness) return;

    const method = editTable ? "PUT" : "POST";
    const body = editTable
      ? {
          id: editTable.id,
          businessId: selectedBusiness.id,
          name: form.name,
          capacity: form.capacity,
          section: form.section || null,
        }
      : {
          businessId: selectedBusiness.id,
          name: form.name,
          capacity: form.capacity,
          section: form.section || undefined,
        };

    try {
      await fetch("/api/tables", {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      setDialogOpen(false);
      setEditTable(null);
      setForm({ name: "", capacity: 4, section: "" });
      fetchTables();
    } catch (err) {
      console.error("Failed to save table:", err);
    }
  };

  const handleStatusChange = async (
    id: string,
    newStatus: string,
  ) => {
    if (!selectedBusiness) return;
    try {
      await fetch("/api/tables", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          businessId: selectedBusiness.id,
          status: newStatus,
        }),
      });
      fetchTables();
    } catch (err) {
      console.error("Failed to update table status:", err);
    }
  };

  const handleDelete = async (id: string) => {
    if (!selectedBusiness) return;
    try {
      await fetch(
        `/api/tables?id=${id}&businessId=${selectedBusiness.id}`,
        { method: "DELETE" },
      );
      fetchTables();
    } catch (err) {
      console.error("Failed to delete table:", err);
    }
  };

  const openEdit = (table: Table) => {
    setEditTable(table);
    setForm({
      name: table.name,
      capacity: table.capacity,
      section: table.section || "",
    });
    setDialogOpen(true);
  };

  const openCreate = () => {
    setEditTable(null);
    setForm({ name: "", capacity: 4, section: "" });
    setDialogOpen(true);
  };

  const totalTables = tables.length;
  const totalCapacity = tables.reduce((sum, t) => sum + t.capacity, 0);
  const availableTables = tables.filter(
    (t) => t.status === "available",
  ).length;

  const sections = Array.from(
    new Set(tables.map((t) => t.section || "Unassigned")),
  );

  if (!selectedBusiness) {
    return (
      <div className="flex items-center justify-center h-64 text-muted-foreground">
        Select a business to manage tables.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Tables</h1>
          <p className="text-sm text-muted-foreground">
            Manage your restaurant floor plan
          </p>
        </div>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button
              className="bg-orange-600 hover:bg-orange-700"
              onClick={openCreate}
            >
              <Plus className="mr-2 h-4 w-4" />
              Add Table
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {editTable ? "Edit Table" : "Add Table"}
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-4">
              <div className="space-y-2">
                <Label htmlFor="tableName">Table Name *</Label>
                <Input
                  id="tableName"
                  value={form.name}
                  onChange={(e) =>
                    setForm({ ...form, name: e.target.value })
                  }
                  placeholder="Table 1, VIP Booth, Patio 3..."
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tableCapacity">Capacity *</Label>
                <Input
                  id="tableCapacity"
                  type="number"
                  min={1}
                  max={30}
                  value={form.capacity}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      capacity: parseInt(e.target.value) || 1,
                    })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="tableSection">Section</Label>
                <Input
                  id="tableSection"
                  value={form.section}
                  onChange={(e) =>
                    setForm({ ...form, section: e.target.value })
                  }
                  placeholder="Main Floor, Patio, VIP..."
                />
              </div>
              <Button
                onClick={handleSave}
                className="w-full bg-orange-600 hover:bg-orange-700"
                disabled={!form.name}
              >
                {editTable ? "Update Table" : "Add Table"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total Tables</p>
                <p className="text-2xl font-bold">{totalTables}</p>
              </div>
              <Grid3X3 className="h-8 w-8 text-orange-500" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total Capacity</p>
                <p className="text-2xl font-bold">{totalCapacity}</p>
              </div>
              <Users className="h-8 w-8 text-blue-500" />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Available Now</p>
                <p className="text-2xl font-bold">{availableTables}</p>
              </div>
              <CheckCircle2 className="h-8 w-8 text-green-500" />
            </div>
          </CardContent>
        </Card>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12 text-muted-foreground">
          Loading tables...
        </div>
      ) : tables.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Grid3X3 className="h-12 w-12 text-muted-foreground/40 mb-4" />
            <p className="text-muted-foreground">No tables configured yet</p>
            <Button
              className="mt-4 bg-orange-600 hover:bg-orange-700"
              onClick={openCreate}
            >
              <Plus className="mr-2 h-4 w-4" />
              Add Your First Table
            </Button>
          </CardContent>
        </Card>
      ) : (
        sections.map((section) => (
          <div key={section}>
            <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-3">
              {section}
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {tables
                .filter(
                  (t) => (t.section || "Unassigned") === section,
                )
                .map((table) => {
                  const config = STATUS_CONFIG[table.status];
                  const StatusIcon = config.icon;
                  return (
                    <Card
                      key={table.id}
                      className={`cursor-pointer transition-all hover:shadow-md border ${config.bg}`}
                      onClick={() => openEdit(table)}
                    >
                      <CardContent className="pt-4 pb-3">
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-semibold text-sm">
                            {table.name}
                          </span>
                          <StatusIcon
                            className={`h-4 w-4 ${config.color}`}
                          />
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-muted-foreground">
                            {table.capacity} seats
                          </span>
                          <Badge
                            variant="secondary"
                            className={`text-xs ${config.color}`}
                          >
                            {config.label}
                          </Badge>
                        </div>
                        <div className="flex gap-1 mt-3 flex-wrap">
                          {(
                            ["available", "reserved", "occupied", "maintenance"] as const
                          )
                            .filter((s) => s !== table.status)
                            .map((s) => (
                              <Button
                                key={s}
                                size="sm"
                                variant="ghost"
                                className="h-6 text-xs px-2"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleStatusChange(table.id, s);
                                }}
                              >
                                {STATUS_CONFIG[s].label}
                              </Button>
                            ))}
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 text-xs px-2 text-red-500 hover:text-red-700"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDelete(table.id);
                            }}
                          >
                            Remove
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
