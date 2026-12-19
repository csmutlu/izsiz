package app.izsiz.linkhop

import android.Manifest
import android.content.pm.PackageManager
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import okhttp3.ConnectionPool
import okhttp3.CookieJar
import okhttp3.OkHttpClient
import okhttp3.Request
import java.util.concurrent.TimeUnit

/**
 * Kısa linkin nereye gittiğini sorar. Çerez, oturum veya kimlik gönderilmez ve saklanmaz, önbellek yoktur.
 * Yönlendirme izlenmez, yani asıl siteye bağlanılmaz.
 */
class LinkHopModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("IzsizLinkHop")

    Constant("available") {
      appContext.reactContext?.checkSelfPermission(Manifest.permission.INTERNET) == PackageManager.PERMISSION_GRANTED
    }

    AsyncFunction("hop") { url: String ->
      if (!url.startsWith("https://")) throw CodedException("bad url")
      val client = OkHttpClient.Builder()
        .cookieJar(CookieJar.NO_COOKIES)
        .cache(null)
        .followRedirects(false)
        .followSslRedirects(false)
        .connectionPool(ConnectionPool(0, 1, TimeUnit.SECONDS))
        .callTimeout(8, TimeUnit.SECONDS)
        .build()
      val request = Request.Builder().url(url).header("User-Agent", "Mozilla/5.0").header("Accept", "text/html").build()
      client.newCall(request).execute().use { r ->
        val body = if (r.code == 200) r.peekBody(512L * 1024).string() else ""
        mapOf("status" to r.code, "location" to (r.header("Location") ?: ""), "body" to body)
      }
    }
  }
}
