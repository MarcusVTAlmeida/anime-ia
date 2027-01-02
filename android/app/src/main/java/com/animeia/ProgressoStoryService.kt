package com.animeia

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat

/**
 * Mantém o processo em primeiro plano enquanto uma cena está sendo gerada.
 * Sem isso, fabricantes como Xiaomi/HyperOS cancelam a requisição em
 * andamento assim que o app vai para segundo plano, e o aviso de "história
 * pronta" nunca chega. O serviço só existe durante a geração e some ao final.
 */
class ProgressoStoryService : Service() {

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val titulo = intent?.getStringExtra(EXTRA_TITULO) ?: "Preparando sua história"
    val texto =
      intent?.getStringExtra(EXTRA_TEXTO) ?: "A próxima cena está sendo tecida."

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val gerenciador =
        getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (gerenciador.getNotificationChannel(CANAL) == null) {
        val canal = NotificationChannel(
          CANAL,
          "Progresso da história",
          NotificationManager.IMPORTANCE_LOW,
        ).apply {
          setShowBadge(false)
          enableLights(false)
          enableVibration(false)
        }
        gerenciador.createNotificationChannel(canal)
      }
    }

    val abertura = packageManager.getLaunchIntentForPackage(packageName)
      ?: Intent(this, MainActivity::class.java)
    abertura.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    val pendente = PendingIntent.getActivity(
      this,
      0,
      abertura,
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
    )

    val construtor = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      NotificationCompat.Builder(this, CANAL)
    } else {
      @Suppress("DEPRECATION")
      NotificationCompat.Builder(this)
    }
    val notificacao: Notification = construtor
      .setSmallIcon(R.drawable.ic_notification)
      .setContentTitle(titulo)
      .setContentText(texto)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setCategory(NotificationCompat.CATEGORY_PROGRESS)
      .setContentIntent(pendente)
      .build()

    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      startForeground(
        ID_NOTIFICACAO,
        notificacao,
        ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC,
      )
    } else {
      startForeground(ID_NOTIFICACAO, notificacao)
    }
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    super.onDestroy()
    stopForeground(STOP_FOREGROUND_REMOVE)
  }

  companion object {
    const val EXTRA_TITULO = "titulo"
    const val EXTRA_TEXTO = "texto"
    const val ID_NOTIFICACAO = 7401
    private const val CANAL = "progresso_historia"
  }
}
