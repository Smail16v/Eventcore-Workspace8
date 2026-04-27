# AUTHORITATIVE MEAN LOGIC AND RULES
## Eventcore Intelligence Hub V2 - Protocol AI Schema Processor Edition

**Document Date:** January 2026 (Refactored)
**Status:** Initialization-Time Deterministic Logic
**Architecture:** Protocol AI Schema Processor

---

## 1. ARCHITECTURE CHANGE: INITIALIZATION-TIME PROCESSING

The system no longer calculates protocols or weights "on the fly" during dashboard rendering. Instead, all statistical logic is determined **ONCE** during project initialization (Schema Upload).

### The "Protocol AI Schema Processor" Workflow:
1.  **Trigger:** User uploads a Schema CSV in ProjectModal.
2.  **Batching:** Questions are processed in batches of 10.
3.  **Sense Check:** AI determines if an average is meaningful (Protocol: `none` vs `scale/monetary/nps/etc`).
4.  **Weighting:** AI assigns weights to every option based on strict rules (+5 Age, 1.2x Upper Open-End).
5.  **Persistence:** The resulting `meansTable` JSON is saved to Firestore within the Project document.
6.  **Runtime:** The dashboard `QuestionCard` simply looks up `meansTable[QuestionID]` to perform deterministic math.

---

## 2. UNIVERSAL WEIGHT EXTRACTION RULES (Enforced by AI Processor)

These rules are applied by the AI during the initialization phase.

### Rule A: Midpoint Logic (Closed Ranges)
**Formula:** (Min + Max) / 2
- "$101 - $250" → **$175.50**
- "4 to 7 years" → **5.5 years**

### Rule B: The 1.2 Multiplier (Upper Open-Ends)
**Formula:** Boundary × 1.2
- "Over $200" → **240**
- "6 or more" → **7.2**

**Age Exception:** Boundary + 5
- "65 or over" → **70 years**

### Rule C: The 0.8 Multiplier (Lower Open-Ends)
**Formula:** Boundary × 0.8
- "Under $30,000" → **24,000**

### Rule D: Fixed Numeric Mapping
- "Zero" / "None" → **0**
- "One" → **1**

### Rule E: NPS Bucketing
- **Promoters:** Options mapped to 9 or 10.
- **Passives:** Options mapped to 7 or 8.
- **Detractors:** Options mapped to 0 through 6.

---

## 3. AGGREGATION ENGINE (Deterministic Runtime)

The dashboard uses a simplified, high-performance engine (`calculateMean` in `analytics.ts`) that relies entirely on the stored `meansTable`.

### Global Precision Rule
**ALL** mean calculations are forced to **2 decimal places** (e.g., 3.80, $15.50).

### Multi-Choice Logic (The "Tick" Rule)
For Multi-Select questions, every selected option counts as an independent observation for the mean.
- **Numerator:** Sum(Count of Option × Weight of Option)
- **Denominator:** Sum(Count of ALL selected ticks)

### Matrix Logic (Inheritance)
Sub-rows (e.g., `Q1_1`) inherit the protocol and weights from the parent Question ID (`Q1`) if not explicitly defined.

---

## 4. PROTOCOL DEFINITIONS

| Protocol | Triggers | Rules |
| :--- | :--- | :--- |
| **monetary** | Spend, Income, Cost | Format as Currency ($), 2 decimals. |
| **age** | Age, Years Old | apply +5 rule for upper open-ends. |
| **demographic** | Distance, Time, Count | Standard 1.2x/0.8x rules. |
| **nps** | "Recommend", 0-10 Scale | **Score = (Promoters % - Detractors %)**. <br> Promoters: 9-10 <br> Passives: 7-8 <br> Detractors: 0-6 |
| **scale** | Likert, Agreement | Map ordinal options 1..N. |
| **none** | Gender, Region, Yes/No | **No Mean Calculated.** |

---

## 5. VERIFICATION REFERENCE

| Question | Type | Baseline (V1) | V2 Target |
| :--- | :--- | :--- | :--- |
| **Q17** (Party Size) | Demographic | 3.8 | **3.80** |
| **Q22** (NPS) | NPS | - | **+68** (Calculated via NPS Formula) |
| **Q25** (Satisfaction) | Scale | 3.4 | **3.40** |
| **Q27** (Travel Time) | Demographic | 40.5 | **40.50** |
| **Q55** (Years Attended) | Demographic | 10.0 | **9.97** (Exact weight precision) |

---

**END OF DOCUMENT**