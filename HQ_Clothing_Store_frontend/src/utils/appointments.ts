import { HQ_STORE_LOCATIONS } from "./storeDirections";

export type AppointmentStatus =
  | "pending"
  | "confirmed"
  | "completed"
  | "cancelled";

export interface StoreAppointment {
  code: string;
  storeId: string;
  storeName: string;
  storeAddress: string;
  service: string;
  date: string;
  timeSlot: string;
  fullName: string;
  phone: string;
  note: string;
  staffNote?: string;
  status?: AppointmentStatus;
  createdAt: string;
}

export const APPOINTMENTS_STORAGE_KEY = "hq_store_appointments";

export const STYLING_SERVICES = [
  "Tư vấn phối đồ cá nhân (Personal Styling)",
  "Thử đồ & lấy số đo chuẩn (Tailoring)",
  "Chỉnh sửa phom dáng / cắt gấu miễn phí",
];

export const TIME_SLOTS = [
  "09:30 - 11:00",
  "11:00 - 14:00",
  "14:00 - 17:30",
  "18:00 - 20:30",
];

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function normalizeAppointmentStatus(
  status?: string
): AppointmentStatus {
  if (
    status === "confirmed" ||
    status === "completed" ||
    status === "cancelled"
  ) {
    return status;
  }
  return "pending";
}

export function readSavedAppointments(): StoreAppointment[] {
  if (typeof localStorage === "undefined") return [];
  const raw = localStorage.getItem(APPOINTMENTS_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return (parsed as StoreAppointment[]).map((item) => ({
      ...item,
      status: normalizeAppointmentStatus(item.status),
    }));
  } catch {
    return [];
  }
}

export function saveAppointmentsList(list: StoreAppointment[]): void {
  if (typeof localStorage === "undefined") return;
  localStorage.setItem(APPOINTMENTS_STORAGE_KEY, JSON.stringify(list));
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("hq-appointments-updated"));
  }
}

export function getPendingAppointmentsCount(): number {
  return readSavedAppointments().filter(
    (item) => normalizeAppointmentStatus(item.status) === "pending"
  ).length;
}

export function generateAppointmentCode(): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const rand = String(Math.floor(100 + Math.random() * 900));
  return `#TV${yy}${mm}${dd}${rand}`;
}

export function resolveStoreById(storeId: string) {
  return (
    HQ_STORE_LOCATIONS.find((item) => item.id === storeId) ??
    HQ_STORE_LOCATIONS[0]
  );
}
