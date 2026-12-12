import React, { useState } from "react";
import { FormField, FieldType, FormSchema } from "@as-sunnah/shared";
import { InputField } from "./FormComponents";
import { DndContext, closestCenter, DragEndEvent } from "@dnd-kit/core";
import {
  SortableContext,
  verticalListSortingStrategy,
  useSortable,
  arrayMove,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";

function createFieldId(): string {
  return `${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

const SortableField = ({
  field,
  onRemove,
  onChange,
  fields,
}: {
  field: FormField;
  onRemove: (id: string) => void;
  onChange: (field: FormField) => void;
  fields: FormField[];
}) => {
  const { attributes, listeners, setNodeRef, transform, transition } =
    useSortable({ id: field.id });
  const style = { transform: CSS.Transform.toString(transform), transition };

  const setConditional = (cv: FormField["conditionalVisibility"]) => {
    onChange({ ...field, conditionalVisibility: cv });
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className="border p-4 rounded flex flex-col gap-4 bg-white"
    >
      <div className="flex items-center gap-4">
        <div {...attributes} {...listeners} className="cursor-grab">
          ::
        </div>
        <InputField
          label="Label"
          value={field.label}
          onChange={(e) => onChange({ ...field, label: e.target.value })}
        />
        <select
          value={field.type}
          onChange={(e) =>
            onChange({ ...field, type: e.target.value as FieldType })
          }
          className="border p-2 rounded"
        >
          <option value="short-text">Short Text</option>
          <option value="long-text">Long Text</option>
          <option value="number">Number</option>
          <option value="dropdown">Dropdown</option>
          <option value="multi-select">Multi-select</option>
          <option value="radio">Radio</option>
          <option value="checkbox">Checkbox</option>
          <option value="date">Date</option>
          <option value="yes-no">Yes/No</option>
          <option value="district-selector">District Selector</option>
          <option value="geo-selector">Geo Selector (Cascading)</option>
          <option value="file-upload">File Upload</option>
          <option value="consent-checkbox">Consent Checkbox</option>
        </select>
        {(field.type === "district-selector" ||
          field.type === "geo-selector") && (
          <select
            value={
              field.geoLevel ||
              (field.type === "district-selector" ? "district" : "union")
            }
            onChange={(e) =>
              onChange({
                ...field,
                geoLevel: e.target.value as "district" | "upazila" | "union",
              })
            }
            className="border p-2 rounded text-sm bg-gray-50"
            title="Deepest Administrative Level"
          >
            <option value="district">District Only</option>
            <option value="upazila">Up to Upazila</option>
            <option value="union">Up to Union (Full)</option>
          </select>
        )}
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={field.required}
            onChange={(e) => onChange({ ...field, required: e.target.checked })}
          />
          Required
        </label>
        <button onClick={() => onRemove(field.id)} className="text-red-500">
          Remove
        </button>
      </div>
      <div className="border-t pt-2 mt-2">
        <h4 className="font-semibold text-sm mb-2">Conditional Visibility</h4>
        <div className="flex gap-2">
          <select
            value={field.conditionalVisibility?.fieldId || ""}
            onChange={(e) =>
              setConditional({
                ...field.conditionalVisibility,
                fieldId: e.target.value,
                operator: field.conditionalVisibility?.operator || "equals",
                value: field.conditionalVisibility?.value || "",
              })
            }
            className="border p-1 rounded text-sm"
          >
            <option value="">Select Field</option>
            {fields
              .filter((f) => f.id !== field.id)
              .map((f) => (
                <option key={f.id} value={f.id}>
                  {f.label}
                </option>
              ))}
          </select>
          <select
            value={field.conditionalVisibility?.operator || "equals"}
            onChange={(e) =>
              setConditional({
                ...field.conditionalVisibility,
                fieldId: field.conditionalVisibility?.fieldId || "",
                operator: e.target.value as "equals" | "not-equals",
                value: field.conditionalVisibility?.value || "",
              })
            }
            className="border p-1 rounded text-sm"
          >
            <option value="equals">Equals</option>
            <option value="not-equals">Not Equals</option>
          </select>
          <input
            type="text"
            value={field.conditionalVisibility?.value || ""}
            onChange={(e) =>
              setConditional({
                ...field.conditionalVisibility,
                fieldId: field.conditionalVisibility?.fieldId || "",
                operator: field.conditionalVisibility?.operator || "equals",
                value: e.target.value,
              })
            }
            placeholder="Value"
            className="border p-1 rounded text-sm"
          />
        </div>
      </div>
    </div>
  );
};

export const FormBuilder = ({
  initialSchema,
  onSave,
}: {
  initialSchema?: FormSchema;
  onSave: (schema: FormSchema) => void;
}) => {
  const [fields, setFields] = useState<FormField[]>(
    initialSchema?.fields || [],
  );

  const addField = (type: FieldType) => {
    const newField: FormField = {
      id: createFieldId(),
      type,
      label: "New Field",
      required: false,
      geoLevel:
        type === "district-selector"
          ? "district"
          : type === "geo-selector"
            ? "union"
            : undefined,
    };
    setFields([...fields, newField]);
  };

  const removeField = (id: string) => {
    setFields(fields.filter((f) => f.id !== id));
  };

  const updateField = (updatedField: FormField) => {
    setFields(fields.map((f) => (f.id === updatedField.id ? updatedField : f)));
  };

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setFields((items) => {
        const oldIndex = items.findIndex((f) => f.id === active.id);
        const newIndex = items.findIndex((f) => f.id === over.id);
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  return (
    <div className="p-4 border rounded">
      <h2 className="text-xl font-bold mb-4">Form Builder</h2>
      <div className="flex flex-wrap gap-2 mb-4">
        {[
          "short-text",
          "long-text",
          "number",
          "dropdown",
          "multi-select",
          "radio",
          "checkbox",
          "date",
          "yes-no",
          "district-selector",
          "geo-selector",
          "file-upload",
          "consent-checkbox",
        ].map((type) => (
          <button
            key={type}
            onClick={() => addField(type as FieldType)}
            className="border p-2 rounded text-sm hover:bg-gray-100"
          >
            {type}
          </button>
        ))}
      </div>
      <DndContext collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={fields} strategy={verticalListSortingStrategy}>
          <div className="space-y-4">
            {fields.map((field) => (
              <SortableField
                key={field.id}
                field={field}
                onRemove={removeField}
                onChange={updateField}
                fields={fields}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      <button
        onClick={() => onSave({ fields })}
        className="mt-4 bg-[#007A3D] hover:bg-[#005C2E] text-white font-semibold px-4 py-2 rounded-lg text-sm transition cursor-pointer"
      >
        Save Form
      </button>
    </div>
  );
};
