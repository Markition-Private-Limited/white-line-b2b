"use client";

import { T, useT } from "@/i18n/I18nProvider";
import React, { useState, useEffect, useMemo, useRef } from "react";
import Image from "next/image";
import {
  Clock,
  AlertCircle,
  Download,
  Calendar,
  CheckCircle2,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { DataTable, type ColumnDef } from "@/components/layout/DataTableContainer";
import { PageToolbar, type FilterDef } from "@/components/layout/PageToolbar";
import { type DatePickerValue, isDateInRange } from "@/utils/dateFilterUtils";
import invoicesService, { type Invoice } from "@/services/invoices.service";
import profileService from "@/services/profile.service";
import authService from "@/services/auth.service";
import { formatRiyadhDate } from "@/utils/datetime";
import { getInvoiceDisplayStatus, isInvoiceDueSoon } from "@/utils/businessStatus";
import { downloadInvoicePdf } from "@/utils/exportInvoicePdf";
import { InvoicePaymentSection } from "@/components/invoices/InvoicePaymentSection";
import { PaymentResultBanner, type ReturnedPayment } from "@/components/invoices/PaymentResultBanner";

const LIMIT = 10;

const formatDate = formatRiyadhDate;

const formatAmount = (v: number) => `SAR ${Number(v ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;

const normalizeInvoiceSearch = (value: string) => {
  const query = value.trim();
  const amount = query.replace(/^SAR\s*/i, "").replace(/,/g, "");

  return /^\d+(?:\.\d{0,2})?$/.test(amount) ? String(Number(amount)) : query;
};

// Amount received so far and what is still owed (partial invoices carry both from the API).
const invoicePayment = (inv: Invoice) => {
  const total = Number(inv.total_amount ?? 0);
  const paid = getInvoiceDisplayStatus(inv) === "paid" ? total : Number(inv.amount_paid ?? 0);
  const balance = getInvoiceDisplayStatus(inv) === "paid" ? 0 : inv.balance_due != null ? Number(inv.balance_due) : Math.max(0, total - paid);
  return { paid, balance, partial: inv.status?.toLowerCase() === "partial" || (paid > 0 && balance > 0) };
};

const formatInvoiceBadge = (raw?: string) => raw ? raw.replace(/^#/, "").trim() : "—";

export default function InvoicesPage() {
  const { t } = useT();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(LIMIT);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("All");
  const [dateFilter, setDateFilter] = useState<DatePickerValue | null>(null);
  const [selectedInvoice, setSelectedInvoice] = useState<Invoice | null>(null);
  const [currentCompanyName, setCurrentCompanyName] = useState("");
  const [detailLoading, setDetailLoading] = useState(false);
  const [paymentResult, setPaymentResult] = useState<ReturnedPayment>("none");
  const [reloadKey, setReloadKey] = useState(0);
  const deepLinkHandled = useRef(false);
  const normalizedSearch = normalizeInvoiceSearch(search);

  useEffect(() => {
    profileService.get()
      .then((profile) => {
        if (profile.client?.company_name) setCurrentCompanyName(profile.client.company_name);
      })
      .catch(() => setCurrentCompanyName(authService.getStoredClient()?.company_name || ""));
  }, []);

  const handleInvoiceRowClick = async (row: Invoice) => {
    setSelectedInvoice(row);
    setDetailLoading(true);
    try {
      const detail = await invoicesService.get(row.id);
      setSelectedInvoice((current) => current?.id === row.id ? detail : current);
    } catch {
      // Keep the list data visible if the detail request fails.
    } finally {
      setDetailLoading(false);
    }
  };

  const invoiceCompanyName = selectedInvoice?.company_name || selectedInvoice?.b2b_client?.company_name || currentCompanyName || "Company name unavailable";

  useEffect(() => {
    if (deepLinkHandled.current || typeof window === "undefined") return;
    deepLinkHandled.current = true;
    const params = new URLSearchParams(window.location.search);
    const invoiceId = params.get("invoice");
    if (!invoiceId) return;
    const openInvoice = () => invoicesService.get(invoiceId)
      .then(setSelectedInvoice)
      .catch(() => {});
    if (!params.has("payment_result")) {
      openInvoice();
      return;
    }
    // Back from the payment page. The result in the address is not trusted: the server is asked.
    window.history.replaceState(null, "", `${window.location.pathname}?invoice=${encodeURIComponent(invoiceId)}`);
    Promise.resolve()
      .then(() => {
        setPaymentResult("checking");
        return invoicesService.confirmPayment(invoiceId);
      })
      .then(({ result }) => setPaymentResult(result))
      .catch(() => setPaymentResult("pending"))
      .finally(() => {
        openInvoice();
        setReloadKey((key) => key + 1);
      });
  }, []);

  /** Reloads the open invoice and the list after a payment action. */
  const refreshInvoice = (id: string) => {
    invoicesService.get(id)
      .then((detail) => setSelectedInvoice((current) => current?.id === id ? detail : current))
      .catch(() => {});
    setReloadKey((key) => key + 1);
  };

  useEffect(() => {
    setLoading(true);
    invoicesService.list({
      page,
      limit,
      status: statusFilter === "All" ? undefined : statusFilter.toLowerCase(),
      search: normalizedSearch || undefined,
      start_date: dateFilter?.startDate,
      end_date: dateFilter?.endDate,
    })
      .then((res) => {
        setInvoices(res.data ?? []);
        setTotal(res.total ?? 0);
      })
      .catch(() => { })
      .finally(() => setLoading(false));
  }, [page, limit, statusFilter, dateFilter, normalizedSearch, reloadKey]);

  const handleDownloadInvoice = async () => {
    if (!selectedInvoice) return;
    try {
      // The list row lacks the covered requests, so the details are fetched if they have not arrived yet.
      const detail = selectedInvoice.linked_items ? selectedInvoice : await invoicesService.get(selectedInvoice.id);
      await downloadInvoicePdf(detail, invoiceCompanyName);
    } catch (err) {
      console.error("Failed to generate PDF:", err);
      alert(t("Failed to download invoice PDF."));
    }
  };

  const filtered = useMemo(() => {
    return invoices.filter((inv) => {
      const q = normalizedSearch.toLowerCase();
      const formattedBadge = formatInvoiceBadge(inv.invoice_number).toLowerCase();
      const matchSearch =
        !q ||
        inv.invoice_number?.toLowerCase().includes(q) ||
        formattedBadge.includes(q) ||
        inv.description?.toLowerCase().includes(q) ||
        String(inv.total_amount).includes(q);
      const filterStatus = statusFilter.toLowerCase();
      const displayStatus = getInvoiceDisplayStatus(inv);
      const matchStatus = statusFilter === "All" ||
        (filterStatus === "unpaid" ? displayStatus !== "paid" : displayStatus === filterStatus);
      const matchDate = !dateFilter || isDateInRange(inv.invoice_date, dateFilter.preset, dateFilter.startDate, dateFilter.endDate);
      return matchSearch && matchStatus && matchDate;
    });
  }, [invoices, normalizedSearch, statusFilter, dateFilter]);

  const paidCount = invoices.filter((i) => getInvoiceDisplayStatus(i) === "paid").length;
  const unpaidCount = invoices.filter((i) => getInvoiceDisplayStatus(i) !== "paid").length;
  const dueSoonCount = invoices.filter(isInvoiceDueSoon).length;

  const totalPages = Math.max(1, Math.ceil(total / limit));

  const tableColumns = useMemo<ColumnDef<Invoice>[]>(() => [
    {
      header: "INVOICE",
      cell: (row) => <span className="font-semibold text-text-primary text-fs-12">{formatInvoiceBadge(row.invoice_number)}</span>,
    },
    {
      header: "DATE",
      cell: (row) => <span className="text-text-secondary text-fs-12">{formatDate(row.invoice_date)}</span>,
    },
    {
      header: "DUE DATE",
      cell: (row) => <span className="text-text-secondary text-fs-12">{formatDate(row.due_date)}</span>,
    },
    {
      header: "INVOICE DESCRIPTION",
      cell: (row) => <span className="font-semibold text-black text-fs-12">{row.description ?? row.b2b_client?.company_name ?? "—"}</span>,
    },
    {
      header: "AMOUNT",
      cell: (row) => <span className="font-bold text-text-primary text-fs-12">{formatAmount(row.total_amount)}</span>,
    },
    {
      header: "PAID",
      cell: (row) => <span className="text-text-secondary text-fs-12">{formatAmount(invoicePayment(row).paid)}</span>,
    },
    {
      header: "BALANCE DUE",
      cell: (row) => <span className="font-semibold text-text-primary text-fs-12">{formatAmount(invoicePayment(row).balance)}</span>,
    },
    {
      header: "STATUS",
      className: "text-left",
      cell: (row) => (
        <StatusBadge status={getInvoiceDisplayStatus(row)} />
      ),
    },
    {
      header: "ACTION",
      // The click reaches the row, which opens the invoice with its payment options.
      cell: (row) => row.payable && !row.awaiting_review ? <Button type="button" size="sm"><T>Pay</T></Button> : null,
    },
  ], []);

  const toolbarFilters: FilterDef[] = useMemo(() => [
    {
      defaultValue: statusFilter === "All" ? "Status: All" : `Status: ${statusFilter}`,
      options: ["All", "Paid", "Unpaid", "Overdue"],
      onSelect: (val) => { setStatusFilter(val); setPage(1); },
    },
    {
      type: "date",
      defaultValue: dateFilter?.label || "Date: All",
      onSelectDate: (range) => { setDateFilter(range); setPage(1); },
    },
  ], [statusFilter, dateFilter]);

  return (
    <div className="space-y-4">
      {!selectedInvoice && <PaymentResultBanner result={paymentResult} onDismiss={() => setPaymentResult("none")} />}
      <div className="flex flex-col lg:flex-row gap-4">
        {/* Left: Stats Cards */}
        <div className="bg-white p-3 lg:p-4 rounded-[32px] border border-gray-100 shadow-[0_4px_24px_rgba(0,0,0,0.02)] w-full lg:w-[280px] shrink-0 h-fit">
          <div className="flex flex-col gap-3">
            <div className="rounded-[24px] p-5 flex flex-col justify-between min-h-[155px] bg-[#E2F8FA] border border-[#CDEEF2] shadow-[0_4px_20px_rgba(0,0,0,0.02)] transition-all hover:shadow-[0_8px_30px_rgba(0,0,0,0.06)]">
              <div className="flex items-start justify-between">
                <span className="text-[16px] lg:text-[17px] font-semibold text-gray-900 leading-snug font-poppins"><T>Paid</T><br /><T>Invoices</T></span>
                <div className="w-8 h-8 rounded-full bg-[#005C66] text-white flex items-center justify-center shadow-xs">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-end justify-end mt-3">
                <span className="text-[34px] lg:text-[38px] font-semibold font-poppins text-gray-900 leading-none">{loading ? "—" : paidCount}</span>
              </div>
            </div>

            <div className="rounded-[24px] p-5 flex flex-col justify-between min-h-[155px] bg-[#FEF9E2] border border-[#F5ECC4] shadow-[0_4px_20px_rgba(0,0,0,0.02)] transition-all hover:shadow-[0_8px_30px_rgba(0,0,0,0.06)]">
              <div className="flex items-start justify-between">
                <span className="text-[16px] lg:text-[17px] font-semibold text-gray-900 leading-snug font-poppins"><T>Due</T><br /><T>Soon</T></span>
                <div className="w-8 h-8 rounded-full bg-[#B2B042] text-white flex items-center justify-center shadow-xs">
                  <Clock className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-end justify-end mt-3">
                <span className="text-[34px] lg:text-[38px] font-semibold font-poppins text-gray-900 leading-none">{loading ? "—" : dueSoonCount}</span>
              </div>
            </div>

            <div className="rounded-[24px] p-5 flex flex-col justify-between min-h-[155px] bg-[#E7F9E4] border border-[#D5F0D0] shadow-[0_4px_20px_rgba(0,0,0,0.02)] transition-all hover:shadow-[0_8px_30px_rgba(0,0,0,0.06)]">
              <div className="flex items-start justify-between">
                <span className="text-[16px] lg:text-[17px] font-semibold text-gray-900 leading-snug font-poppins"><T>Unpaid</T><br /><T>Invoices</T></span>
                <div className="w-8 h-8 rounded-full bg-[#62C25D] text-white flex items-center justify-center shadow-xs">
                  <AlertCircle className="w-4 h-4" />
                </div>
              </div>
              <div className="flex items-end justify-end mt-3">
                <span className="text-[34px] lg:text-[38px] font-semibold font-poppins text-gray-900 leading-none">{loading ? "—" : unpaidCount}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Table */}
        <div className="flex flex-col gap-2 flex-1 min-w-0">
          <PageToolbar
            searchPlaceholder={t("Search by invoice #, description, or amount")}
            searchValue={search}
            onSearch={(val) => { setSearch(val); setPage(1); }}
            filters={toolbarFilters}
          />
          <DataTable
            data={filtered}
            columns={tableColumns}
            loading={loading}
            onRowClick={handleInvoiceRowClick}
            pagination={{
              currentPage: page,
              totalPages,
              totalItems: total,
              itemsPerPage: limit,
              onPageChange: setPage,
              onRowsChange: (rows) => { setLimit(rows); setPage(1); },
            }}
          />
        </div>
      </div>

      {/* Invoice Details Modal */}
      <Modal isOpen={!!selectedInvoice} onClose={() => { setSelectedInvoice(null); setPaymentResult("none"); }} showCloseButton={false} maxWidth="max-w-[480px] sm:max-w-[500px]" className="p-7 sm:p-8">
        {selectedInvoice && (
          <div className="space-y-5">
            {/* Modal Header */}
            <div className="flex items-center gap-2.5">
              <h3 className="text-[18px] sm:text-[19px] font-bold font-poppins text-gray-900"><T>Invoice Details</T></h3>
              <span className="text-[11px] font-bold text-white bg-[#8E95A5] px-3 py-0.5 rounded-full">
                {formatInvoiceBadge(selectedInvoice.invoice_number)}
              </span>
              <StatusBadge status={getInvoiceDisplayStatus(selectedInvoice)} className="ml-auto" />
            </div>

            <PaymentResultBanner result={paymentResult} onDismiss={() => setPaymentResult("none")} />

            {/* Client / Company Info Row (Dynamic Logo or First Letter Avatar) */}
            {(() => {
              const clientName = invoiceCompanyName;
              const logoUrl = selectedInvoice.b2b_client?.logo_url || selectedInvoice.b2b_client?.logo;
              const firstLetter = clientName.trim().charAt(0).toUpperCase() || "G";

              return (
                <div className="flex items-center gap-3.5 pt-1">
                  <div className="w-12 h-12 rounded-full bg-primary/10 border border-primary/15 flex items-center justify-center overflow-hidden shrink-0 text-primary font-bold text-[18px]">
                    {logoUrl ? (
                      <img
                        src={logoUrl}
                        alt={clientName}
                        className="w-full h-full object-contain"
                        onError={(e) => {
                          (e.target as HTMLElement).style.display = "none";
                        }}
                      />
                    ) : (
                      <span>{firstLetter}</span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-[16px] font-bold text-gray-900 leading-tight">{clientName}</h4>
                    <p className="text-[12px] text-gray-400 mt-0.5 font-normal">{selectedInvoice.description ?? "—"}</p>
                  </div>
                </div>
              );
            })()}

            {/* Invoice date and due date */}
            <div className="bg-[#F8F9FA] rounded-[22px] p-4 flex items-center justify-between gap-3 border border-gray-100/60">
              <div className="flex items-start gap-2.5">
                <Calendar className="w-4 h-4 text-gray-500 mt-0.5 shrink-0" />
                <div>
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                    <T>INVOICE DATE</T></span>
                  <span className="text-[13px] font-bold text-gray-900 block mt-0.5">
                    {formatDate(selectedInvoice.invoice_date)}
                  </span>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Calendar className="w-4 h-4 text-gray-500 mt-0.5 shrink-0" />
                <div>
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block">
                    <T>DUE DATE</T></span>
                  <span className="text-[13px] font-bold text-gray-900 block mt-0.5">
                    {formatDate(selectedInvoice.due_date)}
                  </span>
                </div>
              </div>
            </div>

            {/* Service Details Card */}
            {detailLoading && <p className="text-xs text-gray-500"><T>Loading invoice details...</T></p>}
            <div className="bg-[#EAF6F8] rounded-[24px] p-5 space-y-3 border border-[#D5EEF2]/50">
              <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block"><T>SERVICE DETAILS</T></span>
              {(selectedInvoice.linked_items ?? []).some((item) => item.amount != null) ? (
                (selectedInvoice.linked_items ?? []).map((item) => (
                  <div key={item.id} className="space-y-1 text-[13px] border-b border-dashed border-gray-300/80 pb-2">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-bold text-gray-900 break-all">{item.number}</span>
                      <span className="font-bold text-gray-900 whitespace-nowrap">{item.amount != null ? formatAmount(item.amount) : "—"}</span>
                    </div>
                    <span className="text-gray-600 block">
                      {[item.vehicle_class, item.from && formatDate(item.from), item.to && item.to !== item.from && formatDate(item.to)].filter(Boolean).join(" · ")}
                    </span>
                    <span className="text-gray-600 block"><T>Vehicles</T>: {item.num_vehicles ?? "—"} · <T>Drivers</T>: {item.num_drivers ?? "—"}</span>
                  </div>
                ))
              ) : (selectedInvoice.linked_requests ?? []).map((r) => (
                <div key={r.id} className="space-y-1.5 text-[13px]">
                  <span className="font-bold text-gray-900 block">{r.request_number}</span>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-600 font-normal"><T>Number of Drivers Required</T></span>
                    <span className="font-bold text-gray-900">{r.num_drivers_required}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-600 font-normal"><T>Number of Vehicles Required</T></span>
                    <span className="font-bold text-gray-900">{r.num_vehicles_required}</span>
                  </div>
                  <div className="border-b border-dashed border-gray-300/80 my-1" />
                </div>
              ))}
              {!(selectedInvoice.linked_requests?.length) && !(selectedInvoice.linked_items ?? []).some((item) => item.amount != null) && (
                <>
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-gray-600 font-normal"><T>Number of Drivers Required</T></span>
                    <span className="font-bold text-gray-900">{selectedInvoice.number_of_drivers ?? selectedInvoice.num_drivers_required ?? selectedInvoice.service_request?.num_drivers_required ?? "—"}</span>
                  </div>
                  <div className="border-b border-dashed border-gray-300/80 my-1" />
                  <div className="flex items-center justify-between text-[13px]">
                    <span className="text-gray-600 font-normal"><T>Number of Vehicles Required</T></span>
                    <span className="font-bold text-gray-900">{selectedInvoice.number_of_vehicles ?? selectedInvoice.num_vehicles_required ?? selectedInvoice.service_request?.num_vehicles_required ?? "—"}</span>
                  </div>
                </>
              )}
            </div>

            {/* Total Amount Banner */}
            <div className="bg-[#00BCD4] rounded-[24px] p-5 text-white flex items-center justify-between shadow-xs overflow-hidden relative">
              <div className="relative z-10">
                <span className="text-[10px] uppercase font-bold tracking-widest text-white/90 block mb-1"><T>INVOICE AMOUNT</T></span>
                <span className="text-[24px] font-bold font-poppins text-white leading-none">{formatAmount(selectedInvoice.total_amount)}</span>
              </div>
              <div className="flex items-end gap-1.5 shrink-0">
                <div className="w-4 h-5 bg-white/40 rounded-xs" />
                <div className="w-4 h-8 bg-white/60 rounded-xs" />
                <div className="w-4 h-7 bg-white/75 rounded-xs" />
                <div className="w-4 h-11 bg-white rounded-xs" />
                <div className="w-4 h-9 bg-white rounded-xs" />
              </div>
            </div>

            {(() => {
              const pay = invoicePayment(selectedInvoice);
              if (!pay.partial && pay.paid <= 0) return null;
              return (
                <div className="bg-[#F8F9FA] rounded-[22px] p-4 space-y-2 border border-gray-100/60 text-[13px]">
                  <div className="flex items-center justify-between">
                    <span className="text-gray-600"><T>Amount Paid</T></span>
                    <span className="font-bold text-gray-900">{formatAmount(pay.paid)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-gray-600"><T>Balance Due</T></span>
                    <span className="font-bold text-gray-900">{formatAmount(pay.balance)}</span>
                  </div>
                </div>
              );
            })()}

            <InvoicePaymentSection
              key={selectedInvoice.id}
              invoice={selectedInvoice}
              onChanged={() => refreshInvoice(selectedInvoice.id)}
            />

            {/* Actions */}
            <div className="flex justify-end pt-1">
              <button
                onClick={handleDownloadInvoice}
                className="h-11 sm:h-12 px-6 rounded-full bg-[#00525C] hover:bg-[#00414A] text-white text-[13px] font-semibold flex items-center gap-2 shadow-sm transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 stroke-[2.2]" />
                <T>Download Invoice</T></button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
