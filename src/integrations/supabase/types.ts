export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.4"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      admin_sessions: {
        Row: {
          admin_id: string
          created_at: string
          expires_at: string
          id: string
          ip_address: string | null
          revoked_at: string | null
          token_hash: string
          user_agent: string | null
        }
        Insert: {
          admin_id: string
          created_at?: string
          expires_at?: string
          id?: string
          ip_address?: string | null
          revoked_at?: string | null
          token_hash: string
          user_agent?: string | null
        }
        Update: {
          admin_id?: string
          created_at?: string
          expires_at?: string
          id?: string
          ip_address?: string | null
          revoked_at?: string | null
          token_hash?: string
          user_agent?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "admin_sessions_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_users: {
        Row: {
          created_at: string
          email: string
          failed_login_attempts: number
          id: string
          is_active: boolean
          last_login_at: string | null
          locked_until: string | null
          password_hash: string
          role: Database["public"]["Enums"]["admin_role"]
          updated_at: string
        }
        Insert: {
          created_at?: string
          email: string
          failed_login_attempts?: number
          id?: string
          is_active?: boolean
          last_login_at?: string | null
          locked_until?: string | null
          password_hash: string
          role?: Database["public"]["Enums"]["admin_role"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          failed_login_attempts?: number
          id?: string
          is_active?: boolean
          last_login_at?: string | null
          locked_until?: string | null
          password_hash?: string
          role?: Database["public"]["Enums"]["admin_role"]
          updated_at?: string
        }
        Relationships: []
      }
      ai_insights: {
        Row: {
          content: string
          context_hash: string | null
          expires_at: string | null
          generated_at: string
          id: string
          insight_type: string
          user_id: string
          was_useful: boolean | null
        }
        Insert: {
          content: string
          context_hash?: string | null
          expires_at?: string | null
          generated_at?: string
          id?: string
          insight_type: string
          user_id: string
          was_useful?: boolean | null
        }
        Update: {
          content?: string
          context_hash?: string | null
          expires_at?: string | null
          generated_at?: string
          id?: string
          insight_type?: string
          user_id?: string
          was_useful?: boolean | null
        }
        Relationships: []
      }
      ai_memories: {
        Row: {
          confidence: number
          dismissed_at: string | null
          expires_at: string | null
          id: string
          last_updated: string
          memory_key: string
          memory_value: string
          source: string
          user_id: string
        }
        Insert: {
          confidence?: number
          dismissed_at?: string | null
          expires_at?: string | null
          id?: string
          last_updated?: string
          memory_key: string
          memory_value: string
          source?: string
          user_id: string
        }
        Update: {
          confidence?: number
          dismissed_at?: string | null
          expires_at?: string | null
          id?: string
          last_updated?: string
          memory_key?: string
          memory_value?: string
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      audit_logs: {
        Row: {
          action: string
          actor_id: string | null
          actor_type: string
          id: string
          ip_address: string | null
          metadata: Json
          resource_id: string | null
          resource_type: string
          timestamp: string
          user_agent: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          actor_type?: string
          id?: string
          ip_address?: string | null
          metadata?: Json
          resource_id?: string | null
          resource_type: string
          timestamp?: string
          user_agent?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_type?: string
          id?: string
          ip_address?: string | null
          metadata?: Json
          resource_id?: string | null
          resource_type?: string
          timestamp?: string
          user_agent?: string | null
        }
        Relationships: []
      }
      budgets: {
        Row: {
          amount: number
          category: string
          created_at: string
          id: string
          month: string
          user_id: string
        }
        Insert: {
          amount: number
          category?: string
          created_at?: string
          id?: string
          month: string
          user_id: string
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          id?: string
          month?: string
          user_id?: string
        }
        Relationships: []
      }
      custom_categories: {
        Row: {
          color: string
          created_at: string
          id: string
          name: string
          user_id: string
        }
        Insert: {
          color?: string
          created_at?: string
          id?: string
          name: string
          user_id: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          name?: string
          user_id?: string
        }
        Relationships: []
      }
      cycle_carry_forward: {
        Row: {
          amount: number
          created_at: string | null
          cycle_start: string
          id: string
          source_cycle_start: string | null
          updated_at: string | null
          user_id: string
        }
        Insert: {
          amount?: number
          created_at?: string | null
          cycle_start: string
          id?: string
          source_cycle_start?: string | null
          updated_at?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string | null
          cycle_start?: string
          id?: string
          source_cycle_start?: string | null
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      expenses: {
        Row: {
          amount: number
          category: string
          created_at: string
          date: string
          id: string
          note: string | null
          origin: string
          review_status: string
          sms_message_id: string | null
          user_id: string
        }
        Insert: {
          amount: number
          category?: string
          created_at?: string
          date?: string
          id?: string
          note?: string | null
          origin?: string
          review_status?: string
          sms_message_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          date?: string
          id?: string
          note?: string | null
          origin?: string
          review_status?: string
          sms_message_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expenses_sms_message_id_fkey"
            columns: ["sms_message_id"]
            isOneToOne: false
            referencedRelation: "sms_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      feature_flags: {
        Row: {
          created_at: string
          enabled: boolean
          entity_id: string | null
          entity_type: Database["public"]["Enums"]["flag_entity_type"]
          flag_name: string
          id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          enabled?: boolean
          entity_id?: string | null
          entity_type?: Database["public"]["Enums"]["flag_entity_type"]
          flag_name: string
          id?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          entity_id?: string | null
          entity_type?: Database["public"]["Enums"]["flag_entity_type"]
          flag_name?: string
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      habit_completions: {
        Row: {
          created_at: string
          date: string
          habit_id: string
          id: string
          is_retroactive: boolean
          status: string
          user_id: string
        }
        Insert: {
          created_at?: string
          date: string
          habit_id: string
          id?: string
          is_retroactive?: boolean
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          date?: string
          habit_id?: string
          id?: string
          is_retroactive?: boolean
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "habit_completions_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "ai_habit_summary"
            referencedColumns: ["habit_id"]
          },
          {
            foreignKeyName: "habit_completions_habit_id_fkey"
            columns: ["habit_id"]
            isOneToOne: false
            referencedRelation: "habits"
            referencedColumns: ["id"]
          },
        ]
      }
      habits: {
        Row: {
          category: string
          coach_note: string | null
          created_at: string
          custom_days: string[] | null
          description: string | null
          emoji: string
          flag_level: string
          frequency_type: string
          id: string
          is_active: boolean
          name: string
          preferred_time: string | null
          sort_order: number
          start_date: string
          user_id: string
        }
        Insert: {
          category?: string
          coach_note?: string | null
          created_at?: string
          custom_days?: string[] | null
          description?: string | null
          emoji?: string
          flag_level?: string
          frequency_type?: string
          id?: string
          is_active?: boolean
          name: string
          preferred_time?: string | null
          sort_order?: number
          start_date?: string
          user_id: string
        }
        Update: {
          category?: string
          coach_note?: string | null
          created_at?: string
          custom_days?: string[] | null
          description?: string | null
          emoji?: string
          flag_level?: string
          frequency_type?: string
          id?: string
          is_active?: boolean
          name?: string
          preferred_time?: string | null
          sort_order?: number
          start_date?: string
          user_id?: string
        }
        Relationships: []
      }
      incomes: {
        Row: {
          amount: number
          created_at: string
          date: string
          id: string
          note: string | null
          origin: string
          sms_message_id: string | null
          source: string
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          date?: string
          id?: string
          note?: string | null
          origin?: string
          sms_message_id?: string | null
          source?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          date?: string
          id?: string
          note?: string | null
          origin?: string
          sms_message_id?: string | null
          source?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "incomes_sms_message_id_fkey"
            columns: ["sms_message_id"]
            isOneToOne: false
            referencedRelation: "sms_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      loans: {
        Row: {
          amount: number
          created_at: string | null
          direction: string
          due_date: string | null
          id: string
          is_paid: boolean | null
          loan_date: string
          note: string | null
          paid_date: string | null
          person_name: string
          updated_at: string
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string | null
          direction: string
          due_date?: string | null
          id?: string
          is_paid?: boolean | null
          loan_date?: string
          note?: string | null
          paid_date?: string | null
          person_name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string | null
          direction?: string
          due_date?: string | null
          id?: string
          is_paid?: boolean | null
          loan_date?: string
          note?: string | null
          paid_date?: string | null
          person_name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      merchant_rules: {
        Row: {
          action: string
          always_ask: boolean
          auto_confirm: boolean
          category: string
          confirm_count: number
          created_at: string
          id: string
          label: string | null
          pattern: string
          updated_at: string
          user_id: string
        }
        Insert: {
          action?: string
          always_ask?: boolean
          auto_confirm?: boolean
          category?: string
          confirm_count?: number
          created_at?: string
          id?: string
          label?: string | null
          pattern: string
          updated_at?: string
          user_id: string
        }
        Update: {
          action?: string
          always_ask?: boolean
          auto_confirm?: boolean
          category?: string
          confirm_count?: number
          created_at?: string
          id?: string
          label?: string | null
          pattern?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      pomodoro_sessions: {
        Row: {
          completed_at: string
          completes_set: boolean
          created_at: string
          id: string
          minutes: number
          set_size: number
          user_id: string
        }
        Insert: {
          completed_at: string
          completes_set?: boolean
          created_at?: string
          id?: string
          minutes: number
          set_size?: number
          user_id?: string
        }
        Update: {
          completed_at?: string
          completes_set?: boolean
          created_at?: string
          id?: string
          minutes?: number
          set_size?: number
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          currency_preference: string
          id: string
          plan: string
          theme_preference: string
          updated_at: string
          weather_city: string | null
          weather_lat: number | null
          weather_lon: number | null
        }
        Insert: {
          created_at?: string
          currency_preference?: string
          id: string
          plan?: string
          theme_preference?: string
          updated_at?: string
          weather_city?: string | null
          weather_lat?: number | null
          weather_lon?: number | null
        }
        Update: {
          created_at?: string
          currency_preference?: string
          id?: string
          plan?: string
          theme_preference?: string
          updated_at?: string
          weather_city?: string | null
          weather_lat?: number | null
          weather_lon?: number | null
        }
        Relationships: []
      }
      savings: {
        Row: {
          amount: number
          created_at: string | null
          cycle_start: string
          cycle_type: string
          id: string
          note: string | null
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string | null
          cycle_start: string
          cycle_type?: string
          id?: string
          note?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string | null
          cycle_start?: string
          cycle_type?: string
          id?: string
          note?: string | null
          user_id?: string
        }
        Relationships: []
      }
      sms_messages: {
        Row: {
          amount: number | null
          balance: number | null
          card_last4: string | null
          created_at: string
          currency: string
          dedup_hash: string
          direction: string
          duplicate_of: string | null
          expense_id: string | null
          fee: number
          id: string
          income_id: string | null
          is_person: boolean
          kind: string
          merchant: string | null
          merchant_key: string | null
          provider: string
          raw_text: string
          sender: string | null
          source: string
          status: string
          trx_id: string | null
          txn_at: string
          user_id: string
        }
        Insert: {
          amount?: number | null
          balance?: number | null
          card_last4?: string | null
          created_at?: string
          currency?: string
          dedup_hash: string
          direction?: string
          duplicate_of?: string | null
          expense_id?: string | null
          fee?: number
          id?: string
          income_id?: string | null
          is_person?: boolean
          kind?: string
          merchant?: string | null
          merchant_key?: string | null
          provider?: string
          raw_text: string
          sender?: string | null
          source?: string
          status?: string
          trx_id?: string | null
          txn_at?: string
          user_id: string
        }
        Update: {
          amount?: number | null
          balance?: number | null
          card_last4?: string | null
          created_at?: string
          currency?: string
          dedup_hash?: string
          direction?: string
          duplicate_of?: string | null
          expense_id?: string | null
          fee?: number
          id?: string
          income_id?: string | null
          is_person?: boolean
          kind?: string
          merchant?: string | null
          merchant_key?: string | null
          provider?: string
          raw_text?: string
          sender?: string | null
          source?: string
          status?: string
          trx_id?: string | null
          txn_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sms_messages_duplicate_of_fkey"
            columns: ["duplicate_of"]
            isOneToOne: false
            referencedRelation: "sms_messages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sms_messages_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sms_messages_income_id_fkey"
            columns: ["income_id"]
            isOneToOne: false
            referencedRelation: "incomes"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      ai_budget_performance: {
        Row: {
          budget_amount: number | null
          category: string | null
          remaining: number | null
          spent_amount: number | null
          status: string | null
          user_id: string | null
          utilization_percentage: number | null
        }
        Relationships: []
      }
      ai_expense_summary: {
        Row: {
          avg_per_transaction: number | null
          category: string | null
          month: string | null
          total_amount: number | null
          transaction_count: number | null
          user_id: string | null
        }
        Relationships: []
      }
      ai_financial_snapshot: {
        Row: {
          active_loans_count: number | null
          active_loans_total: number | null
          biggest_spending_category: string | null
          month_over_month_expense_change: number | null
          net_savings: number | null
          total_expenses: number | null
          total_income: number | null
          user_id: string | null
        }
        Relationships: []
      }
      ai_habit_summary: {
        Row: {
          actual_completions: number | null
          consistency_score: number | null
          current_streak: number | null
          frequency: string | null
          habit_id: string | null
          habit_name: string | null
          longest_streak_last_30_days: number | null
          total_possible_completions: number | null
          user_id: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      confirm_sms_expense: {
        Args: { p_category: string; p_expense_id: string }
        Returns: {
          action: string
          always_ask: boolean
          auto_confirm: boolean
          category: string
          confirm_count: number
          created_at: string
          id: string
          label: string | null
          pattern: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "merchant_rules"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_admin_user: {
        Args: {
          p_email: string
          p_password: string
          p_role?: Database["public"]["Enums"]["admin_role"]
        }
        Returns: string
      }
      dismiss_ai_note: { Args: { p_id: string }; Returns: undefined }
      get_my_flags: { Args: never; Returns: Json }
      is_flag_enabled: {
        Args: { p_flag_name: string; p_user_id?: string }
        Returns: boolean
      }
      log_audit_event: {
        Args: {
          p_action: string
          p_actor_id: string
          p_actor_type: string
          p_ip_address?: string
          p_metadata?: Json
          p_resource_id?: string
          p_resource_type: string
          p_user_agent?: string
        }
        Returns: string
      }
      user_owns_habit: { Args: { p_habit_id: string }; Returns: boolean }
      verify_admin_password: {
        Args: { p_input: string; p_stored: string }
        Returns: boolean
      }
      verify_admin_session: {
        Args: { p_token_hash: string }
        Returns: {
          admin_email: string
          admin_id: string
          admin_role: Database["public"]["Enums"]["admin_role"]
        }[]
      }
    }
    Enums: {
      admin_role: "super_admin" | "support_agent"
      flag_entity_type: "user" | "plan" | "global"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      admin_role: ["super_admin", "support_agent"],
      flag_entity_type: ["user", "plan", "global"],
    },
  },
} as const
