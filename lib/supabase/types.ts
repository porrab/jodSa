export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export interface Database {
  public: {
    Tables: {
      api_tokens: {
        Row: {
          id: string
          user_id: string
          name: string | null
          token_hash: string
          prefix: string | null
          created_at: string
          last_used_at: string | null
          revoked_at: string | null
        }
        Insert: {
          id?: string
          user_id: string
          name?: string | null
          token_hash: string
          prefix?: string | null
          created_at?: string
          last_used_at?: string | null
          revoked_at?: string | null
        }
        Update: {
          name?: string | null
          last_used_at?: string | null
          revoked_at?: string | null
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: { id: string; user_id: string; endpoint: string; p256dh: string; auth: string; user_agent: string | null; created_at: string }
        Insert: { id?: string; user_id: string; endpoint: string; p256dh: string; auth: string; user_agent?: string | null; created_at?: string }
        Update: { endpoint?: string; p256dh?: string; auth?: string }
        Relationships: []
      }
      user_settings: {
        Row: { user_id: string; notification_prefs: Json; updated_at: string }
        Insert: { user_id: string; notification_prefs: Json; updated_at?: string }
        Update: { notification_prefs?: Json; updated_at?: string }
        Relationships: []
      }
      push_deliveries: {
        Row: { id: string; user_id: string; type: string; rule_id: string | null; occurrence_date: string | null; slot_at: string | null; sent_at: string }
        Insert: { id?: string; user_id: string; type: string; rule_id?: string | null; occurrence_date?: string | null; slot_at?: string | null; sent_at?: string }
        Update: { sent_at?: string }
        Relationships: []
      }
      users: {
        Row: {
          id: string
          display_name: string | null
          locale: string
          theme: string
        }
        Insert: {
          id: string
          display_name?: string | null
          locale?: string
          theme?: string
        }
        Update: {
          display_name?: string | null
          locale?: string
          theme?: string
        }
        Relationships: []
      }
      accounts: {
        Row: {
          id: string
          user_id: string
          name: string
          bank: string
          qr_image_path: string | null
          opening_balance_satang: number
          number_hint: string | null
          reconciled_at: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          name: string
          bank: string
          qr_image_path?: string | null
          opening_balance_satang?: number
          number_hint?: string | null
          reconciled_at?: string | null
          created_at?: string
        }
        Update: {
          name?: string
          bank?: string
          qr_image_path?: string | null
          opening_balance_satang?: number
          number_hint?: string | null
          reconciled_at?: string | null
        }
        Relationships: []
      }
      transactions: {
        Row: {
          id: string
          user_id: string
          type: 'income' | 'expense' | 'transfer' | 'invest' | 'divest'
          amount_satang: number
          account_id: string
          to_account_id: string | null
          holding_id: string | null
          asset_transaction_id: string | null
          category: string | null
          ref_code: string | null
          bank_code: string | null
          counterparty: string | null
          note: string | null
          datetime: string
          group_id: string | null
          recurring_rule_id: string | null
          occurrence_date: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          type: 'income' | 'expense' | 'transfer' | 'invest' | 'divest'
          amount_satang: number
          account_id: string
          to_account_id?: string | null
          holding_id?: string | null
          asset_transaction_id?: string | null
          category?: string | null
          ref_code?: string | null
          bank_code?: string | null
          counterparty?: string | null
          note?: string | null
          datetime: string
          group_id?: string | null
          recurring_rule_id?: string | null
          occurrence_date?: string | null
          created_at?: string
        }
        Update: {
          type?: 'income' | 'expense' | 'transfer' | 'invest' | 'divest'
          amount_satang?: number
          account_id?: string
          to_account_id?: string | null
          holding_id?: string | null
          asset_transaction_id?: string | null
          category?: string | null
          ref_code?: string | null
          bank_code?: string | null
          counterparty?: string | null
          note?: string | null
          datetime?: string
          group_id?: string | null
        }
        Relationships: []
      }
      groups: {
        Row: { id: string; user_id: string; title: string; note: string | null }
        Insert: { id?: string; user_id: string; title: string; note?: string | null }
        Update: { title?: string; note?: string | null }
        Relationships: []
      }
      recurring_rules: {
        Row: {
          id: string
          user_id: string
          type: 'income' | 'expense'
          amount_satang: number
          category: string | null
          account_id: string
          freq: 'weekly' | 'monthly' | 'yearly'
          interval: number
          by_weekday: number[] | null
          start_date: string
          end_date: string | null
          materialized_through: string | null
        }
        Insert: {
          id?: string
          user_id: string
          type: 'income' | 'expense'
          amount_satang: number
          category?: string | null
          account_id: string
          freq: 'weekly' | 'monthly' | 'yearly'
          interval?: number
          by_weekday?: number[] | null
          start_date: string
          end_date?: string | null
          materialized_through?: string | null
        }
        Update: {
          type?: 'income' | 'expense'
          amount_satang?: number
          category?: string | null
          account_id?: string
          freq?: 'weekly' | 'monthly' | 'yearly'
          interval?: number
          by_weekday?: number[] | null
          start_date?: string
          end_date?: string | null
          materialized_through?: string | null
        }
        Relationships: []
      }
      recurring_exceptions: {
        Row: { id: string; rule_id: string; skipped_date: string }
        Insert: { id?: string; rule_id: string; skipped_date: string }
        Update: { [_ in never]: never }
        Relationships: []
      }
      budgets: {
        Row: {
          id: string
          user_id: string
          period: 'day' | 'month'
          scope: 'overall' | 'category'
          category: string | null
          amount_satang: number
        }
        Insert: {
          id?: string
          user_id: string
          period: 'day' | 'month'
          scope: 'overall' | 'category'
          category?: string | null
          amount_satang: number
        }
        Update: {
          period?: 'day' | 'month'
          scope?: 'overall' | 'category'
          category?: string | null
          amount_satang?: number
        }
        Relationships: []
      }
      payment_sessions: {
        Row: {
          id: string
          owner: string
          account_id: string | null
          title: string
          target_amount_satang: number | null
          type: 'collect' | 'trip'
          status: 'open' | 'closed'
          created_at: string
        }
        Insert: {
          id: string
          owner: string
          account_id?: string | null
          title: string
          target_amount_satang?: number | null
          type?: 'collect' | 'trip'
          status?: 'open' | 'closed'
          created_at?: string
        }
        Update: {
          title?: string
          target_amount_satang?: number | null
          type?: 'collect' | 'trip'
          status?: 'open' | 'closed'
        }
        Relationships: []
      }
      session_participants: {
        Row: {
          id: string
          session_id: string
          nickname: string
          participant_token: string
          user_id: string | null
          is_owner: boolean
          created_at: string
        }
        Insert: {
          id?: string
          session_id: string
          nickname: string
          participant_token: string
          user_id?: string | null
          is_owner?: boolean
          created_at?: string
        }
        Update: {
          nickname?: string
        }
        Relationships: []
      }
      session_expenses: {
        Row: {
          id: string
          session_id: string
          payer_participant_id: string
          title: string
          total_amount_satang: number
          split_among: number
          split_participant_ids: string[] | null
          qr_image_path: string | null
          created_at: string
        }
        Insert: {
          id?: string
          session_id: string
          payer_participant_id: string
          title: string
          total_amount_satang: number
          split_among: number
          split_participant_ids?: string[] | null
          qr_image_path?: string | null
          created_at?: string
        }
        Update: {
          title?: string
          total_amount_satang?: number
          split_among?: number
          split_participant_ids?: string[] | null
          qr_image_path?: string | null
        }
        Relationships: []
      }
      // M5 (SPEC-4) — see db/migrations/0009_invest_plans.sql. NOT yet applied to
      // live Supabase — awaiting owner sign-off (see this session's final report).
      plans: {
        Row: {
          id: string
          user_id: string
          created_at: string
          param_version: string
          display_currency: string
          new_money_minor: string
          new_money_currency: string
          target_allocation: Json
          inputs: Json
          outputs: Json
        }
        Insert: {
          id?: string
          user_id: string
          created_at?: string
          param_version: string
          display_currency: string
          new_money_minor: string
          new_money_currency: string
          target_allocation: Json
          inputs: Json
          outputs: Json
        }
        // A plan is an immutable historical record: migration 0009 ships select/insert/delete
        // policies and deliberately NO update policy. Typed `never` so reaching for .update()
        // fails loudly at tsc. A permissive Update type here would typecheck, run, return no
        // error, and silently change nothing — RLS just matches zero rows (pm-desk INVEST-M5
        // review, forward note 1). Enforced by the "A cannot update their own plan" RLS test.
        Update: { [_ in never]: never }
        Relationships: []
      }
      session_slips: {
        Row: {
          id: string
          session_id: string
          amount_satang: number
          ref_code: string | null
          paid_at: string
          confirmed: boolean
          expense_id: string | null
          payer_participant_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          session_id: string
          amount_satang: number
          ref_code?: string | null
          paid_at: string
          confirmed?: boolean
          expense_id?: string | null
          payer_participant_id?: string | null
          created_at?: string
        }
        Update: {
          confirmed?: boolean
        }
        Relationships: []
      }
      assets: {
        Row: {
          id: string
          symbol: string | null
          name: string
          asset_class: 'us_equity' | 'etf' | 'thai_set' | 'thai_fund' | 'gold' | 'crypto'
          region: string | null
          currency: string
          proxy_class: string | null
          lookthrough: Json | null
          is_system: boolean
          user_id: string | null
          created_at: string
        }
        Insert: {
          id?: string
          symbol?: string | null
          name: string
          asset_class: 'us_equity' | 'etf' | 'thai_set' | 'thai_fund' | 'gold' | 'crypto'
          region?: string | null
          currency: string
          proxy_class?: string | null
          lookthrough?: Json | null
          is_system?: boolean
          user_id?: string | null
          created_at?: string
        }
        Update: {
          symbol?: string | null
          name?: string
          asset_class?: 'us_equity' | 'etf' | 'thai_set' | 'thai_fund' | 'gold' | 'crypto'
          region?: string | null
          currency?: string
          // M5 — classifyAssetProxyClass updates only this field on a user-owned
          // custom asset (RLS still requires is_system = false, user_id = auth.uid()).
          proxy_class?: string | null
        }
        Relationships: []
      }
      holdings: {
        Row: {
          id: string
          user_id: string
          asset_id: string
          sleeve: 'core' | 'ballast' | 'satellite' | 'risk_capital'
          broker: string | null
          // bigint columns come back from PostgREST as strings (JS number can't
          // hold a full int64 precisely) — every *_minor field here is a string.
          current_value_minor: string | null
          current_value_currency: string | null
          current_fx_to_display: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          asset_id: string
          sleeve?: 'core' | 'ballast' | 'satellite' | 'risk_capital'
          broker?: string | null
          current_value_minor?: string | null
          current_value_currency?: string | null
          current_fx_to_display?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          sleeve?: 'core' | 'ballast' | 'satellite' | 'risk_capital'
          broker?: string | null
          current_value_minor?: string | null
          current_value_currency?: string | null
          current_fx_to_display?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      asset_transactions: {
        Row: {
          id: string
          user_id: string
          holding_id: string
          type: 'buy' | 'sell' | 'dividend' | 'fee'
          qty: string | null
          price_minor: string | null
          currency: string
          fees_minor: string
          fx_rate: string | null
          datetime: string
          ref: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          holding_id: string
          type: 'buy' | 'sell' | 'dividend' | 'fee'
          qty?: string | null
          price_minor?: string | null
          currency: string
          fees_minor?: string
          fx_rate?: string | null
          datetime: string
          ref?: string | null
          created_at?: string
        }
        Update: {
          qty?: string | null
          price_minor?: string | null
          fees_minor?: string
          fx_rate?: string | null
          datetime?: string
          ref?: string | null
        }
        Relationships: []
      }
      portfolio_snapshots: {
        Row: {
          id: string
          user_id: string
          taken_at: string
          display_currency: string
          holdings: Json
          totals: Json
          allocation: Json
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          taken_at?: string
          display_currency: string
          holdings: Json
          totals: Json
          allocation: Json
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          taken_at?: string
          display_currency?: string
          holdings?: Json
          totals?: Json
          allocation?: Json
          created_at?: string
        }
        Relationships: []
      }
      slip_account_map: {
        Row: {
          id: string
          user_id: string
          fingerprint: string
          account_id: string
          hits: number
          last_used_at: string
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          fingerprint: string
          account_id: string
          hits?: number
          last_used_at?: string
          created_at?: string
        }
        Update: {
          account_id?: string
          hits?: number
          last_used_at?: string
        }
        Relationships: []
      }
    }
    Views: { [_ in never]: never }
    Functions: {
      claim_push_subscription: { Args: { p_endpoint: string; p_p256dh: string; p_auth: string }; Returns: undefined }
      account_balances: {
        Args: Record<PropertyKey, never>
        Returns: { account_id: string; balance_satang: number }[]
      }
      owner_account_balances: {
        Args: { p_user_id: string }
        Returns: { user_id: string; account_id: string; balance_satang: number }[]
      }
      record_buy_with_cash: {
        Args: {
          p_holding_id: string
          p_qty: number
          p_price_minor: string
          p_currency: string
          p_fees_minor: string
          p_fx_rate: number | null
          p_datetime: string
          p_ref: string | null
          p_account_id: string
          p_amount_satang: number
        }
        Returns: { asset_transaction_id: string; cash_transaction_id: string }[]
      }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}
