#!/usr/bin/env python3
"""波形级复核：声音是不是真的落在字幕亮着的那段里。

dub-film.py 的对表用的是"文件时长"，里面含着 TTS 自己的首尾静音，
所以只能证明"放得下"，证明不了"响在该响的时候"。这里直接看波形：

  1. 片长    成片音轨 vs 视频流，是不是一样长（片尾别丢声音）
  2. 全局偏移 音轨与 voice.wav 互相关，看混音有没有整体挪位
  3. 逐句     在成片音轨上找真实起音/收音，与字幕窗口比
  4. 遮盖     每句人声峰值 vs 该处垫乐，低声会不会被压在底下
  5. 粘连     相邻两句之间有没有静隙，别串成一句

用法：
  python scripts/check-dub.py            # 默认查 media/film.mp4
  python scripts/check-dub.py some.mp4  # 查指定文件
"""
import json
import os
import re
import subprocess
import sys
import wave

import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FF = os.path.join(ROOT, 'node_modules', '@ffmpeg-installer', 'win32-x64', 'ffmpeg.exe')
VOICE_WAV = os.path.join(ROOT, 'drama', 'voice', 'voice.wav')
SCHED = os.path.join(ROOT, 'drama', 'voice', 'schedule.json')

SR = 22050
FRAME = 0.02          # 20ms 一帧
LATE_OK = 0.40        # 声音最多比字幕晚起这么多，再多算"字幕干等"
TAIL_OK = 0.05        # 声音最多比字幕晚收这么多
MASK_OK = 6.0         # 人声峰值要比垫乐高这么多 dB 才听得清


def container_seconds(path):
    """容器时长（ffmpeg -i 的 Duration 行）。音频真实长度另按解码样本数算。"""
    r = subprocess.run([FF, '-hide_banner', '-i', path], capture_output=True, text=True)
    m = re.search(r'Duration:\s*(\d+):(\d+):([\d.]+)', r.stderr or '')
    if not m:
        return None
    h, mi, s = m.groups()
    return int(h) * 3600 + int(mi) * 60 + float(s)


def load_mono(path):
    with wave.open(path, 'rb') as w:
        assert w.getsampwidth() == 2, f'{path} 不是 16bit'
        sr = w.getframerate()
        x = np.frombuffer(w.readframes(w.getnframes()), dtype='<i2').astype(np.float32) / 32768.0
    return x, sr


def rms_frames(x, sr, hop):
    """按 hop 帧长算 RMS，返回 (帧能量数组, 每帧秒数)。"""
    n = int(round(hop * sr))
    if len(x) < n:
        return np.zeros(0), hop
    c = len(x) // n
    fr = x[:c * n].reshape(c, n)
    return np.sqrt(np.mean(fr * fr, axis=1) + 1e-12), hop


def to_db(v):
    return 20.0 * np.log10(np.maximum(v, 1e-9))


def onset_offset(seg, sr, floor_db, rel):
    """在 seg 里找起音与收音的秒数偏移。

    阈值不能只看峰值——垫乐铺在底下，比人声小十几 dB，用宽松阈值会把它
    当成人声，于是每句都"提前开口"。这里取两者较高者：
      峰值 -14dB（低于它的不可能是人声），且 底噪 +5dB（必须显著高于背景）。
    """
    env, hop = rms_frames(seg, sr, FRAME)
    if len(env) == 0:
        return None, None, None
    db = to_db(env)
    peak = db.max()
    thr = peak - 18.0
    if floor_db > -90:
        thr = max(thr, floor_db + 5.0)
    loud = db > min(thr, peak - 4.0)
    need = 4 if rel else 3
    run = 0
    on = None
    for i, v in enumerate(loud):
        if v:
            run += 1
            if on is None and run >= need:
                on = (i - need + 1) * hop
        else:
            if on is not None:
                break
            run = 0
    if on is None:
        return None, None, peak
    last = None
    run = 0
    for i in range(len(loud) - 1, -1, -1):
        if loud[i]:
            run += 1
            if run >= need:
                last = (i + need - 1) * hop
                break
        else:
            run = 0
    off = (last + hop) if last is not None else on
    return on, off, peak


def main():
    film = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'media', 'film.mp4')
    if not os.path.exists(film):
        sys.exit(f'找不到 {film}')
    if not os.path.exists(SCHED):
        sys.exit('缺少 drama/voice/schedule.json，先跑 python scripts/dub-film.py')

    with open(SCHED, encoding='utf-8') as f:
        sched = json.load(f)
    cues = sched['cues']

    tmp = os.path.join(ROOT, 'drama', 'voice', '_check-film.wav')
    subprocess.run([FF, '-hide_banner', '-loglevel', 'error', '-y', '-i', film,
                    '-vn', '-ac', '1', '-ar', str(SR), '-acodec', 'pcm_s16le', tmp],
                   check=True)
    film_x, film_sr = load_mono(tmp)
    os.remove(tmp)
    voice_x, voice_sr = load_mono(VOICE_WAV)

    print(f'▶ {os.path.relpath(film, ROOT)}')

    # 1. 片长
    vd = container_seconds(film)
    ad = len(film_x) / film_sr
    print('\n[片长]')
    if vd:
        gap = ad - vd
        flag = '' if abs(gap) < 0.15 else f'  ← 差 {gap:+.2f}s'
        print(f'  容器 {vd:.2f}s   音频解码 {ad:.2f}s{flag}')
        if gap < -0.15:
            print('  → 片尾这段没有声音，垫乐收尾被截掉了')
    else:
        print(f'  音频解码 {ad:.2f}s（容器时长读不出）')

    # 2. 全局偏移：拿前 120 秒互相关
    print('\n[全局偏移]')
    n = min(int(120 * film_sr), len(film_x), len(voice_x))
    a = film_x[:n] - film_x[:n].mean()
    b = voice_x[:n] - voice_x[:n].mean()
    size = 1 << int(np.ceil(np.log2(2 * n)))
    corr = np.fft.irfft(np.fft.rfft(a, size) * np.conj(np.fft.rfft(b, size)), size)
    corr = np.concatenate([corr[-len(b) + 1:], corr[:len(a)]])
    lags = np.arange(-len(b) + 1, len(a))
    win = np.abs(lags) <= int(1.5 * film_sr)
    k = np.argmax(np.abs(corr[win]))
    lag = lags[win][k] / film_sr
    print(f'  音轨相对 voice.wav 偏移 {lag:+.3f}s'
          f'{"  ok" if abs(lag) < 0.05 else "  ← 混音挪位了"}')

    # 3. 逐句：起音在哪，用干净的人声轨判；听不听得清，用成片的电平比。
    #    在成片上找起音不可靠——垫乐只比人声低十几 dB，短句开头那几个
    #    轻辅音（"那""四"）根本浮不出来，会误报"晚起"。
    print('\n[逐句]  起=真实起音  偏=比字幕晚多少  峰/底=成片里人声对垫乐')
    bad = []
    nxt = [c['at'] for c in cues[1:]] + [len(film_x) / film_sr]
    for i, c in enumerate(cues):
        at, dur = c['at'], c['dur']
        earliest, cap_end = c['earliest'], c['cap_end']

        # 人声轨窗口：前后留 0.05s，且绝不越进下一句（两句有时只隔 0.22s）
        ws = max(0.0, at - 0.05)
        we = min(len(voice_x) / voice_sr, at + dur + 0.05)
        we = min(we, nxt[i] - 0.02)
        seg = voice_x[int(ws * voice_sr):int(we * voice_sr)]
        if len(seg) < int(0.15 * voice_sr):
            bad.append((c, '区间太短'))
            continue
        on, off, _ = onset_offset(seg, voice_sr, -99.0, True)
        if on is None:
            bad.append((c, '没找到人声'))
            continue
        on_t = ws + on
        off_t = ws + off

        # 成片这一句的电平：句前垫乐 vs 句内"说话时"的电平。
        # 不能拿句内平均——句子中间有停顿，平均会被拉低到跟垫乐差不多，
        # 报出来的"被盖住"全是假的。取 90 百分位才是真正开口那几句。
        fs = int(at * film_sr)
        fe = int(min(at + dur, len(film_x) / film_sr) * film_sr)
        body = film_x[fs:fe]
        pre = film_x[max(0, int((at - 0.45) * film_sr)):max(1, int((at - 0.12) * film_sr))]
        floor_db = to_db(np.sqrt(np.mean(pre * pre) + 1e-12)) if len(pre) > 100 else -99.0
        env, _ = rms_frames(body, film_sr, FRAME)
        peak_db = float(np.percentile(to_db(env), 90)) if len(env) else -99.0

        lead = on_t - earliest           # 正=晚起
        tail = off_t - cap_end           # 正=晚收
        flags = []
        if lead > LATE_OK:
            flags.append(f'晚起{lead:+.2f}')
        if tail > TAIL_OK:
            flags.append(f'拖尾{tail:+.2f}')
        if on_t < earliest - 0.25:
            flags.append(f'抢字{lead:+.2f}')
        if peak_db - floor_db < MASK_OK:
            flags.append(f'垫乐盖过{peak_db - floor_db:.1f}dB')
        if flags:
            bad.append((c, ' '.join(flags)))

        mark = '!' if flags else ' '
        print(f'{mark} {at:6.2f} 起{on_t:6.2f} 收{off_t:6.2f} '
              f'字幕{earliest:6.2f}-{cap_end:6.2f} '
              f'峰{peak_db:6.1f} 底{floor_db:6.1f} '
              f'偏{lead:+5.2f}  {c["who"]}  {c["sub"][:18]}'
              f'{"  " + " ".join(flags) if flags else ""}')

    # 5. 句间静隙
    print('\n[句间静隙]')
    tight = 0
    for i in range(1, len(cues)):
        prev_end = cues[i - 1]['at'] + cues[i - 1]['dur']
        gap = cues[i]['at'] - prev_end
        if gap < 0.05:
            tight += 1
            print(f'  ! 第{i}句与第{i + 1}句只隔 {gap:.2f}s：{cues[i]["sub"][:16]}')
    print('  两句之间都有气口' if not tight else f'  {tight} 处贴得太近')

    # 6. 覆盖：不拿排布表当基准，反过来从波形里找所有语音，
    #    看有没有"说了但表里没有"的，和"表里有但没说"的。
    #    这一项防的是排布表本身漏句——前面的逐句检查看不出来。
    print('\n[覆盖]')
    env, hop = rms_frames(voice_x, voice_sr, FRAME)
    db = to_db(env)
    loud = (db > db.max() - 30.0).tolist() if len(db) else []
    runs = []
    i = 0
    while i < len(loud):
        if loud[i]:
            j = i
            while j + 1 < len(loud) and loud[j + 1]:
                j += 1
            runs.append([i * hop, (j + 1) * hop])
            i = j + 1
        else:
            i += 1
    merged = []
    for a, b in runs:                       # 句内音节之间的短空档并回去
        if merged and a - merged[-1][1] < 0.30:
            merged[-1][1] = b
        else:
            merged.append([a, b])

    def windows(c):
        return c['at'] - 0.06, c['at'] + c['dur'] + 0.06

    orphan = []
    for a, b in merged:
        if not any(min(b, windows(c)[1]) - max(a, windows(c)[0]) >= (b - a) * 0.8
                   for c in cues):
            orphan.append((a, b))
    silent = [c for c in cues
              if not any(min(b, windows(c)[1]) - max(a, windows(c)[0]) > 0.05
                         for a, b in merged)]

    print(f'  全片检出 {len(merged)} 段语音，分布在 {len(cues)} 句里')
    if orphan:
        print(f'  ! {len(orphan)} 段语音不在任何一句的窗口里：')
        for a, b in orphan[:6]:
            print(f'    {a:6.2f}–{b:6.2f}（{b - a:.2f}s）')
    if silent:
        print(f'  ! {len(silent)} 句没有声音：')
        for c in silent[:6]:
            print(f'    {c["at"]:6.2f}  {c["who"]}  {c["sub"][:22]}')
    if not orphan and not silent:
        print('  没有落单的语音，也没有哑掉的句子')

    bad.extend((c, '没有声音') for c in silent)
    if orphan:
        bad.append((dict(sub='（表外语音）', who=''), f'{len(orphan)} 段'))

    print()
    if bad:
        print(f'✗ {len(bad)}/{len(cues)} 句需要处理')
        for c, why in bad:
            print(f'  · {c["sub"][:24]}  {why}')
        return 1
    print(f'✓ {len(cues)} 句全部落在字幕窗口内，且高于垫乐 {MASK_OK}dB 以上')
    return 0


if __name__ == '__main__':
    sys.exit(main())
