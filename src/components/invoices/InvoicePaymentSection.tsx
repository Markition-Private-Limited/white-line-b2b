"use client";

import { T, useT } from "@/i18n/I18nProvider";
import React, { useRef, useState } from "react";
import { Banknote, CreditCard, FileText, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { FormInput } from "@/components/ui/FormInput";
import invoicesService, { type Invoice, type InvoicePayment } from "@/services/invoices.service";
import { formatRiyadhDate } from "@/utils/datetime";

const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
const RECEIPT_TYPES = ["application/pdf", "image/jpeg", "image/png"];

const formatAmount = (v: number) => `SAR ${Number(v ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`;

const errorMessage = (err: unknown, fallback: string) => {
  const message = (err as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  return Array.isArray(message) ? message.join(", ") : message || fallback;
};

function Row({ label, value, ltr }: { label: string; value: React.ReactNode; ltr?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 text-[13px]">
      <span className="text-gray-600 shrink-0"><T>{label}</T></span>
      <span className="font-bold text-gray-900 break-all text-end" dir={ltr ? "ltr" : undefined}>{value}</span>
    </div>
  );
}

function BankTransferForm({ invoiceId, payment, onSubmitted, onOutdated }: {
  invoiceId: string;
  payment: InvoicePayment;
  onSubmitted: () => void;
  /** The server refused because the invoice is no longer as shown. */
  onOutdated: () => void;
}) {
  const { t } = useT();
  const [reference, setReference] = useState("");
  const [date, setDate] = useState("");
  const [receipt, setReceipt] = useState<File | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Riyadh" });
  const bank = payment.bank_details;

  const removeReceipt = () => {
    setReceipt(null);
    // Otherwise picking the same file again would not register as a change.
    if (fileInput.current) fileInput.current.value = "";
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reference.trim()) return setError(t("Please enter the transfer reference."));
    if (!date || date > today) return setError(t("Please enter the transfer date (not in the future)."));
    if (!receipt) return setError(t("Please attach the transfer receipt."));
    if (!RECEIPT_TYPES.includes(receipt.type)) return setError(t("The receipt must be a PDF, JPG or PNG file."));
    if (receipt.size > MAX_RECEIPT_BYTES) return setError(t("The receipt must be 5 MB or smaller."));
    setSaving(true);
    setError("");
    try {
      await invoicesService.submitBankTransfer(invoiceId, { reference: reference.trim(), date, receipt });
      onSubmitted();
    } catch (err) {
      setError(errorMessage(err, t("Failed to submit the bank transfer.")));
      setSaving(false);
      if ((err as { response?: { status?: number } })?.response?.status === 409) onOutdated();
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      {bank && (
        <div className="bg-[#F8F9FA] rounded-[22px] p-4 space-y-2 border border-gray-100/60">
          <Row label="Bank Name" value={bank.bank_name} />
          <Row label="Account Name" value={bank.account_name} />
          <Row label="IBAN" value={bank.iban} ltr />
          {bank.swift && <Row label="SWIFT Code" value={bank.swift} ltr />}
          <Row label="Amount to transfer" value={formatAmount(payment.balance_due)} />
        </div>
      )}
      <FormInput label="Transfer Reference" value={reference} maxLength={100} onChange={(e) => setReference(e.target.value)} />
      <FormInput label="Transfer Date" type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} />
      <div>
        <label className="text-[11px] font-semibold text-gray-text uppercase tracking-wider ml-1 mb-2 block">
          <T>Transfer Receipt (PDF, JPG or PNG, up to 5 MB)</T>
        </label>
        <input
          ref={fileInput}
          type="file"
          accept=".pdf,.jpg,.jpeg,.png"
          onChange={(e) => { setReceipt(e.target.files?.[0] ?? null); setError(""); }}
          className="hidden"
        />
        <div className="flex flex-wrap items-center gap-3 rounded-[22px] border border-dashed border-gray-300 bg-[#F8F9FA] p-3">
          <Button type="button" variant="outline" size="sm" onClick={() => fileInput.current?.click()} disabled={saving}>
            <Upload className="w-3.5 h-3.5" />
            <T>{receipt ? "Change File" : "Upload Receipt"}</T>
          </Button>
          {receipt ? (
            <span className="flex min-w-0 flex-1 items-center gap-2 text-[13px] text-gray-900">
              <FileText className="w-4 h-4 shrink-0 text-primary" />
              <span className="truncate font-medium" title={receipt.name}>{receipt.name}</span>
              <button type="button" onClick={removeReceipt} disabled={saving} aria-label={t("Remove file")} className="ms-auto shrink-0 rounded-full p-1 text-gray-400 hover:text-error cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </span>
          ) : (
            <span className="text-[12px] text-gray-500"><T>No file selected</T></span>
          )}
        </div>
      </div>
      {error && <p role="alert" className="text-[12px] text-error font-medium">{error}</p>}
      <div className="flex justify-end">
        <Button type="submit" isLoading={saving}><T>Submit for Review</T></Button>
      </div>
    </form>
  );
}

/** Payment of one invoice: card or bank transfer, plus the state of a submitted transfer. */
export function InvoicePaymentSection({ invoice, onChanged }: { invoice: Invoice; onChanged: () => void }) {
  const { t } = useT();
  const [showTransfer, setShowTransfer] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [error, setError] = useState("");
  const payment = invoice.payment;
  if (!payment) return null;

  const transfer = payment.latest_bank_transfer;
  const pending = transfer?.status === "pending";
  if (payment.payment_under_review) {
    return (
      <div role="status" className="bg-[#FEF9E2] rounded-[22px] p-4 space-y-1 border border-[#F5ECC4]">
        <p className="text-[13px] font-bold text-gray-900"><T>Payment under review</T></p>
        <p className="text-[12px] text-gray-600"><T>We have received a card payment for this invoice that Whiteline needs to review. Please do not pay again; contact us if you have questions.</T></p>
      </div>
    );
  }
  if (!payment.payable && !pending) return null;

  const payByCard = async () => {
    setRedirecting(true);
    setError("");
    try {
      const checkout = await invoicesService.payByCard(invoice.id);
      window.location.assign(checkout.checkout_url);
    } catch (err) {
      setError(errorMessage(err, t("The payment page could not be opened.")));
      setRedirecting(false);
      onChanged();
    }
  };

  if (pending) {
    return (
      <div className="bg-[#FEF9E2] rounded-[22px] p-4 space-y-2 border border-[#F5ECC4]">
        <p className="text-[13px] font-bold text-gray-900"><T>Bank transfer awaiting review</T></p>
        <p className="text-[12px] text-gray-600"><T>The invoice will be marked as paid once Whiteline confirms your transfer.</T></p>
        <Row label="Amount" value={formatAmount(transfer.amount)} />
        <Row label="Transfer Reference" value={transfer.transfer_reference} ltr />
        <Row label="Transfer Date" value={formatRiyadhDate(transfer.transfer_date)} />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {transfer?.status === "rejected" && (
        <div className="bg-red-50 rounded-[22px] p-4 space-y-1 border border-red-100">
          <p className="text-[13px] font-bold text-error"><T>Your bank transfer was rejected</T></p>
          <p className="text-[12px] text-gray-700 break-words">{transfer.rejection_reason}</p>
        </div>
      )}
      <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block"><T>PAY THIS INVOICE</T></span>
      <div className="flex flex-wrap gap-2">
        {payment.card_available && (
          <Button type="button" onClick={payByCard} isLoading={redirecting}>
            <CreditCard className="w-4 h-4" />
            {t("Pay {amount} by Card", { amount: formatAmount(payment.balance_due) })}
          </Button>
        )}
        {payment.bank_transfer_available && (
          <Button type="button" variant="outline" onClick={() => setShowTransfer((open) => !open)} disabled={redirecting}>
            <Banknote className="w-4 h-4" />
            <T>Bank Transfer</T>
          </Button>
        )}
      </div>
      {!payment.bank_transfer_available && (
        <p className="text-[12px] text-gray-500"><T>Bank transfer is not available yet. Please contact Whiteline.</T></p>
      )}
      {error && <p role="alert" className="text-[12px] text-error font-medium">{error}</p>}
      {showTransfer && payment.bank_transfer_available && (
        <BankTransferForm invoiceId={invoice.id} payment={payment} onSubmitted={() => { setShowTransfer(false); onChanged(); }} onOutdated={onChanged} />
      )}
    </div>
  );
}
