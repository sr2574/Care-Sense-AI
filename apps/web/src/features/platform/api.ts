import {
  apiFetchBlobUrl,
  apiRequest,
  type SupportedLocale,
  type UserRole,
} from "@/lib/api-client";

export interface ModelVersionItem {
  id: string;
  version: string;
  artifact_format: string;
  input_width: number;
  input_height: number;
  sha256_checksum: string | null;
  supports_gradcam: boolean;
  status: string;
}

export interface ModelRegistryItem {
  id: string;
  slug: string;
  display_name: string;
  clinical_task: string;
  framework: string;
  provenance: string;
  limitations: string;
  versions: ModelVersionItem[];
}

export interface AiEvaluationSummary {
  provider: string;
  model_used: string;
  confidence_level: string;
  summary: string;
  classification_assessment: string;
  imaging_observations: string;
  recommended_next_steps: string[];
  disclaimer: string;
  fallback_reason?: string;
}

export interface InferencePredictionItem {
  id: string;
  predicted_class: string | null;
  probabilities: {
    scores?: Record<string, number>;
    display_label?: string;
    confidence?: number;
    tumor_detected?: boolean;
    mask_positive?: boolean;
    conflict_detected?: boolean;
    tumor_area_px?: number;
    estimated_volume_cm3?: number;
    segmentation_threshold?: number;
    overlay_available?: boolean;
    model_metadata?: Record<string, unknown>;
    ai_evaluation?: AiEvaluationSummary;
  };
  uncertainty_note: string;
  disclaimer_text: string;
  created_at?: string;
}

export interface PredictionReviewItem {
  id: string;
  decision: "approved" | "disagreed" | "needs_further_study";
  review_notes: string;
  released_to_patient: boolean;
  reviewed_at: string;
}

export interface ImagingStudyItem {
  id: string;
  patient_id: string;
  modality: string;
  body_part: string;
  clinical_indication: string;
  status: string;
  disclaimer: string;
  files: {
    id: string;
    mime_type: string;
    file_size: number;
    width: number;
    height: number;
    sha256_checksum: string;
  }[];
  inference_jobs: {
    id: string;
    model_version_id?: string;
    status: string;
    error_message: string | null;
    created_at: string;
    completed_at?: string | null;
    prediction?: InferencePredictionItem | null;
    review?: PredictionReviewItem | null;
  }[];
  created_at: string;
}

export interface ReleasedImagingReport {
  study_id: string;
  modality: string;
  clinical_indication: string;
  decision: string;
  review_notes: string;
  reviewed_at: string;
  disclaimer: string;
}

export interface RecoveryCommandResponse {
  active_programmes: number;
  missed_checkins_count: number;
  open_alerts_count: number;
  patients: {
    programme_id: string;
    patient_id: string;
    patient_name: string;
    mrn: string;
    protocol_name: string;
    checkin_status: string;
    last_checkin_at: string | null;
  }[];
  alerts: {
    id: string;
    patient_id: string;
    patient_name: string;
    severity: string;
    trigger_summary: string;
    status: string;
    created_at: string;
  }[];
}

export interface TimelineResponse {
  checkins: {
    id: string;
    pain_score: number;
    fatigue_score: number;
    wound_status: string;
    medication_taken: boolean;
    symptoms: string[];
    notes: string | null;
    source_type: string;
    measured_at: string;
    submitted_at: string;
    vitals: Record<string, number>;
  }[];
  alerts: {
    id: string;
    severity: string;
    trigger_summary: string;
    status: string;
    created_at: string;
  }[];
}

export interface CarePlanItem {
  id: string;
  title: string;
  status: string;
  version: number;
  details: {
    wound_care: string;
    diet_instructions: string;
    activity_restrictions: string;
    exercise_plan: string;
    rest_guidance: string;
  } | null;
  tasks: {
    id: string;
    task_type: string;
    title_i18n: Record<string, string>;
    instructions_i18n: Record<string, string>;
    schedule_label: string;
    is_completed_today: boolean;
  }[];
}

export interface AssistantMessageResponse {
  intent: string;
  reply: string;
  requires_confirmation: boolean;
  emergency?: boolean;
  pending_action?: {
    type: string;
    pain_score: number;
    symptom_note: string;
  } | null;
}

export interface AnalyticsOverviewResponse {
  counts: {
    patients: number;
    doctors: number;
    departments: number;
    active_admissions: number;
    discharged_admissions?: number;
    total_beds: number;
    occupied_beds: number;
    open_clinical_alerts: number;
    active_recovery_programmes: number;
  };
  appointment_breakdown: {
    scheduled: number;
    completed?: number;
    cancelled: number;
  };
  billing_totals: {
    billed: string;
    collected: string;
  };
  demographics?: {
    sex_breakdown: { sex: string; count: number }[];
    age_groups: { group: string; count: number }[];
  };
  department_breakdown?: {
    code: string;
    department: string;
    doctors: number;
    appointments: number;
    admissions: number;
  }[];
  disease_distribution?: {
    code: string;
    description: string;
    count: number;
  }[];
  monthly_registrations?: {
    month: string;
    count: number;
  }[];
  imaging_analytics?: {
    total_studies: number;
    jobs_by_status: { status: string; count: number }[];
    classification_distribution: { label: string; count: number }[];
    reviewed_count: number;
    released_count: number;
  };
  recovery_analytics?: {
    total_checkins: number;
    medication_adherence_percent: number | null;
    avg_pain_score: number | null;
    wound_status_breakdown: { status: string; count: number }[];
    care_task_completion_percent: number | null;
  };
}

export interface ClinicalRuleItem {
  id: string;
  name: string;
  metric_key: string;
  operator: string;
  threshold_value: number;
  severity: string;
  is_active?: boolean;
}

export const platformApi = {
  listModels: (role: UserRole = "doctor", signal?: AbortSignal) =>
    apiRequest<ModelRegistryItem[]>("/models", { role, signal }),
  listStudies: (signal?: AbortSignal) =>
    apiRequest<ImagingStudyItem[]>("/imaging/studies", { role: "doctor", signal }),
  uploadStudy: (patientId: string, clinicalIndication: string, file: File) => {
    const fd = new FormData();
    fd.append("patient_id", patientId);
    fd.append("clinical_indication", clinicalIndication);
    fd.append("file", file);
    return apiRequest<{ study_id: string; file_id: string }>("/imaging/studies", {
      method: "POST",
      body: fd,
      role: "doctor",
    });
  },
  getProtectedImageUrl: (fileId: string, signal?: AbortSignal) =>
    apiFetchBlobUrl(`/imaging/files/${fileId}/content`, "doctor", signal),
  getInferenceOverlayUrl: (jobId: string, signal?: AbortSignal) =>
    apiFetchBlobUrl(`/imaging/jobs/${jobId}/overlay`, "doctor", signal),
  listReleasedImaging: (
    patientId: string,
    role: "doctor" | "patient" = "patient",
    signal?: AbortSignal
  ) =>
    apiRequest<ReleasedImagingReport[]>(
      `/imaging/patient/${patientId}/released`,
      { role, signal }
    ),
  runInference: (body: { study_id: string; file_id: string; model_version_id: string }) =>
    apiRequest<{
      id: string;
      status: string;
      error_message?: string;
      prediction?: InferencePredictionItem;
    }>(
      "/inference/jobs",
      {
        method: "POST",
        body: JSON.stringify(body),
        role: "doctor",
      }
    ),
  reviewPrediction: (
    predictionId: string,
    body: {
      decision: "approved" | "disagreed" | "needs_further_study";
      review_notes: string;
      released_to_patient: boolean;
    }
  ) =>
    apiRequest<{ review_id: string; decision: string; released_to_patient: boolean }>(
      `/inference/predictions/${predictionId}/review`,
      {
        method: "POST",
        body: JSON.stringify(body),
        role: "doctor",
      }
    ),
  getDoctorCommandCentre: (signal?: AbortSignal) =>
    apiRequest<RecoveryCommandResponse>("/recovery/doctor/command-centre", {
      role: "doctor",
      signal,
    }),
  actOnAlert: (
    alertId: string,
    action: "acknowledge" | "escalate" | "resolve",
    notes: string
  ) =>
    apiRequest<{ id: string; status: string }>(
      `/clinical-alerts/${alertId}/${action}`,
      {
        method: "POST",
        body: JSON.stringify({ notes }),
        role: "doctor",
      }
    ),
  listRules: (role: "doctor" | "admin" = "doctor", signal?: AbortSignal) =>
    apiRequest<ClinicalRuleItem[]>("/clinical-alerts/rules", { role, signal }),
  listProgrammes: (role: "doctor" | "patient" | "admin", signal?: AbortSignal) =>
    apiRequest<
      {
        id: string;
        patient_id: string;
        protocol_name: string;
        monitoring_instructions: string;
        start_date?: string;
        expected_end_date?: string;
        status: string;
      }[]
    >("/recovery/programmes", { role, signal }),
  createRecoveryProgramme: (body: {
    patient_id: string;
    protocol_name: string;
    start_date: string;
    expected_end_date: string;
    checkin_frequency_hours?: number;
    monitoring_instructions: string;
  }) =>
    apiRequest<{ id: string; protocol_name: string; status: string }>(
      "/recovery/programmes",
      {
        method: "POST",
        body: JSON.stringify(body),
        role: "doctor",
      }
    ),
  getTimeline: (
    patientId: string,
    role: "doctor" | "patient",
    signal?: AbortSignal
  ) =>
    apiRequest<TimelineResponse>(`/recovery/patients/${patientId}/timeline`, {
      role,
      signal,
    }),
  submitCheckIn: (body: {
    programme_id: string;
    pain_score: number;
    fatigue_score: number;
    temperature_c?: number;
    spo2_percent?: number;
    heart_rate_bpm?: number;
    medication_taken: boolean;
    wound_status: string;
    notes?: string;
  }) =>
    apiRequest<{ id: string; alerts_triggered: number }>("/recovery/checkins", {
      method: "POST",
      body: JSON.stringify(body),
      role: "patient",
    }),
  createCarePlan: (body: {
    patient_id: string;
    programme_id?: string | null;
    title: string;
    wound_care: string;
    diet_instructions: string;
    activity_restrictions: string;
    exercise_plan: string;
    rest_guidance: string;
    tasks: {
      task_type: "medication" | "wound" | "diet" | "activity" | "exercise" | "rest" | "followup";
      title_en: string;
      instructions_en: string;
      schedule_label: string;
    }[];
  }) =>
    apiRequest<{ id: string; title: string; status: string }>("/care-plans", {
      method: "POST",
      body: JSON.stringify(body),
      role: "doctor",
    }),
  getCarePlans: (
    patientId: string,
    role: "doctor" | "patient",
    signal?: AbortSignal
  ) => apiRequest<CarePlanItem[]>(`/care-plans/patient/${patientId}`, { role, signal }),
  toggleCareTask: (taskId: string) =>
    apiRequest<{ id: string; is_completed_today: boolean }>(
      `/care-plans/tasks/${taskId}/toggle`,
      { method: "POST", role: "patient" }
    ),
  sendAssistantMessage: (body: {
    locale: SupportedLocale;
    input_mode: "text" | "voice";
    transcript: string;
  }) =>
    apiRequest<AssistantMessageResponse>("/assistant/message", {
      method: "POST",
      body: JSON.stringify(body),
      role: "patient",
    }),
  confirmAssistantCheckIn: (body: {
    locale: SupportedLocale;
    pain_score: number;
    symptom_note: string;
  }) =>
    apiRequest<{ status: string; checkin_id: string; alerts_triggered: number }>(
      "/assistant/confirm",
      {
        method: "POST",
        body: JSON.stringify(body),
        role: "patient",
      }
    ),
  runDueAutomation: () =>
    apiRequest<{ reminders_dispatched: number; external_channels: string }>(
      "/automation/run-due",
      { method: "POST", role: "admin" }
    ),
  listAutomationJobs: (signal?: AbortSignal) =>
    apiRequest<
      {
        id: string;
        job_type: string;
        status: string;
        summary: string;
        executed_at: string;
      }[]
    >("/automation/jobs", { role: "admin", signal }),
  getAnalyticsOverview: (signal?: AbortSignal) =>
    apiRequest<AnalyticsOverviewResponse>("/analytics/overview", {
      role: "admin",
      signal,
    }),
  getFhirBundle: (patientId: string, signal?: AbortSignal) =>
    apiRequest<Record<string, unknown>>(
      `/interop/fhir/patient/${patientId}/bundle`,
      {
        role: "doctor",
        signal,
      }
    ),
};
