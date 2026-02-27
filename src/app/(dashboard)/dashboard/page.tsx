"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/auth-context";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { CalendarDays, Users, Grid3X3, Clock } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";

interface Reservation {
  id: string;
  customer_name: string;
  party_size: number;
  reservation_date: string;
  reservation_time: string;
  status: string;
  table_number?: string;
  notes?: string;
}

interface DashboardStats {
  todayReservations: number;
  totalCovers: number;
  occupancyRate: number;
}

export default function DashboardPage() {
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats>({
    todayReservations: 0,
    totalCovers: 0,
    occupancyRate: 0,
  });
  const [upcomingReservations, setUpcomingReservations] = useState<Reservation[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboardData = async () => {
      const supabase = createClient();
      const today = new Date().toISOString().split("T")[0];

      const businessId = user?.user_metadata?.business_id;
      if (!businessId) {
        setLoading(false);
        return;
      }

      try {
        const { data: reservations } = await supabase
          .from("reservations")
          .select("*")
          .eq("business_id", businessId)
          .eq("reservation_date", today)
          .order("reservation_time", { ascending: true });

        const todayReservations = reservations ?? [];

        const { count: totalTables } = await supabase
          .from("tables")
          .select("*", { count: "exact", head: true })
          .eq("business_id", businessId);

        const totalCovers = todayReservations.reduce(
          (sum, r) => sum + (r.party_size || 0),
          0
        );

        const confirmedCount = todayReservations.filter(
          (r) => r.status === "confirmed" || r.status === "seated"
        ).length;

        const occupancyRate =
          totalTables && totalTables > 0
            ? Math.round((confirmedCount / totalTables) * 100)
            : 0;

        setStats({
          todayReservations: todayReservations.length,
          totalCovers,
          occupancyRate: Math.min(occupancyRate, 100),
        });

        const now = new Date().toLocaleTimeString("en-US", { hour12: false });
        const upcoming = todayReservations.filter(
          (r) =>
            r.reservation_time >= now &&
            r.status !== "cancelled" &&
            r.status !== "no_show"
        );
        setUpcomingReservations(upcoming);
      } catch (error) {
        console.error("Failed to fetch dashboard data:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, [user]);

  const statusVariant = (status: string) => {
    switch (status) {
      case "confirmed":
        return "default" as const;
      case "seated":
        return "secondary" as const;
      case "pending":
        return "outline" as const;
      case "cancelled":
      case "no_show":
        return "destructive" as const;
      default:
        return "outline" as const;
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Card key={i}>
              <CardContent className="p-6">
                <div className="h-20 animate-pulse rounded bg-gray-100" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">
          Overview for {new Date().toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Today&apos;s Reservations
            </CardTitle>
            <CalendarDays className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats.todayReservations}</div>
            <p className="text-xs text-muted-foreground mt-1">
              bookings for today
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Covers
            </CardTitle>
            <Users className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats.totalCovers}</div>
            <p className="text-xs text-muted-foreground mt-1">
              guests expected today
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Table Occupancy
            </CardTitle>
            <Grid3X3 className="h-4 w-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{stats.occupancyRate}%</div>
            <p className="text-xs text-muted-foreground mt-1">
              of tables currently reserved
            </p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-orange-500" />
            Upcoming Reservations
          </CardTitle>
          <CardDescription>
            Remaining reservations for today
          </CardDescription>
        </CardHeader>
        <CardContent>
          {upcomingReservations.length === 0 ? (
            <EmptyState
              icon={CalendarDays}
              title="No upcoming reservations"
              description="There are no more reservations scheduled for the rest of today."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Time</TableHead>
                  <TableHead>Guest</TableHead>
                  <TableHead>Party Size</TableHead>
                  <TableHead>Table</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {upcomingReservations.map((reservation) => (
                  <TableRow key={reservation.id}>
                    <TableCell className="font-medium">
                      {reservation.reservation_time}
                    </TableCell>
                    <TableCell>{reservation.customer_name}</TableCell>
                    <TableCell>{reservation.party_size}</TableCell>
                    <TableCell>
                      {reservation.table_number ?? "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusVariant(reservation.status)}>
                        {reservation.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
