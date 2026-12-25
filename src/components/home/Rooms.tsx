"use client";

import { useState } from "react";
import { RoomArt, type RoomName } from "@/components/scene/pixel";

const ROOMS: { key: RoomName; name: string; title: string; text: string }[] = [
  { key: "kayit", name: "Kayıt ofisi", title: "Transkript kendiliğinden okunur", text: "e-Devlet'ten aldığın PDF'i yüklersin. Sınıf, GNO ve programlama dersleri otomatik çıkar, seçim puanına yansır." },
  { key: "derslik", name: "Derslik", title: "Yoklama süreli QR kodla alınır", text: "Eğitmen kodu yansıtır, telefonundan okutursun. Kod süresi dolunca geçersiz olur; devam oranın anında hesaplanır." },
  { key: "lab", name: "Laboratuvar", title: "Takımlar dengeli kurulur", text: "Programcı ve tasarımcı dağılımı gözetilir, takımlar arasındaki fark en fazla bir kişidir. Görevler ve Devlog takım alanında tutulur." },
  { key: "salon", name: "Oyun salonu", title: "Oyunlar tarayıcıda oynanır", text: "WebGL ve HTML5 teslimler korumalı bir alanda çalışır. Kurulum yok, bağlantıyı açan oynar." },
  { key: "juri", name: "Jüri odası", title: "Puanlar ağırlıklı kriterlerle hesaplanır", text: "Kriterler ve ağırlıkları etkinliğe göre belirlenir. Jüri oynar ve puanlar, sıralama kendiliğinden çıkar." },
  { key: "arsiv", name: "Belge arşivi", title: "Her belge QR kodla doğrulanır", text: "Katılım ve ödül belgeleri benzersiz bir kod taşır. Kodu giren herkes belgenin geçerli olup olmadığını görür." },
];

/** Binanın kesiti: altı oda, altı özellik. Seçilen odanın ışığı yanar, yanında ne yapıldığı yazar. */
export function Rooms() {
  const [on, setOn] = useState(0);
  const r = ROOMS[on]!;
  return (
    <div className="grid items-end gap-8 lg:grid-cols-[1.45fr_1fr] lg:gap-14">
      <div className="building">
        <div className="building-roof" aria-hidden />
        <div className="grid grid-cols-2 gap-[6px] bg-[#1d2347] p-[6px] sm:grid-cols-3" role="group" aria-label="Binadaki odalar">
          {ROOMS.map((x, i) => (
            <button key={x.key} type="button" aria-pressed={i === on} onClick={() => setOn(i)} className="room">
              <RoomArt name={x.key} className="room-art" />
              <span className="room-name">{x.name}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="min-h-[210px] lg:pb-3" aria-live="polite">
        <h3 className="font-display text-[34px] leading-[1.02] sm:text-[42px]">{r.title}</h3>
        <p className="mt-4 max-w-[46ch] text-[17px] leading-relaxed text-muted">{r.text}</p>
      </div>
    </div>
  );
}
