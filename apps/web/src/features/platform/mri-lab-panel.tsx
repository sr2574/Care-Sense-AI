"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CheckCircle2, Eye, ScanSearch, Sparkles, Upload } from "lucide-react";

import { BrainViewer3D } from "@/components/medical/brain-viewer-3d";
import { PdfExportButton } from "@/components/shared/pdf-export-button";
import { QueryStateView } from "@/components/shared/query-state";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import { hmsApi, type PatientRecord } from "@/features/hms/api";
import { exportMriStudyReportPdf } from "@/features/reports/pdf-exporters";
import { ApiClientError } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import {
  type ImagingStudyItem,
  type InferencePredictionItem,
  type PredictionReviewItem,
  platformApi,
} from "./api";

const CLASS_ORDER = ["glioma", "meningioma", "no_tumor", "pituitary"] as const;

function ProtectedBlobImage({
  fetchUrl,
  alt,
  loadingText,
  errorText,
}: {
  fetchUrl: (signal: AbortSignal) => Promise<string>;
  alt: string;
  loadingText: string;
  errorText: string;
}) {
  const [blobUrl, setBlobUrl] = React.useState<string | null>(null);
  const [error, setError] = React.useState(false);

  React.useEffect(() => {
    const controller = new AbortController();
    let createdUrl: string | null = null;

    fetchUrl(controller.signal)
      .then((url) => {
        createdUrl = url;
        setError(false);
        setBlobUrl(url);
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setError(true);
        }
      });

    return () => {
      controller.abort();
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [fetchUrl]);

  if (error) {
    return (
      <div className="flex h-48 items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground">
        {errorText}
      </div>
    );
  }
  if (!blobUrl) {
    return (
      <div className="flex h-48 items-center justify-center rounded-md border bg-muted/40 text-xs text-muted-foreground">
        {loadingText}
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-md border bg-black/90 p-2 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={blobUrl}
        alt={alt}
        className="mx-auto max-h-72 rounded object-contain"
      />
    </div>
  );
}

function PredictionResultCard({
  jobId,
  prediction,
  review,
  onReviewed,
}: {
  jobId: string;
  prediction: InferencePredictionItem;
  review: PredictionReviewItem | null | undefined;
  onReviewed: () => void;
}) {
  const { pushToast } = useToast();
  const [decision, setDecision] = React.useState<
    "approved" | "disagreed" | "needs_further_study"
  >(review?.decision ?? "approved");
  const [notes, setNotes] = React.useState(
    review?.review_notes ??
      "Reviewed trained EfficientNet-B3 classification and U-Net mask overlay alongside patient MRI."
  );
  const [releaseToPatient, setReleaseToPatient] = React.useState(
    review?.released_to_patient ?? false
  );

  const reviewMutation = useMutation({
    mutationFn: () =>
      platformApi.reviewPrediction(prediction.id, {
        decision,
        review_notes: notes,
        released_to_patient: releaseToPatient,
      }),
    onSuccess: (res) => {
      pushToast({
        tone: "success",
        title: "Clinician review saved",
        description: `Decision: ${res.decision}${res.released_to_patient ? " (released to patient)" : ""}`,
      });
      onReviewed();
    },
    onError: (err) => {
      const msg =
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : "Failed to save clinician review.";
      pushToast({ tone: "error", title: "Review failed", description: msg });
    },
  });

  const payload = prediction.probabilities ?? {};
  const scores = payload.scores ?? {};
  const confidence = typeof payload.confidence === "number" ? payload.confidence : 0;
  const displayLabel =
    payload.display_label ??
    prediction.predicted_class?.toUpperCase() ??
    "UNCLASSIFIED";
  const aiEval = payload.ai_evaluation;

  const orderedClasses = Object.keys(scores).length
    ? [
        ...CLASS_ORDER.filter((c) => c in scores),
        ...Object.keys(scores).filter(
          (c) => !CLASS_ORDER.includes(c as (typeof CLASS_ORDER)[number])
        ),
      ]
    : [...CLASS_ORDER];

  return (
    <div className="mt-3 space-y-3 rounded-md border bg-muted/20 p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill
            tone={payload.tumor_detected ? "warning" : "stable"}
            label={
              payload.tumor_detected
                ? `TUMOR DETECTED · ${displayLabel}`
                : `NO TUMOR · ${displayLabel}`
            }
          />
          <span className="font-semibold tabular-nums">
            Confidence: {(confidence * 100).toFixed(1)}%
          </span>
          {typeof payload.estimated_volume_cm3 === "number" && (
            <span className="text-muted-foreground tabular-nums">
              U-Net Est. Volume: ~{payload.estimated_volume_cm3.toFixed(2)} cm³
            </span>
          )}
        </div>
        {review && (
          <StatusPill
            tone={review.decision === "approved" ? "stable" : "info"}
            label={`Reviewed: ${review.decision}${review.released_to_patient ? " · Released" : ""}`}
          />
        )}
      </div>

      {payload.conflict_detected && (
        <div className="rounded border border-amber-300 bg-amber-50 p-2 text-amber-900 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200">
          <strong>Model Conflict Notice:</strong> U-Net segmentation detected a lesion mask while the 2D classifier leaned toward <code>no_tumor</code>. Inspect T1 contrast-enhanced slices before concluding.
        </div>
      )}

      {orderedClasses.length > 0 && Object.keys(scores).length > 0 && (
        <div className="space-y-1.5">
          <p className="font-semibold text-muted-foreground uppercase tracking-wide text-[11px]">
            Trained Classifier Probabilities (EfficientNet-B3 4-Class)
          </p>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {orderedClasses.map((cls) => {
              const pct = Math.max(0, Math.min(100, (scores[cls] ?? 0) * 100));
              const isPred = cls === prediction.predicted_class;
              return (
                <div key={cls} className="space-y-1">
                  <div className="flex items-center justify-between tabular-nums">
                    <span className={isPred ? "font-semibold" : "text-muted-foreground"}>
                      {cls}
                    </span>
                    <span className={isPred ? "font-semibold" : "text-muted-foreground"}>
                      {pct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={isPred ? "h-full bg-primary" : "h-full bg-muted-foreground/40"}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <p className="text-muted-foreground">{prediction.uncertainty_note}</p>

      {aiEval && (
        <div className="space-y-2 rounded-md border bg-card p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Sparkles className="size-3.5 text-primary" aria-hidden="true" />
              <span>AI Clinical Evaluation (Grounded on Trained Models)</span>
            </span>
            <span className="font-mono text-[11px] text-muted-foreground">
              {aiEval.provider} · {aiEval.model_used}
            </span>
          </div>
          <p>{aiEval.summary}</p>
          {aiEval.classification_assessment && (
            <p className="text-muted-foreground">
              <strong className="text-foreground">Classification Assessment:</strong>{" "}
              {aiEval.classification_assessment}
            </p>
          )}
          {aiEval.imaging_observations && (
            <p className="text-muted-foreground">
              <strong className="text-foreground">Imaging Observations:</strong>{" "}
              {aiEval.imaging_observations}
            </p>
          )}
          {aiEval.recommended_next_steps?.length > 0 && (
            <div>
              <p className="font-medium">Recommended Clinician Next Steps:</p>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">
                {aiEval.recommended_next_steps.map((step, idx) => (
                  <li key={`${jobId}-step-${idx}`}>{step}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {!review ? (
        <form
          className="space-y-2 rounded-md border bg-background p-2.5"
          onSubmit={(e) => {
            e.preventDefault();
            reviewMutation.mutate();
          }}
        >
          <p className="font-semibold">Clinician Review Gate</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor={`decision-${prediction.id}`} className="text-[11px]">
                Clinician Decision
              </Label>
              <select
                id={`decision-${prediction.id}`}
                value={decision}
                onChange={(e) =>
                  setDecision(
                    e.target.value as "approved" | "disagreed" | "needs_further_study"
                  )
                }
                className="flex h-8 w-full rounded-md border border-input bg-card px-2 text-xs"
              >
                <option value="approved">Approved</option>
                <option value="needs_further_study">Needs Further Study</option>
                <option value="disagreed">Disagreed</option>
              </select>
            </div>
            <label className="flex items-center gap-2 self-end pb-1 text-xs">
              <input
                type="checkbox"
                checked={releaseToPatient}
                onChange={(e) => setReleaseToPatient(e.target.checked)}
              />
              <span>Release summary to patient portal</span>
            </label>
          </div>
          <div className="space-y-1">
            <Label htmlFor={`notes-${prediction.id}`} className="text-[11px]">
              Clinician Notes
            </Label>
            <Input
              id={`notes-${prediction.id}`}
              value={notes}
              minLength={3}
              required
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>
          <Button type="submit" size="sm" disabled={reviewMutation.isPending}>
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
            <span>
              {reviewMutation.isPending ? "Saving review..." : "Submit Clinician Review"}
            </span>
          </Button>
        </form>
      ) : (
        <div className="rounded-md border bg-background p-2.5">
          <p className="font-medium">
            Clinician Sign-Off ({review.decision}):{" "}
            <span className="font-normal text-muted-foreground">{review.review_notes}</span>
          </p>
        </div>
      )}
    </div>
  );
}

export function MriLabPanel({
  patientId,
  patient = null,
  allergies = [],
}: {
  patientId: string;
  patient?: PatientRecord | null;
  allergies?: { id: string; allergen: string; severity: string; reaction: string }[];
}) {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const [indication, setIndication] = React.useState(
    "Post-operative brain MRI follow-up"
  );
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [selectedModelVersionId, setSelectedModelVersionId] = React.useState("");
  const [feedback, setFeedback] = React.useState<string | null>(null);
  const [previewStudy, setPreviewStudy] = React.useState<ImagingStudyItem | null>(
    null
  );

  const modelsQuery = useQuery({
    queryKey: queryKeys.platform("doctor").models(),
    queryFn: ({ signal }) => platformApi.listModels("doctor", signal),
  });
  const studiesQuery = useQuery({
    queryKey: queryKeys.platform("doctor").studies(),
    queryFn: ({ signal }) => platformApi.listStudies(signal),
  });

  const models = React.useMemo(
    () => modelsQuery.data ?? [],
    [modelsQuery.data]
  );
  const allVersions = React.useMemo(
    () =>
      models
        .flatMap((m) =>
          m.versions.map((v) => ({
            ...v,
            modelName: m.display_name,
          }))
        )
        .sort((a, b) => Number(b.status === "active") - Number(a.status === "active")),
    [models]
  );
  const defaultVersion = React.useMemo(
    () => allVersions.find((v) => v.status === "active") ?? allVersions[0],
    [allVersions]
  );
  const activeVersionId = selectedModelVersionId || defaultVersion?.id || "";

  const uploadMutation = useMutation({
    mutationFn: () => {
      if (!selectedFile) throw new Error("Choose a PNG or JPEG MRI file.");
      if (selectedFile.size > 10 * 1024 * 1024) {
        throw new Error("File exceeds the 10 MB imaging upload limit.");
      }
      if (!["image/png", "image/jpeg"].includes(selectedFile.type)) {
        throw new Error("Only verified 2D PNG or JPEG images are accepted.");
      }
      return platformApi.uploadStudy(patientId, indication, selectedFile);
    },
    onSuccess: (res) => {
      setSelectedFile(null);
      const msg = `Study ${res.study_id.slice(0, 8)} uploaded to private storage.`;
      setFeedback(msg);
      pushToast({ tone: "success", title: "MRI study uploaded", description: msg });
      queryClient.invalidateQueries({
        queryKey: queryKeys.platform("doctor").studies(),
      });
    },
    onError: (err) => {
      const msg =
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : "Upload failed.";
      setFeedback(msg);
      pushToast({ tone: "error", title: "Upload blocked", description: msg });
    },
  });

  const inferenceMutation = useMutation({
    mutationFn: platformApi.runInference,
    onSuccess: (res) => {
      const predLabel =
        res.prediction?.probabilities?.display_label ?? res.prediction?.predicted_class;
      const msg =
        res.error_message ??
        (predLabel
          ? `AI Analysis complete: ${predLabel} (awaiting clinician review).`
          : `Inference status: ${res.status}`);
      setFeedback(msg);
      pushToast({
        tone: res.status === "failed" ? "error" : "success",
        title: "Inference pipeline update",
        description: msg,
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.platform("doctor").studies(),
      });
    },
    onError: (err) => {
      const msg =
        err instanceof ApiClientError || err instanceof Error
          ? err.message
          : "Inference failed.";
      setFeedback(msg);
      pushToast({ tone: "error", title: "Inference error", description: msg });
    },
  });

  const studies = studiesQuery.data ?? [];
  const patientStudies = patientId
    ? studies.filter((s) => s.patient_id === patientId)
    : studies;
  const hasActiveModel = allVersions.some((v) => v.status === "active");

  const previewFileId = previewStudy?.files[0]?.id;
  const previewJob = previewStudy?.inference_jobs[0];
  const previewOverlayJobId = previewJob?.prediction?.probabilities?.overlay_available
    ? previewJob.id
    : null;

  const fetchPreviewImage = React.useCallback(
    (signal: AbortSignal) => platformApi.getProtectedImageUrl(previewFileId!, signal),
    [previewFileId]
  );
  const fetchOverlayImage = React.useCallback(
    (signal: AbortSignal) => platformApi.getInferenceOverlayUrl(previewOverlayJobId!, signal),
    [previewOverlayJobId]
  );

  return (
    <div className="space-y-6">
      <BrainViewer3D />

      <Card id="mri-lab">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <ScanSearch className="size-5 text-primary" aria-hidden="true" />
                <span>Brain Tumour Medical AI Lab</span>
              </CardTitle>
              <CardDescription>
                Private MRI study upload, trained PyTorch model classification &amp; U-Net mask, AI clinical evaluation, and clinician review gate.
              </CardDescription>
            </div>
            <StatusPill
              tone={
                modelsQuery.isPending
                  ? "info"
                  : hasActiveModel
                    ? "stable"
                    : "warning"
              }
              label={
                modelsQuery.isPending
                  ? "Checking Model Weights..."
                  : hasActiveModel
                    ? "Verified Weights Ready"
                    : "Awaiting Verified Weights"
              }
            />
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p>
              <strong>
                Preliminary AI-assisted findings. Not a medical diagnosis. Requires qualified clinician review.
              </strong>{" "}
              {modelsQuery.isPending
                ? "Verifying registered Brain Tumour model adapters..."
                : hasActiveModel
                  ? "Trained EfficientNet-B3 classifier, 2D U-Net segmentation, and Gemini clinical evaluation provide decision-support only."
                  : "Live inference stays safely blocked until trained model weights and preprocessing parity config are supplied."}
            </p>
          </div>

          {feedback && (
            <div role="status" className="rounded-md border bg-muted/60 px-3 py-2 text-xs">
              {feedback}
            </div>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-3 rounded-md border p-3.5 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">Registered Model Adapters</h3>
                <span className="text-muted-foreground tabular-nums">
                  {models.length} adapter(s)
                </span>
              </div>
              <QueryStateView
                isLoading={modelsQuery.isPending}
                isError={modelsQuery.isError}
                error={modelsQuery.error}
                isEmpty={models.length === 0}
                emptyMessage="No model adapters registered yet."
                onRetry={() => modelsQuery.refetch()}
              >
                <div className="space-y-3">
                  {models.map((m) => (
                    <div key={m.id} className="space-y-1.5 rounded-md border bg-muted/20 p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-semibold">{m.display_name}</p>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {m.framework}
                        </span>
                      </div>
                      <p className="text-muted-foreground">{m.limitations}</p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {m.versions.map((v) => (
                          <div key={v.id} className="flex flex-wrap items-center gap-1.5">
                            <StatusPill
                              tone={v.status === "active" ? "stable" : "warning"}
                              label={`${v.version} (${v.status})`}
                            />
                            <span className="text-[11px] text-muted-foreground tabular-nums">
                              {v.input_width}x{v.input_height} · {v.artifact_format}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </QueryStateView>

              {allVersions.length > 0 && (
                <div className="space-y-1 pt-1">
                  <Label htmlFor="mri-model-version" className="text-xs">
                    Selected Adapter Version
                  </Label>
                  <select
                    id="mri-model-version"
                    value={activeVersionId}
                    onChange={(e) => setSelectedModelVersionId(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-input bg-card px-2.5 text-xs"
                  >
                    {allVersions.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.modelName} v{v.version} ({v.status})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <form
              className="space-y-3 rounded-md border p-3.5"
              onSubmit={(e) => {
                e.preventDefault();
                if (patientId) uploadMutation.mutate();
              }}
            >
              <h3 className="text-xs font-semibold">Upload 2D MRI Study (PNG/JPEG, max 10 MB)</h3>
              <div className="space-y-1">
                <Label htmlFor="mri-indication">Clinical Indication</Label>
                <Input
                  id="mri-indication"
                  required
                  value={indication}
                  onChange={(e) => setIndication(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="mri-file">MRI Slice File (PNG / JPEG)</Label>
                <Input
                  id="mri-file"
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                />
              </div>
              <Button
                type="submit"
                disabled={!patientId || !selectedFile || uploadMutation.isPending}
              >
                <Upload className="size-4" aria-hidden="true" />
                <span>
                  {uploadMutation.isPending
                    ? "Uploading to private vault..."
                    : "Upload MRI to Private Vault"}
                </span>
              </Button>
            </form>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Uploaded Imaging Studies ({patientStudies.length})
              </h3>
              {studies.length !== patientStudies.length && (
                <span className="text-xs text-muted-foreground">
                  Showing studies for active patient ({studies.length} total hospital-wide)
                </span>
              )}
            </div>
            <QueryStateView
              isLoading={studiesQuery.isPending}
              isError={studiesQuery.isError}
              error={studiesQuery.error}
              isEmpty={patientStudies.length === 0}
              emptyMessage="No MRI studies uploaded for the selected patient yet."
              onRetry={() => studiesQuery.refetch()}
            >
              <div className="space-y-3">
                {patientStudies.map((study) => {
                  const file = study.files[0];
                  const latestJob = study.inference_jobs[0];
                  return (
                    <div
                      key={study.id}
                      className="rounded-md border p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <p className="font-medium">
                            {study.modality} ({study.body_part}) — {study.clinical_indication}
                          </p>
                          <p className="text-muted-foreground tabular-nums">
                            {file
                              ? `${file.width}x${file.height}px (${file.mime_type}) · ${(file.file_size / 1024).toFixed(1)} KB`
                              : "No file attached"}
                            {latestJob ? ` · Job: ${latestJob.status}` : ""}
                          </p>
                          {latestJob?.error_message && (
                            <p className="text-amber-700 dark:text-amber-300">
                              {latestJob.error_message}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <PdfExportButton
                            label="Export MRI PDF"
                            onExport={async () => {
                              const [doctors, resolvedEmr] = await Promise.all([
                                hmsApi.listDoctors("doctor").catch(() => []),
                                patient
                                  ? Promise.resolve(null)
                                  : hmsApi.getPatientEmr(study.patient_id, "doctor").catch(() => null),
                              ]);
                              return exportMriStudyReportPdf({
                                study,
                                patient: patient ?? resolvedEmr?.patient ?? null,
                                allergies: allergies.length > 0 ? allergies : resolvedEmr?.allergies ?? [],
                                doctors,
                              });
                            }}
                          />
                          {file && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setPreviewStudy(study)}
                            >
                              <Eye className="size-3.5" aria-hidden="true" />
                              <span>Inspect Study</span>
                            </Button>
                          )}
                          {file && activeVersionId && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={inferenceMutation.isPending}
                              onClick={() =>
                                inferenceMutation.mutate({
                                  study_id: study.id,
                                  file_id: file.id,
                                  model_version_id: activeVersionId,
                                })
                              }
                            >
                              {inferenceMutation.isPending
                                ? "Evaluating MRI..."
                                : "Run AI Analysis"}
                            </Button>
                          )}
                        </div>
                      </div>

                      {latestJob?.prediction && (
                        <PredictionResultCard
                          jobId={latestJob.id}
                          prediction={latestJob.prediction}
                          review={latestJob.review}
                          onReviewed={() => {
                            queryClient.invalidateQueries({
                              queryKey: queryKeys.platform("doctor").studies(),
                            });
                          }}
                        />
                      )}
                    </div>
                  );
                })}
              </div>
            </QueryStateView>
          </div>
        </CardContent>

        <Dialog
          open={Boolean(previewStudy)}
          onOpenChange={(open) => {
            if (!open) setPreviewStudy(null);
          }}
        >
          <DialogContent
            title="Private Clinician Imaging Preview"
            description={previewStudy?.clinical_indication}
          >
            {previewFileId && (
              <div className="space-y-3 text-xs">
                <div className={previewOverlayJobId ? "grid gap-3 sm:grid-cols-2" : ""}>
                  <div className="space-y-1">
                    <p className="font-medium text-muted-foreground">Uploaded MRI Slice</p>
                    <ProtectedBlobImage
                      key={previewFileId}
                      fetchUrl={fetchPreviewImage}
                      alt={`MRI study preview for ${previewStudy?.clinical_indication ?? "patient"}`}
                      loadingText="Decrypting private MRI study preview..."
                      errorText="Unable to load private study image preview."
                    />
                  </div>
                  {previewOverlayJobId && (
                    <div className="space-y-1">
                      <p className="font-medium text-muted-foreground">
                        U-Net Predicted Tumor Mask (Red)
                      </p>
                      <ProtectedBlobImage
                        key={previewOverlayJobId}
                        fetchUrl={fetchOverlayImage}
                        alt="U-Net red tumor segmentation mask overlay"
                        loadingText="Loading U-Net segmentation overlay..."
                        errorText="Segmentation overlay unavailable."
                      />
                    </div>
                  )}
                </div>
                <div className="rounded-md border bg-muted/40 p-2.5 text-muted-foreground">
                  <p>
                    SHA-256:{" "}
                    <span className="font-mono break-all">
                      {previewStudy?.files[0]?.sha256_checksum}
                    </span>
                  </p>
                  <p className="mt-1 font-medium text-foreground">
                    {previewStudy?.disclaimer}
                  </p>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </Card>
    </div>
  );
}
