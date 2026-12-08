"use client";
import { useState } from "react";
import { Field } from "@/components/ui";

type Fac = { id: string; name: string; departments: { id: string; name: string }[] };

/** Fakülteye bağlı dinamik bölüm seçimi. Sunucu yine de bölümün fakülteye ait olduğunu doğrular. */
export function FacultyDeptSelect({ faculties, defaultFacultyId, defaultDepartmentId, disabled }: { faculties: Fac[]; defaultFacultyId?: string; defaultDepartmentId?: string; disabled?: boolean }) {
  const [fid, setFid] = useState(defaultFacultyId ?? "");
  const deps = faculties.find((f) => f.id === fid)?.departments ?? [];
  return (
    <>
      <Field label="Fakülte" htmlFor="facultyId" required>
        <select id="facultyId" name="facultyId" className="input" required disabled={disabled} value={fid} onChange={(e) => setFid(e.target.value)}>
          <option value="">Seçiniz…</option>
          {faculties.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        </select>
      </Field>
      <Field label="Bölüm" htmlFor="departmentId" required hint={!fid ? "Önce fakülte seçin." : deps.length === 0 ? "Bu fakülte için tanımlı bölüm yok." : undefined}>
        <select key={fid} id="departmentId" name="departmentId" className="input" required disabled={disabled || !fid} defaultValue={fid === defaultFacultyId ? defaultDepartmentId : ""}>
          <option value="">Seçiniz…</option>
          {deps.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </Field>
    </>
  );
}
