// 音声認識のテストに使う音を、Windows の日本語の音声合成で .cache/audio に作る。
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const dir = resolve(import.meta.dirname, '../.cache/audio');
mkdirSync(dir, { recursive: true });
const script = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$f = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(16000, 'Sixteen', 'Mono')
$s.SetOutputToWaveFile('${resolve(dir, 'two-sentences.wav')}', $f)
$s.SpeakSsml('<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="ja-JP">今日はとてもいい天気ですね<break time="1500ms"/>そろそろ家に帰りたいです</speak>')
$s.Dispose()
`;
// Windows PowerShell は BOM のない UTF-8 を読み違えるので、UTF-16 の base64 で渡す。
const encoded = Buffer.from(script, 'utf16le').toString('base64');
execFileSync('powershell.exe', ['-NoProfile', '-EncodedCommand', encoded], { stdio: 'inherit' });
