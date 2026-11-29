import { NativeModule, requireOptionalNativeModule } from 'expo';

type Peristiwa = { onTombolFisik: () => void };

declare class VideoToolsModule extends NativeModule<Peristiwa> {
  potong(uri: string, mulai: number, selesai: number): Promise<string>;
  sambung(uris: string[]): Promise<string>;
  pasangTombolFisik(): boolean;
  lepasTombolFisik(): void;
}

/**
 * `Optional`, bukan `requireNativeModule`: di Expo Go, Android, dan web modul
 * ini nggak ada — dan itu BUKAN error, cuma berarti fiturnya jatuh ke cara
 * lama. requireNativeModule bakal bikin app crash waktu import.
 */
export default requireOptionalNativeModule<VideoToolsModule>('VideoTools');
