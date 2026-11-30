# NSIS header/sidebar + Windows ICO from the paper-plate mark.
# Header 150x57, sidebar 164x314 (Tauri NSIS sizes).
# icon-rounded.png is the source of truth (paper outer + wood disc) and is not overwritten.
# Windows ICO keeps that paper plate so desktop/taskbar match macOS.
$ErrorActionPreference = "Stop"

Add-Type -AssemblyName System.Drawing

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$iconPath = Join-Path $here "..\..\icons\icon.png"
$headerPath = Join-Path $here "header.bmp"
$sidebarPath = Join-Path $here "sidebar.bmp"
$icoPath = Join-Path $here "..\..\icons\icon.ico"
$roundedPngPath = Join-Path $here "icon-rounded.png"

$markPath = if (Test-Path $roundedPngPath) { $roundedPngPath } else { $iconPath }
if (-not (Test-Path $markPath)) {
  throw "Missing logo: $markPath"
}

function New-RoundedBitmap {
  param(
    [System.Drawing.Image]$Source,
    [int]$Size,
    [double]$RadiusRatio = 0.28
  )
  $bmp = New-Object System.Drawing.Bitmap $Size, $Size, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  try {
    $g.Clear([System.Drawing.Color]::Transparent)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality

    # Inset + larger radius so Explorer/desktop rounding is obvious, not 1-2px.
    $inset = [float][Math]::Max(1.0, $Size * 0.04)
    $inner = [float]($Size - ($inset * 2))
    $radius = [Math]::Max(2.0, $inner * $RadiusRatio)
    $d = [float]($radius * 2)
    if ($d -gt $inner) { $d = $inner }
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $path.AddArc($inset, $inset, $d, $d, 180, 90)
    $path.AddArc($inset + $inner - $d, $inset, $d, $d, 270, 90)
    $path.AddArc($inset + $inner - $d, $inset + $inner - $d, $d, $d, 0, 90)
    $path.AddArc($inset, $inset + $inner - $d, $d, $d, 90, 90)
    $path.CloseFigure()
    $scaled = New-Object System.Drawing.Bitmap $Size, $Size, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $sg = [System.Drawing.Graphics]::FromImage($scaled)
    try {
      $sg.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $sg.DrawImage($Source, (New-Object System.Drawing.Rectangle 0, 0, $Size, $Size))
    } finally {
      $sg.Dispose()
    }
    $brush = New-Object System.Drawing.TextureBrush $scaled
    $g.FillPath($brush, $path)
    $brush.Dispose()
    $scaled.Dispose()
    $path.Dispose()
  } finally {
    $g.Dispose()
  }
  return $bmp
}

# Explorer / .lnk icons reject PNG-in-ICO for sizes other than 256.
# Write classic 32-bit BMP (XOR + AND mask) so desktop shortcuts render.
function Get-IcoDibBytes {
  param([System.Drawing.Bitmap]$Bmp)
  $w = $Bmp.Width
  $h = $Bmp.Height
  $xorSize = $w * $h * 4
  $andRow = [int][Math]::Ceiling($w / 32.0) * 4
  $andSize = $andRow * $h
  $ms = New-Object System.IO.MemoryStream
  $bw = New-Object System.IO.BinaryWriter $ms
  $bw.Write([UInt32]40)
  $bw.Write([Int32]$w)
  $bw.Write([Int32]($h * 2))
  $bw.Write([UInt16]1)
  $bw.Write([UInt16]32)
  $bw.Write([UInt32]0)
  $bw.Write([UInt32]($xorSize + $andSize))
  $bw.Write([Int32]0)
  $bw.Write([Int32]0)
  $bw.Write([UInt32]0)
  $bw.Write([UInt32]0)
  for ($y = $h - 1; $y -ge 0; $y--) {
    for ($x = 0; $x -lt $w; $x++) {
      $p = $Bmp.GetPixel($x, $y)
      $bw.Write([Byte]$p.B)
      $bw.Write([Byte]$p.G)
      $bw.Write([Byte]$p.R)
      $bw.Write([Byte]$p.A)
    }
  }
  $and = New-Object byte[] $andSize
  for ($y = $h - 1; $y -ge 0; $y--) {
    $row = ($h - 1 - $y) * $andRow
    for ($x = 0; $x -lt $w; $x++) {
      if ($Bmp.GetPixel($x, $y).A -ge 128) { continue }
      $byteIndex = $row + [int][Math]::Floor($x / 8.0)
      $bit = 7 - ($x % 8)
      $and[$byteIndex] = $and[$byteIndex] -bor (1 -shl $bit)
    }
  }
  $bw.Write($and)
  $bw.Flush()
  $bytes = $ms.ToArray()
  $bw.Dispose()
  return ,$bytes
}

function Get-PngBytes {
  param([System.Drawing.Bitmap]$Bmp)
  $ms = New-Object System.IO.MemoryStream
  $Bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
  return ,$ms.ToArray()
}

function Save-ExplorerIco {
  param(
    [System.Drawing.Image]$Source,
    [int[]]$Sizes,
    [string]$Path
  )
  $payloads = New-Object System.Collections.Generic.List[byte[]]
  foreach ($size in $Sizes) {
    $bmp = New-RoundedBitmap -Source $Source -Size $size
    try {
      # 256 PNG is what Explorer uses for desktop/high-DPI and honors alpha.
      if ($size -ge 256) {
        $payloads.Add((Get-PngBytes $bmp))
      } else {
        $payloads.Add((Get-IcoDibBytes $bmp))
      }
    } finally {
      $bmp.Dispose()
    }
  }

  $fs = [System.IO.File]::Create($Path)
  $bw = New-Object System.IO.BinaryWriter $fs
  try {
    $bw.Write([UInt16]0)
    $bw.Write([UInt16]1)
    $bw.Write([UInt16]$Sizes.Count)
    $offset = 6 + (16 * $Sizes.Count)
    for ($i = 0; $i -lt $Sizes.Count; $i++) {
      $size = $Sizes[$i]
      $w = if ($size -ge 256) { 0 } else { $size }
      $bw.Write([Byte]$w)
      $bw.Write([Byte]$w)
      $bw.Write([Byte]0)
      $bw.Write([Byte]0)
      $bw.Write([UInt16]1)
      $bw.Write([UInt16]32)
      $bw.Write([UInt32]$payloads[$i].Length)
      $bw.Write([UInt32]$offset)
      $offset += $payloads[$i].Length
    }
    foreach ($bytes in $payloads) {
      $bw.Write($bytes)
    }
  } finally {
    $bw.Dispose()
  }
}

$icon = [System.Drawing.Image]::FromFile((Resolve-Path $markPath))
try {
  # Paper-wood. No teal, no navy.
  $headerBg = [System.Drawing.Color]::FromArgb(255, 243, 234, 216)
  $sidebarBg = [System.Drawing.Color]::FromArgb(255, 58, 36, 22)
  $accent = [System.Drawing.Color]::FromArgb(255, 241, 231, 207)
  $wordmark = [System.Drawing.Color]::FromArgb(255, 243, 234, 212)

  function Draw-Mark([System.Drawing.Graphics]$g, [int]$x, [int]$y, [int]$size) {
    $rounded = New-RoundedBitmap -Source $script:icon -Size $size
    try {
      $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
      $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
      $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
      $g.DrawImage($rounded, $x, $y, $size, $size)
    } finally {
      $rounded.Dispose()
    }
  }

  $header = New-Object System.Drawing.Bitmap 150, 57, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $hg = [System.Drawing.Graphics]::FromImage($header)
  try {
    $hg.Clear($headerBg)
    $logoSize = 45
    Draw-Mark $hg (150 - $logoSize - 6) 6 $logoSize
  } finally {
    $hg.Dispose()
  }
  $header.Save($headerPath, [System.Drawing.Imaging.ImageFormat]::Bmp)
  $header.Dispose()

  $sidebar = New-Object System.Drawing.Bitmap 164, 314, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $sg = [System.Drawing.Graphics]::FromImage($sidebar)
  try {
    $sg.Clear($sidebarBg)
    $sg.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $logoSize = 88
    Draw-Mark $sg ([int]((164 - $logoSize) / 2)) 72 $logoSize

    $font = New-Object System.Drawing.Font "Segoe UI", 14, ([System.Drawing.FontStyle]::Bold)
    try {
      $brush = New-Object System.Drawing.SolidBrush $wordmark
      $format = New-Object System.Drawing.StringFormat
      $format.Alignment = [System.Drawing.StringAlignment]::Center
      $sg.DrawString("ClueArk", $font, $brush, (New-Object System.Drawing.RectangleF 0, 176, 164, 32), $format)
      $brush.Dispose()
      $format.Dispose()
    } finally {
      $font.Dispose()
    }

    $pen = New-Object System.Drawing.Pen $accent, 2
    $sg.DrawLine($pen, 52, 218, 112, 218)
    $pen.Dispose()
  } finally {
    $sg.Dispose()
  }
  $sidebar.Save($sidebarPath, [System.Drawing.Imaging.ImageFormat]::Bmp)
  $sidebar.Dispose()

  Save-ExplorerIco -Source $icon -Sizes @(16, 24, 32, 48, 64, 256) -Path $icoPath

  $iconsDir = Split-Path $icoPath -Parent
  foreach ($pair in @(
      @{ Size = 32; Name = '32x32.png' },
      @{ Size = 64; Name = '64x64.png' },
      @{ Size = 128; Name = '128x128.png' },
      @{ Size = 256; Name = '128x128@2x.png' }
    )) {
    $bmp = New-RoundedBitmap -Source $icon -Size $pair.Size
    try {
      $bmp.Save((Join-Path $iconsDir $pair.Name), [System.Drawing.Imaging.ImageFormat]::Png)
    } finally {
      $bmp.Dispose()
    }
  }
} finally {
  $icon.Dispose()
}

Write-Host "Used mark: $markPath"
Write-Host "Wrote $headerPath"
Write-Host "Wrote $sidebarPath"
Write-Host "Wrote $icoPath"
