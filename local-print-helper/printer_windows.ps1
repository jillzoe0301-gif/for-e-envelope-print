$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.Drawing
$mode = $env:FORE_PRINT_OP
if ($mode -eq 'list') {
    $names = @([System.Drawing.Printing.PrinterSettings]::InstalledPrinters | ForEach-Object { [string]$_ })
    $default = (New-Object System.Drawing.Printing.PrinterSettings).PrinterName
    @{ printers = $names; default = $default } | ConvertTo-Json -Compress -Depth 4
    exit
}
$p = Get-Content -LiteralPath $env:FORE_PRINT_DATA -Raw -Encoding UTF8 | ConvertFrom-Json
$settings = New-Object System.Drawing.Printing.PrinterSettings
$settings.PrinterName = [string]$p.printer
if (!$settings.IsValid) { throw 'Selected printer is not installed or is unavailable.' }

if ($mode -eq 'capabilities') {
    $paper = @($settings.PaperSizes | ForEach-Object {
       @{ value = ([string]$_.RawKind + ':' + $_.PaperName); name = $_.PaperName; width = [Math]::Round($_.Width * 0.254, 2); height = [Math]::Round($_.Height * 0.254, 2) }
    })
    $trays = @($settings.PaperSources | ForEach-Object {
       @{ value = ([string]$_.RawKind + ':' + $_.SourceName); name = $_.SourceName }
    })
    @{ papers = $paper; trays = $trays; defaultPaper = $settings.DefaultPageSettings.PaperSize.PaperName } | ConvertTo-Json -Compress -Depth 5
    exit
}
if ($mode -ne 'print') { throw 'Unsupported operation.' }
$doc = New-Object System.Drawing.Printing.PrintDocument
$doc.PrinterSettings = $settings
$doc.PrinterSettings.Copies = 1
$doc.PrintController = New-Object System.Drawing.Printing.StandardPrintController
$doc.DocumentName = 'FOR-e Envelope'
$doc.OriginAtMargins = $false
$doc.DefaultPageSettings.Margins = New-Object System.Drawing.Printing.Margins(0,0,0,0)
$width = [double]$p.widthMm
$height = [double]$p.heightMm
$w100 = [int][Math]::Round($width / 0.254)
$h100 = [int][Math]::Round($height / 0.254)
if ([string]$p.paper -eq 'custom') {
    $doc.DefaultPageSettings.PaperSize = New-Object System.Drawing.Printing.PaperSize('FOR-e Envelope', $w100, $h100)
    $doc.DefaultPageSettings.Landscape = $false
} else {
    $paper = @($settings.PaperSizes | Where-Object { ([string]$_.RawKind + ':' + $_.PaperName) -eq [string]$p.paper })
    if ($paper.Count -ne 1) { throw 'Paper size is not available in this printer driver.' }
    $ps = $paper[0]
    $normal = ([Math]::Abs($ps.Width-$w100) -le 12 -and [Math]::Abs($ps.Height-$h100) -le 12)
    $rotated = ([Math]::Abs($ps.Width-$h100) -le 12 -and [Math]::Abs($ps.Height-$w100) -le 12)
    if (!$normal -and !$rotated) { throw 'Configured paper does not match envelope dimensions.' }
    $doc.DefaultPageSettings.PaperSize = $ps
    $doc.DefaultPageSettings.Landscape = (!$normal -and $rotated)
}
if ([string]$p.tray -ne '') {
    $tray = @($settings.PaperSources | Where-Object { ([string]$_.RawKind + ':' + $_.SourceName) -eq [string]$p.tray })
    if ($tray.Count -ne 1) { throw 'Configured input tray is no longer available.' }
    $doc.DefaultPageSettings.PaperSource = $tray[0]
}
$script:pageIndex = 0
$script:printFailed = $null
$files = @($p.files)
$doc.add_PrintPage({
    param($sender,$e)
    if ([Math]::Abs($e.PageBounds.Width - $w100) -gt 12 -or [Math]::Abs($e.PageBounds.Height - $h100) -gt 12) {
        $script:printFailed = 'The printer driver rejected the selected envelope paper dimensions. Check paper size and orientation; no additional pages were sent.'
        $e.Cancel = $true
        $e.HasMorePages = $false
        return
    }
    $img = [System.Drawing.Image]::FromFile([string]$files[$script:pageIndex])
    try {
        $e.Graphics.PageUnit = [System.Drawing.GraphicsUnit]::Display
        $e.Graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        # Printer graphics starts at the device's printable origin. Offset to physical paper origin.
        $rect = New-Object System.Drawing.RectangleF(-$e.PageSettings.HardMarginX, -$e.PageSettings.HardMarginY, $w100, $h100)
        $e.Graphics.DrawImage($img,$rect)
    } finally { $img.Dispose() }
    $script:pageIndex++
    $e.HasMorePages = ($script:pageIndex -lt $files.Count)
})
try {
   $doc.Print()
   if ($script:printFailed) { throw $script:printFailed }
   if ($script:pageIndex -ne $files.Count) { throw 'The spooler did not accept all pages.' }
   @{ submitted = $true; pages = $script:pageIndex } | ConvertTo-Json -Compress
} finally { $doc.Dispose() }
