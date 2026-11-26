import apiClient from '@/lib/axios';
import type { CorporateInvoiceItem } from '@/utils/corporateInvoice.types';

export interface Invoice {
  id: string;
  invoice_number: string;
  invoice_date: string;
  due_date: string;
  description?: string;
  subtotal: number;
  vat_amount: number;
  total_amount: number;
  status: string;
  paid_at?: string;
  company_name?: string | null;
  number_of_drivers?: number | null;
  number_of_vehicles?: number | null;
  num_drivers_required?: number | null;
  num_vehicles_required?: number | null;
  service_request?: {
    num_drivers_required?: number | null;
    num_vehicles_required?: number | null;
  } | null;
  amount_paid?: number | null;
  balance_due?: number | null;
  linked_requests?: LinkedServiceRequest[];
  display_status?: string;
  linked_items?: CorporateInvoiceItem[];
  client_reference_id?: string | null;
  booking_id?: string | null;
  payment_reference?: string | null;
  refunded_amount?: number | null;
  cancellation_reason?: string | null;
  b2b_client?: {
    company_name?: string;
    company_address?: string | null;
    company_email?: string | null;
    phone?: string | null;
    logo?: string;
    logo_url?: string;
    avatar?: string;
  };
}

export interface LinkedServiceRequest {
  id: string;
  request_number: string;
  service_type?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  num_drivers_required: number;
  num_vehicles_required: number;
  pickup_address?: string | null;
  dropoff_address?: string | null;
  vehicle_class?: string | null;
}

export interface CompanyProfile {
  name_en: string;
  name_ar: string;
  vat_number: string;
  cr_number: string;
  address: string;
  phone: string;
  email: string;
  website: string;
}

export interface InvoiceListParams {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
  start_date?: string;
  end_date?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

const invoicesService = {
  async list(params: InvoiceListParams | number = 1): Promise<PaginatedResponse<Invoice>> {
    const queryParams = typeof params === 'number' ? { page: params } : params;
    const { data } = await apiClient.get('/b2b/invoices', { params: queryParams });
    return data.data ?? data;
  },

  async get(id: string): Promise<Invoice> {
    const { data } = await apiClient.get(`/b2b/invoices/${id}`);
    return data.data ?? data;
  },

  async getCompanyProfile(): Promise<CompanyProfile> {
    const { data } = await apiClient.get('/b2b/company-profile');
    return data.data ?? data;
  },

  async pay(id: string): Promise<{ message: string }> {
    const { data } = await apiClient.post(`/b2b/invoices/${id}/pay`);
    return data.data ?? data;
  },
};

export default invoicesService;
