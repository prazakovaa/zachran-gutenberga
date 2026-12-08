export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      classes: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          pin: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          pin: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          pin?: string;
        };
        Relationships: [];
      };
      groups: {
        Row: {
          class_id: string | null;
          created_at: string;
          id: string;
          is_solo: boolean;
          name: string;
          question_order: string[];
          total_points: number | null;
          user_id: string | null;
          secret: string;
        };
        Insert: {
          class_id?: string | null;
          created_at?: string;
          id?: string;
          is_solo?: boolean;
          name: string;
          question_order: string[];
          total_points?: number | null;
          user_id?: string | null;
          secret?: string;
        };
        Update: {
          class_id?: string | null;
          created_at?: string;
          id?: string;
          is_solo?: boolean;
          name?: string;
          question_order?: string[];
          total_points?: number | null;
          user_id?: string | null;
          secret?: string;
        };
        Relationships: [];
      };
      answers: {
        Row: {
          admin_comment: string | null;
          admin_graded: boolean;
          admin_points: number | null;
          answer_text: string;
          attempts: number;
          completed_at: string;
          group_id: string;
          id: string;
          photo_url: string | null;
          points_earned: number;
          question_id: number;
        };
        Insert: {
          admin_comment?: string | null;
          admin_graded?: boolean;
          admin_points?: number | null;
          answer_text: string;
          attempts: number;
          completed_at?: string;
          group_id: string;
          id?: string;
          photo_url?: string | null;
          points_earned: number;
          question_id: number;
        };
        Update: {
          admin_comment?: string | null;
          admin_graded?: boolean;
          admin_points?: number | null;
          answer_text?: string;
          attempts?: number;
          completed_at?: string;
          group_id?: string;
          id?: string;
          photo_url?: string | null;
          points_earned?: number;
          question_id?: number;
        };
        Relationships: [];
      };
      questions: {
        Row: {
          answer_mode: string;
          auto_grade: boolean;
          background_url: string | null;
          correct_answer: string | null;
          gutenberg_hint: string | null;
          gutenberg_note: string | null;
          id: number;
          is_fixed_first: boolean | null;
          is_fixed_last: boolean | null;
          legend_text: string;
          max_points: number | null;
          order_number: number;
          qr_value: string;
          question_text: string;
          question_text_2: string | null;
          correct_answer_2: string | null;
        };
        Insert: {
          answer_mode?: string;
          auto_grade?: boolean;
          background_url?: string | null;
          correct_answer?: string | null;
          gutenberg_hint?: string | null;
          gutenberg_note?: string | null;
          id?: number;
          is_fixed_first?: boolean | null;
          is_fixed_last?: boolean | null;
          legend_text: string;
          max_points?: number | null;
          order_number: number;
          qr_value: string;
          question_text: string;
          question_text_2?: string | null;
          correct_answer_2?: string | null;
        };
        Update: {
          answer_mode?: string;
          auto_grade?: boolean;
          background_url?: string | null;
          correct_answer?: string | null;
          gutenberg_hint?: string | null;
          gutenberg_note?: string | null;
          id?: number;
          is_fixed_first?: boolean | null;
          is_fixed_last?: boolean | null;
          legend_text?: string;
          max_points?: number | null;
          order_number?: number;
          qr_value?: string;
          question_text?: string;
          question_text_2?: string | null;
          correct_answer_2?: string | null;
        };
        Relationships: [];
      };
      game_texts: {
        Row: { key: string; value: string; updated_at: string | null };
        Insert: { key: string; value?: string; updated_at?: string | null };
        Update: { key?: string; value?: string; updated_at?: string | null };
        Relationships: [];
      };
      staff: {
        Row: { user_id: string; role: "editor" | "lektor"; name: string | null; created_at: string };
        Insert: { user_id: string; role: "editor" | "lektor"; name?: string | null; created_at?: string };
        Update: { user_id?: string; role?: "editor" | "lektor"; name?: string | null; created_at?: string };
        Relationships: [];
      };
      answer_attempts: {
        Row: { group_id: string; question_id: number; attempts: number };
        Insert: { group_id: string; question_id: number; attempts?: number };
        Update: { group_id?: string; question_id?: number; attempts?: number };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      is_staff: { Args: Record<string, never>; Returns: boolean };
      is_editor: { Args: Record<string, never>; Returns: boolean };
      find_class: { Args: { p_pin: string }; Returns: { id: string; name: string }[] };
      create_group: {
        Args: { p_name: string; p_pin: string | null; p_order: string[] };
        Returns: { id: string; secret: string; name: string; class_id: string | null; class_name: string | null }[];
      };
      rename_solo_group: { Args: { p_group: string; p_secret: string; p_name: string }; Returns: string };
      group_answer_count: { Args: { p_group: string; p_secret: string }; Returns: number };
      question_state: { Args: { p_group: string; p_secret: string; p_question: number }; Returns: Json };
      submit_answer: {
        Args: { p_group: string; p_secret: string; p_question: number; p_answer: string; p_answer_2: string | null };
        Returns: Json;
      };
      submit_photo: {
        Args: { p_group: string; p_secret: string; p_question: number; p_photo_url: string };
        Returns: Json;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};