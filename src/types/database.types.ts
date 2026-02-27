export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      users: {
        Row: {
          id: string;
          email: string;
          role: "admin" | "staff";
          full_name: string;
          phone: string;
          subscription_tier: string | null;
          subscription_status: string | null;
          is_trial_active: boolean | null;
          trial_start_date: string | null;
          trial_end_date: string | null;
          trial_days: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["users"]["Row"], "id" | "created_at" | "updated_at">;
        Update: Partial<Database["public"]["Tables"]["users"]["Insert"]>;
      };
      businesses: {
        Row: {
          id: string;
          name: string;
          email: string;
          phone: string | null;
          address: string | null;
          cuisine_type: string | null;
          description: string | null;
          logo_url: string | null;
          status: string;
          onboarding_completed: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["businesses"]["Row"], "id" | "created_at" | "updated_at">;
        Update: Partial<Database["public"]["Tables"]["businesses"]["Insert"]>;
      };
      business_users: {
        Row: {
          id: string;
          user_id: string;
          business_id: string;
          role: "owner" | "admin" | "manager" | "staff";
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["business_users"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["business_users"]["Insert"]>;
      };
      branches: {
        Row: {
          id: string;
          business_id: string;
          name: string;
          address: string | null;
          phone: string | null;
          working_hours: Json;
          timezone: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["branches"]["Row"], "id" | "created_at" | "updated_at">;
        Update: Partial<Database["public"]["Tables"]["branches"]["Insert"]>;
      };
      tables: {
        Row: {
          id: string;
          business_id: string;
          branch_id: string | null;
          name: string;
          capacity: number;
          section: string | null;
          status: "available" | "reserved" | "occupied" | "maintenance";
          position_x: number;
          position_y: number;
          rotation: number;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["tables"]["Row"], "id" | "created_at" | "updated_at">;
        Update: Partial<Database["public"]["Tables"]["tables"]["Insert"]>;
      };
      menu_categories: {
        Row: {
          id: string;
          business_id: string;
          name: string;
          name_en: string | null;
          description: string | null;
          sort_order: number;
          is_active: boolean;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["menu_categories"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["menu_categories"]["Insert"]>;
      };
      menu_items: {
        Row: {
          id: string;
          business_id: string;
          category_id: string;
          name: string;
          name_en: string | null;
          description: string | null;
          price: number;
          is_available: boolean;
          dietary_tags: string[];
          allergens: string[];
          image_url: string | null;
          sort_order: number;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["menu_items"]["Row"], "id" | "created_at" | "updated_at">;
        Update: Partial<Database["public"]["Tables"]["menu_items"]["Insert"]>;
      };
      reservations: {
        Row: {
          id: string;
          business_id: string;
          branch_id: string | null;
          customer_id: string | null;
          chat_customer_id: string | null;
          customer_name: string;
          customer_phone: string;
          customer_email: string | null;
          party_size: number;
          reservation_date: string;
          start_time: string;
          end_time: string;
          duration_minutes: number;
          status: "pending" | "confirmed" | "seated" | "completed" | "cancelled" | "no_show";
          table_ids: string[];
          special_requests: string | null;
          dietary_notes: string | null;
          occasion: string | null;
          source: "manual" | "whatsapp" | "instagram" | "website" | "phone" | "walk_in";
          reservation_code: string;
          booked_by: string | null;
          booked_by_platform: string | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["reservations"]["Row"], "id" | "created_at" | "updated_at">;
        Update: Partial<Database["public"]["Tables"]["reservations"]["Insert"]>;
      };
      reservation_tables: {
        Row: {
          id: string;
          reservation_id: string;
          table_id: string;
        };
        Insert: Omit<Database["public"]["Tables"]["reservation_tables"]["Row"], "id">;
        Update: Partial<Database["public"]["Tables"]["reservation_tables"]["Insert"]>;
      };
      chat_customers: {
        Row: {
          id: string;
          business_id: string;
          name: string | null;
          phone: string | null;
          email: string | null;
          platform_type: "whatsapp" | "instagram";
          platform_user_id: string;
          dietary_preferences: string[] | null;
          allergies: string[] | null;
          favorite_dishes: string[] | null;
          preferred_seating: string | null;
          special_dates: Json | null;
          lifecycle_stage: string | null;
          value_tier: string | null;
          engagement_level: string | null;
          total_bookings: number;
          total_spent: number;
          last_booking_date: string | null;
          churn_risk_score: number;
          preferences: Json;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["chat_customers"]["Row"], "id" | "created_at" | "updated_at">;
        Update: Partial<Database["public"]["Tables"]["chat_customers"]["Insert"]>;
      };
      chat_messages: {
        Row: {
          id: string;
          customer_id: string;
          business_id: string;
          content: string;
          is_from_business: boolean;
          platform_type: string;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["chat_messages"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["chat_messages"]["Insert"]>;
      };
      conversations: {
        Row: {
          id: string;
          customer_id: string;
          business_id: string;
          platform: "whatsapp" | "instagram";
          status: "active" | "archived";
          auto_mode: boolean;
          last_message_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["conversations"]["Row"], "id" | "created_at" | "updated_at">;
        Update: Partial<Database["public"]["Tables"]["conversations"]["Insert"]>;
      };
      branch_knowledge: {
        Row: {
          id: string;
          business_id: string;
          branch_id: string | null;
          title: string;
          content: string;
          knowledge_type: "faq" | "policy" | "promotion" | "announcement" | "general_info";
          is_active: boolean;
          priority: number;
          tags: string[];
          start_date: string | null;
          end_date: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["branch_knowledge"]["Row"], "id" | "created_at" | "updated_at">;
        Update: Partial<Database["public"]["Tables"]["branch_knowledge"]["Insert"]>;
      };
      messaging_platforms: {
        Row: {
          id: string;
          business_id: string;
          platform_type: "whatsapp" | "instagram";
          platform_details: Json;
          is_connected: boolean;
          webhook_verified: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["messaging_platforms"]["Row"], "id" | "created_at" | "updated_at">;
        Update: Partial<Database["public"]["Tables"]["messaging_platforms"]["Insert"]>;
      };
      ai_usage_logs: {
        Row: {
          id: string;
          business_id: string;
          customer_id: string | null;
          model: string;
          input_tokens: number;
          output_tokens: number;
          total_tokens: number;
          estimated_cost_usd: number;
          message_type: string;
          created_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["ai_usage_logs"]["Row"], "id" | "created_at">;
        Update: Partial<Database["public"]["Tables"]["ai_usage_logs"]["Insert"]>;
      };
      waitlist_entries: {
        Row: {
          id: string;
          business_id: string;
          customer_name: string;
          customer_phone: string;
          party_size: number;
          requested_date: string;
          estimated_wait_minutes: number | null;
          status: "waiting" | "seated" | "left" | "cancelled";
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["waitlist_entries"]["Row"], "id" | "created_at" | "updated_at">;
        Update: Partial<Database["public"]["Tables"]["waitlist_entries"]["Insert"]>;
      };
      analytics_cache: {
        Row: {
          id: string;
          business_id: string;
          date: string;
          metrics: Json;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database["public"]["Tables"]["analytics_cache"]["Row"], "id" | "created_at" | "updated_at">;
        Update: Partial<Database["public"]["Tables"]["analytics_cache"]["Insert"]>;
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
  };
}
