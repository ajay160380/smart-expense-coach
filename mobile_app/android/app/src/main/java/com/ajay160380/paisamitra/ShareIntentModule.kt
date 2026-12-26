package com.ajay160380.paisamitra

import android.content.Intent
import android.net.Uri
import android.os.Build
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.io.File
import java.io.FileOutputStream
import java.lang.ref.WeakReference

/**
 * Native bridge that captures Android ACTION_SEND (image/* and text/plain) share intents
 * from UPI/payment apps and forwards them safely to React Native JS.
 */
class ShareIntentModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  init {
    instanceRef = WeakReference(this)
  }

  override fun getName(): String = "ShareIntentModule"

  @ReactMethod
  fun getInitialShare(promise: Promise) {
    val activity = reactApplicationContext.currentActivity
    if (activity == null) {
      promise.resolve(null)
      return
    }
    val payload = extractSharePayload(activity.intent)
    if (payload != null) {
      // Consume intent so rotating or resuming doesn't re-process it
      activity.intent?.action = null
    }
    promise.resolve(payload)
  }

  private fun emitShare(intent: Intent?) {
    val payload = extractSharePayload(intent) ?: return
    intent?.action = null
    if (reactApplicationContext.hasActiveReactInstance()) {
      reactApplicationContext
        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
        .emit("ShareIntentReceived", payload)
    }
  }

  private fun extractSharePayload(intent: Intent?): WritableMap? {
    if (intent == null || intent.action != Intent.ACTION_SEND) return null
    val mimeType = intent.type ?: return null

    if (mimeType.startsWith("image/")) {
      val uri: Uri? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
      } else {
        @Suppress("DEPRECATION")
        intent.getParcelableExtra(Intent.EXTRA_STREAM)
      }
      if (uri == null) return null

      val cachedFile = copyUriToCache(uri) ?: return null
      val map = Arguments.createMap()
      map.putString("type", "image")
      map.putString("uri", Uri.fromFile(cachedFile).toString())
      map.putString("mimeType", mimeType)
      val extraText = intent.getStringExtra(Intent.EXTRA_TEXT)
      if (!extraText.isNullOrBlank()) {
        map.putString("text", extraText)
      }
      return map
    }

    if (mimeType == "text/plain") {
      val sharedText = intent.getStringExtra(Intent.EXTRA_TEXT)?.trim()
      if (sharedText.isNullOrEmpty()) return null
      val map = Arguments.createMap()
      map.putString("type", "text")
      map.putString("text", sharedText)
      val subject = intent.getStringExtra(Intent.EXTRA_SUBJECT)
      if (!subject.isNullOrBlank()) {
        map.putString("subject", subject)
      }
      return map
    }

    return null
  }

  private fun copyUriToCache(uri: Uri): File? {
    return try {
      val input = reactApplicationContext.contentResolver.openInputStream(uri) ?: return null
      val outFile = File(reactApplicationContext.cacheDir, "shared_receipt_${System.currentTimeMillis()}.jpg")
      input.use { src ->
        FileOutputStream(outFile).use { dst ->
          src.copyTo(dst)
        }
      }
      outFile
    } catch (_: Exception) {
      null
    }
  }

  companion object {
    @Volatile
    private var instanceRef: WeakReference<ShareIntentModule>? = null

    fun notifyNewIntent(intent: Intent?) {
      instanceRef?.get()?.emitShare(intent)
    }
  }
}
