# Generates the extension's toolbar icons (rounded square + 3-node network glyph)
Add-Type -AssemblyName System.Drawing

$outDir = Join-Path $PSScriptRoot "..\icons"
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$sizes = 16, 32, 48, 128
$bgColor = [System.Drawing.Color]::FromArgb(255, 0x25, 0x63, 0xEB)   # #2563EB
$nodeColor = [System.Drawing.Color]::White
$lineColor = [System.Drawing.Color]::FromArgb(255, 0xDB, 0xEA, 0xFE) # light blue

foreach ($size in $sizes) {
    $bmp = New-Object System.Drawing.Bitmap $size, $size
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.Clear([System.Drawing.Color]::Transparent)

    # Rounded-rect background
    $radius = [Math]::Max(2, $size * 0.22)
    $rect = New-Object System.Drawing.RectangleF 0, 0, $size, $size
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $d = $radius * 2
    $path.AddArc($rect.X, $rect.Y, $d, $d, 180, 90)
    $path.AddArc($rect.Right - $d, $rect.Y, $d, $d, 270, 90)
    $path.AddArc($rect.Right - $d, $rect.Bottom - $d, $d, $d, 0, 90)
    $path.AddArc($rect.X, $rect.Bottom - $d, $d, $d, 90, 90)
    $path.CloseFigure()
    $brush = New-Object System.Drawing.SolidBrush $bgColor
    $g.FillPath($brush, $path)

    # 3-node network glyph (top, bottom-left, bottom-right) connected by lines
    $top = New-Object System.Drawing.PointF ($size * 0.5), ($size * 0.24)
    $left = New-Object System.Drawing.PointF ($size * 0.24), ($size * 0.74)
    $right = New-Object System.Drawing.PointF ($size * 0.76), ($size * 0.74)

    $penWidth = [Math]::Max(1, $size * 0.055)
    $pen = New-Object System.Drawing.Pen $lineColor, $penWidth
    $g.DrawLine($pen, $top, $left)
    $g.DrawLine($pen, $top, $right)
    $g.DrawLine($pen, $left, $right)

    $nodeR = [Math]::Max(1.5, $size * 0.105)
    $nodeBrush = New-Object System.Drawing.SolidBrush $nodeColor
    foreach ($p in @($top, $left, $right)) {
        $g.FillEllipse($nodeBrush, $p.X - $nodeR, $p.Y - $nodeR, $nodeR * 2, $nodeR * 2)
    }

    $outPath = Join-Path $outDir "icon$size.png"
    $bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)

    $g.Dispose()
    $bmp.Dispose()
    Write-Output "Wrote $outPath"
}
