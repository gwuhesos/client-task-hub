export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = 'OWNER' | 'ADMIN';
export type ClientStatus = 'ACTIVE' | 'PAUSED' | 'INACTIVE';
export type ProjectStatus = 'OPEN' | 'IN_PROGRESS' | 'ON_HOLD' | 'WAITING_ON_CLIENT' | 'COMPLETED';
export type ProjectHealth = 'GREEN' | 'YELLOW' | 'RED';
export type HealthStatus = 'green' | 'yellow' | 'red';
export type CallSource = 'GOOGLE_CALENDAR' | 'HUBSPOT';
export type TaskSource = 'MANUAL' | 'ASANA' | 'HUBSPOT' | 'GHL' | 'SHEETS';
export type TaskStatus = 'OPEN' | 'IN_PROGRESS' | 'ON_HOLD' | 'COMPLETED';
export type TaskPriority = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export interface Database {
  public: {
    Tables: {
      daily_quotes: {
        Row: {
          id: string;
          quote: string;
          author: string;
          category: string | null;
          date_shown: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          quote: string;
          author: string;
          category?: string | null;
          date_shown?: string;
          created_at?: string;
        };
        Update: {
          id?: string;
          quote?: string;
          author?: string;
          category?: string | null;
          date_shown?: string;
          created_at?: string;
        };
      };
      users: {
        Row: {
          id: string;
          name: string;
          email: string;
          role: UserRole;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          email: string;
          role: UserRole;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          email?: string;
          role?: UserRole;
          created_at?: string;
          updated_at?: string;
        };
      };
      clients: {
        Row: {
          id: string;
          name: string;
          internal_code: string | null;
          primary_contact_name: string | null;
          primary_contact_email: string | null;
          notes: string | null;
          status: ClientStatus;
          system_health_score: number | null;
          system_health_status: HealthStatus | null;
          manual_health_status: HealthStatus | null;
          last_system_health_update: string | null;
          avoma_sentiment_score: number | null;
          avoma_risk_score: number | null;
          avoma_engagement_score: number | null;
          avoma_metrics: Json | null;
          total_calls: number | null;
          last_call_date: string | null;
          avg_talk_time_client: number | null;
          avg_talk_time_team: number | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          internal_code?: string | null;
          primary_contact_name?: string | null;
          primary_contact_email?: string | null;
          notes?: string | null;
          status?: ClientStatus;
          system_health_score?: number | null;
          system_health_status?: HealthStatus | null;
          manual_health_status?: HealthStatus | null;
          last_system_health_update?: string | null;
          avoma_sentiment_score?: number | null;
          avoma_risk_score?: number | null;
          avoma_engagement_score?: number | null;
          avoma_metrics?: Json | null;
          total_calls?: number | null;
          last_call_date?: string | null;
          avg_talk_time_client?: number | null;
          avg_talk_time_team?: number | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          internal_code?: string | null;
          primary_contact_name?: string | null;
          primary_contact_email?: string | null;
          notes?: string | null;
          status?: ClientStatus;
          system_health_score?: number | null;
          system_health_status?: HealthStatus | null;
          manual_health_status?: HealthStatus | null;
          last_system_health_update?: string | null;
          avoma_sentiment_score?: number | null;
          avoma_risk_score?: number | null;
          avoma_engagement_score?: number | null;
          avoma_metrics?: Json | null;
          total_calls?: number | null;
          last_call_date?: string | null;
          avg_talk_time_client?: number | null;
          avg_talk_time_team?: number | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      client_integration_configs: {
        Row: {
          id: string;
          client_id: string;
          hubspot_company_id: string | null;
          ghl_location_id: string | null;
          ghl_pipeline_ids: Json;
          asana_project_ids: Json;
          google_sheet_urls: Json;
          slack_channel_names: Json;
          meta_ad_account_ids: Json;
          google_ads_customer_ids: Json;
          zoom_info_account_name: string | null;
          calendar_keyword: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          hubspot_company_id?: string | null;
          ghl_location_id?: string | null;
          ghl_pipeline_ids?: Json;
          asana_project_ids?: Json;
          google_sheet_urls?: Json;
          slack_channel_names?: Json;
          meta_ad_account_ids?: Json;
          google_ads_customer_ids?: Json;
          zoom_info_account_name?: string | null;
          calendar_keyword?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          client_id?: string;
          hubspot_company_id?: string | null;
          ghl_location_id?: string | null;
          ghl_pipeline_ids?: Json;
          asana_project_ids?: Json;
          google_sheet_urls?: Json;
          slack_channel_names?: Json;
          meta_ad_account_ids?: Json;
          google_ads_customer_ids?: Json;
          zoom_info_account_name?: string | null;
          calendar_keyword?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      integration_credentials: {
        Row: {
          id: string;
          integration_name: string;
          api_key: string | null;
          api_secret: string | null;
          additional_config: Json | null;
          is_active: boolean | null;
          created_at: string | null;
          updated_at: string | null;
          access_token: string | null;
          refresh_token: string | null;
          token_expiry: string | null;
          connected_email: string | null;
          user_id: string | null;
        };
        Insert: {
          id?: string;
          integration_name: string;
          api_key?: string | null;
          api_secret?: string | null;
          additional_config?: Json | null;
          is_active?: boolean | null;
          created_at?: string | null;
          updated_at?: string | null;
          access_token?: string | null;
          refresh_token?: string | null;
          token_expiry?: string | null;
          connected_email?: string | null;
          user_id?: string | null;
        };
        Update: {
          id?: string;
          integration_name?: string;
          api_key?: string | null;
          api_secret?: string | null;
          additional_config?: Json | null;
          is_active?: boolean | null;
          created_at?: string | null;
          updated_at?: string | null;
          access_token?: string | null;
          refresh_token?: string | null;
          token_expiry?: string | null;
          connected_email?: string | null;
          user_id?: string | null;
        };
      };
      projects: {
        Row: {
          id: string;
          client_id: string;
          name: string;
          description: string | null;
          status: ProjectStatus;
          health: ProjectHealth;
          start_date: string | null;
          target_end_date: string | null;
          last_activity_at: string | null;
          owner_user_id: string | null;
          source_systems: Json;
          system_health_score: number | null;
          system_health_status: HealthStatus | null;
          last_system_health_update: string | null;
          manual_health_status: HealthStatus | null;
          manual_health_reason: string | null;
          manual_health_updated_by: string | null;
          manual_health_updated_at: string | null;
          avoma_sentiment_score: number | null;
          avoma_risk_score: number | null;
          avoma_engagement_score: number | null;
          avoma_metrics: Json | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          name: string;
          description?: string | null;
          status?: ProjectStatus;
          health?: ProjectHealth;
          start_date?: string | null;
          target_end_date?: string | null;
          last_activity_at?: string | null;
          owner_user_id?: string | null;
          source_systems?: Json;
          system_health_score?: number | null;
          system_health_status?: HealthStatus | null;
          last_system_health_update?: string | null;
          manual_health_status?: HealthStatus | null;
          manual_health_reason?: string | null;
          manual_health_updated_by?: string | null;
          manual_health_updated_at?: string | null;
          avoma_sentiment_score?: number | null;
          avoma_risk_score?: number | null;
          avoma_engagement_score?: number | null;
          avoma_metrics?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          client_id?: string;
          name?: string;
          description?: string | null;
          status?: ProjectStatus;
          health?: ProjectHealth;
          start_date?: string | null;
          target_end_date?: string | null;
          last_activity_at?: string | null;
          owner_user_id?: string | null;
          source_systems?: Json;
          system_health_score?: number | null;
          system_health_status?: HealthStatus | null;
          last_system_health_update?: string | null;
          manual_health_status?: HealthStatus | null;
          manual_health_reason?: string | null;
          manual_health_updated_by?: string | null;
          manual_health_updated_at?: string | null;
          avoma_sentiment_score?: number | null;
          avoma_risk_score?: number | null;
          avoma_engagement_score?: number | null;
          avoma_metrics?: Json | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      calls: {
        Row: {
          id: string;
          client_id: string | null;
          project_id: string | null;
          source: CallSource;
          external_id: string;
          title: string;
          description: string | null;
          start_time: string;
          end_time: string;
          attendees: Json;
          meeting_link: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          client_id?: string | null;
          project_id?: string | null;
          source: CallSource;
          external_id: string;
          title: string;
          description?: string | null;
          start_time: string;
          end_time: string;
          attendees?: Json;
          meeting_link?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          client_id?: string | null;
          project_id?: string | null;
          source?: CallSource;
          external_id?: string;
          title?: string;
          description?: string | null;
          start_time?: string;
          end_time?: string;
          attendees?: Json;
          meeting_link?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      tasks: {
        Row: {
          id: string;
          client_id: string;
          project_id: string | null;
          related_call_id: string | null;
          source: TaskSource;
          external_id: string | null;
          title: string;
          description: string | null;
          status: TaskStatus;
          priority: TaskPriority | null;
          due_date: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          client_id: string;
          project_id?: string | null;
          related_call_id?: string | null;
          source: TaskSource;
          external_id?: string | null;
          title: string;
          description?: string | null;
          status?: TaskStatus;
          priority?: TaskPriority | null;
          due_date?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          client_id?: string;
          project_id?: string | null;
          related_call_id?: string | null;
          source?: TaskSource;
          external_id?: string | null;
          title?: string;
          description?: string | null;
          status?: TaskStatus;
          priority?: TaskPriority | null;
          due_date?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
      avoma_calls: {
        Row: {
          id: string;
          project_id: string | null;
          client_id: string | null;
          avoma_call_id: string;
          timestamp: string;
          sentiment_client: string | null;
          sentiment_team: string | null;
          talk_time_client_percentage: number | null;
          talk_time_team_percentage: number | null;
          risk_flags: string[];
          topics: string[];
          next_steps: string[];
          raw_json: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          project_id?: string | null;
          client_id?: string | null;
          avoma_call_id: string;
          timestamp: string;
          sentiment_client?: string | null;
          sentiment_team?: string | null;
          talk_time_client_percentage?: number | null;
          talk_time_team_percentage?: number | null;
          risk_flags?: string[];
          topics?: string[];
          next_steps?: string[];
          raw_json?: Json | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          project_id?: string | null;
          client_id?: string | null;
          avoma_call_id?: string;
          timestamp?: string;
          sentiment_client?: string | null;
          sentiment_team?: string | null;
          talk_time_client_percentage?: number | null;
          talk_time_team_percentage?: number | null;
          risk_flags?: string[];
          topics?: string[];
          next_steps?: string[];
          raw_json?: Json | null;
          created_at?: string;
        };
      };
      task_inbox: {
        Row: {
          id: string;
          user_id: string;
          source: string;
          title: string;
          description: string | null;
          slack_channel: string | null;
          slack_message_ts: string | null;
          created_by_slack_user: string | null;
          status: string;
          mapped_client_id: string | null;
          mapped_project_id: string | null;
          priority: string;
          due_date: string | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          source?: string;
          title: string;
          description?: string | null;
          slack_channel?: string | null;
          slack_message_ts?: string | null;
          created_by_slack_user?: string | null;
          status?: string;
          mapped_client_id?: string | null;
          mapped_project_id?: string | null;
          priority?: string;
          due_date?: string | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          source?: string;
          title?: string;
          description?: string | null;
          slack_channel?: string | null;
          slack_message_ts?: string | null;
          created_by_slack_user?: string | null;
          status?: string;
          mapped_client_id?: string | null;
          mapped_project_id?: string | null;
          priority?: string;
          due_date?: string | null;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
      };
    };
  };
}
