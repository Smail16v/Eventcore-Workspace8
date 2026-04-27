export type SortOption = 'name_asc' | 'name_desc' | 'date_newest' | 'date_oldest' | 'updated_newest' | 'updated_oldest' | 'responses_high' | 'responses_low';

export type ViewMode = 'grid' | 'list' | 'map' | 'chart' | 'table' | 'topline' | 'raw' | 'schema' | 'executive';
export type GroupBy = 'none' | 'year' | 'promoter' | 'country' | 'venue' | 'source' | 'custom';

export interface UserProfile {
  uid: string;
  email: string;
  fullName: string;
  companyName: string;
  alias?: string;
  accessLevel: string | string[]; // 'all', 'super-admin', or array of project IDs
  showPII: boolean;
  createdAt: number;
  lastVisit?: number;
  hiddenQuestions?: Record<string, string[]>; // 'global' or projectId -> array of Canonical Key IDs
  allowedExports?: string[]; // Array of project IDs where the user has permission to export reports
  viewPermissions?: Record<string, { 
    topline: boolean, 
    executive: boolean, 
    raw: boolean, 
    comparisonAllowedProjects?: string[] 
  }>;
}

export interface CardLayoutConfig {
  hidden?: boolean;
  defaultView?: 'chart' | 'table' | 'map' | 'list';
  // Overlay Configuration for Time Series
  overlayQuestionId?: string;
  overlayChoice?: string;
  // Verbatim Analysis Visibility Configuration
  verbatimConfig?: {
    showSentiment?: boolean;
    showThemes?: boolean;
    showSummary?: boolean; // Executive Summary
    showHighlights?: boolean;
    showPainPoints?: boolean;
    showSuggestions?: boolean;
    showTrends?: boolean; // NEW: Notable Trends bucket
  };
}

export type HistoryActionType = 'PROJECT' | 'STRUCTURE' | 'MAPPING' | 'SYSTEM';

export interface HistoryLog {
  id: string;
  timestamp: number;
  actionType: HistoryActionType;
  description: string;
  user: string; // Display name or email
  userId: string;
  projectId?: string;
}

export type TelemetryEventType = 'NAVIGATION' | 'INTERACTION' | 'FRICTION' | 'SESSION';

export interface TelemetryEvent {
  id?: string;
  sessionId: string;
  userId: string;
  eventType: TelemetryEventType;
  actionId: string;
  projectId?: string;
  durationMs?: number;
  metadata?: Record<string, any>;
  timestamp: number;
}

export interface SessionRecord {
  sessionId: string;
  userId: string;
  startTime: number;
  lastHeartbeat: number;
  totalDurationMs: number;
  browserInfo?: string;
}


export interface RuleConfig {
  requiredType?: string;
  keywords: string[];
  negativeKeywords: string[];
  choicePatterns?: string[];
  maxValue?: number | null;
  forbiddenChoiceCharacters?: string[];
}

export interface Blueprint {
    keywords: string[];
    negativeKeywords: string[];
    description?: string;
}

export interface MatchResult {
    score: number;
    confidence: 'High' | 'Medium' | 'Low' | 'None';
    details: string[];
    matchedKeyId: string;
}

export interface CanonicalKey {
  id: string;
  label: string;
  category: string;
  description?: string;
  expectedType: 'mean' | 'nps' | 'percentage' | 'text' | 'currency';
  ruleConfig?: RuleConfig; // Legacy support
  blueprint?: Blueprint;   // New Engine
  tags?: string[];
}

export interface ProjectMetrics {
  totalRespondents: string;
  onlinePercent: number;
  onsitePercent: number;
  avgDuration: string;
  engagement: string;
  surveyLength: string;
  dateRange: string;
  source: string;
  progressPercent: number;
  totalDays: string;
  [key: string]: any; // Allow dynamic benchmark cache keys
}

export type MeanProtocol = 'monetary' | 'age' | 'demographic' | 'scale' | 'nps' | 'none';

export interface QuestionMeanDefinition {
  protocol: MeanProtocol;
  weights: Record<string, number>;
  isScale?: boolean;
  questionLabel?: string;
}

export type MeansTable = Record<string, QuestionMeanDefinition>;

export type ExecutiveSlideTitle = 'Day 1' | 'Day 2' | 'Day 3' | 'Cumulative';

export interface ExecutiveSlide {
  id: string;
  title: ExecutiveSlideTitle;
  date: number;
  imageUrl: string;
  insights: {
    highlights: string[];
    painPoints: string[];
    suggestions: string[];
  };
}

export interface SyncReport {
  timestamp: number;
  results: {
    projectId: string;
    projectName: string;
    status: 'success' | 'error';
    responsesCount?: number;
    error?: string;
    childUpdates?: {
        projectId: string;
        projectName: string;
        responsesCount: number;
    }[];
  }[];
}

export interface SyncSettings {
  autoSyncEnabled: boolean;
  syncStartDate?: number; // Timestamp
  syncEndDate?: number; // Timestamp
  syncIntervalHours?: number; // e.g., 2, 12, 24
  isMasterProject?: boolean;
  isSubProject?: boolean;
  parentProjectId?: string;
  splitColumnName?: string; // e.g., "TournamentName"
  subProjectMappings?: { keyword: string; childProjectId: string }[];
}

export interface Project {
  id?: string;
  syncSettings?: SyncSettings;
  name: string;
  venue: string;
  location: string;
  country?: string;
  dates: string;
  year: string;
  promoter: string;
  logoUrl?: string;
  ownerId?: string;
  createdAt?: number;
  updatedAt?: number;
  schemaUrl?: string;
  responsesUrl?: string;
  schemaSize?: number;
  responsesSize?: number;
  metrics?: ProjectMetrics;
  prizeInfo?: string; 
  middayTime?: string; // e.g., "13:00"
  meansTable?: MeansTable; // The Authoritative Source of Truth
  canonicalMapping?: Record<string, string>; // Maps Local Question ID -> CanonicalKey.id
  questionTags?: Record<string, string[]>; // QId -> Array of tags (NEW)
  executiveSlides?: ExecutiveSlide[]; // Array of manually uploaded slides with AI insights
  executiveSummaryHistory?: any[];
  executiveSummaryInfographicHistory?: any[];
  executiveSummaryConfig?: {
    defaultMode: 'text' | 'infographic';
    isFullscreen: boolean;
    defaultTextModel?: string;
    defaultInfographicModel?: string;
  };
  executiveSummaryPrompts?: {
    prompt1: string;
    prompt2: string;
    prompt3: string;
  };
  executiveSummaryInfographic?: string | null;
  prizeMapping?: {
    prizeQuestionId?: string;
    nameQuestionId?: string;
    phoneQuestionId?: string;
    emailQuestionId?: string;
    locationQuestionId?: string;
    ageQuestionId?: string;
    genderQuestionId?: string;
  };
  layoutConfig?: Record<string, CardLayoutConfig>;
  qualtricsSurveyId?: string;
  lastSyncedAt?: number;
  syncLockedAt?: number;
  eventType?: 'Golf' | 'Concert' | 'Fair' | 'Conference' | 'Other';
}

export interface ComparisonProject {
  id: string;
  name: string;
  visibleProjectIds: string[];
  hiddenProjectIds: string[];
  selectedTags: string[];
  projectFilters: Record<string, string>;
  createdAt: number;
  updatedAt: number;
  ownerId: string;
  layoutConfig?: Record<string, CardLayoutConfig>; 
  identityDisplayMode?: 'logo' | 'year' | 'both';
  segmentQuestions?: string[];
  cacheUpdatedAt?: number;
}

// --- Intelligence & Visualization Types (V1-Core) ---
export interface QuestionDef {
  id: string; 
  originalId?: string; // New: Preserves the raw column ID from CSV
  text: string; 
  type: string; 
  choices: string[]; 
  rows?: string[]; 
  columns?: string[]; 
  block?: string; 
  skipLogic?: string; // New: Supports follow-up detection logic
  maxRank?: number; // New: Supports dynamic ranking max
  stats?: {
    total: number;
    responses?: any[];
    chartData?: any[];
    geoData?: any[];
    type?: string;
    mean?: string | number | null;
    npsScore?: number | null;
    npsBreakdown?: any;
    columns?: string[];
    mode?: string;
    chartSeries?: any[];
    chartCategories?: string[];
    count?: number;
  };
}

export interface SurveyResponse {
  [key: string]: any;
}
export interface FilterState {
  [questionId: string]: string[]; 
}

export interface SurveyData {
  meta: {
    name: string;
    startDate: string;
    endDate: string;
    respondentCount: number;
  };
  questions: QuestionDef[];
  responses: SurveyResponse[];
}

export interface IconMapping {
  id?: string;
  keyword: string;
  iconUrl: string;
  category?: 'event' | 'metric' | 'general';
  createdAt: number;
}

declare global {
  interface Window {
    __firebase_config?: string;
    __initial_auth_token?: string;
    __app_id?: string;
  }
}
