"use client";
import { useState } from "react";
import { ActionForm, SubmitButton, FileInput, type FormAction } from "@/components/ui/client";
import { MATERIAL_TYPES, MATERIAL_LABEL } from "@/lib/constants";

export function MaterialForm({ action, eventId, sessionId }: { action: FormAction; eventId: string; sessionId: string }) {
  const [type, setType] = useState<string>("NOTE");
  const isFile = ["PDF", "SLIDE", "CODE"].includes(type);
  const accept = type === "PDF" ? ".pdf" : type === "CODE" ? ".zip" : ".pdf,.zip,.png,.jpg,.jpeg,.mp4";
  return (
    <ActionForm action={action} resetOnSuccess className="space-y-3">
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="sessionId" value={sessionId} />
      <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
        <div><label className="label" htmlFor="m-title">Başlık</label><input id="m-title" name="title" required maxLength={140} className="input" /></div>
        <div>
          <label className="label" htmlFor="m-type">Tür</label>
          <select id="m-type" name="type" className="input" value={type} onChange={(e) => setType(e.target.value)}>
            {MATERIAL_TYPES.map((t) => <option key={t} value={t}>{MATERIAL_LABEL[t]}</option>)}
          </select>
        </div>
      </div>
      {type === "NOTE" && <div><label className="label" htmlFor="m-body">Not</label><textarea id="m-body" name="body" required rows={5} maxLength={8000} className="input" /></div>}
      {(type === "LINK" || type === "VIDEO") && <div><label className="label" htmlFor="m-url">Bağlantı (https://…)</label><input id="m-url" name="url" type="url" required className="input" placeholder="https://" /></div>}
      {isFile && <div key={type}><label className="label" htmlFor="m-file">Dosya</label><FileInput id="m-file" name="file" accept={accept} maxMb={50} required /></div>}
      <SubmitButton pendingText="Ekleniyor…">Materyal ekle</SubmitButton>
    </ActionForm>
  );
}
