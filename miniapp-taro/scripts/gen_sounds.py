# -*- coding: utf-8 -*-
"""合成饶有趣 UI 音效（柔和、不刺耳）。

设计约束：
- 全部正弦波（无方波/锯齿，谐波失真刺耳）
- 软起音 4-6ms（避免起音爆音「咔哒」感）
- 指数淡出（自然衰减，无截断感）
- 文件峰值 amplitude ≤ 0.6，配合播放器 volume≈0.25 双重压低
- 时长 90-300ms，短而不打断
"""
import math
import os
import struct
import wave

SR = 22050  # 音效最高频率仅 1.2kHz，22.05kHz 采样音质无损、体积减半
OUT_DIR = os.path.join(os.path.dirname(__file__), "..", "src", "assets", "sounds")


def write_wav(filename, samples, peak=0.6):
    os.makedirs(OUT_DIR, exist_ok=True)
    path = os.path.join(OUT_DIR, filename)
    with wave.open(path, "w") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        frames = bytearray()
        for s in samples:
            v = max(-1.0, min(1.0, s * peak))
            frames += struct.pack("<h", int(v * 32767))
        w.writeframes(bytes(frames))
    print(f"{path}  {os.path.getsize(path)} bytes  {len(samples)/SR*1000:.0f}ms")


def sine(freq, seconds, tau, amp=1.0, attack_ms=5.0, phase=0.0):
    """正弦波 + 指数衰减 + 软起音。tau 为衰减时间常数（秒）。"""
    n = int(SR * seconds)
    a = max(1, int(SR * attack_ms / 1000))
    out = []
    for i in range(n):
        env = math.exp(-i / (SR * tau))
        if i < a:
            env *= i / a
        out.append(amp * env * math.sin(2 * math.pi * freq * i / SR + phase))
    return out


def mix(*tracks):
    n = max(len(t) for t in tracks)
    return [sum(t[i] if i < len(t) else 0.0 for t in tracks) for i in range(n)]


# 1) tap：木质轻叩。低频体感 190Hz + 轻微中频点缀，极短（~90ms）
tap = mix(
    sine(190, 0.09, 0.022, amp=0.85),
    sine(480, 0.05, 0.012, amp=0.12),
)

# 2) success：柔和木铃「叮」。基频 620Hz + 弱二次谐波，中速衰减（~300ms），温润不扎耳
success = mix(
    sine(620, 0.30, 0.085, amp=0.62),
    sine(1240, 0.30, 0.045, amp=0.10),
)

# 3) fail：低沉「噗」。低频 135Hz 短促闷响，无高频成分（~150ms）
fail = mix(
    sine(135, 0.15, 0.038, amp=0.9),
)

write_wav("tap.wav", tap, peak=0.55)
write_wav("success.wav", success, peak=0.5)
write_wav("fail.wav", fail, peak=0.55)
