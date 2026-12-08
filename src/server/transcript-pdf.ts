import { extractText, getDocumentProxy } from "unpdf";
import { parseBaunTranscript, TranscriptError, type Transcript } from "./transcript";

/** PDF metin katmanını çıkarır (en fazla 12 sayfa). Taranmış/görüntü PDF'lerde metin boş döner. */
export async function pdfText(buf: Uint8Array): Promise<string> {
  try {
    const doc = await getDocumentProxy(new Uint8Array(buf));
    if (doc.numPages > 12) throw new TranscriptError("Transkript en fazla 12 sayfa olabilir.");
    const { text } = await extractText(doc, { mergePages: true });
    return text;
  } catch (e) {
    if (e instanceof TranscriptError) throw e;
    throw new TranscriptError("PDF okunamadı. Lütfen e-Devlet'ten indirdiğiniz transkripti yükleyin.");
  }
}

/** Yüklenen transkript PDF'ini okuyup ayrıştırır. Hata mesajları kullanıcıya gösterilebilir. */
export async function readTranscriptPdf(buf: Uint8Array): Promise<Transcript> {
  const text = await pdfText(buf);
  if (text.replace(/\s/g, "").length < 50) throw new TranscriptError("PDF'te okunabilir metin yok (taranmış/fotoğraf olabilir). Lütfen e-Devlet'ten indirilen orijinal PDF'i yükleyin.");
  return parseBaunTranscript(text);
}
