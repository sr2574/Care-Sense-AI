# CARE-SENSE AI — Role-Specific User Journeys & Navigation Maps

## 1. Hospital Administrator (`/admin`)
- **Primary Flow:** Operational KPI Strip (Patients, Bed Occupancy, Recovery/Alerts, Billing Totals) → Analytics Chart/Table Toggle → Department Creation → Staff Directory & Clinical Rules Governance → Automation Job Runner (`Run Due Check-In Reminders`) → Timestamped Audit Trail Table.
- **Navigation Map:** Overview (`#overview`) · Departments & Staff (`#departments`) · Automation & Reminders (`#automation`) · Audit Trail (`#audit`).

## 2. Doctor (`/doctor`)
- **Primary Flow:** Active Patient Selector / `⌘K` Quick Jump → **Persistent Patient Banner** (MRN, DOB, Blood Group, **Allergies**) → **40/60 Split Clinical Desk** (Left: Longitudinal EMR, Diagnoses, Encounters, SOAP Versions, Admissions, Prescriptions; Right: Record Encounter / SOAP / Multi-item Rx + Care Plan Authoring + FHIR R4 Export) → **Brain Tumour AI Lab** (Private Study Upload + Preview + Model Registry + Preliminary Disclaimer) → **Recovery Command Centre** (Click patient to sync context, triage Alerts with Acknowledge/Escalate/Resolve notes, Vital & Pain Trends).
- **Navigation Map:** Overview (`#overview`) · Patients & EMR (`#patients`) · Consultations & Care Plans (`#care-plans`) · MRI AI Lab (`#mri-lab`) · Recovery Command (`#recovery`).

## 3. Receptionist (`/receptionist`)
- **Primary Flow:** Front-Desk KPIs → Fast Patient Registration (with Blood Group & MRN) → Debounced Patient Directory Table (1-click Quick Select into Appointment / Queue / Invoice) → Appointment Booking (Date/Time + Duration Picker + Conflict Handling + Upcoming List with Cancel Confirmation) → Live Waiting Queue Board (Token `#1`, `#2`...) → Ward/Bed Availability + Patient Admission/Bed Assignment → Create Invoice & Record Payment (`UPI`/`Cash`/`Card`/`Bank` + Confirmation + Printable Receipt).
- **Privacy Boundary:** Clinical SOAP notes, diagnoses, MRI files, and recovery symptom notes remain strictly inaccessible (`403`).

## 4. Patient (`/patient` — Mobile-First, Elderly-Accessible, EN/HI/BN)
- **Primary Flow:** Calm Localized Welcome & MRN Card → Today's Care Plan & Tap-to-Complete Daily Tasks (in English / हिन्दी / বাংলা) → Daily Recovery Check-In (Tactile `0–10` Pain Buttons, Fatigue, Wound Status, Vitals, Medication Confirmation — zero false-normal defaults!) → Personal Recovery Trend & Clinician-Released Reports → Upcoming Appointments (with Cancel Confirmation) & Doctor-Approved Prescriptions (Printable) → Multilingual Voice & Text Assistant (with TTS replay & `112/108` Emergency Bypass).
