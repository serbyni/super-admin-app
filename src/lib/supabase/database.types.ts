// GENERATED from the Supabase database — do not edit by hand.
// Regenerate after every migration: `npm run db:types` (see README → Data access layer).

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18";
  };
  public: {
    Tables: {
      cafe_areas: {
        Row: {
          cafe_id: string;
          created_at: string;
          depth_m: number;
          id: string;
          name: string;
          sort_order: number;
          width_m: number;
        };
        Insert: {
          cafe_id: string;
          created_at?: string;
          depth_m?: number;
          id?: string;
          name: string;
          sort_order?: number;
          width_m?: number;
        };
        Update: {
          cafe_id?: string;
          created_at?: string;
          depth_m?: number;
          id?: string;
          name?: string;
          sort_order?: number;
          width_m?: number;
        };
        Relationships: [];
      };
      cafe_members: {
        Row: {
          cafe_id: string;
          created_at: string;
          role: string;
          user_id: string;
        };
        Insert: {
          cafe_id: string;
          created_at?: string;
          role: string;
          user_id: string;
        };
        Update: {
          cafe_id?: string;
          created_at?: string;
          role?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cafe_members_cafe_id_fkey";
            columns: ["cafe_id"];
            isOneToOne: false;
            referencedRelation: "cafes";
            referencedColumns: ["id"];
          },
        ];
      };
      cafe_tables: {
        Row: {
          area_id: string;
          cafe_id: string;
          created_at: string;
          id: string;
          is_active: boolean;
          label: string;
          rotation: number;
          seats: number;
          shape: string;
          updated_at: string;
          x: number;
          y: number;
        };
        Insert: {
          area_id: string;
          cafe_id: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          label: string;
          rotation?: number;
          seats?: number;
          shape?: string;
          updated_at?: string;
          x?: number;
          y?: number;
        };
        Update: {
          area_id?: string;
          cafe_id?: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          label?: string;
          rotation?: number;
          seats?: number;
          shape?: string;
          updated_at?: string;
          x?: number;
          y?: number;
        };
        Relationships: [];
      };
      cafe_websites: {
        Row: {
          cafe_id: string;
          draft: Json;
          draft_updated_at: string;
          published: Json | null;
          published_at: string | null;
          updated_by: string | null;
        };
        Insert: {
          cafe_id: string;
          draft: Json;
          draft_updated_at?: string;
          published?: Json | null;
          published_at?: string | null;
          updated_by?: string | null;
        };
        Update: {
          cafe_id?: string;
          draft?: Json;
          draft_updated_at?: string;
          published?: Json | null;
          published_at?: string | null;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "cafe_websites_cafe_id_fkey";
            columns: ["cafe_id"];
            isOneToOne: true;
            referencedRelation: "cafes";
            referencedColumns: ["id"];
          },
        ];
      };
      cafes: {
        Row: {
          extra_locales: string[];
          locales: string[];
          address: string | null;
          agreed_at: string;
          city: string | null;
          contact_email: string | null;
          country_code: string;
          created_at: string;
          created_by: string | null;
          currency: string;
          default_locale: string;
          dpa_version: string;
          facebook_url: string | null;
          id: string;
          instagram_url: string | null;
          latitude: number;
          longitude: number;
          menu_display: string;
          menu_mode: string;
          name: string;
          opening_hours: Json | null;
          order_radius_m: number;
          phone: string | null;
          slug: string;
          status: string;
          terms_version: string;
          theme: Json;
          timezone: string;
          updated_at: string;
        };
        Insert: {
          address?: string | null;
          agreed_at: string;
          city?: string | null;
          contact_email?: string | null;
          country_code: string;
          created_at?: string;
          created_by?: string | null;
          currency: string;
          default_locale?: string;
          dpa_version: string;
          facebook_url?: string | null;
          id?: string;
          instagram_url?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          menu_display?: string;
          menu_mode?: string;
          opening_hours?: Json | null;
          order_radius_m?: number;
          name: string;
          phone?: string | null;
          slug: string;
          status?: string;
          terms_version: string;
          theme?: Json;
          timezone: string;
          updated_at?: string;
        };
        Update: {
          address?: string | null;
          agreed_at?: string;
          city?: string | null;
          contact_email?: string | null;
          country_code?: string;
          created_at?: string;
          created_by?: string | null;
          currency?: string;
          default_locale?: string;
          dpa_version?: string;
          facebook_url?: string | null;
          id?: string;
          instagram_url?: string | null;
          latitude?: number | null;
          longitude?: number | null;
          menu_display?: string;
          menu_mode?: string;
          opening_hours?: Json | null;
          order_radius_m?: number;
          name?: string;
          phone?: string | null;
          slug?: string;
          status?: string;
          terms_version?: string;
          theme?: Json;
          timezone?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      menu_categories: {
        Row: {
          i18n: Json;
          cafe_id: string;
          created_at: string;
          id: string;
          is_visible: boolean;
          name: string;
          sort_order: number;
          updated_at: string;
        };
        Insert: {
          cafe_id: string;
          created_at?: string;
          id?: string;
          is_visible?: boolean;
          name: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          cafe_id?: string;
          created_at?: string;
          id?: string;
          is_visible?: boolean;
          name?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      menu_items: {
        Row: {
          i18n: Json;
          cafe_id: string;
          category_id: string;
          created_at: string;
          description: string;
          id: string;
          image: Json | null;
          is_available: boolean;
          is_featured: boolean;
          is_visible: boolean;
          name: string;
          price: number | null;
          sort_order: number;
          tags: string[];
          updated_at: string;
        };
        Insert: {
          cafe_id: string;
          category_id: string;
          created_at?: string;
          description?: string;
          id?: string;
          image?: Json | null;
          is_available?: boolean;
          is_featured?: boolean;
          is_visible?: boolean;
          name: string;
          price?: number | null;
          sort_order?: number;
          tags?: string[];
          updated_at?: string;
        };
        Update: {
          cafe_id?: string;
          category_id?: string;
          created_at?: string;
          description?: string;
          id?: string;
          image?: Json | null;
          is_available?: boolean;
          is_featured?: boolean;
          is_visible?: boolean;
          name?: string;
          price?: number | null;
          sort_order?: number;
          tags?: string[];
          updated_at?: string;
        };
        Relationships: [];
      };
      qr_codes: {
        Row: {
          cafe_id: string;
          code: string;
          created_at: string;
          retired_at: string | null;
          table_id: string | null;
        };
        Insert: {
          cafe_id: string;
          code: string;
          created_at?: string;
          retired_at?: string | null;
          table_id?: string | null;
        };
        Update: {
          cafe_id?: string;
          code?: string;
          created_at?: string;
          retired_at?: string | null;
          table_id?: string | null;
        };
        Relationships: [];
      };
      qr_scans: {
        Row: {
          cafe_id: string;
          code: string;
          day: string;
          scans: number;
        };
        Insert: {
          cafe_id: string;
          code: string;
          day: string;
          scans?: number;
        };
        Update: {
          cafe_id?: string;
          code?: string;
          day?: string;
          scans?: number;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      admin_approve_owner: { Args: { p_user_id: string }; Returns: undefined };
      admin_decline_owner: {
        Args: { p_reason: string; p_user_id: string };
        Returns: undefined;
      };
      admin_delete_business_type: { Args: { p_id: string }; Returns: undefined };
      admin_get_owner: {
        Args: { p_user_id: string };
        Returns: {
          business_name: string;
          business_type: string;
          city: string;
          country: string;
          country_code: string;
          created_at: string;
          decided_at: string;
          decided_by_email: string;
          email: string;
          email_confirmed: boolean;
          formatted_address: string;
          full_name: string;
          latitude: number;
          locale: string;
          location_source: string;
          longitude: number;
          phone: string;
          postal_code: string;
          region: string;
          rejection_reason: string;
          signup_provider: string;
          status: string;
          street: string;
          submitted_at: string;
          user_id: string;
        }[];
      };
      admin_get_cafe: {
        Args: { p_slug: string };
        Returns: {
          address: string;
          agreed_at: string;
          city: string;
          contact_email: string;
          country_code: string;
          created_at: string;
          currency: string;
          default_locale: string;
          dpa_version: string;
          facebook_url: string;
          id: string;
          instagram_url: string;
          latitude: number;
          longitude: number;
          members_count: number;
          name: string;
          owner_email: string;
          owner_name: string;
          owner_phone: string;
          owner_user_id: string;
          phone: string;
          slug: string;
          status: string;
          terms_version: string;
          theme: Json;
          timezone: string;
          updated_at: string;
        }[];
      };
      admin_list_business_types: {
        Args: never;
        Returns: {
          icon: string;
          id: string;
          is_active: boolean;
          name: Json;
          owners_count: number;
          slug: string;
          sort_order: number;
          updated_at: string;
        }[];
      };
      admin_list_cafes: {
        Args: never;
        Returns: {
          city: string;
          country_code: string;
          created_at: string;
          id: string;
          name: string;
          owner_email: string;
          owner_name: string;
          owner_user_id: string;
          slug: string;
          status: string;
        }[];
      };
      admin_list_owners: {
        Args: { p_status?: string };
        Returns: {
          business_name: string;
          business_type: string;
          city: string;
          country_code: string;
          created_at: string;
          decided_at: string;
          email: string;
          full_name: string;
          phone: string;
          signup_provider: string;
          status: string;
          submitted_at: string;
          user_id: string;
        }[];
      };
      admin_owner_stats: {
        Args: never;
        Returns: {
          approved: number;
          pending: number;
          rejected: number;
          total: number;
        }[];
      };
      admin_reorder_business_types: {
        Args: { p_ids: string[] };
        Returns: undefined;
      };
      admin_save_business_type: {
        Args: {
          p_icon: string;
          p_id: string;
          p_is_active: boolean;
          p_name: Json;
          p_slug: string;
        };
        Returns: string;
      };
      check_slug: { Args: { p_slug: string }; Returns: Json };
      complete_owner_profile: {
        Args: {
          p_business_name: string;
          p_business_type: string;
          p_full_name: string;
          p_locale: string;
          p_location: Json;
          p_phone: string;
          p_terms_version: string;
        };
        Returns: string;
      };
      email_claim_deliveries: {
        Args: { p_lease_seconds?: number; p_limit?: number };
        Returns: {
          attempts: number;
          business_address: string;
          business_name: string;
          cafe_name: string;
          cafe_slug: string;
          decided_at: string;
          delivery_id: string;
          event_at: string;
          locale: string;
          payload: Json;
          reason: string;
          recipient_email: string;
          recipient_name: string;
          submitted_at: string;
          template: string;
        }[];
      };
      email_complete_delivery: {
        Args: {
          p_delivery_id: string;
          p_error?: string;
          p_provider_message_id?: string;
        };
        Returns: undefined;
      };
      get_my_onboarding: { Args: never; Returns: Json };
      get_public_cafe: {
        Args: { p_slug: string };
        Returns: {
          address: string;
          city: string;
          contact_email: string;
          country_code: string;
          currency: string;
          default_locale: string;
          facebook_url: string;
          instagram_url: string;
          latitude: number;
          longitude: number;
          name: string;
          phone: string;
          slug: string;
          status: string;
          theme: Json;
          website: Json;
          locales: string[];
          opening_hours: Json | null;
        }[];
      };
      get_my_access: { Args: { p_slug: string }; Returns: Json };
      get_my_cafe_slugs: { Args: never; Returns: string[] };
      get_my_roles: { Args: { p_slug: string }; Returns: Json };
      save_my_role: {
        Args: {
          p_description: string;
          p_id: string | null;
          p_name: string;
          p_permissions: string[];
          p_slug: string;
        };
        Returns: string;
      };
      delete_my_role: { Args: { p_id: string; p_slug: string }; Returns: undefined };
      reorder_my_roles: { Args: { p_ids: string[]; p_slug: string }; Returns: undefined };
      get_my_shifts: { Args: { p_slug: string }; Returns: Json };
      save_my_shift: {
        Args: {
          p_days: number[];
          p_ends: string;
          p_id: string | null;
          p_name: string;
          p_slug: string;
          p_starts: string;
        };
        Returns: string;
      };
      delete_my_shift: { Args: { p_id: string; p_slug: string }; Returns: undefined };
      reorder_my_shifts: { Args: { p_ids: string[]; p_slug: string }; Returns: undefined };
      set_my_menu_display: {
        Args: { p_display: string; p_mode: string; p_slug: string };
        Returns: undefined;
      };
      set_my_opening_hours: { Args: { p_hours: Json; p_slug: string }; Returns: undefined };
      get_my_website: {
        Args: { p_slug: string };
        Returns: { draft: Json; draft_updated_at: string; published: Json; published_at: string }[];
      };
      save_my_website: { Args: { p_draft: Json; p_slug: string }; Returns: string };
      publish_my_website: { Args: { p_slug: string }; Returns: string };
      discard_my_website_draft: { Args: { p_slug: string }; Returns: undefined };
      owns_cafe_folder: { Args: { p_name: string }; Returns: boolean };
      get_my_floor: { Args: { p_slug: string }; Returns: Json };
      save_my_area: {
        Args: {
          p_depth_m: number;
          p_id: string | null;
          p_name: string;
          p_slug: string;
          p_width_m: number;
        };
        Returns: string;
      };
      delete_my_area: { Args: { p_id: string; p_slug: string }; Returns: undefined };
      reorder_my_areas: { Args: { p_ids: string[]; p_slug: string }; Returns: undefined };
      save_my_table: {
        Args: {
          p_area_id: string;
          p_id: string | null;
          p_is_active: boolean;
          p_label: string;
          p_seats: number;
          p_shape: string;
          p_slug: string;
        };
        Returns: string;
      };
      save_my_layout: { Args: { p_layout: Json; p_slug: string }; Returns: undefined };
      delete_my_table: { Args: { p_id: string; p_slug: string }; Returns: undefined };
      regenerate_my_qr_code: {
        Args: { p_slug: string; p_table_id: string | null };
        Returns: string;
      };
      resolve_qr: {
        Args: { p_code: string };
        Returns: { cafe_slug: string; table_code: string; table_label: string }[];
      };
      get_public_table: { Args: { p_code: string; p_slug: string }; Returns: { label: string }[] };
      get_my_menu: { Args: { p_slug: string }; Returns: Json };
      get_public_menu: { Args: { p_slug: string }; Returns: Json };
      save_my_menu_category: {
        Args: {
          p_i18n?: Json;
          p_icon?: string | null;
          p_id: string | null;
          p_is_visible: boolean;
          p_name: string;
          p_slug: string;
        };
        Returns: string;
      };
      delete_my_menu_category: { Args: { p_id: string; p_slug: string }; Returns: undefined };
      reorder_my_menu_categories: { Args: { p_ids: string[]; p_slug: string }; Returns: undefined };
      save_my_menu_tag: {
        Args: {
          p_i18n: Json;
          p_icon: string;
          p_id: string | null;
          p_is_visible: boolean;
          p_name: string;
          p_slug: string;
        };
        Returns: string;
      };
      delete_my_menu_tag: { Args: { p_id: string; p_slug: string }; Returns: number };
      reorder_my_menu_tags: { Args: { p_ids: string[]; p_slug: string }; Returns: undefined };
      save_my_menu_item: {
        Args: {
          p_i18n?: Json;
          p_options?: Json;
          p_category_id: string;
          p_description: string;
          p_id: string | null;
          p_image: Json | null;
          p_is_available: boolean;
          p_is_featured: boolean;
          p_is_visible: boolean;
          p_name: string;
          p_price: number | null;
          p_slug: string;
          p_tags: string[];
          p_tag_ids?: string[] | null;
        };
        Returns: string;
      };
      set_my_menu_item_available: {
        Args: { p_available: boolean; p_id: string; p_slug: string };
        Returns: undefined;
      };
      delete_my_menu_item: { Args: { p_id: string; p_slug: string }; Returns: undefined };
      reorder_my_menu_items: {
        Args: { p_category_id: string; p_ids: string[]; p_slug: string };
        Returns: undefined;
      };
      apply_my_menu_template: { Args: { p_slug: string }; Returns: undefined };
      get_my_languages: { Args: { p_slug: string }; Returns: Json };
      set_my_languages: { Args: { p_locales: string[]; p_slug: string }; Returns: undefined };
      request_my_language: {
        Args: { p_locale: string; p_note: string; p_slug: string };
        Returns: string;
      };
      admin_list_language_requests: {
        Args: { p_status?: string | null };
        Returns: {
          cafe_name: string;
          cafe_slug: string;
          created_at: string;
          decided_at: string;
          decision_note: string;
          id: string;
          locale: string;
          note: string;
          owner_email: string;
          status: string;
        }[];
      };
      admin_decide_language_request: {
        Args: { p_approve: boolean; p_id: string; p_note: string };
        Returns: undefined;
      };
      admin_get_cafe_languages: { Args: { p_slug: string }; Returns: Json };
      admin_set_cafe_extra_locales: {
        Args: { p_locales: string[]; p_slug: string };
        Returns: undefined;
      };
      get_my_owner: {
        Args: never;
        Returns: {
          cafe_slug: string;
          locale: string;
          status: string;
        }[];
      };
      get_my_owner_status: { Args: never; Returns: string };
      set_my_ui_locale: { Args: { p_locale: string }; Returns: undefined };
      set_my_accepting_orders: { Args: { p_on: boolean; p_slug: string }; Returns: undefined };
      get_my_menu_stats: {
        Args: { p_from: string; p_slug: string; p_to: string };
        Returns: Json;
      };
      get_my_stats: {
        Args: { p_from: string; p_slug: string; p_to: string };
        Returns: Json;
      };
      get_my_table_stats: {
        Args: { p_from: string; p_slug: string; p_to: string };
        Returns: Json;
      };
      get_my_orders: {
        Args: { p_day?: string | null; p_scope: string; p_slug: string };
        Returns: Json;
      };
      set_my_order_status: {
        Args: { p_id: string; p_reason?: string; p_slug: string; p_status: string };
        Returns: undefined;
      };
      set_my_order_paid: {
        Args: { p_id: string; p_paid: boolean; p_slug: string };
        Returns: undefined;
      };
      get_public_ordering: { Args: { p_slug: string }; Returns: Json };
      get_public_order: { Args: { p_slug: string; p_token: string }; Returns: Json };
      place_order: {
        Args: {
          p_customer_email?: string | null;
          p_customer_name: string;
          p_items: Json;
          p_locale: string;
          p_note: string;
          p_slug: string;
          p_table_code: string | null;
          p_table_id?: string | null;
          p_lat?: number | null;
          p_lng?: number | null;
          p_accuracy?: number | null;
          p_promo_code?: string | null;
          p_customer_token?: string | null;
          p_voucher_id?: string | null;
        };
        Returns: Json;
      };
      get_public_tables: { Args: { p_slug: string }; Returns: Json };
      move_order_table: {
        Args: {
          p_slug: string;
          p_token: string;
          p_table_id: string;
          p_lat?: number | null;
          p_lng?: number | null;
          p_accuracy?: number | null;
        };
        Returns: Json;
      };
      move_my_order_table: {
        Args: { p_id: string; p_slug: string; p_table_id: string };
        Returns: undefined;
      };
      set_my_order_radius: { Args: { p_metres: number; p_slug: string }; Returns: undefined };
      call_waiter: {
        Args: { p_note?: string; p_reason: string; p_slug: string; p_token: string };
        Returns: Json;
      };
      get_public_waiter_call: { Args: { p_slug: string; p_token: string }; Returns: Json };
      get_my_waiter_calls: { Args: { p_slug: string }; Returns: Json };
      get_my_table_status: { Args: { p_slug: string }; Returns: Json };
      answer_waiter_call: {
        Args: { p_id: string; p_slug: string; p_status: string };
        Returns: undefined;
      };
      push_waiter_call_targets: { Args: { p_slug: string; p_token: string }; Returns: Json };
      push_table_moved_targets: { Args: { p_slug: string; p_token: string }; Returns: Json };
      save_my_push_subscription: {
        Args: { p_auth: string; p_endpoint: string; p_p256dh: string; p_slug: string };
        Returns: undefined;
      };
      delete_my_push_subscription: { Args: { p_endpoint: string }; Returns: undefined };
      save_order_push_subscription: {
        Args: {
          p_auth: string;
          p_endpoint: string;
          p_p256dh: string;
          p_slug: string;
          p_token: string;
        };
        Returns: undefined;
      };
      push_new_order_targets: { Args: { p_slug: string; p_token: string }; Returns: Json };
      push_order_update_targets: { Args: { p_order_id: string }; Returns: Json };
      push_drop_subscription: { Args: { p_endpoint: string; p_gone: boolean }; Returns: undefined };
      receipt_order: { Args: { p_slug: string; p_token: string }; Returns: Json };
      mark_receipt_sent: { Args: { p_order_id: string }; Returns: boolean };
      get_my_profile: {
        Args: never;
        Returns: {
          email: string;
          full_name: string;
          phone: string;
        }[];
      };
      grant_platform_admin: { Args: { p_user_id: string }; Returns: undefined };
      is_cafe_member: { Args: { p_cafe_id: string }; Returns: boolean };
      is_platform_admin: { Args: never; Returns: boolean };
      list_business_types: {
        Args: never;
        Returns: {
          icon: string;
          name: Json;
          slug: string;
        }[];
      };
      mark_my_notifications_read: {
        Args: { p_ids?: string[] };
        Returns: undefined;
      };
      my_notifications: {
        Args: { p_limit?: number };
        Returns: {
          created_at: string;
          data: Json;
          id: string;
          read_at: string;
          type: string;
        }[];
      };
      my_unread_notification_count: { Args: never; Returns: number };
      provision_cafe: {
        Args: {
          p_address: string;
          p_city: string;
          p_country_code: string;
          p_currency: string;
          p_dpa_version: string;
          p_email: string;
          p_facebook?: string;
          p_instagram?: string;
          p_locale: string;
          p_name: string;
          p_phone: string;
          p_slug: string;
          p_terms_version: string;
          p_theme: Json;
          p_timezone: string;
        };
        Returns: string;
      };
      reserve_slug: { Args: { p_slug: string }; Returns: Json };
      save_onboarding: {
        Args: { p_data: Json; p_step: number };
        Returns: undefined;
      };
      update_my_cafe: {
        Args: {
          p_address: string;
          p_city: string;
          p_country_code: string;
          p_currency: string;
          p_email: string;
          p_facebook?: string;
          p_instagram?: string;
          p_locale: string;
          p_name: string;
          p_phone: string;
          p_seed: string;
          p_slug: string;
          p_timezone: string;
        };
        Returns: undefined;
      };
      update_my_profile: {
        Args: { p_full_name: string; p_phone: string };
        Returns: undefined;
      };
      admin_get_cafe_addons: { Args: { p_slug: string }; Returns: Json };
      admin_list_addon_requests: {
        Args: { p_status?: string };
        Returns: {
          activated_at: string;
          addon: string;
          cafe_name: string;
          cafe_slug: string;
          created_at: string;
          decided_at: string;
          decision_note: string;
          ends_at: string;
          id: string;
          note: string;
          owner_email: string;
          requested_at: string;
          status: string;
        }[];
      };
      admin_list_addons: { Args: Record<PropertyKey, never>; Returns: Json };
      admin_set_addon: {
        Args: {
          p_available: boolean;
          p_currency: string;
          p_key: string;
          p_price: number;
        };
        Returns: undefined;
      };
      admin_set_cafe_addon: {
        Args: {
          p_action: string;
          p_addon: string;
          p_ends_at?: string;
          p_note?: string;
          p_slug: string;
        };
        Returns: undefined;
      };
      cancel_my_addon_request: {
        Args: { p_addon: string; p_slug: string };
        Returns: undefined;
      };
      get_addon_prices: { Args: Record<PropertyKey, never>; Returns: Json };
      get_my_addons: { Args: { p_slug: string }; Returns: Json };
      request_my_addon: {
        Args: { p_addon: string; p_note: string; p_slug: string };
        Returns: string;
      };
      get_my_promo_codes: { Args: { p_slug: string }; Returns: Json };
      save_my_promo_code: {
        Args: {
          p_code: string;
          p_ends_at: string;
          p_id: string;
          p_is_active: boolean;
          p_item_id: string;
          p_kind: string;
          p_max_discount: number;
          p_max_per_customer: number;
          p_max_uses: number;
          p_min_subtotal: number;
          p_note: string;
          p_slug: string;
          p_starts_at: string;
          p_value: number;
        };
        Returns: string;
      };
      delete_my_promo_code: {
        Args: { p_id: string; p_slug: string };
        Returns: undefined;
      };
      issue_customer_code: {
        Args: { p_email: string; p_locale: string; p_slug: string };
        Returns: Json;
      };
      get_my_loyalty: { Args: { p_slug: string }; Returns: Json };
      save_my_loyalty_program: {
        Args: {
          p_enabled: boolean;
          p_points_per_unit: number;
          p_slug: string;
          p_welcome_points: number;
        };
        Returns: undefined;
      };
      save_my_loyalty_reward: {
        Args: {
          p_cost: number;
          p_i18n: Json;
          p_id: string;
          p_is_active: boolean;
          p_item_id: string;
          p_kind: string;
          p_max_discount: number;
          p_name: string;
          p_slug: string;
          p_value: number;
        };
        Returns: string;
      };
      delete_my_loyalty_reward: {
        Args: { p_id: string; p_slug: string };
        Returns: undefined;
      };
      get_my_customers: {
        Args: { p_limit?: number; p_search?: string; p_slug: string };
        Returns: Json;
      };
      adjust_my_customer_points: {
        Args: {
          p_customer: string;
          p_delta: number;
          p_note: string;
          p_slug: string;
        };
        Returns: undefined;
      };
      get_my_wheel: { Args: { p_slug: string }; Returns: Json };
      save_my_wheel: {
        Args: {
          p_after_order: boolean;
          p_daily: boolean;
          p_enabled: boolean;
          p_points_cost: number;
          p_prize_days: number;
          p_slices: Json;
          p_slug: string;
        };
        Returns: undefined;
      };
      get_public_occasion: { Args: { p_slug: string }; Returns: Json };
      get_my_occasions: { Args: { p_slug: string }; Returns: Json };
      save_my_occasion: {
        Args: {
          p_enabled: boolean;
          p_greeting: Json;
          p_parts: string[];
          p_slug: string;
          p_window: string;
        };
        Returns: undefined;
      };
      admin_list_occasions: { Args: never; Returns: Json };
      admin_save_occasion: {
        Args: {
          p_greeting: Json;
          p_is_active: boolean;
          p_key: string;
          p_name: Json;
          p_notice_days: number;
          p_priority: number;
          p_rule: Json;
        };
        Returns: string;
      };
      sync_occasion_windows: { Args: { p_key: string; p_windows: Json }; Returns: number };
      admin_set_occasion_window: {
        Args: { p_ends_on: string; p_id: string | null; p_key: string; p_starts_on: string };
        Returns: string;
      };
      admin_delete_occasion_window: { Args: { p_id: string }; Returns: undefined };
      admin_save_occasion_asset: {
        Args: {
          p_alt: string;
          p_key: string;
          p_kind: string;
          p_options: Json;
          p_path: string;
          p_slot: string;
        };
        Returns: undefined;
      };
      admin_delete_occasion_asset: { Args: { p_key: string; p_slot: string }; Returns: undefined };
      occasion_rules: { Args: never; Returns: { key: string; rule: Json }[] };
      announce_occasions: { Args: never; Returns: number };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type PublicSchema = Database["public"];
export type DbFunctions = PublicSchema["Functions"];
export type DbFunctionName = keyof DbFunctions;
export type DbArgs<F extends DbFunctionName> = DbFunctions[F]["Args"];
export type DbReturns<F extends DbFunctionName> = DbFunctions[F]["Returns"];
