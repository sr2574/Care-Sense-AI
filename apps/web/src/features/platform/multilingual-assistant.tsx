"use client";

import * as React from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Mic, MicOff, Send, Volume2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { type SupportedLocale } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import { type AssistantMessageResponse, platformApi } from "./api";

interface ChatTurn {
  role: "user" | "assistant";
  text: string;
  emergency?: boolean;
}

export function MultilingualAssistantPanel({ patientId }: { patientId?: string }) {
  const defaultLocale = useLocale() as SupportedLocale;
  const t = useTranslations("assistant");
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const [assistantLocale, setAssistantLocale] =
    React.useState<SupportedLocale>(defaultLocale);
  const [transcript, setTranscript] = React.useState("");
  const [recording, setRecording] = React.useState(false);
  const [turns, setTurns] = React.useState<ChatTurn[]>([]);
  const [pendingAction, setPendingAction] = React.useState<
    AssistantMessageResponse["pending_action"] | null
  >(null);

  const sendMutation = useMutation({
    mutationFn: (mode: "text" | "voice") =>
      platformApi.sendAssistantMessage({
        locale: assistantLocale,
        input_mode: mode,
        transcript,
      }),
    onSuccess: (res) => {
      setTurns((prev) => [
        ...prev,
        { role: "user", text: transcript },
        { role: "assistant", text: res.reply, emergency: res.emergency },
      ]);
      setTranscript("");
      setPendingAction(res.requires_confirmation ? res.pending_action ?? null : null);
    },
    onError: () => {
      pushToast({
        tone: "error",
        title: "Assistant error",
        description: "Could not deliver message to assistant service.",
      });
    },
  });

  const confirmMutation = useMutation({
    mutationFn: () => {
      if (!pendingAction) throw new Error("No pending action");
      return platformApi.confirmAssistantCheckIn({
        locale: assistantLocale,
        pain_score: pendingAction.pain_score,
        symptom_note: pendingAction.symptom_note,
      });
    },
    onSuccess: (res) => {
      setPendingAction(null);
      setTurns((prev) => [
        ...prev,
        {
          role: "assistant",
          text: `Saved recovery check-in (${res.alerts_triggered} alert(s) triggered).`,
        },
      ]);
      pushToast({
        tone: "success",
        title: t("confirmSave"),
        description: `${res.alerts_triggered} alert(s) notified.`,
      });
      if (patientId) {
        queryClient.invalidateQueries({
          queryKey: queryKeys.platform("patient").timeline(patientId),
        });
      }
    },
  });

  function startBrowserVoice() {
    type SpeechWindow = Window & {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        onerror: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: SpeechWindow["SpeechRecognition"];
    };
    const w = window as SpeechWindow;
    const Recognition = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Recognition) {
      setTurns((prev) => [
        ...prev,
        {
          role: "assistant",
          text: t("voiceUnsupported"),
        },
      ]);
      return;
    }

    const langMap: Record<SupportedLocale, string> = {
      en: "en-IN",
      hi: "hi-IN",
      bn: "bn-IN",
    };
    const rec = new Recognition();
    rec.lang = langMap[assistantLocale];
    rec.interimResults = false;
    setRecording(true);
    rec.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript;
      if (spoken) setTranscript(spoken);
    };
    rec.onend = () => setRecording(false);
    rec.onerror = () => setRecording(false);
    rec.start();
  }

  function speakText(text: string) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }
    const langMap: Record<SupportedLocale, string> = {
      en: "en-IN",
      hi: "hi-IN",
      bn: "bn-IN",
    };
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = langMap[assistantLocale];
    window.speechSynthesis.speak(utterance);
  }

  const quickChips = [
    t("quickAppointments"),
    t("quickMedications"),
    t("quickCareTasks"),
    t("quickSymptom"),
  ];

  return (
    <Card id="assistant">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>{t("title")}</CardTitle>
            <CardDescription>{t("subtitle")}</CardDescription>
          </div>
          <div className="flex items-center gap-2">
            {recording && <StatusPill tone="critical" label={t("listening")} />}
            <select
              aria-label="Assistant language"
              value={assistantLocale}
              onChange={(e) => setAssistantLocale(e.target.value as SupportedLocale)}
              className="h-10 rounded-md border bg-card px-2.5 text-xs font-medium"
            >
              <option value="en">English</option>
              <option value="hi">हिन्दी</option>
              <option value="bn">বাংলা</option>
            </select>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {quickChips.map((chip) => (
            <Button
              key={chip}
              type="button"
              size="touch"
              variant="outline"
              onClick={() => setTranscript(chip)}
            >
              {chip}
            </Button>
          ))}
        </div>

        <div className="max-h-60 space-y-2 overflow-y-auto rounded-md border bg-muted/20 p-3 text-sm">
          {turns.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t("emptyThread")}</p>
          ) : (
            turns.map((turn, idx) => (
              <div
                key={idx}
                className={
                  turn.role === "user"
                    ? "ml-auto max-w-[85%] rounded-md bg-primary px-3 py-2 text-primary-foreground"
                    : "flex items-start justify-between gap-2 rounded-md border bg-card px-3 py-2 text-card-foreground"
                }
              >
                <div className="space-y-1">
                  {turn.emergency && (
                    <p className="text-xs font-bold text-destructive">
                      EMERGENCY GUIDANCE (112 / 108)
                    </p>
                  )}
                  <p className="whitespace-pre-wrap">{turn.text}</p>
                </div>
                {turn.role === "assistant" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label={t("speakReply")}
                    onClick={() => speakText(turn.text)}
                  >
                    <Volume2 className="size-4" aria-hidden="true" />
                  </Button>
                )}
              </div>
            ))
          )}
        </div>

        {pendingAction && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-xs dark:border-amber-900 dark:bg-amber-950/60">
            <span>
              {t("confirmPrompt")} Pain {pendingAction.pain_score}/10 — &ldquo;
              {pendingAction.symptom_note}&rdquo;
            </span>
            <Button
              type="button"
              size="touch"
              disabled={confirmMutation.isPending}
              onClick={() => confirmMutation.mutate()}
            >
              {t("confirmSave")}
            </Button>
          </div>
        )}

        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (transcript.trim()) sendMutation.mutate("text");
          }}
        >
          <Button
            type="button"
            variant={recording ? "destructive" : "outline"}
            size="icon"
            className="size-11 shrink-0"
            aria-label={recording ? t("stopVoice") : t("startVoice")}
            onClick={() => (recording ? setRecording(false) : startBrowserVoice())}
          >
            {recording ? <MicOff /> : <Mic />}
          </Button>
          <Input
            aria-label="Editable voice transcript"
            placeholder={t("inputPlaceholder")}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            className="min-w-48 flex-1"
          />
          <Button
            type="submit"
            size="touch"
            disabled={!transcript.trim() || sendMutation.isPending}
          >
            <Send className="size-4" aria-hidden="true" />
            <span>{sendMutation.isPending ? t("thinking") : t("send")}</span>
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
