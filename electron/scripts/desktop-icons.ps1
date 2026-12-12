# MOG Desktop - Masaüstü simgelerini güvenli şekilde gizler / geri getirir.
# Kullanım: powershell -File desktop-icons.ps1 -Action Hide|Show|Restore|ForceShow|Status|Watch -StateFile <state.json> [-WaitPid <pid>]
#
# Mantık: Windows'un kendi "Masaüstü simgelerini göster" komutunu (WM_COMMAND 0x7402) SHELLDLL_DefView'a gönderir.
# Bu, kullanıcının sağ tık > Görünüm > Masaüstü simgelerini göster ile yaptığı işlemin birebir aynısıdır.
# Durum, çökme/kapanma sonrası kurtarma için StateFile içinde "hiddenByApp" olarak saklanır.
param(
  [string]$Action = 'Status',
  [string]$StateFile = '',
  [int]$WaitPid = 0
)
$ErrorActionPreference = 'Stop'

Add-Type @"
using System;
using System.Runtime.InteropServices;
public class MogNative {
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(string c, string t);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr p, IntPtr a, string c, string t);
  [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
}
"@

$RegPath = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced'

function Get-Hidden {
  try { return ((Get-ItemProperty -Path $RegPath -Name HideIcons -ErrorAction Stop).HideIcons -eq 1) } catch { return $false }
}

function Find-DefView {
  $prog = [MogNative]::FindWindow('Progman', $null)
  if ($prog -ne [IntPtr]::Zero) {
    $v = [MogNative]::FindWindowEx($prog, [IntPtr]::Zero, 'SHELLDLL_DefView', $null)
    if ($v -ne [IntPtr]::Zero) { return $v }
  }
  $w = [IntPtr]::Zero
  do {
    $w = [MogNative]::FindWindowEx([IntPtr]::Zero, $w, 'WorkerW', $null)
    if ($w -ne [IntPtr]::Zero) {
      $v = [MogNative]::FindWindowEx($w, [IntPtr]::Zero, 'SHELLDLL_DefView', $null)
      if ($v -ne [IntPtr]::Zero) { return $v }
    }
  } while ($w -ne [IntPtr]::Zero)
  return [IntPtr]::Zero
}

function Set-Hidden([bool]$want) {
  for ($i = 0; $i -lt 3; $i++) {
    if ((Get-Hidden) -eq $want) { return $true }
    $v = Find-DefView
    if ($v -eq [IntPtr]::Zero) { Start-Sleep -Milliseconds 400; continue }
    [void][MogNative]::SendMessage($v, 0x111, [IntPtr]0x7402, [IntPtr]::Zero)
    for ($j = 0; $j -lt 10; $j++) {
      Start-Sleep -Milliseconds 120
      if ((Get-Hidden) -eq $want) { return $true }
    }
  }
  return ((Get-Hidden) -eq $want)
}

function Read-State {
  if ($StateFile -and (Test-Path $StateFile)) {
    try { return (Get-Content -Raw -Path $StateFile | ConvertFrom-Json) } catch { }
  }
  return [pscustomobject]@{}
}

function Write-State($hiddenByApp) {
  if (-not $StateFile) { return }
  $s = Read-State
  $o = @{}
  foreach ($p in $s.PSObject.Properties) { $o[$p.Name] = $p.Value }
  $o['hiddenByApp'] = [bool]$hiddenByApp
  $o['updatedAt'] = (Get-Date).ToString('o')
  $dir = Split-Path -Parent $StateFile
  if ($dir -and -not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir -Force | Out-Null }
  ($o | ConvertTo-Json) | Set-Content -Path $StateFile -Encoding UTF8
}

function Emit([bool]$ok) {
  Write-Output (@{ ok = $ok; hidden = (Get-Hidden) } | ConvertTo-Json -Compress)
}

switch ($Action) {
  'Status' { Emit $true }
  'Hide' {
    $already = Get-Hidden
    $s = Read-State
    if ($already) {
      # Kullanıcı zaten gizlemişse biz geri açmayız; önceki oturumdan kalan kendi gizlememizse korunur.
      $mine = ($s.PSObject.Properties.Name -contains 'hiddenByApp') -and ($s.hiddenByApp -eq $true)
      Write-State $mine
      Emit $true
    } else {
      Write-State $true   # önce yaz, sonra uygula (çökme güvenliği)
      $ok = Set-Hidden $true
      if (-not $ok) { Write-State $false }
      Emit $ok
    }
  }
  { $_ -in 'Show', 'Restore' } {
    $s = Read-State
    $mine = ($s.PSObject.Properties.Name -contains 'hiddenByApp') -and ($s.hiddenByApp -eq $true)
    if ($mine) {
      $ok = Set-Hidden $false
      if ($ok) { Write-State $false }
      Emit $ok
    } else { Emit $true }
  }
  'ForceShow' {
    $ok = Set-Hidden $false
    Write-State $false
    Emit $ok
  }
  'Watch' {
    # Ana süreç beklenmedik şekilde sonlanırsa (çökme, görev yöneticisi) masaüstünü kurtarır.
    if ($WaitPid -gt 0) {
      try { Wait-Process -Id $WaitPid -ErrorAction SilentlyContinue } catch { }
      Start-Sleep -Milliseconds 1500
      # Uygulama hızlıca yeniden başlatıldıysa (yeni örnek çalışıyor) karışma.
      if (Get-Process -Name 'MOG Desktop' -ErrorAction SilentlyContinue) { return }
      $s = Read-State
      $mine = ($s.PSObject.Properties.Name -contains 'hiddenByApp') -and ($s.hiddenByApp -eq $true)
      if ($mine) {
        $ok = Set-Hidden $false
        if ($ok) { Write-State $false }
      }
    }
  }
  default { Emit $false }
}
