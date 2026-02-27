export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface ReservationFilters {
  startDate?: string;
  endDate?: string;
  status?: string;
  source?: string;
  branchId?: string;
  partySize?: number;
}

export interface CustomerFilters {
  segment?: string;
  search?: string;
  dietaryPreference?: string;
}

export interface MessageFilters {
  platform?: string;
  status?: string;
}

export interface AnalyticsQuery {
  startDate: string;
  endDate: string;
  branchId?: string;
  granularity?: "day" | "week" | "month";
}
