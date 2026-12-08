"use client";
import { useState, useTransition } from "react";
import { FileCheck2, FileWarning, Loader2, UploadCloud } from "lucide-react";
import { previewTranscript } from "@/server/applications";
import type { TranscriptPreview } from "./shared";

/**
 * Transkript seçici: dosya seçilince sunucuda okunur ve ad, öğrenci no, fakülte/bölüm, sınıf, GNO
 * ve programlama dersleri önizlenir. Bu bilgiler formda ayrıca sorulmaz.
 */
export function TranscriptPicker({ required, current }: { required: boolean; current?: TranscriptPreview | null }) {
  const [data, setData] = useState<TranscriptPreview | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const shown = data ?? current ?? null;

  return (
    <div className="space-y-3">
      <label htmlFor="transcript" className="flex cursor-pointer items-center gap-3 rounded-xl border border-dashed border-border bg-surface-2/40 px-4 py-4 transition hover:border-brand/50 hover:bg-brand/5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><UploadCloud className="h-5 w-5" aria-hidden /></span>
        <span className="min-w-0 text-sm">
          <span className="block font-medium">{current ? "Yeni transkript yükle (isteğe bağlı)" : "e-Devlet transkriptini (Not Döküm Belgesi) seç"}</span>
          <span className="block text-xs text-muted">PDF, en fazla 10 MB. e-Devlet → YÖK → Öğrenci Belgesi / Not Döküm Belgesi'nden indirdiğiniz orijinal dosya.</span>
        </span>
        <input id="transcript" name="transcript" type="file" accept="application/pdf,.pdf" required={required} className="sr-only"
          onChange={(e) => {
            const f = e.target.files?.[0];
            setErr(null); setData(null);
            if (!f) return;
            if (f.size > 10 * 1024 * 1024) { setErr("Dosya 10 MB sınırını aşıyor."); e.target.value = ""; return; }
            const fd = new FormData();
            fd.set("transcript", f);
            start(async () => {
              const r = await previewTranscript(null, fd);
              if (r.ok && r.data) setData(r.data);
              else if (!r.ok) { setErr(r.error); e.target.value = ""; }
            });
          }} />
      </label>

      {pending && <p className="flex items-center gap-2 text-sm text-muted"><Loader2 className="h-4 w-4 animate-spin" /> Transkript okunuyor…</p>}
      {err && (
        <p role="alert" className="flex items-start gap-2 rounded-xl border border-danger/25 bg-danger/10 px-3 py-2 text-sm text-danger">
          <FileWarning className="mt-0.5 h-4 w-4 shrink-0" /> {err}
        </p>
      )}
      {shown && !pending && (
        <div className="rounded-xl border border-success/25 bg-success/5 p-4">
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-success">
            <FileCheck2 className="h-4 w-4" /> {data ? "Transkriptten okunan bilgiler" : "Mevcut transkriptinizden okunan bilgiler"}
          </p>
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
            {[
              ["Ad soyad", shown.fullName], ["Öğrenci no", shown.studentNo], ["Öğrenim durumu", shown.statusText],
              ["Fakülte", shown.faculty], ["Bölüm / program", shown.program], ["Sınıf", `${shown.classYear}. sınıf${shown.semester ? ` · ${shown.semester}. dönem` : ""}`],
              ["GNO", shown.gpa.toFixed(2)], ["Başarılan kredi", shown.credits ?? "—"], ["Belge tarihi", shown.issuedAt ?? "—"],
            ].map(([k, v]) => (
              <div key={String(k)}><dt className="text-xs text-muted">{k}</dt><dd className="font-medium">{v}</dd></div>
            ))}
          </dl>
          {shown.progCourses.length > 0 && (
            <div className="mt-3 border-t border-success/15 pt-3 text-xs text-muted">
              <span className="font-medium text-fg">Programlama dersleri ({shown.progAvg?.toFixed(2)} / 4): </span>
              {shown.progCourses.join(", ")}
            </div>
          )}
          <p className="mt-3 text-xs text-muted">Bu bilgiler formda ayrıca sorulmaz; başvurunuza transkriptten aktarılır. {shown.courseCount} ders satırı okundu.</p>
        </div>
      )}
    </div>
  );
}
