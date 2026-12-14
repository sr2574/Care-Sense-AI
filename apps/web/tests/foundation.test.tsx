import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";

import enMessages from "../messages/en.json";
import hiMessages from "../messages/hi.json";
import bnMessages from "../messages/bn.json";
import { AppShell } from "@/components/layout/app-shell";
import { StatusPill } from "@/components/shared/status-pill";
import { MultilingualAssistantPanel } from "@/features/platform/multilingual-assistant";

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
  usePathname: () => "/doctor",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

if (typeof window !== "undefined" && !window.matchMedia) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

function renderWithProviders(
  ui: React.ReactElement,
  locale: "en" | "hi" | "bn" = "en"
) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const messages =
    locale === "hi" ? hiMessages : locale === "bn" ? bnMessages : enMessages;
  return render(
    <QueryClientProvider client={qc}>
      <NextIntlClientProvider locale={locale} messages={messages}>
        {ui}
      </NextIntlClientProvider>
    </QueryClientProvider>
  );
}

describe("CARE-SENSE Phase 1-9 Foundation & Accessibility", () => {
  it("renders accessible StatusPill with text label and passes axe", async () => {
    const { container } = render(
      <StatusPill tone="warning" label="Clinical review required" />
    );
    expect(screen.getByText("Clinical review required")).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("renders MultilingualAssistantPanel accessibly with editable transcript and passes axe", async () => {
    const { container } = renderWithProviders(
      <MultilingualAssistantPanel patientId="pt-1" />,
      "en"
    );
    expect(
      screen.getByLabelText(/editable voice transcript/i)
    ).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("renders login-free AppShell with Role Switcher in EN, HI, BN and passes axe", async () => {
    const { container, rerender } = renderWithProviders(
      <AppShell role="patient" userName="Subhajit Das">
        <h1>Patient Overview</h1>
      </AppShell>,
      "en"
    );
    expect(screen.getByText("Skip to main content")).toBeInTheDocument();
    expect(screen.getByLabelText(/switch workspace role/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /My Recovery Check-In/i })).toHaveAttribute(
      "href",
      "/patient/recovery"
    );
    expect(screen.getByRole("link", { name: /Voice & Text Assistant/i })).toHaveAttribute(
      "href",
      "/patient/assistant"
    );
    expect(await axe(container)).toHaveNoViolations();

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    rerender(
      <QueryClientProvider client={qc}>
        <NextIntlClientProvider locale="hi" messages={hiMessages}>
          <AppShell role="patient" userName="Subhajit Das">
            <h1>रोगी सारांश</h1>
          </AppShell>
        </NextIntlClientProvider>
      </QueryClientProvider>
    );
    expect(screen.getByText("मुख्य सामग्री पर जाएं")).toBeInTheDocument();

    rerender(
      <QueryClientProvider client={qc}>
        <NextIntlClientProvider locale="bn" messages={bnMessages}>
          <AppShell role="patient" userName="Subhajit Das">
            <h1>রোগীর সারসংক্ষেপ</h1>
          </AppShell>
        </NextIntlClientProvider>
      </QueryClientProvider>
    );
    expect(screen.getByText("মূল বিষয়বস্তুতে যান")).toBeInTheDocument();

    fireEvent.click(
      screen.getAllByRole("button", { name: /জরুরি সহায়তা/i })[0]
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
