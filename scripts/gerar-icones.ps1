# Gera os ícones do launcher (legado + adaptativo) do AnimeIA sem dependências externas.
# Uso: powershell -ExecutionPolicy Bypass -File scripts\gerar-icones.ps1
Add-Type -AssemblyName System.Drawing

$ErrorActionPreference = 'Stop'
$res = Join-Path $PSScriptRoot '..\android\app\src\main\res'
$res = [System.IO.Path]::GetFullPath($res)

function New-RoundedPath([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $path.AddArc($x, $y, $d, $d, 180, 90)
  $path.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $path.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $path.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  return $path
}

function New-StarPath([float]$cx, [float]$cy, [float]$r) {
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $points = New-Object 'System.Collections.Generic.List[System.Drawing.PointF]'
  for ($i = 0; $i -lt 8; $i++) {
    $angle = -[Math]::PI / 2 + $i * [Math]::PI / 4
    $radius = if ($i % 2 -eq 0) { $r } else { $r * 0.36 }
    $points.Add((New-Object System.Drawing.PointF(
      [float]($cx + [Math]::Cos($angle) * $radius),
      [float]($cy + [Math]::Sin($angle) * $radius)
    )))
  }
  $path.AddPolygon($points.ToArray())
  return $path
}

function New-IconBitmap([int]$size, [string]$shape, [bool]$foreground) {
  $bmp = New-Object System.Drawing.Bitmap($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $g.Clear([System.Drawing.Color]::Transparent)

  $s = [float]$size
  $cx = $s / 2
  $cy = $s / 2

  if (-not $foreground) {
    $rect = New-Object System.Drawing.RectangleF(0, 0, $s, $s)
    if ($shape -eq 'round') {
      $bgPath = New-Object System.Drawing.Drawing2D.GraphicsPath
      $bgPath.AddEllipse(0, 0, $s, $s)
    } else {
      $bgPath = New-RoundedPath 0 0 $s $s ($s * 0.225)
    }
    $bgBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
      $rect,
      [System.Drawing.ColorTranslator]::FromHtml('#071E2D'),
      [System.Drawing.ColorTranslator]::FromHtml('#176B86'),
      60
    )
    $g.FillPath($bgBrush, $bgPath)

    # Brilho suave no canto superior esquerdo.
    $glowPath = New-Object System.Drawing.Drawing2D.GraphicsPath
    $glowPath.AddEllipse(-$s * 0.25, -$s * 0.3, $s * 0.95, $s * 0.95)
    $glowBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(26, 255, 255, 255))
    $g.FillPath($glowBrush, $glowPath)

    # Faixa de "mar" na base.
    $wavePen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(70, 255, 255, 255), [Math]::Max(1.5, $s * 0.022))
    $wavePen.StartCap = [System.Drawing.Drawing2D.LineCap]::Round
    $wavePen.EndCap = [System.Drawing.Drawing2D.LineCap]::Round
    $wave = New-Object System.Drawing.Drawing2D.GraphicsPath
    $wave.AddBezier(
      $s * 0.12, $s * 0.86,
      $s * 0.30, $s * 0.77,
      $s * 0.42, $s * 0.95,
      $s * 0.60, $s * 0.86
    )
    $wave.AddBezier(
      $s * 0.60, $s * 0.86,
      $s * 0.74, $s * 0.77,
      $s * 0.84, $s * 0.88,
      $s * 0.92, $s * 0.82
    )
    $g.DrawPath($wavePen, $wave)
  }

  $ringR = if ($foreground) { $s * 0.25 } else { $s * 0.315 }
  $penFactor = if ($foreground) { 0.048 } else { 0.052 }
  $penW = [Math]::Max(2.0, $s * $penFactor)
  $gold = [System.Drawing.ColorTranslator]::FromHtml('#F2C14E')
  $ringPen = New-Object System.Drawing.Pen($gold, $penW)
  $g.DrawEllipse($ringPen, $cx - $ringR, $cy - $ringR, $ringR * 2, $ringR * 2)

  $fontSize = [float]($ringR * 1.02)
  $font = New-Object System.Drawing.Font('Segoe UI', $fontSize, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
  $sf = New-Object System.Drawing.StringFormat
  $sf.Alignment = [System.Drawing.StringAlignment]::Center
  $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
  $textRect = New-Object System.Drawing.RectangleF(
    [float]($cx - $ringR * 0.95),
    [float]($cy - $ringR * 0.98),
    [float]($ringR * 1.9),
    [float]($ringR * 1.85)
  )
  $g.DrawString('IA', $font, [System.Drawing.Brushes]::White, $textRect, $sf)

  # Estrela de quatro pontas sobre a borda superior direita do anel.
  $starCx = $cx + $ringR * 0.74
  $starCy = $cy - $ringR * 0.74
  $starFactor = if ($foreground) { 0.062 } else { 0.075 }
  $starR = $s * $starFactor
  $starPath = New-StarPath $starCx $starCy $starR
  $coral = [System.Drawing.ColorTranslator]::FromHtml('#F26B5E')
  $starBrush = New-Object System.Drawing.SolidBrush($coral)
  $g.FillPath($starBrush, $starPath)
  $starPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(235, 7, 30, 45), [Math]::Max(1.0, $s * 0.012))
  $g.DrawPath($starPen, $starPath)

  $g.Dispose()
  return $bmp
}

$densidades = @(
  @{ nome = 'mdpi'; legado = 48; fg = 108 },
  @{ nome = 'hdpi'; legado = 72; fg = 162 },
  @{ nome = 'xhdpi'; legado = 96; fg = 216 },
  @{ nome = 'xxhdpi'; legado = 144; fg = 324 },
  @{ nome = 'xxxhdpi'; legado = 192; fg = 432 }
)

foreach ($d in $densidades) {
  $mipmap = Join-Path $res ("mipmap-" + $d.nome)
  $drawable = Join-Path $res ("drawable-" + $d.nome)
  New-Item -ItemType Directory -Force -Path $mipmap | Out-Null
  New-Item -ItemType Directory -Force -Path $drawable | Out-Null

  $legado = New-IconBitmap $d.legado 'square' $false
  $legado.Save((Join-Path $mipmap 'ic_launcher.png'), [System.Drawing.Imaging.ImageFormat]::Png)
  $legado.Dispose()

  $redondo = New-IconBitmap $d.legado 'round' $false
  $redondo.Save((Join-Path $mipmap 'ic_launcher_round.png'), [System.Drawing.Imaging.ImageFormat]::Png)
  $redondo.Dispose()

  $fg = New-IconBitmap $d.fg 'square' $true
  $fg.Save((Join-Path $drawable 'ic_launcher_foreground.png'), [System.Drawing.Imaging.ImageFormat]::Png)
  $fg.Dispose()
}

$anydpi = Join-Path $res 'mipmap-anydpi-v26'
New-Item -ItemType Directory -Force -Path $anydpi | Out-Null

$adaptive = @'
<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
</adaptive-icon>
'@
Set-Content -Path (Join-Path $anydpi 'ic_launcher.xml') -Value $adaptive -Encoding ASCII
Set-Content -Path (Join-Path $anydpi 'ic_launcher_round.xml') -Value $adaptive -Encoding ASCII

$values = Join-Path $res 'values'
$cores = @'
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">#0B3C56</color>
    <color name="splash_background">#071E2D</color>
</resources>
'@
Set-Content -Path (Join-Path $values 'colors.xml') -Value $cores -Encoding ASCII

$estilos = @'
<resources>
    <!-- Tema base do aplicativo. -->
    <style name="AppTheme" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="android:editTextBackground">@drawable/rn_edit_text_material</item>
        <item name="android:windowBackground">@color/splash_background</item>
    </style>
</resources>
'@
Set-Content -Path (Join-Path $values 'styles.xml') -Value $estilos -Encoding ASCII

Write-Output 'Icones gerados em android/app/src/main/res'
