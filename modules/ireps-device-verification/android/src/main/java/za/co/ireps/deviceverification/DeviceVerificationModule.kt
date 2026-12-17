package za.co.ireps.deviceverification

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import com.google.android.gms.auth.api.phone.SmsRetriever
import com.google.android.gms.common.api.CommonStatusCodes
import com.google.android.gms.common.api.Status
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.security.SecureRandom

class DeviceVerificationModule : Module() {
  private var receiverContext: Context? = null
  private val random = SecureRandom()
  private val receiver = object : BroadcastReceiver() {
    @Suppress("DEPRECATION")
    override fun onReceive(context: Context, intent: Intent) {
      if (intent.action != SmsRetriever.SMS_RETRIEVED_ACTION) return
      val status = intent.extras?.get(SmsRetriever.EXTRA_STATUS) as? Status ?: return
      val message = intent.getStringExtra(SmsRetriever.EXTRA_SMS_MESSAGE)
      if (status.statusCode == CommonStatusCodes.SUCCESS && message != null) {
        sendEvent("onVerificationSms", mapOf("message" to message))
      }
    }
  }

  override fun definition() = ModuleDefinition {
    Name("IrepsDeviceVerification")
    Events("onVerificationSms")

    Function("createDeviceKey") {
      val bytes = ByteArray(32)
      random.nextBytes(bytes)
      bytes.joinToString("") { "%02x".format(it.toInt() and 0xff) }
    }

    AsyncFunction("listen") { promise: Promise ->
      val context = appContext.reactContext?.applicationContext
      if (context == null) {
        promise.resolve(false)
      } else {
        if (receiverContext == null) {
          val filter = IntentFilter(SmsRetriever.SMS_RETRIEVED_ACTION)
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            context.registerReceiver(receiver, filter, SmsRetriever.SEND_PERMISSION, null, Context.RECEIVER_EXPORTED)
          } else {
            context.registerReceiver(receiver, filter, SmsRetriever.SEND_PERMISSION, null)
          }
          receiverContext = context
        }
        SmsRetriever.getClient(context).startSmsRetriever()
          .addOnSuccessListener { promise.resolve(true) }
          .addOnFailureListener { promise.resolve(false) }
      }
    }

    OnDestroy {
      receiverContext?.unregisterReceiver(receiver)
      receiverContext = null
    }
  }
}
