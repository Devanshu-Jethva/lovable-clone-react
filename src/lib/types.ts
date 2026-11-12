export interface LoginCredentials {
  username: string;
  password: string;
}

export interface UserProfileDTO {
  id: number;
  username: string;
  name: string;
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
  role?: ProjectRole; // Added to show user's role in the project list
  createdAt: string;
  updatedAt?: string;
}

export interface ProjectResponse {
  id: number;
  name: string;
  description?: string;
  role?: ProjectRole; // Added to check user's permission in the project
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
  userId: number; // Changed to number based on schema
  username: string; // The email/username
  name?: string;
  role: ProjectRole;
  projectRole?: ProjectRole;
  invitedAt?: string;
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

// Generalized ApiResponse matching backend com.devanshu.lovableclone.dto.ApiResponse<T>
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

// FieldError matching backend com.devanshu.lovableclone.exceptions.FieldError
export interface FieldError {
  field: string;
  message: string;
  rejectedValue?: any;
}

// ErrorResponse matching backend com.devanshu.lovableclone.exceptions.ErrorResponse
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