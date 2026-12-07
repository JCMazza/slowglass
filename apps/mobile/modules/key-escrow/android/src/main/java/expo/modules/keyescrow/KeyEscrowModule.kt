package expo.modules.keyescrow

import android.content.Context
import com.google.android.gms.auth.blockstore.Blockstore
import com.google.android.gms.auth.blockstore.BlockstoreClient
import com.google.android.gms.auth.blockstore.DeleteBytesRequest
import com.google.android.gms.auth.blockstore.RetrieveBytesRequest
import com.google.android.gms.auth.blockstore.StoreBytesData
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.tasks.Task
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Key escrow over Google Block Store (06 §6.2, SPEC-016 lite). Owner: W2.
 *
 * Stores small secrets (the backup key BK, household id, the erase tombstone) under a label. The JS adapter
 * (apps/mobile/src/platform/key-escrow) asks `isEndToEndEncryptionAvailable()` first and never stores when it
 * is false; `backupToCloud` is passed through so a dev drill can exercise the local round trip on an emulator
 * without a screen lock. Values cross the bridge as lowercase hex and are never logged.
 *
 * Errors: ERR_ESCROW_UNAVAILABLE (no Google Play services / Block Store API), ERR_ESCROW_INPUT (bad label or
 * value), ERR_ESCROW_IO (any Block Store task failure; the cause class only, no data).
 */
class KeyEscrowModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private fun client(): BlockstoreClient {
    val status = GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(context)
    if (status != ConnectionResult.SUCCESS) throw EscrowUnavailable("play services status $status")
    return Blockstore.getClient(context)
  }

  override fun definition() = ModuleDefinition {
    Name("KeyEscrow")

    AsyncFunction("isEndToEndEncryptionAvailable") { promise: Promise ->
      settle(client().isEndToEndEncryptionAvailable, promise) { it == true }
    }

    AsyncFunction("store") { label: String, hex: String, backupToCloud: Boolean, promise: Promise ->
      val bytes = decodeHex(checkLabel(label), hex)
      val data = StoreBytesData.Builder()
        .setKey(label)
        .setBytes(bytes)
        .setShouldBackupToCloud(backupToCloud)
        .build()
      settle(client().storeBytes(data), promise) { null }
    }

    AsyncFunction("retrieve") { label: String, promise: Promise ->
      val request = RetrieveBytesRequest.Builder().setKeys(listOf(checkLabel(label))).build()
      settle(client().retrieveBytes(request), promise) { response ->
        response.blockstoreDataMap[label]?.bytes?.let(::encodeHex)
      }
    }

    AsyncFunction("remove") { label: String, promise: Promise ->
      val request = DeleteBytesRequest.Builder().setKeys(listOf(checkLabel(label))).build()
      settle(client().deleteBytes(request), promise) { it == true }
    }
  }

  private fun <T> settle(task: Task<T>, promise: Promise, map: (T) -> Any?) {
    task
      .addOnSuccessListener { value -> promise.resolve(map(value)) }
      .addOnFailureListener { e -> promise.reject(EscrowIo(e.javaClass.simpleName)) }
  }

  companion object {
    private val LABEL = Regex("^[a-z][a-z0-9-]{0,31}$")
    private const val MAX_BYTES = 1024 // Block Store allows 4 KB per entry; our secrets are ≤ 64 bytes

    fun checkLabel(label: String): String {
      if (!LABEL.matches(label)) throw EscrowInput("label")
      return label
    }

    fun decodeHex(label: String, hex: String): ByteArray {
      if (hex.length % 2 != 0 || hex.length / 2 > MAX_BYTES || hex.isEmpty()) throw EscrowInput("value for $label")
      return ByteArray(hex.length / 2) { i ->
        val hi = Character.digit(hex[2 * i], 16)
        val lo = Character.digit(hex[2 * i + 1], 16)
        if (hi < 0 || lo < 0) throw EscrowInput("value for $label")
        ((hi shl 4) or lo).toByte()
      }
    }

    fun encodeHex(bytes: ByteArray): String = bytes.joinToString("") { "%02x".format(it.toInt() and 0xff) }
  }
}

internal class EscrowUnavailable(why: String) : CodedException("ERR_ESCROW_UNAVAILABLE", "Block Store unavailable: $why", null)
internal class EscrowInput(what: String) : CodedException("ERR_ESCROW_INPUT", "Invalid $what", null)
internal class EscrowIo(cause: String) : CodedException("ERR_ESCROW_IO", "Block Store task failed: $cause", null)
