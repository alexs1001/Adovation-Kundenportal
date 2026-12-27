// Database types in the format of `supabase gen types typescript`.
// Hand-written for now; regenerate with
//   npx supabase gen types typescript --local > src/lib/database.types.ts
// once a local Supabase is running, and keep in sync with supabase/migrations/.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type LeadStatus = "new" | "contacted" | "appointment" | "won" | "lost" | "invalid";
export type LeadEventType = "status_change" | "note" | "email_sent" | "reminder_sent" | "follow_up";
export type ProfileRole = "admin" | "client";
export type SiteKind = "landing_page" | "website";
export type ChatSide = "team" | "client";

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
          /** Unused since 2026-12-26, see show_campaigns and show_website. */
          show_performance: boolean;
          show_campaigns: boolean;
          show_website: boolean;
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
          show_campaigns?: boolean;
          show_website?: boolean;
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
          site_id: string | null;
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
          site_id?: string | null;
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
          {
            foreignKeyName: "api_keys_site_fkey";
            columns: ["site_id", "client_id"];
            isOneToOne: false;
            referencedRelation: "tracking_sites";
            referencedColumns: ["id", "client_id"];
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
          /** Berlin calendar day, YYYY-MM-DD. */
          follow_up_on: string | null;
          follow_up_note: string | null;
          site_id: string | null;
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
          follow_up_on?: string | null;
          follow_up_note?: string | null;
          site_id?: string | null;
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
          {
            foreignKeyName: "leads_site_fkey";
            columns: ["site_id", "client_id"];
            isOneToOne: false;
            referencedRelation: "tracking_sites";
            referencedColumns: ["id", "client_id"];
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
          kind: SiteKind;
          campaign_id: string | null;
          path: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          site_id: string;
          label?: string;
          domains?: string[];
          kind?: SiteKind;
          campaign_id?: string | null;
          path?: string;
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
          {
            foreignKeyName: "tracking_sites_campaign_fkey";
            columns: ["campaign_id", "client_id"];
            isOneToOne: false;
            referencedRelation: "campaigns";
            referencedColumns: ["id", "client_id"];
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
      campaigns: {
        Row: {
          id: string;
          client_id: string;
          name: string;
          created_at: string;
          ended_at: string | null;
        };
        Insert: {
          id?: string;
          client_id: string;
          name: string;
          created_at?: string;
          ended_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["campaigns"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "campaigns_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
        ];
      };
      messages: {
        Row: {
          id: string;
          title: string;
          body: string;
          link_label: string | null;
          link_url: string | null;
          created_by: string | null;
          created_at: string;
          withdrawn_at: string | null;
        };
        Insert: {
          id?: string;
          title: string;
          body: string;
          link_label?: string | null;
          link_url?: string | null;
          created_by?: string | null;
          created_at?: string;
          withdrawn_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["messages"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "messages_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      message_recipients: {
        Row: {
          message_id: string;
          client_id: string;
        };
        Insert: {
          message_id: string;
          client_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["message_recipients"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "message_recipients_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "message_recipients_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
        ];
      };
      message_reads: {
        Row: {
          message_id: string;
          user_id: string;
          read_at: string;
        };
        Insert: {
          message_id: string;
          user_id: string;
          read_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["message_reads"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "message_reads_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "messages";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "message_reads_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      chat_channels: {
        Row: {
          id: string;
          client_id: string;
          name: string;
          is_default: boolean;
          created_at: string;
          archived_at: string | null;
          version: number;
        };
        Insert: { client_id: string; name: string };
        Update: { name?: string; archived_at?: string | null };
        Relationships: [
          {
            foreignKeyName: "chat_channels_client_id_fkey";
            columns: ["client_id"];
            isOneToOne: false;
            referencedRelation: "clients";
            referencedColumns: ["id"];
          },
        ];
      };
      /** Written only by the chat_* functions. */
      chat_messages: {
        Row: {
          id: string;
          channel_id: string;
          client_id: string;
          author_id: string | null;
          author_name: string;
          author_side: ChatSide;
          body: string;
          reply_to: string | null;
          file_key: string | null;
          file_name: string | null;
          file_type: string | null;
          file_size: number | null;
          created_at: string;
          edited_at: string | null;
          deleted_at: string | null;
        };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: "chat_messages_channel_id_client_id_fkey";
            columns: ["channel_id", "client_id"];
            isOneToOne: false;
            referencedRelation: "chat_channels";
            referencedColumns: ["id", "client_id"];
          },
        ];
      };
      chat_reactions: {
        Row: { message_id: string; user_id: string; emoji: string; created_at: string };
        Insert: Record<string, never>;
        Update: Record<string, never>;
        Relationships: [
          {
            foreignKeyName: "chat_reactions_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "chat_messages";
            referencedColumns: ["id"];
          },
        ];
      };
      chat_reads: {
        Row: {
          channel_id: string;
          user_id: string;
          side: ChatSide;
          last_read_at: string | null;
          notified_at: string | null;
        };
        Insert: Record<string, never>;
        Update: { notified_at?: string | null };
        Relationships: [];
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
      chat_send: {
        Args: {
          p_id: string;
          p_channel_id: string;
          p_body: string;
          p_reply_to?: string | null;
          p_file_key?: string | null;
          p_file_name?: string | null;
          p_file_type?: string | null;
          p_file_size?: number | null;
        };
        Returns: boolean;
      };
      chat_edit: { Args: { p_id: string; p_body: string }; Returns: undefined };
      chat_delete: { Args: { p_id: string }; Returns: string | null };
      chat_react: { Args: { p_message_id: string; p_emoji: string }; Returns: undefined };
      chat_mark_read: { Args: { p_channel_id: string; p_until: string }; Returns: undefined };
      chat_overview: {
        Args: Record<PropertyKey, never>;
        Returns: {
          channel_id: string;
          client_id: string;
          client_name: string;
          name: string;
          is_default: boolean;
          archived: boolean;
          version: number;
          last_at: string | null;
          last_body: string | null;
          last_author: string | null;
          last_side: ChatSide | null;
          last_file: string | null;
          unread: number;
          own_read_at: string;
          other_read_at: string | null;
        }[];
      };
      chat_claim_notifications: {
        Args: { p_message_id: string };
        Returns: { user_id: string; email: string }[];
      };
      page_funnel_steps: {
        Args: { p_client_id: string; p_from: string; p_to: string; p_site_ids?: string[] | null };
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
        Args: { p_client_id: string; p_from: string; p_to: string; p_site_ids?: string[] | null };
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
      site_pages: {
        Args: { p_site_ids: string[]; p_from: string; p_to: string };
        Returns: { path: string; visitors: number; views: number }[];
      };
      site_lead_summary: {
        Args: { p_client_id: string; p_from: string; p_to: string };
        Returns: { site_id: string; leads: number; contacted: number; won: number; won_value: number }[];
      };
      send_message: {
        Args: {
          p_title: string;
          p_body: string;
          p_link_label?: string | null;
          p_link_url?: string | null;
          p_client_ids?: string[] | null;
        };
        Returns: string;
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
      set_lead_follow_up: {
        Args: { p_lead_id: string; p_on?: string | null; p_note?: string | null };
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
