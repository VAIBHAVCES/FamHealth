"use client";

import type { JsonSchema } from "@/lib/types";
import { humanize } from "@/lib/format";

type Data = Record<string, unknown>;

/**
 * Renders a form from a record type's JSON Schema, so new record types need no new UI code.
 * Supports strings, numbers, enums, dates, long text and arrays of flat objects.
 */
export function SchemaForm({ schema, fields, value, onChange }: { schema: JsonSchema; fields?: string[]; value: Data; onChange: (v: Data) => void }) {
  const props = schema.properties ?? {};
  const order = fields?.length ? fields.filter((f) => props[f]) : Object.keys(props);
  const required = new Set(schema.required ?? []);
  return (
    <div className="space-y-3">
      {order.map((key) => (
        <Field key={key} name={key} schema={props[key]} required={required.has(key)} value={value[key]} onChange={(v) => onChange(setKey(value, key, v))} />
      ))}
    </div>
  );
}

function setKey(obj: Data, key: string, v: unknown): Data {
  const next = { ...obj };
  if (v === undefined || v === "" || (Array.isArray(v) && v.length === 0)) delete next[key];
  else next[key] = v;
  return next;
}

function Field({ name, schema, required, value, onChange }: { name: string; schema: JsonSchema; required: boolean; value: unknown; onChange: (v: unknown) => void }) {
  const label = (schema.title ?? humanize(name)) + (required ? " *" : "");

  if (schema.type === "array" && schema.items?.type === "object") {
    return <ArrayField label={label} schema={schema.items} value={(value as Data[]) ?? []} onChange={onChange} />;
  }
  return (
    <div>
      <label className="label">{label}</label>
      <Input schema={schema} required={required} value={value} onChange={onChange} />
    </div>
  );
}

function Input({ schema, required, value, onChange }: { schema: JsonSchema; required?: boolean; value: unknown; onChange: (v: unknown) => void }) {
  if (schema.enum) {
    return (
      <select className="input" required={required} value={(value as string) ?? (schema.default as string) ?? ""} onChange={(e) => onChange(e.target.value || undefined)}>
        {!schema.default && <option value="">Choose…</option>}
        {schema.enum.map((o) => (
          <option key={o} value={o}>
            {o.includes("/") ? o : humanize(o)}
          </option>
        ))}
      </select>
    );
  }
  if (schema.type === "number" || schema.type === "integer") {
    return (
      <input
        className="input"
        type="number"
        inputMode="decimal"
        step={schema.type === "integer" ? 1 : "any"}
        min={schema.minimum}
        max={schema.maximum}
        required={required}
        value={value === undefined ? "" : String(value)}
        onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
      />
    );
  }
  if (schema.format === "date") {
    return <input className="input" type="date" required={required} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value || undefined)} />;
  }
  if ((schema.maxLength ?? 0) > 500) {
    return <textarea className="input min-h-20" required={required} maxLength={schema.maxLength} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value || undefined)} />;
  }
  return <input className="input" required={required} maxLength={schema.maxLength} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value || undefined)} />;
}

function ArrayField({ label, schema, value, onChange }: { label: string; schema: JsonSchema; value: Data[]; onChange: (v: Data[]) => void }) {
  const props = schema.properties ?? {};
  const keys = Object.keys(props);
  const required = new Set(schema.required ?? []);
  const update = (i: number, key: string, v: unknown) => onChange(value.map((row, j) => (j === i ? setKey(row, key, v) : row)));
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="label mb-0">{label}</span>
        <button type="button" className="text-sm font-medium text-blue-700" onClick={() => onChange([...value, {}])}>
          + Add
        </button>
      </div>
      {value.length === 0 && <p className="text-sm text-gray-500">None added.</p>}
      <div className="space-y-2">
        {value.map((row, i) => (
          <div key={i} className="rounded-lg border border-gray-200 bg-gray-50 p-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {keys.map((k) => (
                <div key={k} className={k === keys[0] ? "col-span-2 sm:col-span-3" : ""}>
                  <label className="mb-0.5 block text-xs text-gray-600">
                    {(props[k].title ?? humanize(k)) + (required.has(k) ? " *" : "")}
                  </label>
                  <Input schema={props[k]} required={required.has(k)} value={row[k]} onChange={(v) => update(i, k, v)} />
                </div>
              ))}
            </div>
            <button type="button" className="mt-2 text-xs text-red-700" onClick={() => onChange(value.filter((_, j) => j !== i))}>
              Remove
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Read-only rendering of event data using the same schema. */
export function SchemaView({ schema, fields, data }: { schema: JsonSchema; fields?: string[]; data: Data }) {
  const props = schema.properties ?? {};
  const order = (fields?.length ? fields : Object.keys(props)).filter((k) => data[k] !== undefined && data[k] !== "");
  const show = (s: JsonSchema | undefined, v: unknown) => (s?.enum && typeof v === "string" && !v.includes("/") ? humanize(v) : String(v));
  return (
    <dl className="space-y-2 text-sm">
      {order.map((k) => {
        const s = props[k];
        const v = data[k];
        if (Array.isArray(v) && s?.items?.properties) {
          const cols = Object.keys(s.items.properties).filter((c) => v.some((r) => (r as Data)[c] !== undefined));
          return (
            <div key={k}>
              <dt className="font-medium text-gray-700">{s.title ?? humanize(k)}</dt>
              <dd className="mt-1 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b text-xs text-gray-500">
                      {cols.map((c) => (
                        <th key={c} className="py-1 pr-3 font-medium">
                          {s.items!.properties![c].title ?? humanize(c)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {v.map((row, i) => (
                      <tr key={i} className="border-b last:border-0">
                        {cols.map((c) => (
                          <td key={c} className="py-1 pr-3">
                            {(row as Data)[c] === undefined ? "" : show(s.items!.properties![c], (row as Data)[c])}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </dd>
            </div>
          );
        }
        return (
          <div key={k} className="flex gap-2">
            <dt className="w-40 shrink-0 text-gray-500">{s?.title ?? humanize(k)}</dt>
            <dd className="whitespace-pre-wrap">{show(s, v)}</dd>
          </div>
        );
      })}
    </dl>
  );
}
