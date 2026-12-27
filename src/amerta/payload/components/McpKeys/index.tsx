"use client";

/**
 * Manage → MCP Keys: the header row of each permissions table (see compactMcpKeys in src/payload.config.ts).
 * Its Find / Create / Update / Delete tick or clear that column in every row of the tab; half-ticked when only
 * some rows have it. On the Tools tab, one "All tools" does the same for every tool.
 */
import React from "react";
import { CheckboxInput, useForm, useFormFields, useTranslation } from "@payloadcms/ui";
import { adminKey, type AdminKey } from "@/amerta/i18n/admin";

const COLUMNS: { name: string; key: AdminKey }[] = [
  { name: "find", key: "mcpKeys_find" },
  { name: "create", key: "mcpKeys_create" },
  { name: "update", key: "mcpKeys_update" },
  { name: "delete", key: "mcpKeys_delete" },
];

type Props = { field?: { name?: string; admin?: { custom?: { groups?: string[]; tools?: boolean } } } };

export const ColumnSelectAll: React.FC<Props> = ({ field }) => {
  const { t } = useTranslation();
  const { dispatchFields, setModified } = useForm();
  const groups = field?.admin?.custom?.groups || [];
  const tools = !!field?.admin?.custom?.tools;
  // Every checkbox of the tab's rows: "<group>.<name>" holding true / false
  const boxes = useFormFields(([fields]) =>
    Object.entries(fields)
      .filter(([path, state]) => typeof state?.value === "boolean" && groups.some((group) => path.startsWith(`${group}.`) && !path.slice(group.length + 1).includes(".")))
      .map(([path, state]) => ({ path, name: path.slice(path.lastIndexOf(".") + 1), checked: state.value === true })),
  );
  if (!boxes.length) return null;

  const toggle = (list: typeof boxes) => {
    const on = !list.every((box) => box.checked);
    for (const box of list) dispatchFields({ type: "UPDATE", path: box.path, value: on });
    setModified(true);
  };
  const box = (id: string, list: typeof boxes, label: string) => (
    <CheckboxInput id={id} name={id} checked={list.every((b) => b.checked)} partialChecked={list.some((b) => b.checked) && !list.every((b) => b.checked)} onToggle={() => toggle(list)} label={label} />
  );

  if (tools) {
    return <div className="mcp-head mcp-head--tools">{box("mcp-all-tools", boxes, t(adminKey("mcpKeys_allTools")))}</div>;
  }
  return (
    <div className="mcp-head">
      <span className="mcp-head__title">{t(adminKey("mcpKeys_selectAll"))}</span>
      <div className="mcp-head__columns">
        {COLUMNS.map((column, index) => {
          const list = boxes.filter((b) => b.name === column.name);
          return (
            <div key={column.name} style={{ gridColumn: index + 1 }}>
              {list.length ? box(`mcp-all-${groups[0]}-${column.name}`, list, t(adminKey(column.key))) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
};
