import { apiRequest, type UserRole } from "@/lib/api-client";

export interface PatientRecord {
  id: string;
  mrn: string;
  full_name: string;
  date_of_birth: string;
  sex: string;
  blood_group: string | null;
  phone: string;
  status: string;
  created_at: string;
}

export interface DepartmentRecord {
  id: string;
  name: string;
  code: string;
  is_active: boolean;
}

export interface DoctorRecord {
  id: string;
  user_id: string;
  full_name: string;
  department_id: string;
  department_name: string;
  registration_no: string;
  specialization: string;
  qualifications: string;
  is_active: boolean;
}

export interface StaffUserRecord {
  id: string;
  email: string;
  full_name: string;
  phone: string | null;
  preferred_locale: string;
  hospital_id: string;
  roles: string[];
  is_active: boolean;
}

export interface AppointmentRecord {
  id: string;
  patient_id: string;
  doctor_id: string;
  scheduled_start: string;
  scheduled_end: string;
  status: string;
  reason: string;
}

export interface QueueRecord {
  id: string;
  patient_id: string;
  doctor_id: string;
  queue_date: string;
  token_number: number;
  status: string;
}

export interface WardRecord {
  id: string;
  name: string;
  code: string;
  ward_type: string;
  beds: { id: string; bed_code: string; status: string }[];
}

export interface AdmissionRecord {
  id: string;
  patient_id: string;
  admitting_doctor_id?: string;
  status: string;
  admitted_at: string;
  discharged_at: string | null;
  admission_reason: string;
  discharge_summary: string | null;
}

export interface InvoiceRecord {
  id: string;
  invoice_number: string;
  patient_id: string;
  status: string;
  subtotal: string;
  tax_amount: string;
  total_amount: string;
  paid_amount: string;
  created_at: string;
}

export interface PatientEmrResponse {
  patient: PatientRecord;
  allergies: { id: string; allergen: string; severity: string; reaction: string }[];
  encounters: {
    id: string;
    chief_complaint: string;
    status: string;
    started_at: string;
    notes: {
      id: string;
      version: number;
      subjective: string;
      objective: string;
      assessment: string;
      plan: string;
      created_at?: string;
    }[];
  }[];
  diagnoses: {
    id: string;
    icd10_code: string;
    description: string;
    is_primary: boolean;
    created_at?: string;
  }[];
  prescriptions: {
    id: string;
    status: string;
    notes?: string | null;
    issued_at: string;
    items: {
      id: string;
      medication_name: string;
      dosage: string;
      frequency: string;
      duration_days: number;
      instructions: string | null;
    }[];
  }[];
  admissions: AdmissionRecord[];
}

export interface AuditLogEntry {
  id: string;
  trace_id: string;
  actor_role: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
  created_at: string;
}

export const hmsApi = {
  listPatients: (q?: string, role?: UserRole, signal?: AbortSignal) =>
    apiRequest<PatientRecord[]>(q ? `/patients?q=${encodeURIComponent(q)}` : "/patients", {
      role,
      signal,
    }),
  getMyPatientProfile: (signal?: AbortSignal) =>
    apiRequest<PatientRecord>("/patients/me", { role: "patient", signal }),
  registerPatient: (
    body: {
      full_name: string;
      date_of_birth: string;
      sex: "male" | "female" | "other";
      blood_group?: string;
      phone: string;
    },
    role: UserRole = "receptionist"
  ) =>
    apiRequest<PatientRecord>("/patients", {
      method: "POST",
      body: JSON.stringify(body),
      role,
    }),
  addAllergy: (
    patientId: string,
    body: { allergen: string; severity: "mild" | "moderate" | "severe"; reaction: string }
  ) =>
    apiRequest<{ id: string; allergen: string; severity: string; reaction: string }>(
      `/patients/${patientId}/allergies`,
      {
        method: "POST",
        body: JSON.stringify(body),
        role: "doctor",
      }
    ),
  getPatientEmr: (patientId: string, role?: UserRole, signal?: AbortSignal) =>
    apiRequest<PatientEmrResponse>(`/patients/${patientId}/emr`, { role, signal }),
  listDepartments: (role?: UserRole, signal?: AbortSignal) =>
    apiRequest<DepartmentRecord[]>("/departments", { role, signal }),
  createDepartment: (body: { name: string; code: string }) =>
    apiRequest<DepartmentRecord>("/departments", {
      method: "POST",
      body: JSON.stringify(body),
      role: "admin",
    }),
  listDoctors: (role?: UserRole, signal?: AbortSignal) =>
    apiRequest<DoctorRecord[]>("/doctors", { role, signal }),
  listUsers: (signal?: AbortSignal) =>
    apiRequest<StaffUserRecord[]>("/users", { role: "admin", signal }),
  createStaff: (body: {
    email: string;
    full_name: string;
    phone?: string;
    password: string;
    role: "admin" | "doctor" | "receptionist";
    preferred_locale: "en" | "hi" | "bn";
  }) =>
    apiRequest<StaffUserRecord>("/users/staff", {
      method: "POST",
      body: JSON.stringify(body),
      role: "admin",
    }),
  listAppointments: (role?: UserRole, signal?: AbortSignal) =>
    apiRequest<AppointmentRecord[]>("/appointments", { role, signal }),
  bookAppointment: (
    body: {
      patient_id: string;
      doctor_id: string;
      scheduled_start: string;
      duration_minutes: number;
      reason: string;
    },
    role?: UserRole
  ) =>
    apiRequest<AppointmentRecord>("/appointments", {
      method: "POST",
      body: JSON.stringify(body),
      role,
    }),
  cancelAppointment: (id: string, role?: UserRole) =>
    apiRequest<AppointmentRecord>(`/appointments/${id}/cancel`, {
      method: "POST",
      role,
    }),
  listQueue: (role?: UserRole, signal?: AbortSignal) =>
    apiRequest<QueueRecord[]>("/queue", { role, signal }),
  checkInQueue: (body: { patient_id: string; doctor_id: string }, role: UserRole = "receptionist") =>
    apiRequest<QueueRecord>("/queue", {
      method: "POST",
      body: JSON.stringify(body),
      role,
    }),
  listWards: (role?: UserRole, signal?: AbortSignal) =>
    apiRequest<WardRecord[]>("/beds/wards", { role, signal }),
  listAdmissions: (role?: UserRole, signal?: AbortSignal) =>
    apiRequest<AdmissionRecord[]>("/admissions", { role, signal }),
  admitPatient: (
    body: {
      patient_id: string;
      admitting_doctor_id: string;
      bed_id: string;
      admission_reason: string;
    },
    role: UserRole = "receptionist"
  ) =>
    apiRequest<AdmissionRecord>("/admissions", {
      method: "POST",
      body: JSON.stringify(body),
      role,
    }),
  dischargePatient: (
    admissionId: string,
    discharge_summary: string,
    role: UserRole = "doctor"
  ) =>
    apiRequest<AdmissionRecord>(`/admissions/${admissionId}/discharge`, {
      method: "POST",
      body: JSON.stringify({ discharge_summary }),
      role,
    }),
  createEncounter: (body: { patient_id: string; chief_complaint: string }) =>
    apiRequest<{ id: string }>("/encounters", {
      method: "POST",
      body: JSON.stringify(body),
      role: "doctor",
    }),
  addClinicalNote: (
    encounterId: string,
    body: { subjective: string; objective: string; assessment: string; plan: string }
  ) =>
    apiRequest<{ id: string; version: number }>(`/encounters/${encounterId}/notes`, {
      method: "POST",
      body: JSON.stringify(body),
      role: "doctor",
    }),
  addDiagnosis: (
    encounterId: string,
    body: { icd10_code: string; description: string; is_primary: boolean }
  ) =>
    apiRequest<{ id: string; icd10_code: string; description: string; is_primary: boolean }>(
      `/encounters/${encounterId}/diagnoses`,
      {
        method: "POST",
        body: JSON.stringify(body),
        role: "doctor",
      }
    ),
  createPrescription: (body: {
    encounter_id: string;
    notes?: string;
    items: {
      medication_name: string;
      dosage: string;
      frequency: string;
      duration_days: number;
      instructions?: string;
    }[];
  }) =>
    apiRequest<{ id: string }>("/prescriptions", {
      method: "POST",
      body: JSON.stringify(body),
      role: "doctor",
    }),
  listInvoices: (role?: UserRole, signal?: AbortSignal) =>
    apiRequest<InvoiceRecord[]>("/billing/invoices", { role, signal }),
  createInvoice: (
    body: {
      patient_id: string;
      items: { service_type: string; description: string; quantity: number; unit_price: string }[];
    },
    role: UserRole = "receptionist"
  ) =>
    apiRequest<InvoiceRecord>("/billing/invoices", {
      method: "POST",
      body: JSON.stringify(body),
      role,
    }),
  recordPayment: (
    invoiceId: string,
    body: { amount: string; payment_method: "cash" | "upi" | "card_pos" | "bank_transfer" },
    role: UserRole = "receptionist"
  ) =>
    apiRequest<InvoiceRecord>(`/billing/invoices/${invoiceId}/payments`, {
      method: "POST",
      body: JSON.stringify(body),
      role,
    }),
  listAuditLogs: (signal?: AbortSignal) =>
    apiRequest<AuditLogEntry[]>("/audit/logs", { role: "admin", signal }),
};
