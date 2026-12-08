"use client";
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import type { FormAction } from "@/components/ui/client";

function Btn({ value, label, className, confirmText }: { value: string; label: string; className: string; confirmText: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name="decision" value={value} disabled={pending} className={className}
      onClick={(e) => { if (!window.confirm(confirmText)) e.preventDefault(); }}>
      {pending && <Loader2 className="h-3 w-3 animate-spin" aria-hidden />}{label}
    </button>
  );
}

/** Gerekçeli manuel karar (Kabul / Yedek / Ret). Gerekçe zorunludur; sunucu da doğrular. */
export function ManualDecisionForm({ action, eventId, appId, statuses }: { action: FormAction; eventId: string; appId: string; statuses: { accept: boolean; waitlist: boolean; reject: boolean } }) {
  const [state, formAction] = useActionState(action, null);
  return (
    <form action={formAction} className="flex min-w-[220px] flex-col gap-1.5">
      <input type="hidden" name="eventId" value={eventId} />
      <input type="hidden" name="appId" value={appId} />
      <input name="reason" required minLength={5} maxLength={500} placeholder="Gerekçe (zorunlu)" aria-label="Karar gerekçesi" className="input !py-1.5 text-xs" />
      <div className="flex flex-wrap gap-1.5">
        {statuses.accept && <Btn value="ACCEPTED" label="Kabul" className="btn-secondary btn-sm !text-success" confirmText="Başvuru KABUL edilecek ve adaya davet e-postası gönderilecek. Onaylıyor musunuz?" />}
        {statuses.waitlist && <Btn value="WAITLIST" label="Yedek" className="btn-secondary btn-sm !text-accent" confirmText="Başvuru YEDEK listesine alınacak ve aday bilgilendirilecek. Onaylıyor musunuz?" />}
        {statuses.reject && <Btn value="REJECTED" label="Ret" className="btn-secondary btn-sm !text-danger" confirmText="Başvuru REDDEDİLECEK ve aday bilgilendirilecek. Onaylıyor musunuz?" />}
      </div>
      {state && !state.ok && <p role="alert" className="text-xs text-danger">{state.error}</p>}
      {state?.ok && state.message && <p role="status" className="text-xs text-success">{state.message}</p>}
    </form>
  );
}
