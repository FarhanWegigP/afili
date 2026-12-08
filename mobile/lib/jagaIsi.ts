/**
 * Edit isi script nggak boleh berakhir dengan script kosong.
 *
 * Waktu BIKIN, isi kosong ditolak. Waktu EDIT dulu nggak: tiap ketikan langsung
 * disimpan (updateScript per huruf), jadi hapus semua lalu tap "Selesai" =
 * script blank tersimpan (QA ISSUE-008).
 *
 * Nolak di updateScript nggak bisa — user harus boleh ngosongin kotak dulu
 * buat ngetik ulang. Jadi yang dijaga itu momen KELUAR dari mode edit: isi
 * dicatat waktu mulai edit, dan kalau pas keluar semuanya kosong, isi lama
 * dibalikin.
 */
import { useEffect, useRef } from 'react';
import { isiKosong } from './script';
import { scriptSekarang, updateScript, type Script } from './store';

type Isi = Pick<Script, 'hook' | 'body' | 'reveal' | 'cta' | 'teks' | 'visual'>;

export const PESAN_ISI_KOSONG = 'Isi script nggak boleh kosong. Isi sebelumnya dibalikin.';

const catat = (s: Script): Isi => ({
  hook: s.hook,
  body: s.body,
  reveal: s.reveal,
  cta: s.cta,
  teks: s.teks,
  visual: s.visual,
});

/**
 * `idEdit` = id script yang lagi diedit, null kalau nggak ada.
 * `kalauKosong` dipanggil (dengan pesannya) kalau isi lama terpaksa dibalikin.
 */
export function useJagaIsi(idEdit: string | null | undefined, kalauKosong: (pesan: string) => void) {
  const awal = useRef<{ id: string; isi: Isi } | null>(null);
  const lapor = useRef(kalauKosong);
  lapor.current = kalauKosong;

  useEffect(() => {
    if (!idEdit) return;
    const s = scriptSekarang().find((x) => x.id === idEdit);
    awal.current = s ? { id: idEdit, isi: catat(s) } : null;
    // Cleanup = keluar dari mode edit buat script ini: tap Selesai, pindah
    // script, tutup detail, atau layarnya ditinggal.
    return () => {
      const a = awal.current;
      awal.current = null;
      if (!a) return;
      const kini = scriptSekarang().find((x) => x.id === a.id);
      if (kini && isiKosong(kini) && !isiKosong(a.isi)) {
        updateScript(a.id, a.isi);
        lapor.current(PESAN_ISI_KOSONG);
      }
    };
  }, [idEdit]);
}
