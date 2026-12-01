export interface SourceInfo {
  size_bytes: number
  format: string
}

export interface ScopeInfo {
  source: string
  app_id: string
  language: string
  country: string
  date_min: string
  date_max: string
  span_days: number
  collection_method: string
}

export interface QualityInfo {
  row_count: number
  column_count: number
  columns: string[]
  unique_review_ids: number
  duplicate_review_ids: number
  blank_review_ids: number
  blank_review_text: number
  blank_rating: number
  blank_date: number
  blank_app_version: number
  blank_source: number
  invalid_ratings: number
  invalid_dates: number
  extra_field_rows: number
  all_rows_have_expected_fields: boolean
  status: string
}

export interface RatingBucket {
  stars: number
  count: number
  percentage: number
}

export interface RatingsInfo {
  total: number
  average: number
  distribution: RatingBucket[]
  low_star_count: number
  low_star_percentage: number
}

export interface MonthVolume {
  month: string
  label: string
  count: number
}

export interface AppVersionsInfo {
  distinct_values: number
  named_versions: number
  unknown_count: number
  top: Array<{ version: string; count: number }>
}

export interface HelpfulVotesInfo {
  total: number
  reviews_with_votes: number
  percentage_with_votes: number
  max: number
}

export interface TextInfo {
  mean_length: number
  median_length: number
  min_length: number
  max_length: number
  reviews_under_20_chars: number
}

export interface SourceCount {
  source: string
  count: number
}

export interface AnalysisStatus {
  ai_analysis: 'in_progress' | 'complete' | 'pending'
  ai_analysed_reviews: number | null
  golden_set_reviews: number | null
  investigation_themes: number | null
  note: string
}

export interface DashboardData {
  generated_at: string
  source: SourceInfo
  scope: ScopeInfo
  quality: QualityInfo
  ratings: RatingsInfo
  monthly_volume: MonthVolume[]
  app_versions: AppVersionsInfo
  helpful_votes: HelpfulVotesInfo
  text: TextInfo
  sources: SourceCount[]
  analysis_status: AnalysisStatus
}

export type DashboardState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: DashboardData }

export interface Review {
  review_id: string
  review_text: string
  rating: number
  date: string
  app_version: string | null
  source: string
  helpful_votes: number
  text_length: number
}

export interface ReviewsPrivacy {
  sanitised: boolean
  reviews_changed: number
  rules: string[]
  note: string
  /** True when every record is a fabricated synthetic demonstration record (not genuine Google Play). */
  synthetic?: boolean
  /** e.g. "synthetic_demo". */
  dataset_kind?: string
}

export interface ReviewsPayload {
  generated_at: string
  count: number
  privacy: ReviewsPrivacy
  reviews: Review[]
}

export type ReviewsState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: ReviewsPayload }
