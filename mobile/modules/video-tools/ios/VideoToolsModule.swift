// Lapisan Expo buat VideoTools.swift — cuma nerjemahin argumen dari JS dan
// error ke JS. Logikanya sendiri di VideoTools.swift.
import ExpoModulesCore

public class VideoToolsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("VideoTools")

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
}

/// Pesan aslinya (bahasa user, dari VideoToolsError) yang sampai ke JS.
internal final class GagalVideo: GenericException<String>, @unchecked Sendable {
  override var reason: String { param }
}
