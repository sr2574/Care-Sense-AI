"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Eye, ScanSearch, Upload } from "lucide-react";

import { BrainViewer3D } from "@/components/medical/brain-viewer-3d";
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
import { ApiClientError } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import { type ImagingStudyItem, platformApi } from "./api";

function ProtectedStudyImage({
  fileId,
  alt,
}: {
  fileId: string;
  alt: string;
}) {
  const [blobUrl, setBlobUrl] = React.useState<string | null>(null);
  const [error, setError] = React.useState(false);

  React.useEffect(() => {
    const controller = new AbortController();
    let createdUrl: string | null = null;

    platformApi
      .getProtectedImageUrl(fileId, controller.signal)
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
  }, [fileId]);

  if (error) {
    return (
      <div className="flex h-48 items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground">
        Unable to load private study image preview.
      </div>
    );
  }
  if (!blobUrl) {
    return (
      <div className="flex h-48 items-center justify-center rounded-md border bg-muted/40 text-xs text-muted-foreground">
        Decrypting private MRI study preview...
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

export function MriLabPanel({ patientId }: { patientId: string }) {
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
      models.flatMap((m) =>
        m.versions.map((v) => ({
          ...v,
          modelName: m.display_name,
        }))
      ),
    [models]
  );
  const activeVersionId =
    selectedModelVersionId || allVersions[0]?.id || "";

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
      const msg = err instanceof ApiClientError || err instanceof Error
        ? err.message
        : "Upload failed.";
      setFeedback(msg);
      pushToast({ tone: "error", title: "Upload blocked", description: msg });
    },
  });

  const inferenceMutation = useMutation({
    mutationFn: platformApi.runInference,
    onSuccess: (res) => {
      const msg = res.error_message ?? `Inference status: ${res.status}`;
      setFeedback(msg);
      pushToast({
        tone: res.status.includes("blocked") ? "info" : "success",
        title: "Inference pipeline update",
        description: msg,
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.platform("doctor").studies(),
      });
    },
  });

  const studies = studiesQuery.data ?? [];
  const patientStudies = patientId
    ? studies.filter((s) => s.patient_id === patientId)
    : studies;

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
              Private MRI study upload, model registry verification, and clinician review gate.
            </CardDescription>
          </div>
          <StatusPill
            tone={
              allVersions.some((v) => v.status === "active")
                ? "stable"
                : "warning"
            }
            label={
              allVersions.some((v) => v.status === "active")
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
            Live inference stays safely blocked until trained model weights and preprocessing parity config are supplied.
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
            <div className="space-y-2">
              {patientStudies.map((study) => {
                const file = study.files[0];
                const latestJob = study.inference_jobs[0];
                return (
                  <div
                    key={study.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-xs"
                  >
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
                          Run AI Analysis
                        </Button>
                      )}
                    </div>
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
          {previewStudy?.files[0] && (
            <div className="space-y-3 text-xs">
              <ProtectedStudyImage
                key={previewStudy.files[0].id}
                fileId={previewStudy.files[0].id}
                alt={`MRI study preview for ${previewStudy.clinical_indication}`}
              />
              <div className="rounded-md border bg-muted/40 p-2.5 text-muted-foreground">
                <p>
                  SHA-256:{" "}
                  <span className="font-mono break-all">
                    {previewStudy.files[0].sha256_checksum}
                  </span>
                </p>
                <p className="mt-1 font-medium text-foreground">
                  {previewStudy.disclaimer}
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
