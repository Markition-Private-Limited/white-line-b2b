/** The fields of a corporate invoice that the shared PDF prints (names as in the admin dashboard). */
export interface CorporateInvoiceItem {
  kind: "service_request" | "booking";
  id: string;
  number: string;
  status: string;
  service_type: string | null;
  from: string | null;
  to: string | null;
  pickup: string | null;
  dropoff: string | null;
  vehicle_class?: string | null;
  num_vehicles?: number | null;
  num_drivers?: number | null;
  /** Excluding VAT; null on invoices raised before each line had its own amount. */
  amount?: number | null;
}

export interface CorporateInvoice {
  invoiceNumber: string;
  invoiceType: string;
  invoiceDescription?: string | null;
  invoiceDate: string;
  dueDate: string;
  status: string;
  display_status?: string;
  subtotal: number | string;
  vatAmount: number | string;
  totalAmount: number | string;
  amount_paid?: number;
  balance_due?: number;
  refundedAmount?: number | string | null;
  refunded_amount?: number | string | null;
  refundAmount?: number | string | null;
  refund_amount?: number | string | null;
  paymentReference?: string | null;
  cancellationReason?: string | null;
  number_of_vehicles?: number | null;
  number_of_drivers?: number | null;
  b2bClientId?: string;
  bookingId?: string | null;
  serviceRequestId?: string | null;
  serviceRequest?: { requestNumber: string } | null;
  linkedItems?: CorporateInvoiceItem[];
  b2bClient?: {
    companyName?: string | null;
    companyAddress?: string | null;
    companyEmail?: string | null;
    phone?: string | null;
    clientReferenceId?: string | null;
  } | null;
}
