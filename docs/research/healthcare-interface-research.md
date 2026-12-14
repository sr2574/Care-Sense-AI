# Healthcare Interface Research Report (Agent 1)

**Platforms Researched:** Epic MyChart ([mychart.org](https://www.mychart.org/)), OpenMRS O3 ([openmrs.org](https://www.openmrs.org/), [o3-docs.openmrs.org](https://o3-docs.openmrs.org/docs/configure-o3/configure-the-patient-chart)), Bahmni ([bahmni.org](https://www.bahmni.org/), [Care View Docs](https://bahmni.atlassian.net/wiki/spaces/BAH/pages/3493081119/Care+View+Dashboard)), OpenEMR ([open-emr.org](https://www.open-emr.org/wiki/index.php/Main_Page)), and Huma ([huma.com](https://huma.com/)).

---

## 1. Key Findings Across Clinical & Patient Workflows

### 1.1 Patient Dashboards & Recovery Monitoring (MyChart + Huma)
- **Strengths:** Action-first home cards ("Today's Care Companion tasks", upcoming appointment countdowns, medication reminders) drive adherence without forcing patients to hunt through menus. Pairing PROs (pain, symptoms) with vitals and traffic-light triage helps clinicians focus on deteriorating cohorts.
- **Limitations:** MyChart's raw lab dumps without plain-language context cause unnecessary patient anxiety; Huma NHS evaluations highlight elderly onboarding drop-off and clinician alert fatigue when thresholds lack acknowledgement/tuning workflows.
- **CARE-SENSE AI Application:** Keep Patient Portal low-density and plain-language in English, Hindi, and Bengali; gate AI imaging reports behind doctor review + plain notes; use large `>=44px` tactile pain/symptom controls without pre-filled normal defaults.

### 1.2 Doctor Charting & Inpatient Workflows (OpenMRS O3 + Bahmni)
- **Strengths:** OpenMRS O3's **persistent Patient Banner** (MRN, age/sex, blood group, **allergies**, active status) prevents wrong-patient or allergy-blind prescribing. Bahmni's **40/60 split-screen Consultation Pad** and **Care View Ward/Bed console** eliminate tab-switching fatigue.
- **Limitations:** Legacy OpenEMR "data blasting" walls and Bahmni AngularJS screens create high cognitive load and fragmented workflows.
- **CARE-SENSE AI Application:** Pin an **Active Patient Banner** (including allergies!) above the Doctor workspace; connect `RecoveryCommandPanel` clicks directly to the active patient context; provide un-hardcoded SOAP + multi-item prescription forms and printable visit/prescription summaries.

### 1.3 Front-Desk & Clinical Governance (OpenEMR + Bahmni)
- **Strengths:** Clear appointment visit lifecycle pills (`Scheduled` → `Checked-In` → `In Consultation` → `Completed`), live OPD token queues, and spatial Ward/Bed occupancy maps speed up reception throughput while maintaining strict separation from clinical SOAP notes.
- **CARE-SENSE AI Application:** Upgrade Receptionist Portal with a real date/time/duration slot picker, live waiting queue token board, interactive bed assignment, and itemized billing with printable receipts.
