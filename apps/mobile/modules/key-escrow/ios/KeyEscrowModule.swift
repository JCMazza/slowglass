// UNVERIFIED: written without a Mac (no Xcode build, no device run). Must be compiled and run on an iPhone
// with iCloud Keychain on before it ships (SPEC-016 lite, A-ESC-4).
//
// Key escrow over iCloud Keychain (06 §6.2). Owner: W2. Each label is one generic-password item, marked
// synchronizable (end-to-end encrypted by iCloud Keychain when the user has it on; otherwise it stays on this
// device) and readable after the first unlock so background tasks can use it. Values cross the bridge as
// lowercase hex and are never logged.
import ExpoModulesCore
import Security

private let service = "com.jcmazza.slowglass.escrow"
private let maxBytes = 1024

public final class KeyEscrowModule: Module {
  public func definition() -> ModuleDefinition {
    Name("KeyEscrow")

    // iCloud Keychain items are always end-to-end encrypted when they sync; there is no API to ask whether
    // the user turned iCloud Keychain on. If it is off, the item simply stays on this device.
    AsyncFunction("isEndToEndEncryptionAvailable") { () -> Bool in
      return true
    }

    AsyncFunction("store") { (label: String, hex: String, backupToCloud: Bool) in
      let data = try decodeHex(try checkLabel(label), hex)
      var query = baseQuery(label, synchronizable: backupToCloud)
      SecItemDelete(query as CFDictionary)
      query[kSecValueData as String] = data
      query[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
      let status = SecItemAdd(query as CFDictionary, nil)
      guard status == errSecSuccess else { throw EscrowIoException(status) }
    }

    AsyncFunction("retrieve") { (label: String) -> String? in
      var query = baseQuery(try checkLabel(label), synchronizable: nil)
      query[kSecReturnData as String] = true
      query[kSecMatchLimit as String] = kSecMatchLimitOne
      var item: CFTypeRef?
      let status = SecItemCopyMatching(query as CFDictionary, &item)
      if status == errSecItemNotFound { return nil }
      guard status == errSecSuccess, let data = item as? Data else { throw EscrowIoException(status) }
      return data.map { String(format: "%02x", $0) }.joined()
    }

    AsyncFunction("remove") { (label: String) -> Bool in
      let status = SecItemDelete(baseQuery(try checkLabel(label), synchronizable: nil) as CFDictionary)
      if status == errSecItemNotFound { return false }
      guard status == errSecSuccess else { throw EscrowIoException(status) }
      return true
    }
  }
}

/// `synchronizable: nil` matches both synced and local items (kSecAttrSynchronizableAny).
private func baseQuery(_ label: String, synchronizable: Bool?) -> [String: Any] {
  return [
    kSecClass as String: kSecClassGenericPassword,
    kSecAttrService as String: service,
    kSecAttrAccount as String: label,
    kSecAttrSynchronizable as String: synchronizable.map { $0 ? kCFBooleanTrue! : kCFBooleanFalse! }
      ?? kSecAttrSynchronizableAny,
  ]
}

private func checkLabel(_ label: String) throws -> String {
  let ok = label.range(of: "^[a-z][a-z0-9-]{0,31}$", options: .regularExpression) != nil
  guard ok else { throw EscrowInputException("label") }
  return label
}

private func decodeHex(_ label: String, _ hex: String) throws -> Data {
  guard !hex.isEmpty, hex.count % 2 == 0, hex.count / 2 <= maxBytes else {
    throw EscrowInputException("value for \(label)")
  }
  var data = Data(capacity: hex.count / 2)
  var index = hex.startIndex
  while index < hex.endIndex {
    let next = hex.index(index, offsetBy: 2)
    guard let byte = UInt8(hex[index..<next], radix: 16) else { throw EscrowInputException("value for \(label)") }
    data.append(byte)
    index = next
  }
  return data
}

internal final class EscrowInputException: GenericException<String> {
  override var code: String { "ERR_ESCROW_INPUT" }
  override var reason: String { "Invalid \(param)" }
}

internal final class EscrowIoException: GenericException<OSStatus> {
  override var code: String { "ERR_ESCROW_IO" }
  override var reason: String { "Keychain status \(param)" }
}
