# Windows PowerShell 5.1. Uses installed, local vi-VN engines only.
param(
    [ValidateSet("list","tts","stt")][string]$Mode="list",
    [string]$Text,
    [string]$Wav
)
$ErrorActionPreference="Stop"
Add-Type -AssemblyName System.Speech
[Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false)
$synth=[System.Speech.Synthesis.SpeechSynthesizer]::new()
try {
    $voices=@($synth.GetInstalledVoices() | Where-Object { $_.Enabled -and $_.VoiceInfo.Culture.Name -eq "vi-VN" })
    $engines=@([System.Speech.Recognition.SpeechRecognitionEngine]::InstalledRecognizers() | Where-Object { $_.Culture.Name -eq "vi-VN" })
    if($Mode -eq "list") {
        Write-Output "vi-VN: $($voices.Count) TTS, $($engines.Count) STT"
        exit 0
    }
    if(!$Wav) { throw "Missing -Wav" }
    $path=$ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Wav)
    if($Mode -eq "tts") {
        if(!$voices.Count) { throw "No local vi-VN SAPI voice" }
        if(!$Text) { throw "Missing -Text" }
        $sentence=($Text.Normalize() -replace '\s+', ' ').Trim()
        if(!$sentence) { throw "Empty sentence" }
        $synth.SelectVoice($voices[0].VoiceInfo.Name)
        $stream=[IO.File]::Open($path,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write)
        try {
            $synth.SetOutputToWaveStream($stream)
            $synth.Speak($sentence)
            $synth.SetOutputToNull()
        } finally { $stream.Dispose() }
    } else {
        if(!$engines.Count) { throw "No local vi-VN SAPI recognizer" }
        $stt=[System.Speech.Recognition.SpeechRecognitionEngine]::new($engines[0])
        try {
            $stt.LoadGrammar([System.Speech.Recognition.DictationGrammar]::new())
            $stt.SetInputToWaveFile($path)
            while($null -ne ($result=$stt.Recognize())) { Write-Output $result.Text.Normalize() }
        } finally { $stt.Dispose() }
    }
} finally { $synth.Dispose() }
