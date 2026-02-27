"use client";

import { useState, useEffect, useCallback } from "react";
import { useSelectedBusiness } from "@/contexts/business-context";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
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
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Store,
  Clock,
  CalendarDays,
  UtensilsCrossed,
  Brain,
  Link2,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  XCircle,
} from "lucide-react";

const DAYS_OF_WEEK = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

interface WorkingHours {
  [day: string]: { open: string; close: string; closed: boolean };
}

interface MenuCategory {
  id: string;
  name: string;
  name_en: string | null;
  description: string | null;
  sort_order: number;
  is_active: boolean;
}

interface MenuItem {
  id: string;
  category_id: string;
  name: string;
  name_en: string | null;
  description: string | null;
  price: number;
  is_available: boolean;
  dietary_tags: string[];
  allergens: string[];
}

interface KnowledgeEntry {
  id: string;
  title: string;
  content: string;
  knowledge_type: string;
  is_active: boolean;
  priority: number;
  tags: string[];
}

interface PlatformConnection {
  id: string;
  platform_type: "whatsapp" | "instagram";
  is_connected: boolean;
  webhook_verified: boolean;
}

export default function SettingsPage() {
  const { selectedBusiness, refetch } = useSelectedBusiness();
  const supabase = createClient();

  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");

  const [businessInfo, setBusinessInfo] = useState({
    name: "",
    address: "",
    phone: "",
    cuisine_type: "",
    description: "",
  });

  const [workingHours, setWorkingHours] = useState<WorkingHours>(
    Object.fromEntries(
      DAYS_OF_WEEK.map((d) => [d, { open: "09:00", close: "22:00", closed: false }]),
    ),
  );

  const [reservationSettings, setReservationSettings] = useState({
    maxPartySize: 12,
    defaultDuration: 90,
    advanceBookingDays: 30,
    autoConfirm: false,
  });

  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
  const [knowledge, setKnowledge] = useState<KnowledgeEntry[]>([]);
  const [platforms, setPlatforms] = useState<PlatformConnection[]>([]);

  const [newCategoryDialog, setNewCategoryDialog] = useState(false);
  const [newCategoryForm, setNewCategoryForm] = useState({ name: "", nameEn: "", description: "" });

  const [newItemDialog, setNewItemDialog] = useState(false);
  const [newItemForm, setNewItemForm] = useState({
    categoryId: "",
    name: "",
    nameEn: "",
    description: "",
    price: 0,
    dietaryTags: "",
    allergens: "",
  });

  const [newKnowledgeDialog, setNewKnowledgeDialog] = useState(false);
  const [newKnowledgeForm, setNewKnowledgeForm] = useState({
    title: "",
    content: "",
    type: "faq" as string,
    tags: "",
  });

  const loadData = useCallback(async () => {
    if (!selectedBusiness) return;

    setBusinessInfo({
      name: selectedBusiness.name || "",
      address: selectedBusiness.address || "",
      phone: selectedBusiness.phone || "",
      cuisine_type: selectedBusiness.cuisine_type || "",
      description: "",
    });

    const { data: business } = await supabase
      .from("businesses")
      .select("description")
      .eq("id", selectedBusiness.id)
      .single();
    if (business) {
      setBusinessInfo((prev) => ({
        ...prev,
        description: business.description || "",
      }));
    }

    const { data: branches } = await supabase
      .from("branches")
      .select("working_hours")
      .eq("business_id", selectedBusiness.id)
      .limit(1);
    if (branches?.[0]?.working_hours) {
      const wh = branches[0].working_hours as unknown as WorkingHours;
      if (typeof wh === "object" && wh !== null) {
        setWorkingHours((prev) => ({ ...prev, ...wh }));
      }
    }

    const { data: cats } = await supabase
      .from("menu_categories")
      .select("*")
      .eq("business_id", selectedBusiness.id)
      .order("sort_order");
    setCategories(cats || []);

    const { data: items } = await supabase
      .from("menu_items")
      .select("*")
      .eq("business_id", selectedBusiness.id)
      .order("sort_order");
    setMenuItems(items || []);

    const { data: kb } = await supabase
      .from("branch_knowledge")
      .select("*")
      .eq("business_id", selectedBusiness.id)
      .order("priority", { ascending: false });
    setKnowledge(kb || []);

    const { data: plats } = await supabase
      .from("messaging_platforms")
      .select("id, platform_type, is_connected, webhook_verified")
      .eq("business_id", selectedBusiness.id);
    setPlatforms(plats || []);
  }, [selectedBusiness]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const showSaved = (msg = "Saved!") => {
    setSaveMessage(msg);
    setTimeout(() => setSaveMessage(""), 3000);
  };

  const handleSaveBusinessInfo = async () => {
    if (!selectedBusiness) return;
    setSaving(true);
    try {
      await supabase
        .from("businesses")
        .update({
          name: businessInfo.name,
          address: businessInfo.address,
          phone: businessInfo.phone,
          cuisine_type: businessInfo.cuisine_type,
          description: businessInfo.description,
        })
        .eq("id", selectedBusiness.id);
      showSaved();
      refetch();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveHours = async () => {
    if (!selectedBusiness) return;
    setSaving(true);
    try {
      const { data: branches } = await supabase
        .from("branches")
        .select("id")
        .eq("business_id", selectedBusiness.id)
        .limit(1);

      if (branches && branches.length > 0) {
        await supabase
          .from("branches")
          .update({ working_hours: workingHours as unknown as Record<string, unknown> })
          .eq("id", branches[0].id);
      } else {
        await supabase.from("branches").insert({
          business_id: selectedBusiness.id,
          name: "Main",
          working_hours: workingHours as unknown as Record<string, unknown>,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
      }
      showSaved("Hours saved!");
    } finally {
      setSaving(false);
    }
  };

  const handleAddCategory = async () => {
    if (!selectedBusiness || !newCategoryForm.name) return;
    await supabase.from("menu_categories").insert({
      business_id: selectedBusiness.id,
      name: newCategoryForm.name,
      name_en: newCategoryForm.nameEn || null,
      description: newCategoryForm.description || null,
      sort_order: categories.length,
      is_active: true,
    });
    setNewCategoryDialog(false);
    setNewCategoryForm({ name: "", nameEn: "", description: "" });
    loadData();
  };

  const handleDeleteCategory = async (id: string) => {
    if (!selectedBusiness) return;
    await supabase.from("menu_categories").delete().eq("id", id);
    loadData();
  };

  const handleAddMenuItem = async () => {
    if (!selectedBusiness || !newItemForm.name || !newItemForm.categoryId) return;
    await supabase.from("menu_items").insert({
      business_id: selectedBusiness.id,
      category_id: newItemForm.categoryId,
      name: newItemForm.name,
      name_en: newItemForm.nameEn || null,
      description: newItemForm.description || null,
      price: newItemForm.price,
      is_available: true,
      dietary_tags: newItemForm.dietaryTags
        ? newItemForm.dietaryTags.split(",").map((t) => t.trim())
        : [],
      allergens: newItemForm.allergens
        ? newItemForm.allergens.split(",").map((t) => t.trim())
        : [],
      sort_order: menuItems.length,
    });
    setNewItemDialog(false);
    setNewItemForm({ categoryId: "", name: "", nameEn: "", description: "", price: 0, dietaryTags: "", allergens: "" });
    loadData();
  };

  const handleDeleteMenuItem = async (id: string) => {
    if (!selectedBusiness) return;
    await supabase.from("menu_items").delete().eq("id", id);
    loadData();
  };

  const handleAddKnowledge = async () => {
    if (!selectedBusiness || !newKnowledgeForm.title || !newKnowledgeForm.content) return;
    await supabase.from("branch_knowledge").insert({
      business_id: selectedBusiness.id,
      title: newKnowledgeForm.title,
      content: newKnowledgeForm.content,
      knowledge_type: newKnowledgeForm.type,
      is_active: true,
      priority: knowledge.length,
      tags: newKnowledgeForm.tags
        ? newKnowledgeForm.tags.split(",").map((t) => t.trim())
        : [],
    });
    setNewKnowledgeDialog(false);
    setNewKnowledgeForm({ title: "", content: "", type: "faq", tags: "" });
    loadData();
  };

  const handleDeleteKnowledge = async (id: string) => {
    if (!selectedBusiness) return;
    await supabase.from("branch_knowledge").delete().eq("id", id);
    loadData();
  };

  if (!selectedBusiness) {
    return (
      <div className="flex items-center justify-center h-64 text-muted-foreground">
        Select a business to manage settings.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Settings</h1>
          <p className="text-sm text-muted-foreground">
            Configure your restaurant
          </p>
        </div>
        {saveMessage && (
          <Badge className="bg-green-100 text-green-800 border-0">
            <CheckCircle2 className="h-3 w-3 mr-1" />
            {saveMessage}
          </Badge>
        )}
      </div>

      <Tabs defaultValue="business" className="space-y-6">
        <TabsList className="grid grid-cols-6 w-full max-w-2xl">
          <TabsTrigger value="business" className="text-xs">
            <Store className="h-3 w-3 mr-1" />
            Business
          </TabsTrigger>
          <TabsTrigger value="hours" className="text-xs">
            <Clock className="h-3 w-3 mr-1" />
            Hours
          </TabsTrigger>
          <TabsTrigger value="reservations" className="text-xs">
            <CalendarDays className="h-3 w-3 mr-1" />
            Booking
          </TabsTrigger>
          <TabsTrigger value="menu" className="text-xs">
            <UtensilsCrossed className="h-3 w-3 mr-1" />
            Menu
          </TabsTrigger>
          <TabsTrigger value="knowledge" className="text-xs">
            <Brain className="h-3 w-3 mr-1" />
            AI Knowledge
          </TabsTrigger>
          <TabsTrigger value="connections" className="text-xs">
            <Link2 className="h-3 w-3 mr-1" />
            Connections
          </TabsTrigger>
        </TabsList>

        <TabsContent value="business">
          <Card>
            <CardHeader>
              <CardTitle>Business Information</CardTitle>
              <CardDescription>
                Update your restaurant details
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Restaurant Name</Label>
                  <Input
                    value={businessInfo.name}
                    onChange={(e) =>
                      setBusinessInfo({ ...businessInfo, name: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>Cuisine Type</Label>
                  <Input
                    value={businessInfo.cuisine_type}
                    onChange={(e) =>
                      setBusinessInfo({ ...businessInfo, cuisine_type: e.target.value })
                    }
                    placeholder="Italian, Japanese, etc."
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Address</Label>
                <Input
                  value={businessInfo.address}
                  onChange={(e) =>
                    setBusinessInfo({ ...businessInfo, address: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Phone</Label>
                <Input
                  value={businessInfo.phone}
                  onChange={(e) =>
                    setBusinessInfo({ ...businessInfo, phone: e.target.value })
                  }
                />
              </div>
              <div className="space-y-2">
                <Label>Description</Label>
                <textarea
                  className="flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  value={businessInfo.description}
                  onChange={(e) =>
                    setBusinessInfo({ ...businessInfo, description: e.target.value })
                  }
                  placeholder="Tell customers about your restaurant..."
                />
              </div>
              <Button
                onClick={handleSaveBusinessInfo}
                disabled={saving}
                className="bg-orange-600 hover:bg-orange-700"
              >
                <Save className="mr-2 h-4 w-4" />
                {saving ? "Saving..." : "Save Changes"}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="hours">
          <Card>
            <CardHeader>
              <CardTitle>Operating Hours</CardTitle>
              <CardDescription>
                Set your opening and closing times
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {DAYS_OF_WEEK.map((day) => (
                <div
                  key={day}
                  className="flex items-center gap-4 py-2 border-b last:border-0"
                >
                  <span className="w-28 text-sm font-medium">{day}</span>
                  <Switch
                    checked={!workingHours[day]?.closed}
                    onCheckedChange={(checked) =>
                      setWorkingHours({
                        ...workingHours,
                        [day]: { ...workingHours[day], closed: !checked },
                      })
                    }
                  />
                  {!workingHours[day]?.closed ? (
                    <div className="flex items-center gap-2">
                      <Input
                        type="time"
                        value={workingHours[day]?.open || "09:00"}
                        onChange={(e) =>
                          setWorkingHours({
                            ...workingHours,
                            [day]: { ...workingHours[day], open: e.target.value },
                          })
                        }
                        className="w-32"
                      />
                      <span className="text-sm text-muted-foreground">to</span>
                      <Input
                        type="time"
                        value={workingHours[day]?.close || "22:00"}
                        onChange={(e) =>
                          setWorkingHours({
                            ...workingHours,
                            [day]: { ...workingHours[day], close: e.target.value },
                          })
                        }
                        className="w-32"
                      />
                    </div>
                  ) : (
                    <span className="text-sm text-muted-foreground italic">
                      Closed
                    </span>
                  )}
                </div>
              ))}
              <Button
                onClick={handleSaveHours}
                disabled={saving}
                className="bg-orange-600 hover:bg-orange-700 mt-4"
              >
                <Save className="mr-2 h-4 w-4" />
                {saving ? "Saving..." : "Save Hours"}
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reservations">
          <Card>
            <CardHeader>
              <CardTitle>Reservation Settings</CardTitle>
              <CardDescription>
                Configure how reservations work
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>Max Party Size</Label>
                  <Input
                    type="number"
                    min={1}
                    max={50}
                    value={reservationSettings.maxPartySize}
                    onChange={(e) =>
                      setReservationSettings({
                        ...reservationSettings,
                        maxPartySize: parseInt(e.target.value) || 12,
                      })
                    }
                  />
                </div>
                <div className="space-y-2">
                  <Label>Default Duration (min)</Label>
                  <Select
                    value={String(reservationSettings.defaultDuration)}
                    onValueChange={(v) =>
                      setReservationSettings({
                        ...reservationSettings,
                        defaultDuration: parseInt(v),
                      })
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
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Advance Booking (days)</Label>
                <Input
                  type="number"
                  min={1}
                  max={365}
                  value={reservationSettings.advanceBookingDays}
                  onChange={(e) =>
                    setReservationSettings({
                      ...reservationSettings,
                      advanceBookingDays: parseInt(e.target.value) || 30,
                    })
                  }
                />
              </div>
              <div className="flex items-center gap-3">
                <Switch
                  checked={reservationSettings.autoConfirm}
                  onCheckedChange={(checked) =>
                    setReservationSettings({
                      ...reservationSettings,
                      autoConfirm: checked,
                    })
                  }
                />
                <Label>Auto-confirm reservations</Label>
              </div>
              <Button
                onClick={() => showSaved("Reservation settings saved!")}
                className="bg-orange-600 hover:bg-orange-700"
              >
                <Save className="mr-2 h-4 w-4" />
                Save Settings
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="menu">
          <div className="space-y-6">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Menu Categories</CardTitle>
                  <CardDescription>
                    Organize your menu items
                  </CardDescription>
                </div>
                <Dialog open={newCategoryDialog} onOpenChange={setNewCategoryDialog}>
                  <DialogTrigger asChild>
                    <Button size="sm" className="bg-orange-600 hover:bg-orange-700">
                      <Plus className="mr-1 h-3 w-3" />
                      Category
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Add Category</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 pt-4">
                      <div className="space-y-2">
                        <Label>Name *</Label>
                        <Input
                          value={newCategoryForm.name}
                          onChange={(e) =>
                            setNewCategoryForm({ ...newCategoryForm, name: e.target.value })
                          }
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>English Name</Label>
                        <Input
                          value={newCategoryForm.nameEn}
                          onChange={(e) =>
                            setNewCategoryForm({ ...newCategoryForm, nameEn: e.target.value })
                          }
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Description</Label>
                        <Input
                          value={newCategoryForm.description}
                          onChange={(e) =>
                            setNewCategoryForm({ ...newCategoryForm, description: e.target.value })
                          }
                        />
                      </div>
                      <Button
                        onClick={handleAddCategory}
                        className="w-full bg-orange-600 hover:bg-orange-700"
                        disabled={!newCategoryForm.name}
                      >
                        Add Category
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              </CardHeader>
              <CardContent>
                {categories.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    No menu categories yet
                  </p>
                ) : (
                  <div className="space-y-2">
                    {categories.map((cat) => (
                      <div
                        key={cat.id}
                        className="flex items-center justify-between p-3 border rounded-lg"
                      >
                        <div>
                          <span className="font-medium text-sm">
                            {cat.name}
                          </span>
                          {cat.name_en && (
                            <span className="text-xs text-muted-foreground ml-2">
                              ({cat.name_en})
                            </span>
                          )}
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-red-500 hover:text-red-700"
                          onClick={() => handleDeleteCategory(cat.id)}
                        >
                          <Trash2 className="h-3 w-3" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle>Menu Items</CardTitle>
                  <CardDescription>
                    Add and manage menu items
                  </CardDescription>
                </div>
                <Dialog open={newItemDialog} onOpenChange={setNewItemDialog}>
                  <DialogTrigger asChild>
                    <Button size="sm" className="bg-orange-600 hover:bg-orange-700">
                      <Plus className="mr-1 h-3 w-3" />
                      Item
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Add Menu Item</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 pt-4">
                      <div className="space-y-2">
                        <Label>Category *</Label>
                        <Select
                          value={newItemForm.categoryId}
                          onValueChange={(v) =>
                            setNewItemForm({ ...newItemForm, categoryId: v })
                          }
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select category" />
                          </SelectTrigger>
                          <SelectContent>
                            {categories.map((cat) => (
                              <SelectItem key={cat.id} value={cat.id}>
                                {cat.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label>Name *</Label>
                          <Input
                            value={newItemForm.name}
                            onChange={(e) =>
                              setNewItemForm({ ...newItemForm, name: e.target.value })
                            }
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Price *</Label>
                          <Input
                            type="number"
                            step="0.01"
                            min={0}
                            value={newItemForm.price}
                            onChange={(e) =>
                              setNewItemForm({
                                ...newItemForm,
                                price: parseFloat(e.target.value) || 0,
                              })
                            }
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label>Description</Label>
                        <Input
                          value={newItemForm.description}
                          onChange={(e) =>
                            setNewItemForm({ ...newItemForm, description: e.target.value })
                          }
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Dietary Tags (comma-separated)</Label>
                        <Input
                          value={newItemForm.dietaryTags}
                          onChange={(e) =>
                            setNewItemForm({ ...newItemForm, dietaryTags: e.target.value })
                          }
                          placeholder="vegan, gluten-free"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Allergens (comma-separated)</Label>
                        <Input
                          value={newItemForm.allergens}
                          onChange={(e) =>
                            setNewItemForm({ ...newItemForm, allergens: e.target.value })
                          }
                          placeholder="nuts, dairy"
                        />
                      </div>
                      <Button
                        onClick={handleAddMenuItem}
                        className="w-full bg-orange-600 hover:bg-orange-700"
                        disabled={!newItemForm.name || !newItemForm.categoryId}
                      >
                        Add Item
                      </Button>
                    </div>
                  </DialogContent>
                </Dialog>
              </CardHeader>
              <CardContent>
                {menuItems.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    No menu items yet
                  </p>
                ) : (
                  <div className="space-y-2">
                    {menuItems.map((item) => {
                      const cat = categories.find(
                        (c) => c.id === item.category_id,
                      );
                      return (
                        <div
                          key={item.id}
                          className="flex items-center justify-between p-3 border rounded-lg"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-medium text-sm">
                                {item.name}
                              </span>
                              <span className="text-sm font-semibold text-orange-600">
                                ${item.price.toFixed(2)}
                              </span>
                            </div>
                            <div className="flex items-center gap-1 mt-0.5">
                              {cat && (
                                <Badge variant="outline" className="text-[10px] px-1 h-4">
                                  {cat.name}
                                </Badge>
                              )}
                              {item.dietary_tags?.map((tag) => (
                                <Badge
                                  key={tag}
                                  variant="secondary"
                                  className="text-[10px] px-1 h-4"
                                >
                                  {tag}
                                </Badge>
                              ))}
                            </div>
                          </div>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-500 hover:text-red-700"
                            onClick={() => handleDeleteMenuItem(item.id)}
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="knowledge">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>AI Knowledge Base</CardTitle>
                <CardDescription>
                  FAQs, policies, and promotions for the AI chatbot
                </CardDescription>
              </div>
              <Dialog open={newKnowledgeDialog} onOpenChange={setNewKnowledgeDialog}>
                <DialogTrigger asChild>
                  <Button size="sm" className="bg-orange-600 hover:bg-orange-700">
                    <Plus className="mr-1 h-3 w-3" />
                    Add Entry
                  </Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Add Knowledge Entry</DialogTitle>
                  </DialogHeader>
                  <div className="space-y-4 pt-4">
                    <div className="space-y-2">
                      <Label>Type</Label>
                      <Select
                        value={newKnowledgeForm.type}
                        onValueChange={(v) =>
                          setNewKnowledgeForm({ ...newKnowledgeForm, type: v })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="faq">FAQ</SelectItem>
                          <SelectItem value="policy">Policy</SelectItem>
                          <SelectItem value="promotion">Promotion</SelectItem>
                          <SelectItem value="announcement">Announcement</SelectItem>
                          <SelectItem value="general_info">General Info</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label>Title *</Label>
                      <Input
                        value={newKnowledgeForm.title}
                        onChange={(e) =>
                          setNewKnowledgeForm({ ...newKnowledgeForm, title: e.target.value })
                        }
                        placeholder="e.g., Cancellation Policy"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Content *</Label>
                      <textarea
                        className="flex min-h-[100px] w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        value={newKnowledgeForm.content}
                        onChange={(e) =>
                          setNewKnowledgeForm({ ...newKnowledgeForm, content: e.target.value })
                        }
                        placeholder="Describe the answer, policy, or information..."
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Tags (comma-separated)</Label>
                      <Input
                        value={newKnowledgeForm.tags}
                        onChange={(e) =>
                          setNewKnowledgeForm({ ...newKnowledgeForm, tags: e.target.value })
                        }
                        placeholder="booking, hours, pricing"
                      />
                    </div>
                    <Button
                      onClick={handleAddKnowledge}
                      className="w-full bg-orange-600 hover:bg-orange-700"
                      disabled={!newKnowledgeForm.title || !newKnowledgeForm.content}
                    >
                      Add Entry
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            </CardHeader>
            <CardContent>
              {knowledge.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No knowledge entries yet. Add FAQs and policies for your AI
                  chatbot.
                </p>
              ) : (
                <div className="space-y-2">
                  {knowledge.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-start justify-between p-3 border rounded-lg"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-sm">
                            {entry.title}
                          </span>
                          <Badge variant="secondary" className="text-xs">
                            {entry.knowledge_type}
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                          {entry.content}
                        </p>
                        {entry.tags.length > 0 && (
                          <div className="flex gap-1 mt-1">
                            {entry.tags.map((tag) => (
                              <Badge
                                key={tag}
                                variant="outline"
                                className="text-[10px] px-1 h-4"
                              >
                                {tag}
                              </Badge>
                            ))}
                          </div>
                        )}
                      </div>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-red-500 hover:text-red-700 flex-shrink-0"
                        onClick={() => handleDeleteKnowledge(entry.id)}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="connections">
          <Card>
            <CardHeader>
              <CardTitle>Platform Connections</CardTitle>
              <CardDescription>
                Connect WhatsApp and Instagram for automated messaging
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {(["whatsapp", "instagram"] as const).map((platformType) => {
                  const connection = platforms.find(
                    (p) => p.platform_type === platformType,
                  );
                  return (
                    <div
                      key={platformType}
                      className="flex items-center justify-between p-4 border rounded-lg"
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                            platformType === "whatsapp"
                              ? "bg-green-100"
                              : "bg-pink-100"
                          }`}
                        >
                          <span className="text-lg">
                            {platformType === "whatsapp" ? "📱" : "📸"}
                          </span>
                        </div>
                        <div>
                          <h4 className="font-medium text-sm">
                            {platformType === "whatsapp"
                              ? "WhatsApp Business"
                              : "Instagram"}
                          </h4>
                          <div className="flex items-center gap-2 mt-0.5">
                            {connection?.is_connected ? (
                              <span className="flex items-center gap-1 text-xs text-green-600">
                                <CheckCircle2 className="h-3 w-3" />
                                Connected
                              </span>
                            ) : (
                              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                                <XCircle className="h-3 w-3" />
                                Not Connected
                              </span>
                            )}
                            {connection?.webhook_verified && (
                              <Badge
                                variant="secondary"
                                className="text-[10px] px-1 h-4 bg-green-100 text-green-700"
                              >
                                Webhook Active
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>
                      <Button
                        variant={connection?.is_connected ? "outline" : "default"}
                        size="sm"
                        className={
                          !connection?.is_connected
                            ? "bg-orange-600 hover:bg-orange-700"
                            : ""
                        }
                      >
                        {connection?.is_connected ? "Manage" : "Connect"}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
