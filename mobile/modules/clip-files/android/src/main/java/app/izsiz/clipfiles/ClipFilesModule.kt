package app.izsiz.clipfiles

import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.ContentResolver
import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import androidx.core.content.FileProvider
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.util.UUID

/** Panodaki dosyaların (görsel, PDF, video…) geçici kopyasını çıkarır ve temizlerini panoya koyar. */
class ClipFilesModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("IzsizClipFiles")

    AsyncFunction("read") {
      val context = appContext.reactContext ?: return@AsyncFunction emptyList<Map<String, Any?>>()
      val clip = clipboard(context).primaryClip
        ?: return@AsyncFunction emptyList<Map<String, Any?>>()
      val dir = File(context.cacheDir, "izsiz").apply { mkdirs() }
      (0 until clip.itemCount)
        .mapNotNull { clip.getItemAt(it).uri }
        .filter { it.scheme == ContentResolver.SCHEME_CONTENT }
        .mapNotNull { copy(context, it, dir) }
    }

    AsyncFunction("isOurs") {
      val context = appContext.reactContext ?: return@AsyncFunction false
      val clip = clipboard(context).primaryClip ?: return@AsyncFunction false
      clip.itemCount > 0 && (0 until clip.itemCount).all {
        clip.getItemAt(it).uri?.authority?.startsWith(context.packageName + ".") == true
      }
    }

    AsyncFunction("write") { uris: List<String>, types: List<String> ->
      val context = appContext.reactContext ?: return@AsyncFunction false
      if (uris.isEmpty()) return@AsyncFunction false
      // expo-file-system'in kendi sağlayıcısı; yapıştıran uygulamaya okuma iznini sistem verir
      val items = uris.map {
        val file = File(requireNotNull(Uri.parse(it).path))
        ClipData.Item(FileProvider.getUriForFile(context, "${context.packageName}.FileSystemFileProvider", file))
      }
      val clip = ClipData(ClipDescription("Izsiz", types.distinct().toTypedArray()), items[0])
      items.drop(1).forEach { clip.addItem(it) }
      clipboard(context).setPrimaryClip(clip)
      true
    }
  }

  private fun clipboard(context: Context) = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager

  private fun copy(context: Context, uri: Uri, dir: File): Map<String, Any?>? {
    val out = File(dir, "pano-${UUID.randomUUID()}")
    return try {
      val resolver = context.contentResolver
      val input = resolver.openInputStream(uri) ?: return null
      input.use { from -> out.outputStream().use { from.copyTo(it) } }
      mapOf(
        "uri" to Uri.fromFile(out).toString(),
        "name" to (displayName(context, uri) ?: uri.lastPathSegment?.substringAfterLast('/') ?: "pano"),
        "type" to (resolver.getType(uri) ?: ""),
        "size" to out.length().toDouble(),
      )
    } catch (e: Exception) { // izin süresi dolmuş veya dosya silinmiş olabilir
      out.delete()
      null
    }
  }

  private fun displayName(context: Context, uri: Uri): String? = try {
    context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
      if (it.moveToFirst()) it.getString(0) else null
    }
  } catch (e: Exception) {
    null
  }
}
