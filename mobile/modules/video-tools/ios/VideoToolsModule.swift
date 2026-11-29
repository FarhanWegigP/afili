// Lapisan Expo buat VideoTools.swift — cuma nerjemahin argumen dari JS dan
// error ke JS. Logikanya sendiri di VideoTools.swift.
import AVKit
import ExpoModulesCore
import UIKit

public class VideoToolsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("VideoTools")

    /// Tombol fisik (volume naik/turun, remote Bluetooth, Camera Control) jadi
    /// tombol rana — laporan G #17. AVCaptureEventInteraction (iOS 17.2+):
    /// selama dipasang DAN ada sesi kamera aktif, tekan volume nggak ngubah
    /// volume, tapi dikirim ke sini. Dikirim sekali per tekan, pas dilepas.
    Events("onTombolFisik")

    Function("pasangTombolFisik") { () -> Bool in
      guard #available(iOS 17.2, *) else { return false }
      DispatchQueue.main.async { [weak self] in self?.pasang() }
      return true
    }

    Function("lepasTombolFisik") {
      DispatchQueue.main.async { [weak self] in self?.lepas() }
    }

    /// Ambil rentang [mulai, selesai] detik dari satu file. Balikin URI file baru.
    AsyncFunction("potong") { (uri: URL, mulai: Double, selesai: Double) async throws -> String in
      do {
        return try await VideoTools.potong(uri, mulai: mulai, selesai: selesai).absoluteString
      } catch {
        throw GagalVideo(error.localizedDescription)
      }
    }

    /// Sambung beberapa file jadi satu, urut. Balikin URI file baru.
    AsyncFunction("sambung") { (uris: [URL]) async throws -> String in
      do {
        return try await VideoTools.sambung(uris).absoluteString
      } catch {
        throw GagalVideo(error.localizedDescription)
      }
    }
  }

  private var interaksi: UIInteraction?
  private weak var tempat: UIView?

  private func pasang() {
    guard #available(iOS 17.2, *), interaksi == nil else { return }
    let jendela = UIApplication.shared.connectedScenes
      .compactMap { ($0 as? UIWindowScene)?.keyWindow }
      .first
    guard let view = jendela?.rootViewController?.view else { return }
    let i = AVCaptureEventInteraction { [weak self] event in
      if event.phase == .ended {
        self?.sendEvent("onTombolFisik", [:])
      }
    }
    view.addInteraction(i)
    interaksi = i
    tempat = view
  }

  private func lepas() {
    if let i = interaksi { tempat?.removeInteraction(i) }
    interaksi = nil
    tempat = nil
  }
}

/// Pesan aslinya (bahasa user, dari VideoToolsError) yang sampai ke JS.
internal final class GagalVideo: GenericException<String>, @unchecked Sendable {
  override var reason: String { param }
}
