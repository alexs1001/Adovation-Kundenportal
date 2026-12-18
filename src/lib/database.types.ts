// Database types in the format of `supabase gen types typescript`.
// Hand-written for now; regenerate with
//   npx supabase gen types typescript --local > src/lib/database.types.ts
// once a local Supabase is running, and keep in sync with supabase/migrations/.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type LeadStatus = "new" | "contacted" | "appointment" | "won" | "lost" | "invalid";
export type LeadEventType = "status_change" | "note" | "email_sent" | "reminder_sent";
export type ProfileRole = "admin" | "client";

export type Database = {
  public: {
    Tables: {
      clients: {
        Row: {
          id: string;
          name: string;
          slug: string;
          notification_emails: string[];
          field_config: Json;
          active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          notification_emails?: string[];
          field_config?: Json;
          active?: boolean;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["clients"]["Insert"]>;
        Relationships: [];
      };
      api_keys: {
        Row: {
          id: string;
          client_id: string;
          key_hash: string;
          key_prefix: string;
          label: string | null;
          created_at: string;
          revoked_at: string | null;
          last_used_at: string | null;
        };
        Insert: {
          id?: string;
          client_id: string;
          key_hash: string;
          key_prefix: string;
          label?: string | null;
          created_at?: string;
          revoked_at?: string | null;
          last_used_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["api_keys"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "api_keys_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          id: string;
          role: ProfileRole;
          client_id: string | null;
          full_name: string | null;
          created_at: string;
        };
        Insert: {
          id: string;
          role: ProfileRole;
          client_id?: string | null;
          full_name?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["profiles"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "profiles_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
        ];
      };
      leads: {
        Row: {
          id: string;
          client_id: string;
          created_at: string;
          name: string | null;
          phone: string | null;
          email: string | null;
          postal_code: string | null;
          fields: Json;
          status: LeadStatus;
          deal_value: number | null;
          closed_at: string | null;
          landing_page: string | null;
          campaign: string | null;
          utm_source: string | null;
          utm_medium: string | null;
          utm_campaign: string | null;
          utm_term: string | null;
          utm_content: string | null;
          gclid: string | null;
          external_id: string | null;
          is_test: boolean;
        };
        Insert: {
          id?: string;
          client_id: string;
          created_at?: string;
          name?: string | null;
          phone?: string | null;
          email?: string | null;
          postal_code?: string | null;
          fields?: Json;
          status?: LeadStatus;
          deal_value?: number | null;
          closed_at?: string | null;
          landing_page?: string | null;
          campaign?: string | null;
          utm_source?: string | null;
          utm_medium?: string | null;
          utm_campaign?: string | null;
          utm_term?: string | null;
          utm_content?: string | null;
          gclid?: string | null;
          external_id?: string | null;
          is_test?: boolean;
        };
        Update: Partial<Database["public"]["Tables"]["leads"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "leads_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
        ];
      };
      lead_events: {
        Row: {
          id: string;
          lead_id: string;
          type: LeadEventType;
          from_status: string | null;
          to_status: string | null;
          note: string | null;
          actor: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          lead_id: string;
          type: LeadEventType;
          from_status?: string | null;
          to_status?: string | null;
          note?: string | null;
          actor?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["lead_events"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "lead_events_lead_id_fkey";
            columns: ["lead_id"];
            isOneToOne: false;
            referencedRelation: "leads";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "lead_events_actor_fkey";
            columns: ["actor"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      current_client_id: { Args: Record<PropertyKey, never>; Returns: string };
      hit_rate_limit: {
        Args: { p_key: string; p_limit: number; p_window_seconds: number };
        Returns: boolean;
      };
      is_protected_account: { Args: { p_user_id: string }; Returns: boolean };
      set_lead_status: {
        Args: { p_lead_id: string; p_status: string; p_deal_value?: number | null; p_note?: string | null };
        Returns: undefined;
      };
      lead_report: {
        Args: { p_client_id?: string | null; p_from?: string | null; p_to?: string | null };
        Returns: {
          client_id: string;
          total: number;
          invalid: number;
          open_new: number;
          contacted: number;
          appointments: number;
          won: number;
          lost: number;
          won_value: number;
          avg_first_response_minutes: number | null;
        }[];
      };
      lead_monthly: {
        Args: { p_client_id?: string | null; p_months?: number };
        Returns: { month: string; leads: number; won: number; won_value: number }[];
      };
      lead_stats: {
        Args: { p_client_id?: string | null };
        Returns: {
          client_id: string;
          total: number;
          new_count: number;
          this_month: number;
          contacted: number;
          won: number;
          won_value: number;
        }[];
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> = Database["public"]["Tables"][T]["Row"];
