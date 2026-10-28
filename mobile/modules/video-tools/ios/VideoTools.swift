// Potong & sambung video pakai AVFoundation — dua kelas bawaan iOS yang nggak
// ada padanannya di JavaScript (lihat LANJUT-DI-MAC.md).
//
// Sengaja NGGAK import ExpoModulesCore: file ini logika murni, jadi bisa
// di-typecheck tanpa Xcode/Pods (`swiftc -typecheck ios/VideoTools.swift`).
// Lapisan Expo-nya tipis, di VideoToolsModule.swift.
import AVFoundation

enum VideoToolsError: Error, LocalizedError {
  case rentangSalah
  case klipKosong
  case tanpaGambar(URL)
  case gagalEkspor(String)

  var errorDescription: String? {
    switch self {
    case .rentangSalah: return "Titik akhir harus setelah titik awal."
    case .klipKosong: return "Nggak ada klip yang mau disambung."
    case .tanpaGambar(let url): return "File ini nggak punya gambar video: \(url.lastPathComponent)"
    case .gagalEkspor(let sebab): return "Gagal nyimpen video. \(sebab)"
    }
  }
}

enum VideoTools {
  /// Ambil rentang [mulai, selesai] detik dari satu file. Balikin file baru.
  static func potong(_ uri: URL, mulai: Double, selesai: Double) async throws -> URL {
    let asset = AVURLAsset(url: uri)
    let durasi = try await asset.load(.duration)
    let awal = CMTime(seconds: max(0, mulai), preferredTimescale: 600)
    let akhir = CMTimeMinimum(CMTime(seconds: selesai, preferredTimescale: 600), durasi)
    guard CMTimeCompare(akhir, awal) > 0 else { throw VideoToolsError.rentangSalah }
    return try await ekspor(asset, rentang: CMTimeRange(start: awal, end: akhir))
  }

  /// Sambung beberapa file jadi satu, urut. Satu file = dibalikin apa adanya.
  static func sambung(_ uris: [URL]) async throws -> URL {
    guard let pertama = uris.first else { throw VideoToolsError.klipKosong }
    if uris.count == 1 { return pertama }

    let komposisi = AVMutableComposition()
    guard
      let gambar = komposisi.addMutableTrack(
        withMediaType: .video, preferredTrackID: kCMPersistentTrackID_Invalid)
    else { throw VideoToolsError.gagalEkspor("Komposisi nggak bisa dibikin.") }
    let suara = komposisi.addMutableTrack(
      withMediaType: .audio, preferredTrackID: kCMPersistentTrackID_Invalid)

    var kursor = CMTime.zero
    for (i, uri) in uris.enumerated() {
      let asset = AVURLAsset(url: uri)
      guard let v = try await asset.loadTracks(withMediaType: .video).first else {
        throw VideoToolsError.tanpaGambar(uri)
      }
      // Patokannya rentang GAMBAR, bukan durasi file: suara sering lebih
      // panjang beberapa milidetik, dan kalau itu yang dipakai, tiap sambungan
      // nyisain celah hitam kecil yang lama-lama bikin bibir nggak pas suara.
      let rentang = try await v.load(.timeRange)
      try gambar.insertTimeRange(rentang, of: v, at: kursor)
      // Arah video (tegak, cermin kamera depan) diambil dari klip pertama.
      // Satu track cuma bisa punya satu arah; klip dalam satu take emang sama.
      if i == 0 { gambar.preferredTransform = try await v.load(.preferredTransform) }

      if let suara, let a = try await asset.loadTracks(withMediaType: .audio).first {
        let ra = try await a.load(.timeRange)
        let irisan = CMTimeRangeGetIntersection(rentang, otherRange: ra)
        if irisan.duration > .zero {
          let geser = CMTimeSubtract(irisan.start, rentang.start)
          try suara.insertTimeRange(irisan, of: a, at: CMTimeAdd(kursor, geser))
        }
      }
      kursor = CMTimeAdd(kursor, rentang.duration)
    }
    return try await ekspor(komposisi, rentang: nil)
  }

  /// Passthrough dulu: nyalin potongan stream TANPA render ulang — cepet banget
  /// dan mutunya nggak turun sama sekali. Kalau formatnya nggak bisa dicopy
  /// mentah (mis. klip beda resolusi), baru render ulang.
  private static func ekspor(_ asset: AVAsset, rentang: CMTimeRange?) async throws -> URL {
    let folder = FileManager.default.temporaryDirectory
      .appendingPathComponent("video-tools", isDirectory: true)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let tujuan = folder.appendingPathComponent(UUID().uuidString).appendingPathExtension("mov")

    var sebab = ""
    for preset in [AVAssetExportPresetPassthrough, AVAssetExportPresetHighestQuality] {
      guard let sesi = AVAssetExportSession(asset: asset, presetName: preset) else { continue }
      if let rentang { sesi.timeRange = rentang }
      try? FileManager.default.removeItem(at: tujuan)
      do {
        try await jalankan(sesi, ke: tujuan)
        return tujuan
      } catch {
        sebab = error.localizedDescription
      }
    }
    throw VideoToolsError.gagalEkspor(sebab)
  }

  private static func jalankan(_ sesi: AVAssetExportSession, ke tujuan: URL) async throws {
    if #available(iOS 18.0, macOS 15.0, *) {
      try await sesi.export(to: tujuan, as: .mov)
      return
    }
    sesi.outputURL = tujuan
    sesi.outputFileType = .mov
    // AVAssetExportSession bukan Sendable, dan Swift 6 nolak dia dibawa ke
    // closure selesai-ekspor. Aman di sini: sesinya cuma dibaca SETELAH ekspor
    // kelar, dan nggak ada yang nyentuh dia lagi dari tempat lain.
    nonisolated(unsafe) let s = sesi
    try await withCheckedThrowingContinuation { (lanjut: CheckedContinuation<Void, Error>) in
      s.exportAsynchronously {
        if s.status == .completed {
          lanjut.resume()
        } else {
          lanjut.resume(throwing: s.error ?? VideoToolsError.gagalEkspor("Status \(s.status.rawValue)."))
        }
      }
    }
  }
}
