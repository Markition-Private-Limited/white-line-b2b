import type { Invoice } from "@/services/invoices.service";
import { downloadCorporateInvoicePdf } from "@/utils/corporateInvoicePdf";
import { getInvoiceDisplayStatus } from "@/utils/businessStatus";

/** Downloads the client's copy of an invoice: the portal's invoice shape fed into the shared layout. */
export async function downloadInvoicePdf(invoice: Invoice, companyName: string): Promise<void> {
  const client = invoice.b2b_client;
  await downloadCorporateInvoicePdf({
    invoiceNumber: invoice.invoice_number,
    invoiceType: "b2b",
    invoiceDescription: invoice.description,
    invoiceDate: invoice.invoice_date,
    dueDate: invoice.due_date,
    status: invoice.status,
    display_status: invoice.display_status || getInvoiceDisplayStatus(invoice),
    subtotal: invoice.subtotal,
    vatAmount: invoice.vat_amount,
    totalAmount: invoice.total_amount,
    amount_paid: Number(invoice.amount_paid ?? 0),
    balance_due: invoice.balance_due ?? undefined,
    refundedAmount: invoice.refunded_amount,
    paymentReference: invoice.payment_reference,
    cancellationReason: invoice.cancellation_reason,
    number_of_vehicles: invoice.number_of_vehicles,
    number_of_drivers: invoice.number_of_drivers,
    bookingId: invoice.booking_id,
    linkedItems: invoice.linked_items ?? [],
    b2bClient: {
      companyName: client?.company_name || companyName,
      companyAddress: client?.company_address,
      companyEmail: client?.company_email,
      phone: client?.phone,
      clientReferenceId: invoice.client_reference_id,
    },
  });
}
