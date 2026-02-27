"use client";

import { useState, useEffect, useCallback } from "react";
import { useSelectedBusiness } from "@/contexts/business-context";
import { format, subDays } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  CalendarDays,
  Users,
  TrendingUp,
  AlertTriangle,
  BarChart3,
} from "lucide-react";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";

interface AnalyticsData {
  summary: {
    totalReservations: number;
    totalCovers: number;
    avgPartySize: number;
    noShowRate: number;
    statusBreakdown: Record<string, number>;
  };
  dailyTrends: { date: string; reservations: number; covers: number }[];
  sourceBreakdown: { source: string; count: number }[];
  peakHours: { hour: number; count: number }[];
  tableMetrics: {
    totalTables: number;
    totalCapacity: number;
    occupiedTables: number;
    tableUtilization: number;
  };
  customerMetrics: {
    totalCustomers: number;
    newCustomers: number;
  };
}

const SOURCE_COLORS: Record<string, string> = {
  manual: "#6b7280",
  whatsapp: "#22c55e",
  instagram: "#e11d48",
  website: "#3b82f6",
  phone: "#f59e0b",
  walk_in: "#8b5cf6",
};

const PIE_COLORS = ["#f97316", "#3b82f6", "#22c55e", "#e11d48", "#f59e0b", "#8b5cf6"];

export default function AnalyticsPage() {
  const { selectedBusiness } = useSelectedBusiness();

  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState({
    start: format(subDays(new Date(), 30), "yyyy-MM-dd"),
    end: format(new Date(), "yyyy-MM-dd"),
  });

  const fetchAnalytics = useCallback(async () => {
    if (!selectedBusiness) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({
        businessId: selectedBusiness.id,
        startDate: dateRange.start,
        endDate: dateRange.end,
      });
      const res = await fetch(`/api/analytics?${params}`);
      const json = await res.json();
      if (json.success) setData(json.data);
    } finally {
      setLoading(false);
    }
  }, [selectedBusiness, dateRange]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const setPreset = (days: number) => {
    setDateRange({
      start: format(subDays(new Date(), days), "yyyy-MM-dd"),
      end: format(new Date(), "yyyy-MM-dd"),
    });
  };

  if (!selectedBusiness) {
    return (
      <div className="flex items-center justify-center h-64 text-muted-foreground">
        Select a business to view analytics.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Analytics</h1>
          <p className="text-sm text-muted-foreground">
            Track your restaurant performance
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPreset(7)}
          >
            7 days
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPreset(30)}
          >
            30 days
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPreset(90)}
          >
            90 days
          </Button>
          <Input
            type="date"
            value={dateRange.start}
            onChange={(e) =>
              setDateRange((prev) => ({ ...prev, start: e.target.value }))
            }
            className="w-36"
          />
          <span className="text-muted-foreground text-sm">to</span>
          <Input
            type="date"
            value={dateRange.end}
            onChange={(e) =>
              setDateRange((prev) => ({ ...prev, end: e.target.value }))
            }
            className="w-36"
          />
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12 text-muted-foreground">
          Loading analytics...
        </div>
      ) : !data ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <BarChart3 className="h-12 w-12 text-muted-foreground/40 mb-4" />
            <p className="text-muted-foreground">No data available</p>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">
                      Total Reservations
                    </p>
                    <p className="text-3xl font-bold">
                      {data.summary.totalReservations}
                    </p>
                  </div>
                  <CalendarDays className="h-8 w-8 text-orange-500" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">
                      Total Covers
                    </p>
                    <p className="text-3xl font-bold">
                      {data.summary.totalCovers}
                    </p>
                  </div>
                  <Users className="h-8 w-8 text-blue-500" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">
                      Avg Party Size
                    </p>
                    <p className="text-3xl font-bold">
                      {data.summary.avgPartySize}
                    </p>
                  </div>
                  <TrendingUp className="h-8 w-8 text-green-500" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">
                      No-Show Rate
                    </p>
                    <p className="text-3xl font-bold">
                      {data.summary.noShowRate}%
                    </p>
                  </div>
                  <AlertTriangle className="h-8 w-8 text-red-500" />
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Reservation Trends</CardTitle>
              </CardHeader>
              <CardContent>
                {data.dailyTrends.length > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={data.dailyTrends}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis
                        dataKey="date"
                        tickFormatter={(v) => format(new Date(v), "MMM d")}
                        fontSize={12}
                      />
                      <YAxis fontSize={12} />
                      <Tooltip
                        labelFormatter={(v) =>
                          format(new Date(v as string), "MMM d, yyyy")
                        }
                      />
                      <Legend />
                      <Line
                        type="monotone"
                        dataKey="reservations"
                        stroke="#f97316"
                        strokeWidth={2}
                        name="Reservations"
                      />
                      <Line
                        type="monotone"
                        dataKey="covers"
                        stroke="#3b82f6"
                        strokeWidth={2}
                        name="Covers"
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="text-center text-muted-foreground py-12">
                    No trend data available
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Source Breakdown</CardTitle>
              </CardHeader>
              <CardContent>
                {data.sourceBreakdown.length > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie
                        data={data.sourceBreakdown}
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={100}
                        dataKey="count"
                        nameKey="source"
                        label={({ source, count }) =>
                          `${source} (${count})`
                        }
                      >
                        {data.sourceBreakdown.map((entry, idx) => (
                          <Cell
                            key={entry.source}
                            fill={
                              SOURCE_COLORS[entry.source] ||
                              PIE_COLORS[idx % PIE_COLORS.length]
                            }
                          />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="text-center text-muted-foreground py-12">
                    No source data available
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Peak Hours</CardTitle>
              </CardHeader>
              <CardContent>
                {data.peakHours.length > 0 ? (
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={data.peakHours}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis
                        dataKey="hour"
                        tickFormatter={(h) => `${h}:00`}
                        fontSize={12}
                      />
                      <YAxis fontSize={12} />
                      <Tooltip
                        labelFormatter={(h) => `${h}:00`}
                      />
                      <Bar
                        dataKey="count"
                        fill="#f97316"
                        radius={[4, 4, 0, 0]}
                        name="Reservations"
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <p className="text-center text-muted-foreground py-12">
                    No peak hours data
                  </p>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Table Utilization</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-6 py-4">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">
                      Current Utilization
                    </span>
                    <span className="text-2xl font-bold">
                      {data.tableMetrics.tableUtilization}%
                    </span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-4">
                    <div
                      className="bg-orange-500 h-4 rounded-full transition-all"
                      style={{
                        width: `${Math.min(data.tableMetrics.tableUtilization, 100)}%`,
                      }}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-4 text-center">
                    <div>
                      <p className="text-2xl font-bold">
                        {data.tableMetrics.totalTables}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Total Tables
                      </p>
                    </div>
                    <div>
                      <p className="text-2xl font-bold">
                        {data.tableMetrics.occupiedTables}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        In Use
                      </p>
                    </div>
                    <div>
                      <p className="text-2xl font-bold">
                        {data.tableMetrics.totalCapacity}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Total Seats
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4 pt-4 border-t">
                    <div className="text-center">
                      <p className="text-lg font-bold">
                        {data.customerMetrics.totalCustomers}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Total Customers
                      </p>
                    </div>
                    <div className="text-center">
                      <p className="text-lg font-bold">
                        {data.customerMetrics.newCustomers}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        New This Period
                      </p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
