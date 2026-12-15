"use client";

import * as React from "react";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedOverride = false;
let listenersAttached = false;
const subscribers = new Set<() => void>();

function notify() {
  subscribers.forEach((cb) => cb());
}

export function initPwaInstallListeners() {
  if (typeof window === "undefined" || listenersAttached) return;
  listenersAttached = true;

  window.addEventListener("beforeinstallprompt", (event: Event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notify();
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    installedOverride = true;
    notify();
  });

  if (typeof window.matchMedia === "function") {
    const mq = window.matchMedia("(display-mode: standalone)");
    mq.addEventListener("change", notify);
  }
}

function subscribe(callback: () => void) {
  initPwaInstallListeners();
  subscribers.add(callback);
  return () => {
    subscribers.delete(callback);
  };
}

function getIsStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    installedOverride ||
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function getHasPrompt(): boolean {
  return deferredPrompt !== null;
}

export async function triggerPwaInstallPrompt(): Promise<"accepted" | "dismissed" | "unavailable"> {
  if (!deferredPrompt) return "unavailable";
  const promptEvent = deferredPrompt;
  deferredPrompt = null;
  notify();
  await promptEvent.prompt();
  const choice = await promptEvent.userChoice;
  if (choice.outcome === "accepted") {
    installedOverride = true;
    notify();
  }
  return choice.outcome;
}

export function usePwaInstall() {
  const installed = React.useSyncExternalStore(subscribe, getIsStandalone, () => false);
  const canPrompt = React.useSyncExternalStore(subscribe, getHasPrompt, () => false);
  return { installed, canPrompt, triggerInstall: triggerPwaInstallPrompt };
}
