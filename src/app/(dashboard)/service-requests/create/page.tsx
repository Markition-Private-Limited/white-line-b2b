"use client";

import { T, useT } from "@/i18n/I18nProvider";
import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CounterInput } from "@/components/ui/CounterInput";
import { SuccessModal } from "@/components/ui/SuccessModal";
import { FormInput } from "@/components/ui/FormInput";
import { FormDropdown } from "@/components/ui/FormDropdown";
import serviceRequestsService, { type ServiceRequestEligibility } from "@/services/serviceRequests.service";
import vehicleClassesService, { type VehicleClass } from "@/services/vehicleClasses.service";
import { getRiyadhISODate } from "@/utils/datetime";
import LocationPickerModal from "@/components/modals/LocationPickerModal";
import { SERVICE_TYPE_OPTIONS } from "@/constants/serviceTypes";

export default function CreateServiceRequestPage() {
  const { t } = useT();
  const router = useRouter();

  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [vehiclesCount, setVehiclesCount] = useState(0);
  const [driversCount, setDriversCount] = useState(0);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [notes, setNotes] = useState("");
  const [serviceType, setServiceType] = useState("");
  const [pickupAddress, setPickupAddress] = useState("");
  const [dropoffAddress, setDropoffAddress] = useState("");
  const [pickupCoords, setPickupCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [dropoffCoords, setDropoffCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [pickerOpen, setPickerOpen] = useState<"pickup" | "dropoff" | null>(null);
  const [vehicleClasses, setVehicleClasses] = useState<VehicleClass[]>([]);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [availabilityError, setAvailabilityError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [eligibility, setEligibility] = useState<ServiceRequestEligibility | null>(null);
  const [eligibilityLoading, setEligibilityLoading] = useState(true);

  // Check up front whether a request can be submitted. If the check itself fails we do not block:
  // the server still validates on submit.
  useEffect(() => {
    let cancelled = false;
    serviceRequestsService
      .getEligibility()
      .then((result) => { if (!cancelled) setEligibility(result); })
      .catch(() => { if (!cancelled) setEligibility(null); })
      .finally(() => { if (!cancelled) setEligibilityLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const blocked = eligibility !== null && !eligibility.can_create;
  const formLocked = eligibilityLoading || blocked;
  const blockedMessage = (() => {
    switch (eligibility?.reason) {
      case "client_suspended": return "Your account is suspended, so new service requests cannot be created. Please contact WhiteLine support.";
      case "client_inactive": return "Your account is not active, so new service requests cannot be created. Please contact WhiteLine support.";
      case "contract_pending": return "Your contract is pending activation. A service request cannot be submitted until WhiteLine activates it.";
      case "contract_expired": return "Your contract has expired. A service request cannot be submitted until WhiteLine activates a new contract for your company.";
      case "contract_terminated": return "Your contract has been terminated. A service request cannot be submitted until WhiteLine activates a new contract for your company.";
      case "no_contract": return "You have no contract with WhiteLine yet. A service request cannot be submitted until WhiteLine activates a contract for your company.";
      default: return "You have no active contract. A service request cannot be submitted until WhiteLine activates a contract for your company.";
    }
  })();

  useEffect(() => {
    let cancelled = false;

    const loadClasses = async () => {
      try {
        const classes = await vehicleClassesService.list();
        if (cancelled) return;
        setVehicleClasses(classes);
      } catch {
        if (!cancelled) setAvailabilityError(t("Vehicle options could not be loaded. Please try again."));
      } finally {
        if (!cancelled) setOptionsLoading(false);
      }
    };

    loadClasses();
    return () => { cancelled = true; };
  }, []);

  const classOptions = vehicleClasses.map((vehicleClass) => vehicleClass.name);

  const validate = (): boolean => {
    // 1. Start Date
    if (!startDate) {
      setFieldErrors({ startDate: t("Start date is required.") });
      return false;
    }

    if (startDate < getRiyadhISODate()) {
      setFieldErrors({ startDate: t("Start date cannot be in the past.") });
      return false;
    }

    // 2. End Date
    if (!endDate) {
      setFieldErrors({ endDate: t("End date is required.") });
      return false;
    }

    if (startDate && endDate && endDate < startDate) {
      setFieldErrors({ endDate: t("End date cannot be earlier than start date.") });
      return false;
    }

    // 3. Number of Vehicles
    if (vehiclesCount <= 0) {
      setFieldErrors({ vehiclesCount: t("At least 1 vehicle is required.") });
      return false;
    }

    if (driversCount <= 0) {
      setFieldErrors({ driversCount: t("At least 1 driver is required.") });
      return false;
    }

    // 4. Vehicle Category
    if (optionsLoading || availabilityError || vehicleClasses.length === 0) {
      setFieldErrors({ vehicleClass: availabilityError || "No vehicle categories are available." });
      return false;
    }
    if (!vehicleClasses.some((vehicleClass) => vehicleClass.id === selectedClassId)) {
      setFieldErrors({ vehicleClass: t("Please select a vehicle category.") });
      return false;
    }

    setFieldErrors({});
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (formLocked) return;

    if (!validate()) {
      return;
    }

    setIsSubmitting(true);
    try {
      await serviceRequestsService.create({
        start_date: startDate,
        end_date: endDate,
        num_drivers_required: driversCount,
        num_vehicles_required: vehiclesCount,
        vehicle_class_id: selectedClassId,
        special_instructions: notes || undefined,
        service_type: serviceType || undefined,
        pickup_address: pickupAddress.trim() || undefined,
        pickup_lat: pickupCoords?.lat,
        pickup_lng: pickupCoords?.lng,
        dropoff_address: dropoffAddress.trim() || undefined,
        dropoff_lat: dropoffCoords?.lat,
        dropoff_lng: dropoffCoords?.lng,
      });
      setIsSuccessModalOpen(true);
    } catch (err: any) {
      const msg = err?.response?.data?.message;
      setError(typeof msg === "string" ? msg : "Failed to submit request. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClassSelect = (name: string) => {
    const found = vehicleClasses.find((c) => c.name === name);
    if (found) {
      setSelectedClassId(found.id);
      setFieldErrors((prev) => ({ ...prev, vehicleClass: "" }));
    }
  };

  const selectedClassName = vehicleClasses.find((c) => c.id === selectedClassId)?.name ?? "";

  return (
    <div className="space-y-4">
      {/* Form Container with Heading Inside */}
      <div className="card-base p-6 lg:p-8 bg-white rounded-[28px] border border-gray-100 shadow-[0_4px_24px_rgba(0,0,0,0.02)]">
        <h1 className="text-fs-22 lg:text-fs-27 font-bold font-poppins text-text-primary mb-6">
          <T>Create Service Request</T></h1>

        {eligibilityLoading && (
          <p className="mb-4 text-fs-12 text-gray-500"><T>Checking your contract...</T></p>
        )}
        {blocked && (
          <div role="alert" className="mb-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-fs-12 text-amber-900 space-y-1">
            <p className="font-semibold"><T>You cannot submit a service request yet</T></p>
            <p><T>{blockedMessage}</T></p>
            <p><T>Please contact your WhiteLine account manager to set up a contract.</T></p>
            <Link href="/contracts" className="inline-block font-semibold underline"><T>View contracts</T></Link>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-6" noValidate aria-busy={eligibilityLoading}>
          <fieldset
            disabled={formLocked}
            className={formLocked ? "space-y-6 min-w-0 border-0 p-0 m-0 opacity-60 pointer-events-none select-none" : "space-y-6 min-w-0 border-0 p-0 m-0"}
          >
          {/* Row 1: Start Date & End Date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormInput
              label={t("START DATE")}
              type="date"
              required
              min={getRiyadhISODate()}
              value={startDate}
              error={fieldErrors.startDate}
              onChange={(e) => {
                const val = e.target.value;
                setStartDate(val);
                setFieldErrors((prev) => ({ ...prev, startDate: "" }));
                if (endDate && val && endDate < val) {
                  setEndDate("");
                }
              }}
            />
            <FormInput
              label={t("END DATE")}
              type="date"
              required
              min={startDate || undefined}
              value={endDate}
              error={fieldErrors.endDate}
              onChange={(e) => {
                setEndDate(e.target.value);
                setFieldErrors((prev) => ({ ...prev, endDate: "" }));
              }}
            />
          </div>

          {/* Row 2: Counter Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <CounterInput
              label={t("NUMBER OF VEHICLES")}
              value={vehiclesCount}
              error={fieldErrors.vehiclesCount}
              onChange={(val) => {
                setVehiclesCount(val);
                if (val > 0) setFieldErrors((prev) => ({ ...prev, vehiclesCount: "" }));
              }}
              min={0}
              max={100}
            />
            <CounterInput
              label={t("NUMBER OF DRIVERS")}
              value={driversCount}
              error={fieldErrors.driversCount}
              onChange={(val) => {
                setDriversCount(val);
                if (val > 0) setFieldErrors((prev) => ({ ...prev, driversCount: "" }));
              }}
              min={0}
              max={100}
            />
          </div>

          {/* Row 3: Vehicle Category */}
          <FormDropdown
            label={t("VEHICLE CATEGORY")}
            placeholder={t("Select vehicle category")}
            options={classOptions}
            value={selectedClassName}
            error={fieldErrors.vehicleClass}
            onSelect={handleClassSelect}
          />
          {optionsLoading && <p className="text-xs text-gray-500"><T>Loading vehicle options...</T></p>}
          {!optionsLoading && availabilityError && <p className="text-xs text-red-600">{availabilityError}</p>}
          {!optionsLoading && !availabilityError && classOptions.length === 0 && (
            <p className="text-xs text-red-600"><T>No vehicle categories found. Contact WhiteLine support.</T></p>
          )}

          {/* Service type */}
          <FormDropdown
            label={t("SERVICE TYPE")}
            placeholder={t("Select Service Type")}
            options={SERVICE_TYPE_OPTIONS.map((s) => ({ label: t(s.label), value: s.key }))}
            onSelect={(val) => setServiceType(val)}
          />

          {/* Pickup and drop-off */}
          {(["pickup", "dropoff"] as const).map((kind) => (
            <div key={kind} className="space-y-1">
              <label className="text-fs-10 font-semibold text-gray-text uppercase tracking-wider ml-1 mb-1.5 block">
                <T>{kind === "pickup" ? "PICKUP LOCATION" : "DROP-OFF LOCATION"}</T></label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={kind === "pickup" ? pickupAddress : dropoffAddress}
                  onChange={(e) => (kind === "pickup" ? setPickupAddress : setDropoffAddress)(e.target.value)}
                  placeholder={t(kind === "pickup" ? "Enter pickup address" : "Enter drop-off address")}
                  className="flex-1 bg-input-bg border-none rounded-full h-[44px] px-5 text-fs-12 text-text-primary placeholder:text-input-placeholder focus:outline-none focus:ring-1 focus:ring-primary/20"
                />
                <button type="button" onClick={() => setPickerOpen(kind)} className="h-[44px] px-5 rounded-full border border-primary text-primary text-fs-12 font-semibold hover:bg-primary/5 cursor-pointer">
                  <T>Pick on map</T>
                </button>
              </div>
            </div>
          ))}

          {/* Row 4: Notes */}
          <div className="space-y-1">
            <label className="text-fs-10 font-semibold text-gray-text uppercase tracking-wider ml-1 mb-1.5 block">
              <T>NOTES (OPTIONAL)</T></label>
            <textarea
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t("Any specific requirements or instructions...")}
              className="w-full bg-input-bg border-none rounded-2xl px-4 py-3 text-fs-12 text-text-primary placeholder:text-input-placeholder focus:outline-none focus:ring-1 focus:ring-primary/20 transition-all resize-none"
            />
          </div>

          </fieldset>

          {error && (
            <div className="p-2.5 rounded-xl bg-red-50 text-red-600 text-fs-12">{error}</div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-center gap-4 pt-4">
            <button
              type="button"
              onClick={() => router.push("/service-requests")}
              className="py-2.5 px-8 text-fs-12 font-medium border border-gray-300 text-red-600 hover:bg-red-50 rounded-full transition-colors cursor-pointer"
            >
              <T>Cancel</T></button>
            <button
              type="submit"
              disabled={isSubmitting || formLocked}
              className="py-2.5 px-8 text-fs-12 font-medium bg-[#005C66] text-white hover:bg-[#004b54] rounded-full shadow-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              <T>{isSubmitting ? "Submitting..." : "Submit Request"}</T>
            </button>
          </div>
        </form>
      </div>

      <LocationPickerModal
        isOpen={pickerOpen !== null}
        onClose={() => setPickerOpen(null)}
        title={t(pickerOpen === "dropoff" ? "Select Drop-off Location" : "Select Pickup Location")}
        initialPos={pickerOpen === "dropoff" ? dropoffCoords : pickupCoords}
        initialAddress={pickerOpen === "dropoff" ? dropoffAddress : pickupAddress}
        onSelectLocation={(loc) => {
          if (pickerOpen === "dropoff") { setDropoffCoords({ lat: loc.lat, lng: loc.lng }); setDropoffAddress(loc.address); }
          else { setPickupCoords({ lat: loc.lat, lng: loc.lng }); setPickupAddress(loc.address); }
          setPickerOpen(null);
        }}
      />

      {/* Success Modal */}
      <SuccessModal
        isOpen={isSuccessModalOpen}
        onClose={() => router.push("/service-requests")}
        title={t("Request Submitted Successfully!")}
        message={t("Your service request has been received. Our team will review it and get back to you shortly.")}
        actionText="View Requests"
        onAction={() => router.push("/service-requests")}
      />
    </div>
  );
}
