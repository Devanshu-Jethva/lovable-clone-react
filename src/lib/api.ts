import {
  DeployResponse,
  FileNode,
  LoginCredentials,
  ProjectSummaryResponse,
  ProjectResponse,
  ProjectMember,
  ProjectRole,
  SignupRequest,
  AuthResponseDTO,
  ApiResponse,
  FieldError,
  ChatHistoryResponseDTO,
  FileTreeResponse,
  ProjectFileDetailDTO,
  UsersDTO,
  UsersListDTO,
  PlanResponseDTO,
  SubscriptionResponseDTO,
  TodayUsageResponseDTO,
} from "./types";

// API Gateway base URL (Spring Cloud Gateway on port 8080)
const BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8080";

// Microservice gateway prefixes (api-gateway StripPrefix=2 -> /account, /workspace, /intelligence)
const ACCOUNT_API = `${BASE_URL}/api/v1/account`;
const WORKSPACE_API = `${BASE_URL}/api/v1/workspace`;
const INTELLIGENCE_API = `${BASE_URL}/api/v1/intelligence`;

export const getAuthToken = () => localStorage.getItem("auth_token");

export const setAuthToken = (token: string) => localStorage.setItem("auth_token", token);

export const removeAuthToken = () => localStorage.removeItem("auth_token");

export const isAuthenticated = () => !!getAuthToken();

const getAuthHeaders = (): Record<string, string> => {
  const token = getAuthToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

// User info storage
export const setUserInfo = (user: { id: number; username: string; name: string }) => {
  localStorage.setItem("user_info", JSON.stringify(user));
};

export const getUserInfo = (): { id: number; username: string; name: string } | null => {
  const userInfo = localStorage.getItem("user_info");
  return userInfo ? JSON.parse(userInfo) : null;
};

export const removeUserInfo = () => localStorage.removeItem("user_info");

// LocalStorage keys
export const PREVIEW_URL_KEY = "preview_url";
export const OPEN_TABS_KEY = "open_tabs";
export const ACTIVE_TAB_KEY = "active_tab";

const TOKEN_ERROR_CODES = new Set([
  "EXPIRED_TOKEN",
  "INVALID_SIGNATURE",
  "MALFORMED_TOKEN",
  "INVALID_TOKEN",
  "UNAUTHORIZED",
]);

function handleAuthFailureIfNeeded(url: string, status: number, errorCode?: string) {
  const isAuthEndpoint = url.includes("/auth/login") || url.includes("/auth/signup");
  if (!isAuthEndpoint && status === 401 && (!errorCode || TOKEN_ERROR_CODES.has(errorCode))) {
    removeAuthToken();
    removeUserInfo();
    window.dispatchEvent(new CustomEvent("auth:expired"));
  }
}

// Custom API Error with backend error details
export class ApiError extends Error {
  errorCode?: string;
  fieldErrors?: FieldError[];
  status?: number;
  raw?: any;

  constructor(
    message: string,
    options?: { errorCode?: string; fieldErrors?: FieldError[]; status?: number; raw?: any }
  ) {
    super(message);
    this.name = "ApiError";
    this.errorCode = options?.errorCode;
    this.fieldErrors = options?.fieldErrors;
    this.status = options?.status;
    this.raw = options?.raw;
  }
}

/**
 * Extracts a user-friendly message from backend/gateway ErrorResponse.
 * Ensures the user sees a human-readable message and never raw JSON.
 */
export function parseApiError(data: any, fallbackMessage: string, status?: number): ApiError {
  if (data && typeof data === "object") {
    const errorCode = data.errorCode || data.error;
    const fieldErrors: FieldError[] | undefined = Array.isArray(data.fieldErrors) ? data.fieldErrors : undefined;

    if (fieldErrors && fieldErrors.length > 0) {
      const summary = fieldErrors
        .map((fe) => fe.message || (fe.field ? `${fe.field} is invalid` : ""))
        .filter(Boolean)
        .join("; ");

      if (summary) {
        return new ApiError(summary, { errorCode, fieldErrors, status, raw: data });
      }
    }

    if (typeof data.message === "string" && data.message.trim().length > 0) {
      return new ApiError(data.message.trim(), { errorCode, fieldErrors, status, raw: data });
    }

    if (typeof data.error === "string" && data.error.trim().length > 0) {
      return new ApiError(data.error.trim(), { errorCode, fieldErrors, status, raw: data });
    }
  }

  if (typeof data === "string" && data.trim().length > 0) {
    try {
      const parsed = JSON.parse(data);
      if (parsed && typeof parsed === "object") {
        return parseApiError(parsed, fallbackMessage, status);
      }
    } catch {
      if (!data.trim().startsWith("<") && data.trim().length < 300) {
        return new ApiError(data.trim(), { status, raw: data });
      }
    }
  }

  return new ApiError(fallbackMessage, { status, raw: data });
}

/**
 * Generalized request wrapper for API Gateway calls.
 */
async function request<T>(
  url: string,
  options: RequestInit = {},
  fallbackErrorMessage = "Request failed",
  acceptedStatuses: number[] = []
): Promise<ApiResponse<T>> {
  const headers = {
    "Content-Type": "application/json",
    ...getAuthHeaders(),
    ...options.headers,
  };

  let response: Response;
  try {
    response = await fetch(url, { ...options, headers });
  } catch (netErr: any) {
    throw new ApiError(
      netErr?.message || "Unable to connect to API Gateway. Please ensure the backend services are running.",
      { errorCode: "NETWORK_ERROR" }
    );
  }

  const text = await response.text();
  let json: any = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      // Non-JSON text response
    }
  }

  const isAccepted = response.ok || acceptedStatuses.includes(response.status);
  if (!isAccepted) {
    const apiErr = parseApiError(json ?? text, fallbackErrorMessage, response.status);
    handleAuthFailureIfNeeded(url, response.status, apiErr.errorCode);
    throw apiErr;
  }

  if (json && typeof json === "object" && ("data" in json || "message" in json)) {
    return json as ApiResponse<T>;
  }

  return {
    data: (json ?? null) as T,
    message: "Operation completed successfully",
  };
}

// Convert flat file paths to nested tree structure
export function buildFileTree(paths: { path: string }[]): FileNode[] {
  const root: FileNode[] = [];
  const nodeMap = new Map<string, FileNode>();

  const sortedPaths = [...paths].sort((a, b) => a.path.localeCompare(b.path));

  for (const { path } of sortedPaths) {
    const cleanPath = path.replace(/^\/+/, "");
    if (!cleanPath) continue;
    const parts = cleanPath.split("/");
    let currentPath = "";

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      const parentPath = currentPath;
      currentPath = currentPath ? `${currentPath}/${part}` : part;

      if (nodeMap.has(currentPath)) continue;

      const isFile = i === parts.length - 1;
      const node: FileNode = {
        name: part,
        path: currentPath,
        type: isFile ? "file" : "directory",
        children: isFile ? undefined : [],
      };

      nodeMap.set(currentPath, node);

      if (parentPath) {
        const parent = nodeMap.get(parentPath);
        if (parent && parent.children) {
          parent.children.push(node);
        }
      } else {
        root.push(node);
      }
    }
  }

  const sortNodes = (nodes: FileNode[]) => {
    nodes.sort((a, b) => {
      if (a.type === "directory" && b.type === "file") return -1;
      if (a.type === "file" && b.type === "directory") return 1;
      return a.name.localeCompare(b.name);
    });
    nodes.forEach((node) => {
      if (node.children) sortNodes(node.children);
    });
  };

  sortNodes(root);
  return root;
}

const COMPLETED_FILE_TAG_REGEX = /<file\s+path="([^"]+)"[^>]*>([\s\S]*?)<\/file>/gi;

export const api = {
  // ========================
  // Account Service (/api/v1/account)
  // ========================

  async login(credentials: LoginCredentials): Promise<ApiResponse<AuthResponseDTO>> {
    return request<AuthResponseDTO>(
      `${ACCOUNT_API}/auth/login`,
      {
        method: "POST",
        body: JSON.stringify(credentials),
      },
      "Login failed"
    );
  },

  async signup(data: SignupRequest): Promise<ApiResponse<AuthResponseDTO>> {
    return request<AuthResponseDTO>(
      `${ACCOUNT_API}/auth/signup`,
      {
        method: "POST",
        body: JSON.stringify(data),
      },
      "Signup failed"
    );
  },

  async getProfile(): Promise<ApiResponse<UsersDTO>> {
    return request<UsersDTO>(
      `${ACCOUNT_API}/auth/profile`,
      { method: "GET" },
      "Failed to fetch profile"
    );
  },

  async getPlans(): Promise<ApiResponse<PlanResponseDTO[]>> {
    return request<PlanResponseDTO[]>(
      `${ACCOUNT_API}/plan`,
      { method: "GET" },
      "Failed to fetch plans"
    );
  },

  async getSubscription(): Promise<ApiResponse<SubscriptionResponseDTO>> {
    return request<SubscriptionResponseDTO>(
      `${ACCOUNT_API}/subscription`,
      { method: "GET" },
      "Failed to fetch subscription"
    );
  },

  async createCheckoutSession(planId: number): Promise<ApiResponse<string>> {
    // BillingController returns HTTP 303 SEE_OTHER with ApiResponse<String> body containing checkoutUrl
    return request<string>(
      `${ACCOUNT_API}/payments/checkout`,
      {
        method: "POST",
        body: JSON.stringify({ planId }),
      },
      "Failed to initiate checkout",
      [303]
    );
  },

  async getPaymentPortalUrl(): Promise<ApiResponse<string>> {
    return request<string>(
      `${ACCOUNT_API}/payments/portal`,
      { method: "GET" },
      "Failed to fetch billing portal URL"
    );
  },

  async getAllUsers(): Promise<ApiResponse<UsersListDTO>> {
    return request<UsersListDTO>(
      `${ACCOUNT_API}/users`,
      { method: "GET" },
      "Failed to fetch users"
    );
  },

  // ========================
  // Workspace Service (/api/v1/workspace)
  // ========================

  async getProjects(): Promise<ApiResponse<ProjectSummaryResponse[]>> {
    return request<ProjectSummaryResponse[]>(
      `${WORKSPACE_API}/projects`,
      { method: "GET" },
      "Failed to fetch projects"
    );
  },

  async createProject(name: string, description = ""): Promise<ApiResponse<ProjectResponse>> {
    return request<ProjectResponse>(
      `${WORKSPACE_API}/projects`,
      {
        method: "POST",
        body: JSON.stringify({ name, description }),
      },
      "Failed to create project"
    );
  },

  async getProject(id: string | number): Promise<ApiResponse<ProjectResponse>> {
    return request<ProjectResponse>(
      `${WORKSPACE_API}/projects/${id}`,
      { method: "GET" },
      "Failed to fetch project"
    );
  },

  async updateProject(id: string | number, name: string, description = ""): Promise<ApiResponse<ProjectResponse>> {
    return request<ProjectResponse>(
      `${WORKSPACE_API}/projects`,
      {
        method: "PUT",
        body: JSON.stringify({ id: Number(id), name, description }),
      },
      "Failed to update project"
    );
  },

  async deleteProject(id: string | number): Promise<ApiResponse<void>> {
    return request<void>(
      `${WORKSPACE_API}/projects/${id}`,
      { method: "DELETE" },
      "Failed to delete project"
    );
  },

  async deploy(projectId: string | number): Promise<ApiResponse<DeployResponse>> {
    return request<DeployResponse>(
      `${WORKSPACE_API}/projects/${projectId}/deploy`,
      { method: "POST" },
      "Deployment failed"
    );
  },

  async getFiles(projectId: string | number): Promise<ApiResponse<FileNode[]>> {
    const res = await request<FileTreeResponse>(
      `${WORKSPACE_API}/projects/${projectId}/file`,
      { method: "GET" },
      "Failed to fetch files"
    );

    const files = res.data?.files || [];
    const tree = buildFileTree(files);

    return {
      message: res.message || "File fetched successfully",
      data: tree,
    };
  },

  async getFileContent(projectId: string | number, path: string): Promise<ApiResponse<ProjectFileDetailDTO>> {
    const cleanPath = path.replace(/^\/+/, "");
    return request<ProjectFileDetailDTO>(
      `${WORKSPACE_API}/projects/${projectId}/file/${cleanPath}`,
      { method: "GET" },
      "Failed to fetch file content"
    );
  },

  async downloadProjectZip(id: string | number): Promise<Blob> {
    const url = `${WORKSPACE_API}/projects/${id}/files/download-zip`;
    const response = await fetch(url, {
      headers: { ...getAuthHeaders() },
    });

    if (!response.ok) {
      const text = await response.text();
      let json: any = null;
      try {
        json = JSON.parse(text);
      } catch {}
      const apiErr = parseApiError(json ?? text, "Failed to download project", response.status);
      handleAuthFailureIfNeeded(url, response.status, apiErr.errorCode);
      throw apiErr;
    }

    return response.blob();
  },

  async getProjectMembers(projectId: string | number): Promise<ApiResponse<ProjectMember[]>> {
    const res = await request<ProjectMember[]>(
      `${WORKSPACE_API}/projects/${projectId}/member`,
      { method: "GET" },
      "Failed to fetch project members"
    );

    const members = (res.data || []).map((m: any) => ({
      ...m,
      role: m.projectRole || m.role,
    }));

    return {
      message: res.message || "Project members fetched successfully",
      data: members,
    };
  },

  async inviteMember(projectId: string | number, username: string, role: ProjectRole): Promise<ApiResponse<ProjectMember>> {
    return request<ProjectMember>(
      `${WORKSPACE_API}/projects/${projectId}/member/invite`,
      {
        method: "POST",
        body: JSON.stringify({ username, projectRole: role }),
      },
      "Failed to invite member"
    );
  },

  async acceptRejectInvite(projectId: string | number, status: "ACCEPTED" | "REJECTED"): Promise<ApiResponse<void>> {
    return request<void>(
      `${WORKSPACE_API}/projects/${projectId}/member/accept-reject?status=${encodeURIComponent(status)}`,
      { method: "POST" },
      "Failed to respond to invitation"
    );
  },

  async updateMemberRole(projectId: string | number, userId: number, role: ProjectRole): Promise<ApiResponse<ProjectMember>> {
    return request<ProjectMember>(
      `${WORKSPACE_API}/projects/${projectId}/member/${userId}?projectRole=${encodeURIComponent(role)}`,
      {
        method: "PATCH",
      },
      "Failed to update member role"
    );
  },

  async removeMember(projectId: string | number, userId: number): Promise<ApiResponse<void>> {
    return request<void>(
      `${WORKSPACE_API}/projects/${projectId}/member/${userId}`,
      {
        method: "DELETE",
      },
      "Failed to remove member"
    );
  },

  // ========================
  // Intelligence Service (/api/v1/intelligence)
  // ========================

  async getChatHistory(projectId: string | number): Promise<ApiResponse<ChatHistoryResponseDTO>> {
    return request<ChatHistoryResponseDTO>(
      `${INTELLIGENCE_API}/chat/projects/${projectId}`,
      { method: "GET" },
      "Failed to fetch chat history"
    );
  },

  async getTodayUsage(): Promise<ApiResponse<TodayUsageResponseDTO>> {
    return request<TodayUsageResponseDTO>(
      `${INTELLIGENCE_API}/usage/today`,
      { method: "GET" },
      "Failed to fetch today's usage"
    );
  },

  streamChat(
    projectId: string | number,
    message: string,
    onChunk: (chunk: string) => void,
    onFile: (path: string, content: string) => void,
    onComplete: () => void,
    onError: (error: Error) => void
  ) {
    const controller = new AbortController();
    const url = `${INTELLIGENCE_API}/chat/stream`;

    fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
        ...getAuthHeaders(),
      },
      body: JSON.stringify({ message, projectId: Number(projectId) }),
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          const text = await response.text();
          let json: any = null;
          try {
            json = JSON.parse(text);
          } catch {}
          const apiErr = parseApiError(json ?? text, "Chat stream failed", response.status);
          handleAuthFailureIfNeeded(url, response.status, apiErr.errorCode);
          throw apiErr;
        }

        const reader = response.body?.getReader();
        if (!reader) throw new ApiError("No stream reader available");

        const decoder = new TextDecoder();
        let sseBuffer = "";
        let fullContentBuffer = "";
        const emittedFiles = new Set<string>();

        const processSseLine = (rawLine: string): boolean => {
          const trimmedLine = rawLine.trim();
          if (!trimmedLine || !trimmedLine.startsWith("data:")) return false;

          const dataStr = trimmedLine.slice(5).trim();
          if (!dataStr) return false;

          try {
            const parsed = JSON.parse(dataStr);

            // Backend StreamResponseDTO: { content, error, errorMessage }
            if (parsed.error) {
              onError(new ApiError(parsed.errorMessage || "AI generation encountered an error"));
              return true;
            }

            const content = parsed.content ?? parsed.text;
            if (typeof content === "string" && content.length > 0) {
              onChunk(content);
              fullContentBuffer += content;

              // Emit completed <file path="...">...</file> tags for live code panel updates
              COMPLETED_FILE_TAG_REGEX.lastIndex = 0;
              let match: RegExpExecArray | null;
              while ((match = COMPLETED_FILE_TAG_REGEX.exec(fullContentBuffer)) !== null) {
                const filePath = match[1].replace(/^\/+/, "");
                const fileBody = match[2].trim();
                const key = `${filePath}:${fileBody.length}`;
                if (!emittedFiles.has(key)) {
                  emittedFiles.add(key);
                  onFile(filePath, fileBody);
                }
              }
            }
          } catch (e) {
            console.error("Failed to parse SSE JSON chunk:", e);
          }
          return false;
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          sseBuffer += chunk;

          const lines = sseBuffer.split(/\r?\n/);
          sseBuffer = lines.pop() || "";

          for (const line of lines) {
            if (processSseLine(line)) return;
          }
        }

        if (sseBuffer.trim()) {
          if (processSseLine(sseBuffer)) return;
        }

        onComplete();
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          console.error("Stream error:", error);
          onError(error instanceof Error ? error : new Error(String(error)));
        }
      });

    return () => controller.abort();
  },
};
