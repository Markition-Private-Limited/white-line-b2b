import apiClient from '@/lib/axios';

export interface ServiceRequest {
  id: string;
  request_number: string;
  start_date: string;
  end_date: string;
  num_drivers_required: number;
  num_vehicles_required: number;
  vehicle_class_id: string;
  vehicle_class?: { id: string; name: string };
  special_instructions?: string;
  service_type?: string | null;
  pickup_address?: string | null;
  dropoff_address?: string | null;
  status: string;
  rejection_reason?: string | null;
  request_date: string;
  requested_by?: string | null;
  can_cancel?: boolean;
}

export interface CreateServiceRequestPayload {
  start_date: string;
  end_date: string;
  num_drivers_required: number;
  num_vehicles_required: number;
  vehicle_class_id: string;
  special_instructions?: string;
  service_type?: string;
  pickup_address?: string;
  pickup_lat?: number;
  pickup_lng?: number;
  dropoff_address?: string;
  dropoff_lat?: number;
  dropoff_lng?: number;
}

export interface ServiceRequestEligibility {
  can_create: boolean;
  has_active_contract: boolean;
  reason:
    | null
    | "client_suspended"
    | "client_inactive"
    | "contract_pending"
    | "contract_expired"
    | "contract_terminated"
    | "no_active_contract"
    | "no_contract";
  contract_start_date: string | null;
  contract_end_date: string | null;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

export interface ServiceRequestListParams {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
  start_date?: string;
  end_date?: string;
}

const serviceRequestsService = {
  async list(params: ServiceRequestListParams | number = 1): Promise<PaginatedResponse<ServiceRequest>> {
    const queryParams = typeof params === 'number' ? { page: params } : params;
    const { data } = await apiClient.get('/b2b/service-requests', { params: queryParams });
    return data.data ?? data;
  },

  async get(id: string): Promise<ServiceRequest> {
    const { data } = await apiClient.get(`/b2b/service-requests/${id}`);
    return data.data ?? data;
  },

  /** Null when the answer is not the expected shape (a proxy page, an empty body): the caller then does not block. */
  async getEligibility(): Promise<ServiceRequestEligibility | null> {
    const { data } = await apiClient.get('/b2b/service-requests/eligibility');
    const body = data?.data ?? data;
    return body && typeof body === 'object' && typeof body.can_create === 'boolean' ? body : null;
  },

  async create(payload: CreateServiceRequestPayload): Promise<ServiceRequest> {
    const { data } = await apiClient.post('/b2b/service-requests', payload);
    return data.data ?? data;
  },

  async cancel(id: string): Promise<ServiceRequest> {
    const { data } = await apiClient.patch(`/b2b/service-requests/${id}/cancel`);
    return data.data ?? data;
  },
};

export default serviceRequestsService;
