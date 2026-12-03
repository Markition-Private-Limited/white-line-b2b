"use client";

import { T } from "@/i18n/I18nProvider";
import React from "react";
import { X } from "lucide-react";
import { cn } from "@/utils/cn";
import type { PaymentResult } from "@/services/invoices.service";

export type ReturnedPayment = PaymentResult | "checking";

const MESSAGES: Record<Exclude<ReturnedPayment, "none">, { text: string; className: string }> = {
  checking: { text: "Checking your payment...", className: "bg-gray-50 border-gray-200 text-gray-700" },
  success: { text: "Payment received. Thank you.", className: "bg-[#E7F9E4] border-[#D5F0D0] text-[#1F6B1B]" },
  failed: { text: "The payment was not successful, so the invoice has not been paid. You can try again.", className: "bg-red-50 border-red-100 text-error" },
  pending: { text: "Your payment is not confirmed yet. The invoice will update once the payment provider confirms it.", className: "bg-[#FEF9E2] border-[#F5ECC4] text-gray-800" },
  review: { text: "Your payment needs to be reviewed by Whiteline. Please do not pay again; contact us if you have questions.", className: "bg-[#FEF9E2] border-[#F5ECC4] text-gray-800" },
};

/** Outcome of a card payment, shown when the browser comes back from the payment page. */
export function PaymentResultBanner({ result, onDismiss }: { result: ReturnedPayment; onDismiss: () => void }) {
  if (result === "none") return null;
  const { text, className } = MESSAGES[result];
  return (
    <div role="status" className={cn("rounded-[18px] border px-4 py-3 flex items-start justify-between gap-3 text-[13px] font-medium", className)}>
      <span><T>{text}</T></span>
      <button type="button" onClick={onDismiss} className="shrink-0 cursor-pointer"><X className="w-4 h-4" /></button>
    </div>
  );
}
