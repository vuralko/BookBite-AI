"use client";

import { createContext, useContext, useState, useEffect, useRef, ReactNode } from "react";
import { useAuth } from "@/contexts/auth-context";
import { createClient } from "@/lib/supabase/client";

interface Business {
  id: string;
  name: string;
  email: string;
  phone?: string;
  address?: string;
  cuisine_type?: string;
  status: string;
  user_role?: string;
}

interface BusinessContextType {
  selectedBusiness: Business | null;
  setSelectedBusiness: (business: Business | null) => void;
  businesses: Business[];
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

const BusinessContext = createContext<BusinessContextType | undefined>(undefined);

export function BusinessProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [selectedBusiness, setSelectedBusinessState] = useState<Business | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const supabase = createClient();

  const fetchBusinesses = async () => {
    if (!user) {
      setBusinesses([]);
      setSelectedBusinessState(null);
      setLoading(false);
      return;
    }

    try {
      const { data: businessUsers, error: buError } = await supabase
        .from("business_users")
        .select("business_id, role")
        .eq("user_id", user.id);

      if (buError) throw buError;
      if (!businessUsers || businessUsers.length === 0) {
        setBusinesses([]);
        setLoading(false);
        return;
      }

      const businessIds = businessUsers.map(bu => bu.business_id);
      const { data: businessData, error: bError } = await supabase
        .from("businesses")
        .select("*")
        .in("id", businessIds);

      if (bError) throw bError;

      const enriched = (businessData || []).map(b => {
        const role = businessUsers.find(bu => bu.business_id === b.id)?.role;
        return { ...b, user_role: role };
      });

      if (mountedRef.current) {
        setBusinesses(enriched);
        const savedId = localStorage.getItem("selectedBusinessId");
        const saved = enriched.find(b => b.id === savedId);
        setSelectedBusinessState(saved || enriched[0] || null);
        setLoading(false);
      }
    } catch (err: any) {
      if (mountedRef.current) {
        setError(err.message);
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    mountedRef.current = true;
    if (!authLoading) fetchBusinesses();
    return () => { mountedRef.current = false; };
  }, [user, authLoading]);

  const setSelectedBusiness = (business: Business | null) => {
    setSelectedBusinessState(business);
    if (business) {
      localStorage.setItem("selectedBusinessId", business.id);
    } else {
      localStorage.removeItem("selectedBusinessId");
    }
  };

  return (
    <BusinessContext.Provider value={{
      selectedBusiness, setSelectedBusiness, businesses,
      loading: authLoading || loading, error, refetch: fetchBusinesses,
    }}>
      {children}
    </BusinessContext.Provider>
  );
}

export function useSelectedBusiness() {
  const context = useContext(BusinessContext);
  if (!context) throw new Error("useSelectedBusiness must be used within BusinessProvider");
  return context;
}
