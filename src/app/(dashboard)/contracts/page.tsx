"use client";

import { T, useT } from "@/i18n/I18nProvider";
import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  FileText, Download, ExternalLink, Calendar, DollarSign, X, ChevronRight,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { DataTable, type ColumnDef } from "@/components/layout/DataTableContainer";
import contractsService, { type Contract } from "@/services/contracts.service";
import { formatRiyadhDate } from "@/utils/datetime";

const LIMIT = 10;

const documentExtension = (url?: string | null) => {
  if (!url) return "";
  const match = url.split(/[?#]/)[0].match(/\.([a-z0-9]{1,5})$/i);
  return match ? match[1].toLowerCase() : "";
};

const documentTypeLabel = (url?: string | null) => {
  const ext = documentExtension(url);
  if (!ext) return "Document";
  if (ext === "pdf") return "PDF Document";
  if (["jpg", "jpeg", "png", "webp", "gif", "heic"].includes(ext)) return "Image";
  if (["doc", "docx"].includes(ext)) return "Word Document";
  return `${ext.toUpperCase()} File`;
};

export default function ContractsPage() {
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(LIMIT);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Contract | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const fetchContracts = useCallback(() => {
    setLoading(true);
    contractsService.list(page, limit)
      .then((res) => { setContracts(res.data ?? []); setTotal(res.total ?? 0); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [page, limit]);

  useEffect(() => { fetchContracts(); }, [fetchContracts]);

  const handleRowClick = async (row: Contract) => {
    setDetailLoading(true);
    setSelected(row); // optimistically show row data immediately
    try {
      const full = await contractsService.get(row.id);
      setSelected(full);
    } catch {
      // keep optimistic row data
    } finally {
      setDetailLoading(false);
    }
  };

  const formatDate = formatRiyadhDate;

  const formatAmount = (v?: number) =>
    `SAR ${Number(v ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;

  const totalPages = Math.max(1, Math.ceil(total / limit));

  const columns = useMemo<ColumnDef<Contract>[]>(() => [
    {
      header: "CONTRACT NO.",
      cell: (row) => (
        <span className="font-semibold text-text-primary text-fs-12 font-mono">{row.contract_number}</span>
      ),
    },
    {
      header: "START DATE",
      cell: (row) => <span className="text-text-secondary text-fs-12">{formatDate(row.contract_start_date)}</span>,
    },
    {
      header: "END DATE",
      cell: (row) => <span className="text-text-secondary text-fs-12">{formatDate(row.contract_end_date)}</span>,
    },
    {
      header: "AMOUNT",
      cell: (row) => <span className="text-text-primary font-semibold text-fs-12">{formatAmount(row.contract_amount)}</span>,
    },
    {
      header: "STATUS",
      cell: (row) => <StatusBadge status={row.status} />,
    },
    {
      header: "",
      className: "text-right",
      cell: () => (
        <ChevronRight className="w-4 h-4 text-gray-400 ml-auto rtl:rotate-180" />
      ),
    },
  ], []);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div>
        <h1 className="h1 font-bold text-text-primary"><T>Contracts</T></h1>
        <p className="body-2 text-gray-text"><T>All service agreements with WhiteLine</T></p>
      </div>

      {/* Table */}
      <DataTable
        data={contracts}
        columns={columns}
        loading={loading}
        onRowClick={handleRowClick}
        pagination={{
          currentPage: page,
          totalPages,
          totalItems: total,
          itemsPerPage: limit,
          onPageChange: setPage,
          onRowsChange: (rows) => { setLimit(rows); setPage(1); },
        }}
        emptyState={
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <FileText className="w-12 h-12 text-gray-300" />
            <p className="text-fs-14 font-semibold text-text-secondary"><T>No contracts found</T></p>
            <p className="text-fs-12 text-gray-400"><T>Contact your WhiteLine account manager to set up a contract.</T></p>
          </div>
        }
      />

      {/* Detail Panel */}
      {selected && (
        <ContractDetailPanel
          contract={selected}
          loading={detailLoading}
          onClose={() => setSelected(null)}
          formatDate={formatDate}
          formatAmount={formatAmount}
        />
      )}
    </div>
  );
}

function ContractDetailPanel({
  contract,
  loading,
  onClose,
  formatDate,
  formatAmount,
}: {
  contract: Contract;
  loading: boolean;
  onClose: () => void;
  formatDate: (d?: string | Date) => string;
  formatAmount: (v?: number) => string;
}) {
  const { t } = useT();
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  const pricingTerms = (contract.pricing_terms ?? {}) as Record<string, unknown>;
  const additionalPricingTerms = Object.entries(pricingTerms).filter(([key]) => key !== "working_hours");
  const workingHours = pricingTerms.working_hours;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/30 backdrop-blur-[2px] z-40"
        onClick={onClose}
      />

      {/* Slide-over panel */}
      <div className="fixed inset-y-0 right-0 w-full max-w-xl bg-white shadow-2xl z-50 flex flex-col overflow-hidden animate-in slide-in-from-right duration-200">
        {/* Panel header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 shrink-0">
          <div>
            <p className="text-fs-10 font-bold text-gray-400 uppercase tracking-wider"><T>Contract</T></p>
            <p className="text-fs-17 font-bold text-text-primary font-poppins font-mono">{contract.contract_number}</p>
          </div>
          <div className="flex items-center gap-3">
            <StatusBadge status={contract.status} className="text-[9px] px-2.5 py-1" />
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full hover:bg-gray-100 flex items-center justify-center text-text-secondary transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto scrollbar-thin px-6 py-5 space-y-6">
          {loading && (
            <div className="flex items-center justify-center py-8">
              <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-primary" />
            </div>
          )}

          {/* Dates + Amount */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-input-bg rounded-2xl p-4 space-y-1">
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-primary" />
                <span className="text-fs-9 font-bold text-gray-400 uppercase tracking-wider"><T>Start</T></span>
              </div>
              <p className="text-fs-13 font-bold text-text-primary">{formatDate(contract.contract_start_date)}</p>
            </div>
            <div className="bg-input-bg rounded-2xl p-4 space-y-1">
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-primary" />
                <span className="text-fs-9 font-bold text-gray-400 uppercase tracking-wider"><T>End</T></span>
              </div>
              <p className="text-fs-13 font-bold text-text-primary">{formatDate(contract.contract_end_date)}</p>
            </div>
            <div className="bg-input-bg rounded-2xl p-4 space-y-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-primary font-mono leading-none"><T>SAR</T></span>
                <span className="text-fs-9 font-bold text-gray-400 uppercase tracking-wider"><T>Amount</T></span>
              </div>
              <p className="text-fs-13 font-bold text-text-primary">{formatAmount(contract.contract_amount)}</p>
            </div>
          </div>

          {/* Contact Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <p className="text-fs-10 font-bold text-gray-400 uppercase tracking-wider"><T>Primary Email</T></p>
              <p className="text-fs-13 font-semibold text-text-primary">{contract.primary_email ?? "—"}</p>
            </div>
            <div className="space-y-1">
              <p className="text-fs-10 font-bold text-gray-400 uppercase tracking-wider"><T>Main Contact Phone</T></p>
              <p className="text-fs-13 font-semibold text-text-primary">{contract.main_contact_phone ?? "—"}</p>
            </div>
          </div>

          {/* Contract Details */}
          {contract.details?.trim() && (
            <div className="space-y-2">
              <p className="text-fs-10 font-bold text-gray-400 uppercase tracking-wider"><T>Contract Details</T></p>
              <p className="text-fs-12 text-text-primary whitespace-pre-wrap break-words">{contract.details}</p>
            </div>
          )}

          {/* Pricing Terms */}
          {(additionalPricingTerms.length > 0 || !contract.details?.trim()) && (
          <div className="space-y-2">
            <p className="text-fs-10 font-bold text-gray-400 uppercase tracking-wider"><T>Pricing Terms</T></p>
            {additionalPricingTerms.length > 0 ? (
              <div className="space-y-2">
                {additionalPricingTerms.map(([key, val]) => (
                  <div key={key} className="flex items-center justify-between py-2 border-b border-gray-50 last:border-0">
                    <span className="text-fs-12 text-text-secondary capitalize">{key.replace(/_/g, " ")}</span>
                    <span className="text-fs-12 font-bold text-text-primary">{String(val)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-fs-12 text-text-secondary"><T>No additional pricing terms provided.</T></p>
            )}
          </div>
          )}
          {workingHours != null && (
            <div className="space-y-2">
              <p className="text-fs-10 font-bold text-gray-400 uppercase tracking-wider"><T>Working Hours</T></p>
              <p className="text-fs-12 font-bold text-text-primary">{String(workingHours)}</p>
            </div>
          )}

          {/* Contract Document */}
          {contract.contract_doc_url ? (
            <div className="space-y-2">
              <p className="text-fs-10 font-bold text-gray-400 uppercase tracking-wider"><T>Contract Document</T></p>
              <div className="flex items-center gap-3 p-4 rounded-2xl bg-gray-50 border border-gray-100">
                <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-fs-12 font-semibold text-text-primary truncate">
                    <T>Contract_</T>{contract.contract_number}{documentExtension(contract.contract_doc_url) ? `.${documentExtension(contract.contract_doc_url)}` : ""}
                  </p>
                  <p className="text-fs-10 text-gray-400">{documentTypeLabel(contract.contract_doc_url)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={contract.contract_doc_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-8 h-8 rounded-full bg-white border border-gray-200 flex items-center justify-center text-text-secondary hover:text-primary transition-colors"
                    title={t("View")}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={contract.contract_doc_url}
                    download
                    className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center hover:bg-primary hover:text-white transition-colors"
                    title={t("Download")}
                  >
                    <Download className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-fs-10 font-bold text-gray-400 uppercase tracking-wider"><T>Contract Document</T></p>
              <p className="text-fs-12 text-gray-400 italic"><T>No document attached to this contract.</T></p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
