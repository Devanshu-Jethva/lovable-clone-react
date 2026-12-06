export interface LoginCredentials {
  username: string;
  password: string;
}

export interface UserProfileDTO {
  id: number;
  username: string;
  name: string;
  deletedAt?: string | null;
}

export interface UsersDTO {
  id: number;
  username: string;
  name: string;
}

export interface UsersListDTO {
  userProfileDTOs: UserProfileDTO[];
}

export interface AuthResponseDTO {
  token: string;
  userProfileDTO: UserProfileDTO;
}

export interface LoginResponse {
  message?: string;
  data: AuthResponseDTO;
}

export interface FileNode {
  name: string;
  path: string;
  type: "file" | "directory";
  children?: FileNode[];
}

export interface DeployResponse {
  previewUrl: string;
}

export interface ChatHistoryMessage {
  id: number;
  role: "USER" | "ASSISTANT";
  content: string;
  createdAt: string;
}

export enum ChatEventType {
  THOUGHT = 'THOUGHT',
  MESSAGE = 'MESSAGE',
  FILE_EDIT = 'FILE_EDIT',
  TOOL_LOG = 'TOOL_LOG'
}

export interface ChatEvent {
  id?: number;
  type: ChatEventType;
  content: string; // Markdown, Code, or Tool Summary
  metadata?: string; // Tool args (e.g. "src/App.tsx")
  filePath?: string; // For FILE_EDIT
  sequenceOrder?: number;
}

export interface ChatMessage {
  id: number;
  role: 'USER' | 'ASSISTANT';
  content?: string; // Fallback raw text
  events: ChatEvent[]; // The granular events
  createdAt?: string;
}

export interface ProjectSummaryResponse {
  id: number;
  name: string;
  description?: string;
  thumbnailUrl?: string; // Optional URL for project thumbnail
  role?: ProjectRole; // Optional user role if provided
  createdAt: string;
  updatedAt?: string;
}

export interface ProjectResponse {
  id: number;
  name: string;
  description?: string;
  role?: ProjectRole; // Optional user role if provided
  createdAt: string;
  updatedAt?: string;
}

export interface ProjectRequest {
  id?: number;
  name: string;
  description?: string;
}

export type ProjectRole = 'OWNER' | 'EDITOR' | 'VIEWER';

export interface ProjectMember {
  userId: number;
  username: string; // Email/username
  name?: string;
  role: ProjectRole;
  projectRole?: ProjectRole;
  invitedAt?: string;
  projectId?: number;
}

export interface InviteMemberRequest {
  username: string;
  projectRole: ProjectRole;
  role?: ProjectRole;
}

export interface SignupRequest {
  username: string;
  name: string;
  password: string;
}

export interface AuthResponse {
  message?: string;
  data: AuthResponseDTO;
  token?: string;
  user?: UserProfileDTO;
}

export interface PlanResponseDTO {
  id: number;
  name: string;
  maxProjects: number;
  maxTokensPerDay: number;
  maxPreviews: number;
  unlimitedAi: boolean;
  price: number;
  active: boolean;
}

export interface SubscriptionResponseDTO {
  planResponseDTO: PlanResponseDTO;
  status: string;
  endDate?: string;
  tokenUsed?: number;
}

export interface TodayUsageResponseDTO {
  tokenLimit: number;
  tokenUsed: number;
  previewRunning: number;
  previewLimit: number;
}

// Generalized ApiResponse matching common-lib com.devanshu.distributedlovable.commonlib.dto.ApiResponse<T>
export interface ApiResponse<T = any> {
  message?: string;
  data: T;
  pageNumber?: number;
  totalPages?: number;
  hasPreviousPage?: boolean;
  hasNextPage?: boolean;
  totalCount?: number;
  pageSize?: number;
}

// FieldError matching common-lib com.devanshu.distributedlovable.commonlib.exceptions.FieldError
export interface FieldError {
  field: string;
  message: string;
  rejectedValue?: any;
}

// ErrorResponse matching gateway and common-lib ErrorResponse
export interface ApiErrorResponse {
  errorCode?: string;
  message?: string;
  timestamp?: string;
  fieldErrors?: FieldError[];
}

export interface ChatHistoryResponseDTO {
  chatResponseDTOs: {
    id: number;
    messageRole: 'USER' | 'ASSISTANT';
    content?: string;
    events: ChatEvent[];
    tokenUsed?: number;
    createdAt?: string;
  }[];
}

export interface ProjectFileListDTO {
  path: string;
}

export interface FileTreeResponse {
  files: ProjectFileListDTO[];
}

export interface ProjectFileDetailDTO {
  path: string;
  content: string;
}
