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
          show_reports: boolean;
          show_performance: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          slug: string;
          notification_emails?: string[];
          field_config?: Json;
          active?: boolean;
          show_reports?: boolean;
          show_performance?: boolean;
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
      tracking_sites: {
        Row: {
          id: string;
          client_id: string;
          site_id: string;
          label: string;
          domains: string[];
          created_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          site_id: string;
          label?: string;
          domains?: string[];
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["tracking_sites"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "tracking_sites_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
        ];
      };
      page_events: {
        Row: {
          id: number;
          site_id: string;
          client_id: string;
          created_at: string;
          event: "page_view" | "step_view" | "form_submit" | "booking";
          step: string | null;
          path: string | null;
          referrer_host: string | null;
          utm_source: string | null;
          utm_medium: string | null;
          utm_campaign: string | null;
          utm_content: string | null;
          device: "mobile" | "desktop";
          visitor_hash: string;
        };
        Insert: {
          site_id: string;
          /** Set by a trigger from the site. */
          client_id?: string;
          created_at?: string;
          event: "page_view" | "step_view" | "form_submit" | "booking";
          step?: string | null;
          path?: string | null;
          referrer_host?: string | null;
          utm_source?: string | null;
          utm_medium?: string | null;
          utm_campaign?: string | null;
          utm_content?: string | null;
          device: "mobile" | "desktop";
          visitor_hash: string;
        };
        Update: Partial<Database["public"]["Tables"]["page_events"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "page_events_site_id_fkey";
            columns: ["site_id"];
            isOneToOne: false;
            referencedRelation: "tracking_sites";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "page_events_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
        ];
      };
      push_subscriptions: {
        Row: {
          id: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          device: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          device?: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["push_subscriptions"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      page_funnel_steps: {
        Args: { p_client_id: string; p_from: string; p_to: string; p_site_id?: string | null };
        Returns: {
          step: string;
          kind: "page" | "form_submit" | "booking";
          source: string | null;
          device: string;
          variant: string | null;
          visits: number;
          ended: number;
          position_sum: number;
          time_sum: number;
          time_count: number;
        }[];
      };
      page_site_summary: {
        Args: { p_from: string; p_to: string };
        Returns: {
          site_id: string;
          visits: number;
          form_submits: number;
          booking_views: number;
          bookings: number;
          last_event_at: string | null;
        }[];
      };
      tracking_daily_salt: { Args: Record<PropertyKey, never>; Returns: string };
      page_performance: {
        Args: { p_client_id: string; p_from: string; p_to: string; p_site_id?: string | null };
        Returns: {
          day: string;
          source: string | null;
          device: string;
          variant: string | null;
          visits: number;
          form_views: number;
          form_submits: number;
          booking_views: number;
          bookings: number;
        }[];
      };
      save_push_subscription: {
        Args: { p_endpoint: string; p_p256dh: string; p_auth: string; p_device: string };
        Returns: string;
      };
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
