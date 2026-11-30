export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      ai_calls: {
        Row: {
          attempt: number;
          cache_read_tokens: number | null;
          cache_write_tokens: number | null;
          cost_usd: number | null;
          created_at: string;
          http_status: number | null;
          id: string;
          input_tokens: number | null;
          latency_ms: number | null;
          model: string;
          output_tokens: number | null;
          prompt_version: string | null;
          provider_error_message: string | null;
          provider_error_type: string | null;
          provider_request_id: string | null;
          purpose: string;
          ref_id: string | null;
          ref_table: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          attempt?: number;
          cache_read_tokens?: number | null;
          cache_write_tokens?: number | null;
          cost_usd?: number | null;
          created_at?: string;
          http_status?: number | null;
          id?: string;
          input_tokens?: number | null;
          latency_ms?: number | null;
          model: string;
          output_tokens?: number | null;
          prompt_version?: string | null;
          provider_error_message?: string | null;
          provider_error_type?: string | null;
          provider_request_id?: string | null;
          purpose: string;
          ref_id?: string | null;
          ref_table?: string | null;
          status?: string;
        };
        Update: {
          attempt?: number;
          cache_read_tokens?: number | null;
          cache_write_tokens?: number | null;
          cost_usd?: number | null;
          created_at?: string;
          http_status?: number | null;
          id?: string;
          input_tokens?: number | null;
          latency_ms?: number | null;
          model?: string;
          output_tokens?: number | null;
          prompt_version?: string | null;
          provider_error_message?: string | null;
          provider_error_type?: string | null;
          provider_request_id?: string | null;
          purpose?: string;
          ref_id?: string | null;
          ref_table?: string | null;
          status?: string;
        };
        Relationships: [];
      };
      alert_log: {
        Row: {
          dedup_key: string;
          first_sent_at: string;
          last_error: string | null;
          last_sent_at: string;
          severity: string;
          subject: string;
          suppressed_count: number;
        };
        ComputedFields: never;
        Insert: {
          dedup_key: string;
          first_sent_at?: string;
          last_error?: string | null;
          last_sent_at?: string;
          severity: string;
          subject: string;
          suppressed_count?: number;
        };
        Update: {
          dedup_key?: string;
          first_sent_at?: string;
          last_error?: string | null;
          last_sent_at?: string;
          severity?: string;
          subject?: string;
          suppressed_count?: number;
        };
        Relationships: [];
      };
      alert_subscriptions: {
        Row: {
          company_id: string | null;
          confirm_expires_at: string | null;
          confirm_sent_count: number;
          confirm_token_hash: string | null;
          confirmed_at: string | null;
          created_at: string;
          email: string;
          goal_codes: string[];
          id: string;
          program_ids: string[];
          source: string;
          unsubscribe_token: string;
          unsubscribed_at: string | null;
          updated_at: string;
          voivodeships: string[];
        };
        ComputedFields: never;
        Insert: {
          company_id?: string | null;
          confirm_expires_at?: string | null;
          confirm_sent_count?: number;
          confirm_token_hash?: string | null;
          confirmed_at?: string | null;
          created_at?: string;
          email: string;
          goal_codes?: string[];
          id?: string;
          program_ids?: string[];
          source?: string;
          unsubscribe_token?: string;
          unsubscribed_at?: string | null;
          updated_at?: string;
          voivodeships?: string[];
        };
        Update: {
          company_id?: string | null;
          confirm_expires_at?: string | null;
          confirm_sent_count?: number;
          confirm_token_hash?: string | null;
          confirmed_at?: string | null;
          created_at?: string;
          email?: string;
          goal_codes?: string[];
          id?: string;
          program_ids?: string[];
          source?: string;
          unsubscribe_token?: string;
          unsubscribed_at?: string | null;
          updated_at?: string;
          voivodeships?: string[];
        };
        Relationships: [
          {
            foreignKeyName: 'alert_subscriptions_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
        ];
      };
      call_beneficiary_types: {
        Row: {
          beneficiary_code: string;
          call_id: string;
        };
        ComputedFields: never;
        Insert: {
          beneficiary_code: string;
          call_id: string;
        };
        Update: {
          beneficiary_code?: string;
          call_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'call_beneficiary_types_beneficiary_code_fkey';
            columns: ['beneficiary_code'];
            isOneToOne: false;
            referencedRelation: 'dict_beneficiary_types';
            referencedColumns: ['code'];
          },
          {
            foreignKeyName: 'call_beneficiary_types_call_id_fkey';
            columns: ['call_id'];
            isOneToOne: false;
            referencedRelation: 'funding_calls';
            referencedColumns: ['id'];
          },
        ];
      };
      call_change_proposals: {
        Row: {
          call_id: string;
          created_at: string;
          current_value: string | null;
          decided_at: string | null;
          decided_by: string | null;
          evidence_quote: string | null;
          extraction_run_id: string | null;
          field_name: string;
          id: string;
          proposed_value: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          call_id: string;
          created_at?: string;
          current_value?: string | null;
          decided_at?: string | null;
          decided_by?: string | null;
          evidence_quote?: string | null;
          extraction_run_id?: string | null;
          field_name: string;
          id?: string;
          proposed_value?: string | null;
          status?: string;
        };
        Update: {
          call_id?: string;
          created_at?: string;
          current_value?: string | null;
          decided_at?: string | null;
          decided_by?: string | null;
          evidence_quote?: string | null;
          extraction_run_id?: string | null;
          field_name?: string;
          id?: string;
          proposed_value?: string | null;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'call_change_proposals_call_id_fkey';
            columns: ['call_id'];
            isOneToOne: false;
            referencedRelation: 'funding_calls';
            referencedColumns: ['id'];
          },
        ];
      };
      call_documents: {
        Row: {
          call_id: string;
          document_id: string;
          role: Database['public']['Enums']['doc_role'];
        };
        ComputedFields: never;
        Insert: {
          call_id: string;
          document_id: string;
          role?: Database['public']['Enums']['doc_role'];
        };
        Update: {
          call_id?: string;
          document_id?: string;
          role?: Database['public']['Enums']['doc_role'];
        };
        Relationships: [
          {
            foreignKeyName: 'call_documents_call_id_fkey';
            columns: ['call_id'];
            isOneToOne: false;
            referencedRelation: 'funding_calls';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'call_documents_document_id_fkey';
            columns: ['document_id'];
            isOneToOne: false;
            referencedRelation: 'documents';
            referencedColumns: ['id'];
          },
        ];
      };
      call_evaluation_criteria: {
        Row: {
          call_id: string;
          code: string | null;
          description: string | null;
          document_id: string | null;
          id: string;
          kind: string;
          max_points: number | null;
          min_points_required: number | null;
          name: string;
          sort_order: number;
        };
        ComputedFields: never;
        Insert: {
          call_id: string;
          code?: string | null;
          description?: string | null;
          document_id?: string | null;
          id?: string;
          kind: string;
          max_points?: number | null;
          min_points_required?: number | null;
          name: string;
          sort_order?: number;
        };
        Update: {
          call_id?: string;
          code?: string | null;
          description?: string | null;
          document_id?: string | null;
          id?: string;
          kind?: string;
          max_points?: number | null;
          min_points_required?: number | null;
          name?: string;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'call_evaluation_criteria_call_id_fkey';
            columns: ['call_id'];
            isOneToOne: false;
            referencedRelation: 'funding_calls';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'call_evaluation_criteria_document_id_fkey';
            columns: ['document_id'];
            isOneToOne: false;
            referencedRelation: 'documents';
            referencedColumns: ['id'];
          },
        ];
      };
      call_project_goals: {
        Row: {
          call_id: string;
          goal_code: string;
        };
        ComputedFields: never;
        Insert: {
          call_id: string;
          goal_code: string;
        };
        Update: {
          call_id?: string;
          goal_code?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'call_project_goals_call_id_fkey';
            columns: ['call_id'];
            isOneToOne: false;
            referencedRelation: 'funding_calls';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'call_project_goals_goal_code_fkey';
            columns: ['goal_code'];
            isOneToOne: false;
            referencedRelation: 'dict_project_goals';
            referencedColumns: ['code'];
          },
        ];
      };
      call_requirements: {
        Row: {
          call_id: string;
          document_id: string | null;
          evidence_quote: string | null;
          id: string;
          kind: Database['public']['Enums']['requirement_kind'];
          sort_order: number;
          text: string;
        };
        ComputedFields: never;
        Insert: {
          call_id: string;
          document_id?: string | null;
          evidence_quote?: string | null;
          id?: string;
          kind: Database['public']['Enums']['requirement_kind'];
          sort_order?: number;
          text: string;
        };
        Update: {
          call_id?: string;
          document_id?: string | null;
          evidence_quote?: string | null;
          id?: string;
          kind?: Database['public']['Enums']['requirement_kind'];
          sort_order?: number;
          text?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'call_requirements_call_id_fkey';
            columns: ['call_id'];
            isOneToOne: false;
            referencedRelation: 'funding_calls';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'call_requirements_document_id_fkey';
            columns: ['document_id'];
            isOneToOne: false;
            referencedRelation: 'documents';
            referencedColumns: ['id'];
          },
        ];
      };
      call_schedule_entries: {
        Row: {
          beneficiary_text: string | null;
          budget_amount: number | null;
          created_at: string;
          date_precision: Database['public']['Enums']['date_precision'];
          document_id: string | null;
          id: string;
          is_current: boolean;
          linked_call_id: string | null;
          measure_code: string | null;
          planned_closes_at: string | null;
          planned_opens_at: string | null;
          program_id: string | null;
          raw_row: Json | null;
          schedule_version_date: string | null;
          source_id: string | null;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          beneficiary_text?: string | null;
          budget_amount?: number | null;
          created_at?: string;
          date_precision?: Database['public']['Enums']['date_precision'];
          document_id?: string | null;
          id?: string;
          is_current?: boolean;
          linked_call_id?: string | null;
          measure_code?: string | null;
          planned_closes_at?: string | null;
          planned_opens_at?: string | null;
          program_id?: string | null;
          raw_row?: Json | null;
          schedule_version_date?: string | null;
          source_id?: string | null;
          title: string;
        };
        Update: {
          beneficiary_text?: string | null;
          budget_amount?: number | null;
          created_at?: string;
          date_precision?: Database['public']['Enums']['date_precision'];
          document_id?: string | null;
          id?: string;
          is_current?: boolean;
          linked_call_id?: string | null;
          measure_code?: string | null;
          planned_closes_at?: string | null;
          planned_opens_at?: string | null;
          program_id?: string | null;
          raw_row?: Json | null;
          schedule_version_date?: string | null;
          source_id?: string | null;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'call_schedule_entries_document_id_fkey';
            columns: ['document_id'];
            isOneToOne: false;
            referencedRelation: 'documents';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'call_schedule_entries_linked_call_id_fkey';
            columns: ['linked_call_id'];
            isOneToOne: false;
            referencedRelation: 'funding_calls';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'call_schedule_entries_program_id_fkey';
            columns: ['program_id'];
            isOneToOne: false;
            referencedRelation: 'programs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'call_schedule_entries_source_id_fkey';
            columns: ['source_id'];
            isOneToOne: false;
            referencedRelation: 'sources';
            referencedColumns: ['id'];
          },
        ];
      };
      companies: {
        Row: {
          city: string | null;
          county: string | null;
          created_at: string;
          enriched_at: string | null;
          had_eu_funding: boolean | null;
          id: string;
          krs: string | null;
          legal_form: string | null;
          name: string | null;
          nip: string;
          pkd_codes: string[];
          pkd_main: string | null;
          postal_code: string | null;
          registration_date: string | null;
          regon: string | null;
          size_declared: Database['public']['Enums']['company_size'] | null;
          updated_at: string;
          vat_active: boolean | null;
          voivodeship: string | null;
        };
        ComputedFields: never;
        Insert: {
          city?: string | null;
          county?: string | null;
          created_at?: string;
          enriched_at?: string | null;
          had_eu_funding?: boolean | null;
          id?: string;
          krs?: string | null;
          legal_form?: string | null;
          name?: string | null;
          nip: string;
          pkd_codes?: string[];
          pkd_main?: string | null;
          postal_code?: string | null;
          registration_date?: string | null;
          regon?: string | null;
          size_declared?: Database['public']['Enums']['company_size'] | null;
          updated_at?: string;
          vat_active?: boolean | null;
          voivodeship?: string | null;
        };
        Update: {
          city?: string | null;
          county?: string | null;
          created_at?: string;
          enriched_at?: string | null;
          had_eu_funding?: boolean | null;
          id?: string;
          krs?: string | null;
          legal_form?: string | null;
          name?: string | null;
          nip?: string;
          pkd_codes?: string[];
          pkd_main?: string | null;
          postal_code?: string | null;
          registration_date?: string | null;
          regon?: string | null;
          size_declared?: Database['public']['Enums']['company_size'] | null;
          updated_at?: string;
          vat_active?: boolean | null;
          voivodeship?: string | null;
        };
        Relationships: [];
      };
      company_enrichments: {
        Row: {
          company_id: string;
          fetched_at: string;
          http_status: number | null;
          id: string;
          provider: string;
          raw: Json | null;
        };
        ComputedFields: never;
        Insert: {
          company_id: string;
          fetched_at?: string;
          http_status?: number | null;
          id?: string;
          provider: string;
          raw?: Json | null;
        };
        Update: {
          company_id?: string;
          fetched_at?: string;
          http_status?: number | null;
          id?: string;
          provider?: string;
          raw?: Json | null;
        };
        Relationships: [
          {
            foreignKeyName: 'company_enrichments_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
        ];
      };
      consent_texts: {
        Row: {
          body: string;
          consent_type: Database['public']['Enums']['consent_type'];
          id: string;
          valid_from: string;
          version: string;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          consent_type: Database['public']['Enums']['consent_type'];
          id?: string;
          valid_from?: string;
          version: string;
        };
        Update: {
          body?: string;
          consent_type?: Database['public']['Enums']['consent_type'];
          id?: string;
          valid_from?: string;
          version?: string;
        };
        Relationships: [];
      };
      consents: {
        Row: {
          consent_text_id: string;
          consent_type: Database['public']['Enums']['consent_type'];
          contact_id: string | null;
          created_at: string;
          email: string | null;
          granted: boolean;
          id: string;
          ip_hash: string | null;
          lead_id: string | null;
          user_agent: string | null;
        };
        ComputedFields: never;
        Insert: {
          consent_text_id: string;
          consent_type: Database['public']['Enums']['consent_type'];
          contact_id?: string | null;
          created_at?: string;
          email?: string | null;
          granted: boolean;
          id?: string;
          ip_hash?: string | null;
          lead_id?: string | null;
          user_agent?: string | null;
        };
        Update: {
          consent_text_id?: string;
          consent_type?: Database['public']['Enums']['consent_type'];
          contact_id?: string | null;
          created_at?: string;
          email?: string | null;
          granted?: boolean;
          id?: string;
          ip_hash?: string | null;
          lead_id?: string | null;
          user_agent?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'consents_consent_text_id_fkey';
            columns: ['consent_text_id'];
            isOneToOne: false;
            referencedRelation: 'consent_texts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'consents_contact_id_fkey';
            columns: ['contact_id'];
            isOneToOne: false;
            referencedRelation: 'contacts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'consents_lead_id_fkey';
            columns: ['lead_id'];
            isOneToOne: false;
            referencedRelation: 'leads';
            referencedColumns: ['id'];
          },
        ];
      };
      contacts: {
        Row: {
          company_id: string | null;
          created_at: string;
          email: string | null;
          full_name: string | null;
          id: string;
          job_title: string | null;
          phone_e164: string | null;
        };
        ComputedFields: never;
        Insert: {
          company_id?: string | null;
          created_at?: string;
          email?: string | null;
          full_name?: string | null;
          id?: string;
          job_title?: string | null;
          phone_e164?: string | null;
        };
        Update: {
          company_id?: string | null;
          created_at?: string;
          email?: string | null;
          full_name?: string | null;
          id?: string;
          job_title?: string | null;
          phone_e164?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'contacts_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
        ];
      };
      dict_beneficiary_types: {
        Row: {
          code: string;
          is_business: boolean;
          label: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          is_business?: boolean;
          label: string;
        };
        Update: {
          code?: string;
          is_business?: boolean;
          label?: string;
        };
        Relationships: [];
      };
      dict_project_goals: {
        Row: {
          code: string;
          label: string;
          seo_slug: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          label: string;
          seo_slug: string;
        };
        Update: {
          code?: string;
          label?: string;
          seo_slug?: string;
        };
        Relationships: [];
      };
      document_chunks: {
        Row: {
          chunk_index: number;
          content: string;
          document_id: string;
          embedding: string | null;
          heading: string | null;
          id: string;
          page_from: number | null;
          page_to: number | null;
        };
        ComputedFields: never;
        Insert: {
          chunk_index: number;
          content: string;
          document_id: string;
          embedding?: string | null;
          heading?: string | null;
          id?: string;
          page_from?: number | null;
          page_to?: number | null;
        };
        Update: {
          chunk_index?: number;
          content?: string;
          document_id?: string;
          embedding?: string | null;
          heading?: string | null;
          id?: string;
          page_from?: number | null;
          page_to?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'document_chunks_document_id_fkey';
            columns: ['document_id'];
            isOneToOne: false;
            referencedRelation: 'documents';
            referencedColumns: ['id'];
          },
        ];
      };
      documents: {
        Row: {
          file_type: string;
          first_seen_at: string;
          id: string;
          last_seen_at: string;
          page_count: number | null;
          parse_error: string | null;
          parse_status: Database['public']['Enums']['parse_status'];
          parsed_text: string | null;
          sha256: string | null;
          size_bytes: number | null;
          source_id: string | null;
          storage_path: string | null;
          title: string | null;
          url: string;
        };
        ComputedFields: never;
        Insert: {
          file_type: string;
          first_seen_at?: string;
          id?: string;
          last_seen_at?: string;
          page_count?: number | null;
          parse_error?: string | null;
          parse_status?: Database['public']['Enums']['parse_status'];
          parsed_text?: string | null;
          sha256?: string | null;
          size_bytes?: number | null;
          source_id?: string | null;
          storage_path?: string | null;
          title?: string | null;
          url: string;
        };
        Update: {
          file_type?: string;
          first_seen_at?: string;
          id?: string;
          last_seen_at?: string;
          page_count?: number | null;
          parse_error?: string | null;
          parse_status?: Database['public']['Enums']['parse_status'];
          parsed_text?: string | null;
          sha256?: string | null;
          size_bytes?: number | null;
          source_id?: string | null;
          storage_path?: string | null;
          title?: string | null;
          url?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'documents_source_id_fkey';
            columns: ['source_id'];
            isOneToOne: false;
            referencedRelation: 'sources';
            referencedColumns: ['id'];
          },
        ];
      };
      email_deliveries: {
        Row: {
          created_at: string;
          dedup_key: string;
          error_message: string | null;
          id: string;
          kind: string;
          provider_message_id: string | null;
          recipient: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          dedup_key: string;
          error_message?: string | null;
          id?: string;
          kind: string;
          provider_message_id?: string | null;
          recipient: string;
          status?: string;
        };
        Update: {
          created_at?: string;
          dedup_key?: string;
          error_message?: string | null;
          id?: string;
          kind?: string;
          provider_message_id?: string | null;
          recipient?: string;
          status?: string;
        };
        Relationships: [];
      };
      extraction_runs: {
        Row: {
          action: string | null;
          ai_call_id: string | null;
          call_id: string | null;
          created_at: string;
          id: string;
          prompt_version: string;
          result: Json | null;
          snapshot_id: string | null;
          status: string;
          validation_errors: string[] | null;
        };
        ComputedFields: never;
        Insert: {
          action?: string | null;
          ai_call_id?: string | null;
          call_id?: string | null;
          created_at?: string;
          id?: string;
          prompt_version: string;
          result?: Json | null;
          snapshot_id?: string | null;
          status: string;
          validation_errors?: string[] | null;
        };
        Update: {
          action?: string | null;
          ai_call_id?: string | null;
          call_id?: string | null;
          created_at?: string;
          id?: string;
          prompt_version?: string;
          result?: Json | null;
          snapshot_id?: string | null;
          status?: string;
          validation_errors?: string[] | null;
        };
        Relationships: [
          {
            foreignKeyName: 'extraction_runs_ai_call_id_fkey';
            columns: ['ai_call_id'];
            isOneToOne: false;
            referencedRelation: 'ai_calls';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'extraction_runs_call_id_fkey';
            columns: ['call_id'];
            isOneToOne: false;
            referencedRelation: 'funding_calls';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'extraction_runs_snapshot_id_fkey';
            columns: ['snapshot_id'];
            isOneToOne: false;
            referencedRelation: 'source_snapshots';
            referencedColumns: ['id'];
          },
        ];
      };
      field_evidence: {
        Row: {
          call_id: string;
          created_at: string;
          document_id: string | null;
          field_name: string;
          id: string;
          quote: string;
          snapshot_id: string | null;
          url: string | null;
          value_text: string | null;
        };
        ComputedFields: never;
        Insert: {
          call_id: string;
          created_at?: string;
          document_id?: string | null;
          field_name: string;
          id?: string;
          quote: string;
          snapshot_id?: string | null;
          url?: string | null;
          value_text?: string | null;
        };
        Update: {
          call_id?: string;
          created_at?: string;
          document_id?: string | null;
          field_name?: string;
          id?: string;
          quote?: string;
          snapshot_id?: string | null;
          url?: string | null;
          value_text?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'field_evidence_call_id_fkey';
            columns: ['call_id'];
            isOneToOne: false;
            referencedRelation: 'funding_calls';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'field_evidence_document_id_fkey';
            columns: ['document_id'];
            isOneToOne: false;
            referencedRelation: 'documents';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'field_evidence_snapshot_id_fkey';
            columns: ['snapshot_id'];
            isOneToOne: false;
            referencedRelation: 'source_snapshots';
            referencedColumns: ['id'];
          },
        ];
      };
      field_locks: {
        Row: {
          call_id: string;
          field_name: string;
          locked_at: string;
          locked_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          call_id: string;
          field_name: string;
          locked_at?: string;
          locked_by?: string | null;
        };
        Update: {
          call_id?: string;
          field_name?: string;
          locked_at?: string;
          locked_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'field_locks_call_id_fkey';
            columns: ['call_id'];
            isOneToOne: false;
            referencedRelation: 'funding_calls';
            referencedColumns: ['id'];
          },
        ];
      };
      funding_call_events: {
        Row: {
          actor: string;
          call_id: string;
          event_type: Database['public']['Enums']['call_event_type'];
          field_name: string | null;
          id: string;
          new_value: string | null;
          occurred_at: string;
          old_value: string | null;
        };
        ComputedFields: never;
        Insert: {
          actor?: string;
          call_id: string;
          event_type: Database['public']['Enums']['call_event_type'];
          field_name?: string | null;
          id?: string;
          new_value?: string | null;
          occurred_at?: string;
          old_value?: string | null;
        };
        Update: {
          actor?: string;
          call_id?: string;
          event_type?: Database['public']['Enums']['call_event_type'];
          field_name?: string | null;
          id?: string;
          new_value?: string | null;
          occurred_at?: string;
          old_value?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'funding_call_events_call_id_fkey';
            columns: ['call_id'];
            isOneToOne: false;
            referencedRelation: 'funding_calls';
            referencedColumns: ['id'];
          },
        ];
      };
      funding_calls: {
        Row: {
          announced_at: string | null;
          application_url: string | null;
          budget_amount: number | null;
          call_number: string | null;
          closes_at: string | null;
          company_sizes: Database['public']['Enums']['company_size'][];
          counties: string[];
          created_at: string;
          currency: string;
          date_precision: Database['public']['Enums']['date_precision'];
          extraction_confidence: number | null;
          funding_rate_max: number | null;
          funding_rate_min: number | null;
          id: string;
          institution_id: string | null;
          max_project_value: number | null;
          max_support_amount: number | null;
          measure_id: string | null;
          min_project_value: number | null;
          min_support_amount: number | null;
          official_url: string | null;
          opens_at: string | null;
          own_contribution_min_pct: number | null;
          primary_source_id: string | null;
          program_id: string | null;
          prompt_version: string | null;
          search_tsv: unknown;
          selection_mode: Database['public']['Enums']['selection_mode'];
          slug: string;
          state_aid: Database['public']['Enums']['state_aid_type'];
          status: Database['public']['Enums']['call_status'];
          summary: string | null;
          title: string;
          updated_at: string;
          verification_status: Database['public']['Enums']['verification_status'];
          verified_at: string | null;
          verified_by: string | null;
          voivodeships: string[];
        };
        ComputedFields: never;
        Insert: {
          announced_at?: string | null;
          application_url?: string | null;
          budget_amount?: number | null;
          call_number?: string | null;
          closes_at?: string | null;
          company_sizes?: Database['public']['Enums']['company_size'][];
          counties?: string[];
          created_at?: string;
          currency?: string;
          date_precision?: Database['public']['Enums']['date_precision'];
          extraction_confidence?: number | null;
          funding_rate_max?: number | null;
          funding_rate_min?: number | null;
          id?: string;
          institution_id?: string | null;
          max_project_value?: number | null;
          max_support_amount?: number | null;
          measure_id?: string | null;
          min_project_value?: number | null;
          min_support_amount?: number | null;
          official_url?: string | null;
          opens_at?: string | null;
          own_contribution_min_pct?: number | null;
          primary_source_id?: string | null;
          program_id?: string | null;
          prompt_version?: string | null;
          search_tsv?: unknown;
          selection_mode?: Database['public']['Enums']['selection_mode'];
          slug: string;
          state_aid?: Database['public']['Enums']['state_aid_type'];
          status?: Database['public']['Enums']['call_status'];
          summary?: string | null;
          title: string;
          updated_at?: string;
          verification_status?: Database['public']['Enums']['verification_status'];
          verified_at?: string | null;
          verified_by?: string | null;
          voivodeships?: string[];
        };
        Update: {
          announced_at?: string | null;
          application_url?: string | null;
          budget_amount?: number | null;
          call_number?: string | null;
          closes_at?: string | null;
          company_sizes?: Database['public']['Enums']['company_size'][];
          counties?: string[];
          created_at?: string;
          currency?: string;
          date_precision?: Database['public']['Enums']['date_precision'];
          extraction_confidence?: number | null;
          funding_rate_max?: number | null;
          funding_rate_min?: number | null;
          id?: string;
          institution_id?: string | null;
          max_project_value?: number | null;
          max_support_amount?: number | null;
          measure_id?: string | null;
          min_project_value?: number | null;
          min_support_amount?: number | null;
          official_url?: string | null;
          opens_at?: string | null;
          own_contribution_min_pct?: number | null;
          primary_source_id?: string | null;
          program_id?: string | null;
          prompt_version?: string | null;
          search_tsv?: unknown;
          selection_mode?: Database['public']['Enums']['selection_mode'];
          slug?: string;
          state_aid?: Database['public']['Enums']['state_aid_type'];
          status?: Database['public']['Enums']['call_status'];
          summary?: string | null;
          title?: string;
          updated_at?: string;
          verification_status?: Database['public']['Enums']['verification_status'];
          verified_at?: string | null;
          verified_by?: string | null;
          voivodeships?: string[];
        };
        Relationships: [
          {
            foreignKeyName: 'funding_calls_institution_id_fkey';
            columns: ['institution_id'];
            isOneToOne: false;
            referencedRelation: 'institutions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'funding_calls_measure_id_fkey';
            columns: ['measure_id'];
            isOneToOne: false;
            referencedRelation: 'program_measures';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'funding_calls_primary_source_id_fkey';
            columns: ['primary_source_id'];
            isOneToOne: false;
            referencedRelation: 'sources';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'funding_calls_program_id_fkey';
            columns: ['program_id'];
            isOneToOne: false;
            referencedRelation: 'programs';
            referencedColumns: ['id'];
          },
        ];
      };
      institutions: {
        Row: {
          created_at: string;
          id: string;
          kind: Database['public']['Enums']['institution_kind'];
          name: string;
          short_name: string | null;
          slug: string;
          updated_at: string;
          voivodeship: string | null;
          website: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          kind?: Database['public']['Enums']['institution_kind'];
          name: string;
          short_name?: string | null;
          slug: string;
          updated_at?: string;
          voivodeship?: string | null;
          website?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          kind?: Database['public']['Enums']['institution_kind'];
          name?: string;
          short_name?: string | null;
          slug?: string;
          updated_at?: string;
          voivodeship?: string | null;
          website?: string | null;
        };
        Relationships: [];
      };
      lead_matches: {
        Row: {
          algo_version: string;
          call_id: string | null;
          created_at: string;
          lead_id: string;
          reason: string | null;
          schedule_entry_id: string | null;
          score: number;
        };
        ComputedFields: never;
        Insert: {
          algo_version: string;
          call_id?: string | null;
          created_at?: string;
          lead_id: string;
          reason?: string | null;
          schedule_entry_id?: string | null;
          score: number;
        };
        Update: {
          algo_version?: string;
          call_id?: string | null;
          created_at?: string;
          lead_id?: string;
          reason?: string | null;
          schedule_entry_id?: string | null;
          score?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'lead_matches_call_id_fkey';
            columns: ['call_id'];
            isOneToOne: false;
            referencedRelation: 'funding_calls';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'lead_matches_lead_id_fkey';
            columns: ['lead_id'];
            isOneToOne: false;
            referencedRelation: 'leads';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'lead_matches_schedule_entry_id_fkey';
            columns: ['schedule_entry_id'];
            isOneToOne: false;
            referencedRelation: 'call_schedule_entries';
            referencedColumns: ['id'];
          },
        ];
      };
      lead_project_goals: {
        Row: {
          goal_code: string;
          project_id: string;
        };
        ComputedFields: never;
        Insert: {
          goal_code: string;
          project_id: string;
        };
        Update: {
          goal_code?: string;
          project_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'lead_project_goals_goal_code_fkey';
            columns: ['goal_code'];
            isOneToOne: false;
            referencedRelation: 'dict_project_goals';
            referencedColumns: ['code'];
          },
          {
            foreignKeyName: 'lead_project_goals_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'lead_projects';
            referencedColumns: ['id'];
          },
        ];
      };
      lead_projects: {
        Row: {
          budget_pln: number | null;
          company_id: string;
          created_at: string;
          description: string;
          has_advisor: string | null;
          id: string;
          location_city: string | null;
          location_voivodeship: string | null;
          own_contribution_ready: boolean | null;
          timeline: Database['public']['Enums']['lead_timeline'];
        };
        ComputedFields: never;
        Insert: {
          budget_pln?: number | null;
          company_id: string;
          created_at?: string;
          description: string;
          has_advisor?: string | null;
          id?: string;
          location_city?: string | null;
          location_voivodeship?: string | null;
          own_contribution_ready?: boolean | null;
          timeline?: Database['public']['Enums']['lead_timeline'];
        };
        Update: {
          budget_pln?: number | null;
          company_id?: string;
          created_at?: string;
          description?: string;
          has_advisor?: string | null;
          id?: string;
          location_city?: string | null;
          location_voivodeship?: string | null;
          own_contribution_ready?: boolean | null;
          timeline?: Database['public']['Enums']['lead_timeline'];
        };
        Relationships: [
          {
            foreignKeyName: 'lead_projects_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
        ];
      };
      lead_submission_log: {
        Row: {
          created_at: string;
          endpoint: string;
          id: number;
          idempotency_key: string | null;
          ip_hash: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          endpoint: string;
          id?: never;
          idempotency_key?: string | null;
          ip_hash: string;
        };
        Update: {
          created_at?: string;
          endpoint?: string;
          id?: never;
          idempotency_key?: string | null;
          ip_hash?: string;
        };
        Relationships: [];
      };
      leads: {
        Row: {
          company_id: string | null;
          contact_id: string | null;
          created_at: string;
          disqualify_reason: string | null;
          fbclid: string | null;
          gclid: string | null;
          id: string;
          idempotency_key: string;
          ip_hash: string | null;
          origin: string;
          origin_call_id: string | null;
          project_id: string | null;
          qualified_at: string | null;
          qualified_by: string | null;
          score: number | null;
          status: Database['public']['Enums']['lead_status'];
          tier: string | null;
          updated_at: string;
          utm_campaign: string | null;
          utm_content: string | null;
          utm_medium: string | null;
          utm_source: string | null;
        };
        ComputedFields: never;
        Insert: {
          company_id?: string | null;
          contact_id?: string | null;
          created_at?: string;
          disqualify_reason?: string | null;
          fbclid?: string | null;
          gclid?: string | null;
          id?: string;
          idempotency_key: string;
          ip_hash?: string | null;
          origin: string;
          origin_call_id?: string | null;
          project_id?: string | null;
          qualified_at?: string | null;
          qualified_by?: string | null;
          score?: number | null;
          status?: Database['public']['Enums']['lead_status'];
          tier?: string | null;
          updated_at?: string;
          utm_campaign?: string | null;
          utm_content?: string | null;
          utm_medium?: string | null;
          utm_source?: string | null;
        };
        Update: {
          company_id?: string | null;
          contact_id?: string | null;
          created_at?: string;
          disqualify_reason?: string | null;
          fbclid?: string | null;
          gclid?: string | null;
          id?: string;
          idempotency_key?: string;
          ip_hash?: string | null;
          origin?: string;
          origin_call_id?: string | null;
          project_id?: string | null;
          qualified_at?: string | null;
          qualified_by?: string | null;
          score?: number | null;
          status?: Database['public']['Enums']['lead_status'];
          tier?: string | null;
          updated_at?: string;
          utm_campaign?: string | null;
          utm_content?: string | null;
          utm_medium?: string | null;
          utm_source?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'leads_company_id_fkey';
            columns: ['company_id'];
            isOneToOne: false;
            referencedRelation: 'companies';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'leads_contact_id_fkey';
            columns: ['contact_id'];
            isOneToOne: false;
            referencedRelation: 'contacts';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'leads_origin_call_id_fkey';
            columns: ['origin_call_id'];
            isOneToOne: false;
            referencedRelation: 'funding_calls';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'leads_project_id_fkey';
            columns: ['project_id'];
            isOneToOne: false;
            referencedRelation: 'lead_projects';
            referencedColumns: ['id'];
          },
        ];
      };
      organization_members: {
        Row: {
          org_id: string;
          role: Database['public']['Enums']['org_role'];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          org_id: string;
          role?: Database['public']['Enums']['org_role'];
          user_id: string;
        };
        Update: {
          org_id?: string;
          role?: Database['public']['Enums']['org_role'];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'organization_members_org_id_fkey';
            columns: ['org_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
      organizations: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          nip: string | null;
          plan: string;
          plan_valid_until: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          nip?: string | null;
          plan?: string;
          plan_valid_until?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          nip?: string | null;
          plan?: string;
          plan_valid_until?: string | null;
        };
        Relationships: [];
      };
      partner_preferences: {
        Row: {
          active: boolean;
          goal_codes: string[];
          max_leads_per_week: number | null;
          min_budget_pln: number | null;
          org_id: string;
          updated_at: string;
          voivodeships: string[];
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          goal_codes?: string[];
          max_leads_per_week?: number | null;
          min_budget_pln?: number | null;
          org_id: string;
          updated_at?: string;
          voivodeships?: string[];
        };
        Update: {
          active?: boolean;
          goal_codes?: string[];
          max_leads_per_week?: number | null;
          min_budget_pln?: number | null;
          org_id?: string;
          updated_at?: string;
          voivodeships?: string[];
        };
        Relationships: [
          {
            foreignKeyName: 'partner_preferences_org_id_fkey';
            columns: ['org_id'];
            isOneToOne: true;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
      pipeline_health: {
        Row: {
          ai_cost_usd_24h: number | null;
          captured_at: string;
          crawl_error_rate_24h: number | null;
          extraction_error_rate_1h: number | null;
          new_calls_24h: number | null;
          new_documents_24h: number | null;
          queue_crawl: number | null;
          queue_extract: number | null;
          queue_parse_doc: number | null;
          snapshots_unextracted_6h: number | null;
          sources_active: number | null;
          sources_checked_24h: number | null;
          sources_needs_attention: number | null;
        };
        ComputedFields: never;
        Insert: {
          ai_cost_usd_24h?: number | null;
          captured_at?: string;
          crawl_error_rate_24h?: number | null;
          extraction_error_rate_1h?: number | null;
          new_calls_24h?: number | null;
          new_documents_24h?: number | null;
          queue_crawl?: number | null;
          queue_extract?: number | null;
          queue_parse_doc?: number | null;
          snapshots_unextracted_6h?: number | null;
          sources_active?: number | null;
          sources_checked_24h?: number | null;
          sources_needs_attention?: number | null;
        };
        Update: {
          ai_cost_usd_24h?: number | null;
          captured_at?: string;
          crawl_error_rate_24h?: number | null;
          extraction_error_rate_1h?: number | null;
          new_calls_24h?: number | null;
          new_documents_24h?: number | null;
          queue_crawl?: number | null;
          queue_extract?: number | null;
          queue_parse_doc?: number | null;
          snapshots_unextracted_6h?: number | null;
          sources_active?: number | null;
          sources_checked_24h?: number | null;
          sources_needs_attention?: number | null;
        };
        Relationships: [];
      };
      platform_roles: {
        Row: {
          granted_at: string;
          role: Database['public']['Enums']['platform_role'];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          granted_at?: string;
          role: Database['public']['Enums']['platform_role'];
          user_id: string;
        };
        Update: {
          granted_at?: string;
          role?: Database['public']['Enums']['platform_role'];
          user_id?: string;
        };
        Relationships: [];
      };
      point_transactions: {
        Row: {
          created_at: string;
          delta: number;
          id: string;
          idempotency_key: string;
          org_id: string;
          reason: Database['public']['Enums']['point_reason'];
          ref_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          delta: number;
          id?: string;
          idempotency_key: string;
          org_id: string;
          reason: Database['public']['Enums']['point_reason'];
          ref_id?: string | null;
        };
        Update: {
          created_at?: string;
          delta?: number;
          id?: string;
          idempotency_key?: string;
          org_id?: string;
          reason?: Database['public']['Enums']['point_reason'];
          ref_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'point_transactions_org_id_fkey';
            columns: ['org_id'];
            isOneToOne: false;
            referencedRelation: 'organizations';
            referencedColumns: ['id'];
          },
        ];
      };
      program_measures: {
        Row: {
          code: string;
          created_at: string;
          description: string | null;
          id: string;
          name: string;
          program_id: string;
          slug: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          name: string;
          program_id: string;
          slug: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          description?: string | null;
          id?: string;
          name?: string;
          program_id?: string;
          slug?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'program_measures_program_id_fkey';
            columns: ['program_id'];
            isOneToOne: false;
            referencedRelation: 'programs';
            referencedColumns: ['id'];
          },
        ];
      };
      programs: {
        Row: {
          code: string;
          created_at: string;
          id: string;
          level: Database['public']['Enums']['program_level'];
          managing_institution_id: string | null;
          name: string;
          perspective: string | null;
          slug: string;
          updated_at: string;
          voivodeship: string | null;
          website: string | null;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          id?: string;
          level: Database['public']['Enums']['program_level'];
          managing_institution_id?: string | null;
          name: string;
          perspective?: string | null;
          slug: string;
          updated_at?: string;
          voivodeship?: string | null;
          website?: string | null;
        };
        Update: {
          code?: string;
          created_at?: string;
          id?: string;
          level?: Database['public']['Enums']['program_level'];
          managing_institution_id?: string | null;
          name?: string;
          perspective?: string | null;
          slug?: string;
          updated_at?: string;
          voivodeship?: string | null;
          website?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'programs_managing_institution_id_fkey';
            columns: ['managing_institution_id'];
            isOneToOne: false;
            referencedRelation: 'institutions';
            referencedColumns: ['id'];
          },
        ];
      };
      sdr_activities: {
        Row: {
          created_at: string;
          id: string;
          kind: string;
          lead_id: string;
          notes: string | null;
          outcome: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          kind: string;
          lead_id: string;
          notes?: string | null;
          outcome?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          kind?: string;
          lead_id?: string;
          notes?: string | null;
          outcome?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'sdr_activities_lead_id_fkey';
            columns: ['lead_id'];
            isOneToOne: false;
            referencedRelation: 'leads';
            referencedColumns: ['id'];
          },
        ];
      };
      source_runs: {
        Row: {
          bytes: number | null;
          changed: boolean | null;
          content_hash: string | null;
          error_code: string | null;
          error_message: string | null;
          finished_at: string | null;
          http_status: number | null;
          id: string;
          source_id: string;
          started_at: string;
        };
        ComputedFields: never;
        Insert: {
          bytes?: number | null;
          changed?: boolean | null;
          content_hash?: string | null;
          error_code?: string | null;
          error_message?: string | null;
          finished_at?: string | null;
          http_status?: number | null;
          id?: string;
          source_id: string;
          started_at?: string;
        };
        Update: {
          bytes?: number | null;
          changed?: boolean | null;
          content_hash?: string | null;
          error_code?: string | null;
          error_message?: string | null;
          finished_at?: string | null;
          http_status?: number | null;
          id?: string;
          source_id?: string;
          started_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'source_runs_source_id_fkey';
            columns: ['source_id'];
            isOneToOne: false;
            referencedRelation: 'sources';
            referencedColumns: ['id'];
          },
        ];
      };
      source_snapshots: {
        Row: {
          captured_at: string;
          content_hash: string;
          extracted_text: string | null;
          id: string;
          run_id: string | null;
          source_id: string;
          storage_path: string | null;
          url: string;
        };
        ComputedFields: never;
        Insert: {
          captured_at?: string;
          content_hash: string;
          extracted_text?: string | null;
          id?: string;
          run_id?: string | null;
          source_id: string;
          storage_path?: string | null;
          url: string;
        };
        Update: {
          captured_at?: string;
          content_hash?: string;
          extracted_text?: string | null;
          id?: string;
          run_id?: string | null;
          source_id?: string;
          storage_path?: string | null;
          url?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'source_snapshots_run_id_fkey';
            columns: ['run_id'];
            isOneToOne: false;
            referencedRelation: 'source_runs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'source_snapshots_source_id_fkey';
            columns: ['source_id'];
            isOneToOne: false;
            referencedRelation: 'sources';
            referencedColumns: ['id'];
          },
        ];
      };
      sources: {
        Row: {
          approval_note: string | null;
          approved_at: string | null;
          approved_by: string | null;
          check_interval_minutes: number;
          consecutive_failures: number;
          created_at: string;
          fetch_mode: string;
          id: string;
          institution_id: string | null;
          last_changed_at: string | null;
          last_checked_at: string | null;
          name: string;
          next_check_at: string;
          notes: string | null;
          program_id: string | null;
          scope_approved: boolean;
          source_kind: Database['public']['Enums']['source_kind'];
          status: Database['public']['Enums']['source_status'];
          updated_at: string;
          url: string;
        };
        ComputedFields: never;
        Insert: {
          approval_note?: string | null;
          approved_at?: string | null;
          approved_by?: string | null;
          check_interval_minutes?: number;
          consecutive_failures?: number;
          created_at?: string;
          fetch_mode?: string;
          id?: string;
          institution_id?: string | null;
          last_changed_at?: string | null;
          last_checked_at?: string | null;
          name: string;
          next_check_at?: string;
          notes?: string | null;
          program_id?: string | null;
          scope_approved?: boolean;
          source_kind: Database['public']['Enums']['source_kind'];
          status?: Database['public']['Enums']['source_status'];
          updated_at?: string;
          url: string;
        };
        Update: {
          approval_note?: string | null;
          approved_at?: string | null;
          approved_by?: string | null;
          check_interval_minutes?: number;
          consecutive_failures?: number;
          created_at?: string;
          fetch_mode?: string;
          id?: string;
          institution_id?: string | null;
          last_changed_at?: string | null;
          last_checked_at?: string | null;
          name?: string;
          next_check_at?: string;
          notes?: string | null;
          program_id?: string | null;
          scope_approved?: boolean;
          source_kind?: Database['public']['Enums']['source_kind'];
          status?: Database['public']['Enums']['source_status'];
          updated_at?: string;
          url?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'sources_institution_id_fkey';
            columns: ['institution_id'];
            isOneToOne: false;
            referencedRelation: 'institutions';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'sources_program_id_fkey';
            columns: ['program_id'];
            isOneToOne: false;
            referencedRelation: 'programs';
            referencedColumns: ['id'];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      ai_cost_today_usd: { Args: Record<PropertyKey, never>; Returns: number };
      alert_claim: {
        Args: { p_key: string; p_severity: string; p_subject: string; p_window_minutes: number };
        Returns: boolean;
      };
      alert_record_error: { Args: { p_error: string; p_key: string }; Returns: undefined };
      archive_expired_calls: { Args: Record<PropertyKey, never>; Returns: number };
      enqueue_due_sources: { Args: { p_limit?: number }; Returns: number };
      has_platform_role: { Args: { p_role: Database['public']['Enums']['platform_role'] }; Returns: boolean };
      is_org_member: { Args: { p_org: string }; Returns: boolean };
      pipeline_health_snapshot: { Args: Record<PropertyKey, never>; Returns: undefined };
      purge_technical_logs: { Args: Record<PropertyKey, never>; Returns: undefined };
      queue_archive: { Args: { p_msg_id: number; p_queue: string }; Returns: boolean };
      queue_assert_name: { Args: { p_queue: string }; Returns: undefined };
      queue_delete: { Args: { p_msg_id: number; p_queue: string }; Returns: boolean };
      queue_lengths: {
        Args: Record<PropertyKey, never>;
        Returns: {
          oldest_msg_age_sec: number;
          queue_length: number;
          queue_name: string;
        }[];
      };
      queue_read: {
        Args: { p_qty: number; p_queue: string; p_vt_seconds: number };
        Returns: {
          enqueued_at: string;
          message: Json;
          msg_id: number;
          read_ct: number;
        }[];
      };
      queue_send: { Args: { p_delay_seconds?: number; p_message: Json; p_queue: string }; Returns: number };
      waitlist_confirm: { Args: { p_token_hash: string }; Returns: string };
      waitlist_subscribe: {
        Args: {
          p_consent_text_id: string;
          p_email: string;
          p_idempotency_key: string;
          p_ip_hash: string;
          p_max_per_hour?: number;
          p_token_hash: string;
          p_user_agent: string;
        };
        Returns: {
          send_email: boolean;
          status: string;
          subscription_id: string;
        }[];
      };
      waitlist_unsubscribe: { Args: { p_unsubscribe_token: string }; Returns: string };
    };
    Enums: {
      call_event_type:
        | 'created'
        | 'announced'
        | 'opened'
        | 'deadline_changed'
        | 'budget_changed'
        | 'suspended'
        | 'resumed'
        | 'closed'
        | 'results_published'
        | 'cancelled'
        | 'corrected'
        | 'archived';
      call_status:
        'planned' | 'announced' | 'open' | 'suspended' | 'closed' | 'results' | 'cancelled' | 'archived';
      company_size: 'micro' | 'small' | 'medium' | 'large';
      consent_type: 'data_processing' | 'share_with_partners' | 'marketing_email' | 'marketing_phone';
      date_precision: 'exact' | 'month' | 'quarter' | 'half_year' | 'estimated' | 'continuous' | 'unknown';
      doc_role:
        | 'announcement'
        | 'rules'
        | 'criteria'
        | 'application_template'
        | 'attachment'
        | 'results'
        | 'faq'
        | 'schedule'
        | 'other';
      institution_kind:
        | 'ministry'
        | 'managing_authority'
        | 'intermediate_body'
        | 'agency'
        | 'fund'
        | 'labour_office'
        | 'psf_operator'
        | 'lgd'
        | 'other';
      lead_status:
        'new' | 'contacting' | 'qualified' | 'disqualified' | 'listed' | 'sold' | 'returned' | 'won' | 'lost';
      lead_timeline: '0_3m' | '3_6m' | '6_12m' | '12m_plus' | 'unknown';
      offer_type: 'shared' | 'exclusive' | 'meeting';
      org_role: 'owner' | 'admin' | 'member';
      parse_status: 'pending' | 'processing' | 'done' | 'failed' | 'needs_ocr' | 'skipped';
      platform_role: 'admin' | 'verifier' | 'sdr';
      point_reason: 'package_purchase' | 'plan_monthly' | 'lead_purchase' | 'refund' | 'adjustment';
      program_level:
        'national' | 'regional' | 'kpo' | 'national_fund' | 'eu_direct' | 'interreg' | 'cap' | 'other';
      requirement_kind:
        'eligibility' | 'eligible_cost' | 'ineligible_cost' | 'priority' | 'required_attachment' | 'other';
      selection_mode: 'competitive' | 'non_competitive' | 'continuous' | 'unknown';
      source_kind:
        | 'call_list'
        | 'call_page'
        | 'schedule_document'
        | 'schedule_page'
        | 'news_list'
        | 'control_aggregator';
      source_status: 'draft' | 'active' | 'paused' | 'needs_attention' | 'retired';
      state_aid_type: 'de_minimis' | 'gber' | 'none' | 'mixed' | 'unknown';
      verification_status: 'unverified' | 'ai_extracted' | 'human_verified' | 'needs_recheck';
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    keyof (DefaultSchema['Tables'] & DefaultSchema['Views']) | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      call_event_type: [
        'created',
        'announced',
        'opened',
        'deadline_changed',
        'budget_changed',
        'suspended',
        'resumed',
        'closed',
        'results_published',
        'cancelled',
        'corrected',
        'archived',
      ],
      call_status: [
        'planned',
        'announced',
        'open',
        'suspended',
        'closed',
        'results',
        'cancelled',
        'archived',
      ],
      company_size: ['micro', 'small', 'medium', 'large'],
      consent_type: ['data_processing', 'share_with_partners', 'marketing_email', 'marketing_phone'],
      date_precision: ['exact', 'month', 'quarter', 'half_year', 'estimated', 'continuous', 'unknown'],
      doc_role: [
        'announcement',
        'rules',
        'criteria',
        'application_template',
        'attachment',
        'results',
        'faq',
        'schedule',
        'other',
      ],
      institution_kind: [
        'ministry',
        'managing_authority',
        'intermediate_body',
        'agency',
        'fund',
        'labour_office',
        'psf_operator',
        'lgd',
        'other',
      ],
      lead_status: [
        'new',
        'contacting',
        'qualified',
        'disqualified',
        'listed',
        'sold',
        'returned',
        'won',
        'lost',
      ],
      lead_timeline: ['0_3m', '3_6m', '6_12m', '12m_plus', 'unknown'],
      offer_type: ['shared', 'exclusive', 'meeting'],
      org_role: ['owner', 'admin', 'member'],
      parse_status: ['pending', 'processing', 'done', 'failed', 'needs_ocr', 'skipped'],
      platform_role: ['admin', 'verifier', 'sdr'],
      point_reason: ['package_purchase', 'plan_monthly', 'lead_purchase', 'refund', 'adjustment'],
      program_level: [
        'national',
        'regional',
        'kpo',
        'national_fund',
        'eu_direct',
        'interreg',
        'cap',
        'other',
      ],
      requirement_kind: [
        'eligibility',
        'eligible_cost',
        'ineligible_cost',
        'priority',
        'required_attachment',
        'other',
      ],
      selection_mode: ['competitive', 'non_competitive', 'continuous', 'unknown'],
      source_kind: [
        'call_list',
        'call_page',
        'schedule_document',
        'schedule_page',
        'news_list',
        'control_aggregator',
      ],
      source_status: ['draft', 'active', 'paused', 'needs_attention', 'retired'],
      state_aid_type: ['de_minimis', 'gber', 'none', 'mixed', 'unknown'],
      verification_status: ['unverified', 'ai_extracted', 'human_verified', 'needs_recheck'],
    },
  },
} as const;
