import {
  ChatMessage,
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
  ApiErrorResponse,
  FieldError,
  ChatHistoryResponseDTO,
  FileTreeResponse,
  ProjectFileDetailDTO,
} from "./types";

const BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8080";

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
 * Extracts a user-friendly message from backend error responses.
 * Ensures the user sees a human-readable message and never raw JSON.
 */
export function parseApiError(data: any, fallbackMessage: string, status?: number): ApiError {
  if (data && typeof data === "object") {
    const errorCode = data.errorCode || data.error;
    const fieldErrors: FieldError[] | undefined = Array.isArray(data.fieldErrors) ? data.fieldErrors : undefined;

    // If there are validation field errors, prioritize clear field-level feedback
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
      // If it's a plain string and not HTML error page
      if (!data.trim().startsWith("<") && data.trim().length < 300) {
        return new ApiError(data.trim(), { status, raw: data });
      }
    }
  }

  return new ApiError(fallbackMessage, { status, raw: data });
}

/**
 * Generalized request wrapper that handles:
 * - Parsing ApiResponse<T>
 * - Catching ErrorResponse and converting to user-friendly ApiError
 * - Passing auth headers automatically
 */
async function request<T>(
  url: string,
  options: RequestInit = {},
  fallbackErrorMessage = "Request failed"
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
      netErr?.message || "Unable to connect to server. Please ensure the backend is running.",
      { errorCode: "NETWORK_ERROR" }
    );
  }

  const text = await response.text();
  let json: any = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      // non-JSON text response
    }
  }

  if (!response.ok) {
    throw parseApiError(json ?? text, fallbackErrorMessage, response.status);
  }

  // If response is already an ApiResponse wrapper
  if (json && typeof json === "object" && ("data" in json || "message" in json)) {
    return json as ApiResponse<T>;
  }

  // Otherwise wrap it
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
    const parts = path.split("/");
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

export const api = {
  async login(credentials: LoginCredentials): Promise<ApiResponse<AuthResponseDTO>> {
    return request<AuthResponseDTO>(
      `${BASE_URL}/api/auth/login`,
      {
        method: "POST",
        body: JSON.stringify(credentials),
      },
      "Login failed"
    );
  },

  async signup(data: SignupRequest): Promise<ApiResponse<AuthResponseDTO>> {
    return request<AuthResponseDTO>(
      `${BASE_URL}/api/auth/signup`,
      {
        method: "POST",
        body: JSON.stringify(data),
      },
      "Signup failed"
    );
  },

  async getProfile(): Promise<ApiResponse<{ name: string; username: string }>> {
    return request<{ name: string; username: string }>(
      `${BASE_URL}/api/auth/profile`,
      { method: "GET" },
      "Failed to fetch profile"
    );
  },

  async getProjects(): Promise<ApiResponse<ProjectSummaryResponse[]>> {
    return request<ProjectSummaryResponse[]>(
      `${BASE_URL}/api/projects`,
      { method: "GET" },
      "Failed to fetch projects"
    );
  },

  async createProject(name: string, description = ""): Promise<ApiResponse<ProjectResponse>> {
    return request<ProjectResponse>(
      `${BASE_URL}/api/projects`,
      {
        method: "POST",
        body: JSON.stringify({ name, description }),
      },
      "Failed to create project"
    );
  },

  async getProject(id: string | number): Promise<ApiResponse<ProjectResponse>> {
    return request<ProjectResponse>(
      `${BASE_URL}/api/projects/${id}`,
      { method: "GET" },
      "Failed to fetch project"
    );
  },

  async updateProject(id: string | number, name: string, description = ""): Promise<ApiResponse<ProjectResponse>> {
    return request<ProjectResponse>(
      `${BASE_URL}/api/projects`,
      {
        method: "PUT",
        body: JSON.stringify({ id: Number(id), name, description }),
      },
      "Failed to update project"
    );
  },

  async deleteProject(id: string | number): Promise<ApiResponse<void>> {
    return request<void>(
      `${BASE_URL}/api/projects/${id}`,
      { method: "DELETE" },
      "Failed to delete project"
    );
  },

  async getFiles(projectId: string | number): Promise<ApiResponse<FileNode[]>> {
    const res = await request<FileTreeResponse>(
      `${BASE_URL}/api/projects/${projectId}/file`,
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
    const cleanPath = path.startsWith("/") ? path.slice(1) : path;
    return request<ProjectFileDetailDTO>(
      `${BASE_URL}/api/projects/${projectId}/file/${cleanPath}`,
      { method: "GET" },
      "Failed to fetch file content"
    );
  },

  async downloadProjectZip(id: string | number): Promise<Blob> {
    const response = await fetch(`${BASE_URL}/api/projects/${id}/files/download-zip`, {
      headers: { ...getAuthHeaders() },
    });

    if (!response.ok) {
      const text = await response.text();
      let json: any = null;
      try {
        json = JSON.parse(text);
      } catch {}
      throw parseApiError(json ?? text, "Failed to download project", response.status);
    }

    return response.blob();
  },

  async getProjectMembers(projectId: string | number): Promise<ApiResponse<ProjectMember[]>> {
    const res = await request<ProjectMember[]>(
      `${BASE_URL}/api/projects/${projectId}/member`,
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
      `${BASE_URL}/api/projects/${projectId}/member/invite`,
      {
        method: "POST",
        body: JSON.stringify({ username, projectRole: role }),
      },
      "Failed to invite member"
    );
  },

  async updateMemberRole(projectId: string | number, userId: number, role: ProjectRole): Promise<ApiResponse<ProjectMember>> {
    return request<ProjectMember>(
      `${BASE_URL}/api/projects/${projectId}/member/${userId}?projectRole=${encodeURIComponent(role)}`,
      {
        method: "PATCH",
      },
      "Failed to update member role"
    );
  },

  async removeMember(projectId: string | number, userId: number): Promise<ApiResponse<void>> {
    return request<void>(
      `${BASE_URL}/api/projects/${projectId}/member/${userId}`,
      {
        method: "DELETE",
      },
      "Failed to remove member"
    );
  },

  async getChatHistory(projectId: string | number): Promise<ApiResponse<ChatHistoryResponseDTO>> {
    return request<ChatHistoryResponseDTO>(
      `${BASE_URL}/api/chat/projects/${projectId}`,
      { method: "GET" },
      "Failed to fetch chat history"
    );
  },

  async deploy(projectId: string | number): Promise<ApiResponse<DeployResponse>> {
    return request<DeployResponse>(
      `${BASE_URL}/api/projects/${projectId}/deploy`,
      { method: "POST" },
      "Deployment failed"
    );
  },

  async streamChat(
    projectId: string | number,
    message: string,
    onChunk: (chunk: string) => void,
    onFile: (path: string, content: string) => void,
    onComplete: () => void,
    onError: (error: Error) => void
  ) {
    const controller = new AbortController();

    fetch(`${BASE_URL}/api/chat/stream`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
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
          throw parseApiError(json ?? text, "Chat stream failed", response.status);
        }

        const reader = response.body?.getReader();
        if (!reader) throw new ApiError("No stream reader available");

        const decoder = new TextDecoder();
        let sseBuffer = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          const chunk = decoder.decode(value, { stream: true });
          sseBuffer += chunk;

          const lines = sseBuffer.split("\n");
          sseBuffer = lines.pop() || "";

          for (const line of lines) {
            const trimmedLine = line.trim();
            if (!trimmedLine || !trimmedLine.startsWith("data:")) continue;

            const dataStr = trimmedLine.slice(5).trim();
            if (!dataStr) continue;

            try {
              const parsed = JSON.parse(dataStr);

              // Backend StreamResponseDTO: { content, error, errorMessage }
              if (parsed.error) {
                onError(new ApiError(parsed.errorMessage || "AI generation encountered an error"));
                return;
              }

              const content = parsed.content ?? parsed.text;
              if (typeof content === "string" && content.length > 0) {
                onChunk(content);
              }
            } catch (e) {
              console.error("Failed to parse SSE JSON chunk:", e);
            }
          }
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
