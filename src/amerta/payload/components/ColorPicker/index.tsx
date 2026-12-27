"use client";

import { useField, TextInput, useTranslation } from "@payloadcms/ui";
import { getTranslation } from "@payloadcms/translations";

import "./index.css";

const ColorPicker = ({ field: { label, required = false }, path }: { field: { label: any; required?: boolean }; path: string }) => {
  const { value, setValue } = useField<string>({ path });
  const { i18n } = useTranslation();

  return (
    <div className={"color-picker"}>
      <label className={"field-label"}>
        {getTranslation(label, i18n)} {required && <span className="required">*</span>}
      </label>
      <div className={"color-picker-row"}>
        <input type="color" value={value} onChange={(e) => setValue(e.target.value)} />
        <TextInput label="" path={path} onChange={(e: { target: { value: string } }) => setValue(e.target.value)} value={value} />
      </div>
    </div>
  );
};

export default ColorPicker;
