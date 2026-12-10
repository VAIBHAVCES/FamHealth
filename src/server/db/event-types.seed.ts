import type { EventTypeUi } from "./schema";

export type SeedEventType = {
  key: string;
  version: number;
  label: string;
  schema: Record<string, unknown>;
  ui: EventTypeUi;
};

/**
 * Built-in event types. Adding a new kind of record = adding an entry here (or a row in
 * `event_type` directly). No table changes needed. Schemas evolve additively; a breaking
 * change gets a new version.
 */
export const BUILTIN_EVENT_TYPES: SeedEventType[] = [
  {
    key: "sugar_reading",
    version: 1,
    label: "Blood sugar",
    schema: {
      type: "object",
      additionalProperties: false,
      required: ["value", "context"],
      properties: {
        value: { type: "number", minimum: 10, maximum: 1000, title: "Reading" },
        unit: { type: "string", enum: ["mg/dL", "mmol/L"], default: "mg/dL", title: "Unit" },
        context: {
          type: "string",
          enum: ["fasting", "post_meal", "random", "bedtime"],
          title: "When",
        },
      },
    },
    ui: {
      color: "#dc2626",
      icon: "droplet",
      titleTemplate: "Sugar {value} {unit}",
      fields: ["value", "context", "unit"],
      observations: [
        { code: "glucose", valueField: "value", unitField: "unit", defaultUnit: "mg/dL", contextField: "context" },
      ],
    },
  },
  {
    key: "doctor_visit",
    version: 1,
    label: "Doctor visit",
    schema: {
      type: "object",
      additionalProperties: false,
      properties: {
        doctor: { type: "string", maxLength: 200, title: "Doctor" },
        specialty: { type: "string", maxLength: 200, title: "Specialty" },
        hospital: { type: "string", maxLength: 200, title: "Hospital or clinic" },
        reason: { type: "string", maxLength: 2000, title: "Reason for visit" },
        diagnosis: { type: "string", maxLength: 2000, title: "Diagnosis" },
        advice: { type: "string", maxLength: 5000, title: "Advice" },
        followUpOn: { type: "string", format: "date", title: "Next visit" },
        fee: { type: "number", minimum: 0, title: "Consultation fee (INR)" },
        medicines: {
          type: "array",
          title: "Medicines prescribed",
          maxItems: 50,
          items: {
            type: "object",
            additionalProperties: false,
            required: ["name"],
            properties: {
              name: { type: "string", minLength: 1, maxLength: 200, title: "Medicine" },
              strength: { type: "string", maxLength: 100, title: "Strength" },
              dose: { type: "string", maxLength: 100, title: "Dose (e.g. 1-0-1)" },
              timing: {
                type: "string",
                enum: ["before_food", "after_food", "with_food", "empty_stomach", "bedtime", "as_needed"],
                title: "Timing",
              },
              durationDays: { type: "integer", minimum: 0, maximum: 3650, title: "Days" },
              purpose: { type: "string", maxLength: 100, title: "For (e.g. BP, diabetes)" },
            },
          },
        },
      },
    },
    ui: {
      color: "#2563eb",
      icon: "stethoscope",
      titleTemplate: "Visit: {doctor}",
      fields: ["doctor", "specialty", "hospital", "reason", "diagnosis", "advice", "followUpOn", "fee", "medicines"],
    },
  },
  {
    key: "bill",
    version: 1,
    label: "Bill",
    schema: {
      type: "object",
      additionalProperties: false,
      required: ["amount"],
      properties: {
        vendor: { type: "string", maxLength: 200, title: "Paid to" },
        category: {
          type: "string",
          enum: ["consultation", "pharmacy", "lab", "hospital", "other"],
          title: "Category",
        },
        amount: { type: "number", minimum: 0, title: "Amount (INR)" },
      },
    },
    ui: {
      color: "#16a34a",
      icon: "receipt",
      titleTemplate: "Bill ₹{amount} {vendor}",
      fields: ["amount", "vendor", "category"],
    },
  },
  {
    key: "note",
    version: 1,
    label: "Note",
    schema: {
      type: "object",
      additionalProperties: false,
      properties: { text: { type: "string", maxLength: 5000, title: "Note" } },
    },
    ui: { color: "#6b7280", icon: "note", titleTemplate: "Note", fields: ["text"] },
  },
];
