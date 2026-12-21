// Mirrors DTOS/Common on the API. Every endpoint returns ApiResponse<T>.
export interface ApiResponse<T> {
  success: boolean;
  message: string;
  data: T | null;
  errors: Record<string, string[]> | null;
  traceId: string | null;
}

export interface PagedRequest {
  page: number;
  pageSize: number;
  search?: string;
}

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}

// What ApiService throws, so pages show one message shape for every failure.
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly errors: Record<string, string[]> | null = null,
  ) {
    super(message);
  }
}
