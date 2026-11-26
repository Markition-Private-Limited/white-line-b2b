import { SERVICE_TYPE_OPTIONS } from "@/constants/serviceTypes";

/** English label of a booking's service type ("airport" -> "Airport Transfer"); "one_way" is the retired City Trip. */
export function serviceTypeLabel(serviceType?: string | null): string {
  if (!serviceType) return "";
  const key = serviceType === "one_way" ? "city_trip" : serviceType;
  return SERVICE_TYPE_OPTIONS.find((s) => s.key === key)?.label ?? serviceType.replace(/_/g, " ");
}
