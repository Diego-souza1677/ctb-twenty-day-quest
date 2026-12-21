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
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      cespe_questions: {
        Row: {
          detailed_explanation: string
          id: string
          is_correct: boolean
          item_number: number
          legal_basis: string
          lesson_id: string
          statement: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          detailed_explanation: string
          id?: string
          is_correct: boolean
          item_number: number
          legal_basis: string
          lesson_id: string
          statement: string
          user_id: string
        }
        Update: {
          detailed_explanation?: string
          id?: string
          is_correct?: boolean
          item_number?: number
          legal_basis?: string
          lesson_id?: string
          statement?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "cespe_questions_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
        ]
      }
      ctb_chapters: {
        Row: {
          article_range: string
          day_number: number
          id: string
          raw_markdown_text: string
          roman_numeral: string
          status: string
          title: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          article_range: string
          day_number: number
          id?: string
          raw_markdown_text?: string
          roman_numeral: string
          status?: string
          title: string
          user_id?: string | null
        }
        Update: {
          article_range?: string
          day_number?: number
          id?: string
          raw_markdown_text?: string
          roman_numeral?: string
          status?: string
          title?: string
          user_id?: string | null
        }
        Relationships: []
      }
      lessons: {
        Row: {
          audio_url: string | null
          chapter_id: string
          completed_batches: number
          content_markdown: string
          diagrams: NonNullable<Json>
          generated_at: string
          id: string
          is_complete: boolean
          roteiro_audio: string
          total_batches: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          audio_url?: string | null
          chapter_id: string
          completed_batches?: number
          content_markdown?: string
          diagrams?: NonNullable<Json>
          generated_at?: string
          id?: string
          is_complete?: boolean
          roteiro_audio?: string
          total_batches?: number
          user_id: string
        }
        Update: {
          audio_url?: string | null
          chapter_id?: string
          completed_batches?: number
          content_markdown?: string
          diagrams?: NonNullable<Json>
          generated_at?: string
          id?: string
          is_complete?: boolean
          roteiro_audio?: string
          total_batches?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lessons_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "ctb_chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      official_question_answers: {
        Row: {
          answer: boolean
          answered_at: string
          id: string
          question_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer: boolean
          answered_at?: string
          id?: string
          question_id: string
          user_id: string
        }
        Update: {
          answer?: boolean
          answered_at?: string
          id?: string
          question_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "official_question_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "official_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      official_questions: {
        Row: {
          ai_explanation: string | null
          alternativas: NonNullable<Json>
          anexos: NonNullable<Json>
          assunto: string
          chapter_id: string
          created_at: string
          dificuldade: number | null
          enunciado_html: string
          gabarito: string | null
          id: string
          is_outdated: boolean
          legal_basis: string | null
          legislative_audit_status: string
          legislative_status_note: string | null
          materia: string
          nivel: string | null
          numero: string
          origin: string
          prova_ano: string
          prova_banca: string
          prova_cargo: string
          prova_orgao: string
          quest_api_id: string
          question_fingerprint: string | null
          source_checked_at: string | null
          source_hash: string | null
          source_quotes: NonNullable<Json>
          textos_associados: NonNullable<Json>
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ai_explanation?: string | null
          alternativas?: NonNullable<Json>
          anexos?: NonNullable<Json>
          assunto?: string
          chapter_id: string
          created_at?: string
          dificuldade?: number | null
          enunciado_html: string
          gabarito?: string | null
          id?: string
          is_outdated?: boolean
          legal_basis?: string | null
          legislative_audit_status?: string
          legislative_status_note?: string | null
          materia?: string
          nivel?: string | null
          numero?: string
          origin?: string
          prova_ano?: string
          prova_banca?: string
          prova_cargo?: string
          prova_orgao?: string
          quest_api_id: string
          question_fingerprint?: string | null
          source_checked_at?: string | null
          source_hash?: string | null
          source_quotes?: NonNullable<Json>
          textos_associados?: NonNullable<Json>
          user_id: string
        }
        Update: {
          ai_explanation?: string | null
          alternativas?: NonNullable<Json>
          anexos?: NonNullable<Json>
          assunto?: string
          chapter_id?: string
          created_at?: string
          dificuldade?: number | null
          enunciado_html?: string
          gabarito?: string | null
          id?: string
          is_outdated?: boolean
          legal_basis?: string | null
          legislative_audit_status?: string
          legislative_status_note?: string | null
          materia?: string
          nivel?: string | null
          numero?: string
          origin?: string
          prova_ano?: string
          prova_banca?: string
          prova_cargo?: string
          prova_orgao?: string
          quest_api_id?: string
          question_fingerprint?: string | null
          source_checked_at?: string | null
          source_hash?: string | null
          source_quotes?: NonNullable<Json>
          textos_associados?: NonNullable<Json>
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "official_questions_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "ctb_chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      quest_api_cursors: {
        Row: {
          filter_hash: string
          has_more: boolean
          id: string
          next_cursor: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          filter_hash: string
          has_more?: boolean
          id?: string
          next_cursor?: string | null
          user_id: string
        }
        Update: {
          filter_hash?: string
          has_more?: boolean
          id?: string
          next_cursor?: string | null
          user_id?: string
        }
        Relationships: []
      }
      question_answers: {
        Row: {
          answer: boolean
          answered_at: string
          id: string
          question_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer: boolean
          answered_at?: string
          id?: string
          question_id: string
          user_id: string
        }
        Update: {
          answer?: boolean
          answered_at?: string
          id?: string
          question_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "cespe_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      question_block_items: {
        Row: {
          answer: boolean | null
          block_id: string
          id: string
          is_correct: boolean | null
          position: number
          question_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer?: boolean | null
          block_id: string
          id?: string
          is_correct?: boolean | null
          position: number
          question_id: string
          user_id: string
        }
        Update: {
          answer?: boolean | null
          block_id?: string
          id?: string
          is_correct?: boolean | null
          position?: number
          question_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_block_items_block_id_fkey"
            columns: ["block_id"]
            isOneToOne: false
            referencedRelation: "question_blocks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "question_block_items_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "official_questions"
            referencedColumns: ["id"]
          },
        ]
      }
      question_blocks: {
        Row: {
          assembly_locked_at: string | null
          chapter_id: string
          correct: number
          created_at: string
          day_number: number
          finished_at: string | null
          generation_attempts: number
          hybrid: boolean
          id: string
          level: string
          official_search_done: boolean
          status: string
          subject: string
          total: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assembly_locked_at?: string | null
          chapter_id: string
          correct?: number
          created_at?: string
          day_number: number
          finished_at?: string | null
          generation_attempts?: number
          hybrid?: boolean
          id?: string
          level: string
          official_search_done?: boolean
          status?: string
          subject?: string
          total?: number
          user_id: string
        }
        Update: {
          assembly_locked_at?: string | null
          chapter_id?: string
          correct?: number
          created_at?: string
          day_number?: number
          finished_at?: string | null
          generation_attempts?: number
          hybrid?: boolean
          id?: string
          level?: string
          official_search_done?: boolean
          status?: string
          subject?: string
          total?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_blocks_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "ctb_chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      reference_materials: {
        Row: {
          category: string
          created_at: string
          extracted_text: string
          id: string
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          extracted_text: string
          id?: string
          title: string
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          extracted_text?: string
          id?: string
          title?: string
          user_id?: string
        }
        Relationships: []
      }
      review_answers: {
        Row: {
          answer: boolean
          answered_at: string
          cycle_question_id: string | null
          id: string
          is_correct: boolean
          question_id: string | null
          review_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answer: boolean
          answered_at?: string
          cycle_question_id?: string | null
          id?: string
          is_correct: boolean
          question_id?: string | null
          review_id: string
          user_id: string
        }
        Update: {
          answer?: boolean
          answered_at?: string
          cycle_question_id?: string | null
          id?: string
          is_correct?: boolean
          question_id?: string | null
          review_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_answers_cycle_question_id_fkey"
            columns: ["cycle_question_id"]
            isOneToOne: false
            referencedRelation: "review_cycle_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "cespe_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "review_answers_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "review_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      review_cycle_questions: {
        Row: {
          created_at: string
          day_number: number
          detailed_explanation: string
          exam_alert: string | null
          id: string
          is_correct: boolean
          item_number: number
          kind: string
          legal_basis: string
          stage: number
          statement: string
          track: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day_number: number
          detailed_explanation: string
          exam_alert?: string | null
          id?: string
          is_correct: boolean
          item_number: number
          kind: string
          legal_basis: string
          stage: number
          statement: string
          track?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          day_number?: number
          detailed_explanation?: string
          exam_alert?: string | null
          id?: string
          is_correct?: boolean
          item_number?: number
          kind?: string
          legal_basis?: string
          stage?: number
          statement?: string
          track?: string
          updated_at?: string
        }
        Relationships: []
      }
      review_schedules: {
        Row: {
          answered: number
          chapter_id: string | null
          completed_at: string | null
          correct: number
          created_at: string
          day_number: number
          due_at: string
          id: string
          stage: number
          studied_at: string
          time_zone: string
          track: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answered?: number
          chapter_id?: string | null
          completed_at?: string | null
          correct?: number
          created_at?: string
          day_number: number
          due_at: string
          id?: string
          stage: number
          studied_at: string
          time_zone?: string
          track?: string
          user_id: string
        }
        Update: {
          answered?: number
          chapter_id?: string | null
          completed_at?: string | null
          correct?: number
          created_at?: string
          day_number?: number
          due_at?: string
          id?: string
          stage?: number
          studied_at?: string
          time_zone?: string
          track?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "review_schedules_chapter_id_fkey"
            columns: ["chapter_id"]
            isOneToOne: false
            referencedRelation: "ctb_chapters"
            referencedColumns: ["id"]
          },
        ]
      }
      track_lessons: {
        Row: {
          audio_url: string | null
          content_markdown: string
          created_at: string
          diagrams: NonNullable<Json>
          generated_at: string | null
          id: string
          is_complete: boolean
          module_number: number
          resolutions: string
          roteiro_audio: string | null
          title: string
          track: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          audio_url?: string | null
          content_markdown: string
          created_at?: string
          diagrams?: NonNullable<Json>
          generated_at?: string | null
          id?: string
          is_complete?: boolean
          module_number: number
          resolutions: string
          roteiro_audio?: string | null
          title: string
          track: string
          updated_at?: string
        }
        Update: {
          audio_url?: string | null
          content_markdown?: string
          created_at?: string
          diagrams?: NonNullable<Json>
          generated_at?: string | null
          id?: string
          is_complete?: boolean
          module_number?: number
          resolutions?: string
          roteiro_audio?: string | null
          title?: string
          track?: string
          updated_at?: string
        }
        Relationships: []
      }
      track_progress: {
        Row: {
          completed_at: string
          created_at: string
          id: string
          module_number: number
          time_zone: string
          track: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          created_at?: string
          id?: string
          module_number: number
          time_zone?: string
          track: string
          user_id: string
        }
        Update: {
          completed_at?: string
          created_at?: string
          id?: string
          module_number?: number
          time_zone?: string
          track?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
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
  public: {
    Enums: {},
  },
} as const
