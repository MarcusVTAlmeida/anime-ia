package com.animeia

import android.content.Intent
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

/**
 * Sobe o serviço de primeiro plano enquanto uma cena é gerada. Ele impede o
 * sistema de cancelar a requisição em andamento quando o app é minimizado.
 * A resposta em si usa XMLHttpRequest (ver src/ai/httpIA.js), que não depende
 * dos timers do React Native (pausados em segundo plano).
 */
class ProgressoStoryModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "ProgressoStory"

  @ReactMethod
  fun iniciar(titulo: String?, texto: String?) {
    try {
      val contexto = reactApplicationContext
      val intent = Intent(contexto, ProgressoStoryService::class.java).apply {
        putExtra(ProgressoStoryService.EXTRA_TITULO, titulo ?: "Preparando sua história")
        putExtra(
          ProgressoStoryService.EXTRA_TEXTO,
          texto ?: "A próxima cena está sendo tecida.",
        )
      }
      ContextCompat.startForegroundService(contexto, intent)
    } catch (_: Exception) {
      // Sem permissão ou app já em segundo plano: segue sem o serviço.
    }
  }

  @ReactMethod
  fun parar() {
    try {
      val contexto = reactApplicationContext
      contexto.stopService(Intent(contexto, ProgressoStoryService::class.java))
    } catch (_: Exception) {
      // Serviço já encerrado.
    }
  }
}
