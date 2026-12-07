#!/usr/bin/env python3
"""给漫剧配人声。

时间轴来自 drama/player.html 的 S 数组（每段 dur + caps 的相对秒），
成片是录屏导出的，开头比母版晚 0.6 秒（用亮度突变比对出来的），
所以绝对时间 = 母版相对时间 + OFFSET。

三个声部：
  小满  大一新生，语速偏快、音调略高
  阿策  学长，语速稳、音调略低
  旁白  第三人称，慢一点，留白

产出的 drama/voice/voice.wav 是 22050Hz 单声道 16bit，和成片等长，
再由 mix-film.mjs 混进 media/film.mp4（视频流直接 copy，不重编码）。

用法：
  python scripts/dub-film.py            # 合成 + 拼轨
  python scripts/dub-film.py --force    # 忽略缓存重合成
"""
import asyncio
import hashlib
import os
import subprocess
import sys
import wave
from array import array

import edge_tts

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, 'drama', 'voice')
CACHE_DIR = os.path.join(OUT_DIR, 'cache')
WAV_OUT = os.path.join(OUT_DIR, 'voice.wav')
FFMPEG = os.path.join(ROOT, 'node_modules', '@ffmpeg-installer', 'win32-x64', 'ffmpeg.exe')

SR = 22050
OFFSET = 0.6          # 母版 → 成片的固定偏移
FILM_LEN = 153.5      # 成片时长
GAP = 0.22            # 同段内两句之间的最小间隔
TAIL = 0.15           # 距离段尾至少留这么多

VOICE = {
    '小满': dict(voice='zh-CN-YunxiNeural', rate='+3%', pitch='+3Hz'),
    '阿策': dict(voice='zh-CN-YunjianNeural', rate='-2%', pitch='-2Hz'),
    '旁白': dict(voice='zh-CN-XiaoxiaoNeural', rate='-7%', pitch='+0Hz'),
}

# 母版 S 数组：每段的 dur 与 caps（相对秒、说话人、字幕、显示时长）
# 每条 cue 另给一个朗读稿——字幕里的符号不能直接喂给 TTS。
SEGMENTS = [
    dict(start=8,  dur=12, caps=[
        (0.0, '旁白', '两片都能透光。叠在一起，什么都没了。',
         '两片都能透光。叠在一起，什么都没了。'),
        (7.2, '小满', '它坏了？', '它坏了？'),
    ]),
    dict(start=20, dur=9, caps=[
        (0.0, '阿策', '没坏。它只是在按规矩办事。', '没坏。它只是在按规矩办事。'),
        (6.4, '小满', '那这算什么规矩。', '那这算什么规矩。'),
    ]),
    dict(start=29, dur=10, caps=[
        (0.0, '旁白', '他把第三片插到了中间。', '他把第三片插到了中间。'),
        (4.6, '小满', '多一片，反而亮了？', '多一片，反而亮了？'),
    ]),
    dict(start=39, dur=10, caps=[
        (1.0, '阿策', '不是加法。每一片只放行 cos²θ——插在 45°，只剩八分之一。',
         '不是加法。每一片只放行 cos 平方 theta，插在四十五度，只剩八分之一。'),
    ]),
    dict(start=49, dur=10, caps=[
        (0.0, '小满', '那转到正呢？', '那转到正呢？'),
        (3.4, '阿策', '转到 90°，又黑了。光只记得最后一次问它的方向。',
         '转到九十度，又黑了。光只记得最后一次问它的方向。'),
    ]),
    dict(start=59, dur=10, caps=[
        (0.0, '旁白', '换一片波片，光的样子就不一样了。', '换一片波片，光的样子就不一样了。'),
        (5.0, '阿策', '1/4 波片，快轴和慢轴差 90°。', '四分之一波片，快轴和慢轴差九十度。'),
    ]),
    dict(start=69, dur=14, caps=[
        (0.0, '小满', '转一整圈都不变，这不是坏了？', '转一整圈都不变，这不是坏了？'),
        (5.8, '阿策', '圆偏振没有“方向”可挡。', '圆偏振没有方向可挡。'),
    ]),
    dict(start=83, dur=10, caps=[
        (0.0, '阿策', '第一版只写了马吕斯定律，做到这一关就卡死了。',
         '第一版只写了马吕斯定律，做到这一关就卡死了。'),
        (7.2, '旁白', '于是他们把一条公式，换成了 Jones 向量。',
         '于是他们把一条公式，换成了琼斯向量。'),
    ]),
    dict(start=93, dur=12, caps=[
        (0.0, '阿策', '复数二维向量，2×2 矩阵。强度就是两个分量的平方和。',
         '复数二维向量，二乘二矩阵。强度就是两个分量的平方和。'),
        (8.4, '小满', '所以转的那一下，是它在算？', '所以转的那一下，是它在算？'),
    ]),
    dict(start=105, dur=14, caps=[
        (0.0, '阿策', '每一帧都在算。', '每一帧都在算。'),
        (3.2, '旁白', '取景器里那块反光，按 cos²θ 真的在消失。',
         '取景器里那块反光，按 cos 平方 theta 真的在消失。'),
        (9.4, '小满', '这是它在算，不是我眼睛花？', '这是它在算，不是我眼睛花？'),
    ]),
    dict(start=119, dur=16, caps=[
        (0.0, '阿策', '压掉反光，屏幕也暗一半——这张没有完美解，好的角度在中间。',
         '压掉反光，屏幕也暗一半。这张没有完美解，好的角度在中间。'),
        (8.8, '小满', '六天？', '六天？'),
        (11.0, '阿策', '六天，一百一十次提交，二十九个玩法。',
         '六天，一百一十次提交，二十九个玩法。'),
    ]),
    dict(start=135, dur=15, caps=[
        (0.0, '小满', '我以为做游戏就是写代码。', '我以为做游戏就是写代码。'),
        (4.6, '阿策', '是把“为什么好玩”算清楚。', '是把为什么好玩算清楚。'),
    ]),
]


def probe_seconds(path):
    r = subprocess.run([FFMPEG, '-hide_banner', '-i', path],
                       capture_output=True, text=True, errors='replace')
    for line in r.stderr.splitlines():
        if 'Duration:' in line:
            hms = line.split('Duration:')[1].split(',')[0].strip()
            h, m, s = hms.split(':')
            return int(h) * 3600 + int(m) * 60 + float(s)
    return 0.0


def read_wav(path):
    with wave.open(path, 'rb') as w:
        assert w.getsampwidth() == 2, path
        assert w.getframerate() == SR, path
        return array('h', w.readframes(w.getnframes()))


async def synth_one(idx, cue, force):
    who, text = cue['who'], cue['tts']
    cfg = VOICE[who]
    key = f"{idx:02d}-{who}-" + hashlib.md5(
        (text + cfg['voice'] + cfg['rate'] + cfg['pitch']).encode()).hexdigest()[:8]
    mp3 = os.path.join(CACHE_DIR, key + '.mp3')
    wav = os.path.join(CACHE_DIR, key + '.wav')
    if force or not os.path.exists(wav):
        if force or not os.path.exists(mp3):
            com = edge_tts.Communicate(text, cfg['voice'], rate=cfg['rate'], pitch=cfg['pitch'])
            await com.save(mp3)
        subprocess.run([FFMPEG, '-hide_banner', '-loglevel', 'error', '-y',
                        '-i', mp3, '-ar', str(SR), '-ac', '1', '-acodec', 'pcm_s16le', wav],
                       check=True)
    cue['wav'] = wav
    cue['mp3'] = mp3
    cue['dur'] = probe_seconds(wav)
    return cue


def stretch(src, dst, tempo):
    """变速不变调：atempo 只支持 0.5–2.0，这里够用。"""
    subprocess.run([FFMPEG, '-hide_banner', '-loglevel', 'error', '-y', '-i', src,
                    '-filter:a', f'atempo={tempo:.4f}', '-ar', str(SR), '-ac', '1',
                    '-acodec', 'pcm_s16le', dst], check=True)
    return probe_seconds(dst)


async def main():
    force = '--force' in sys.argv
    os.makedirs(CACHE_DIR, exist_ok=True)

    # 摊平成一条条 cue，带上段号便于排布
    plan = []
    for si, seg in enumerate(SEGMENTS):
        seg_end = (seg['start'] + seg['dur']) + OFFSET
        for ci, (rel, who, sub, tts) in enumerate(seg['caps']):
            plan.append(dict(seg=si, ci=ci, who=who, sub=sub, tts=tts,
                             earliest=seg['start'] + rel + OFFSET, seg_end=seg_end))

    print(f'· {len(plan)} 句，开始合成')
    sem = asyncio.Semaphore(4)

    async def run(i, cue):
        async with sem:
            await synth_one(i, cue, force)
            return i

    await asyncio.gather(*(run(i, c) for i, c in enumerate(plan)))
    plan.sort(key=lambda c: c['earliest'])

    # 排布：不早于字幕出现，也不压住上一句；超长就轻微加速，最多 1.35 倍
    at = 0.0
    for c in plan:
        c['at'] = max(c['earliest'], at)
        room = c['seg_end'] - TAIL - c['at']
        if c['dur'] > room > 0.5:
            tempo = min(1.35, c['dur'] / room)
            if tempo > 1.02:
                dst = c['wav'].replace('.wav', f'-x{tempo:.2f}.wav')
                if force or not os.path.exists(dst):
                    c['dur'] = stretch(c['wav'], dst, tempo)
                else:
                    c['dur'] = probe_seconds(dst)
                c['wav'] = dst
            if c['dur'] > room:
                # 还是超，把起点往前顶，但不压上一句
                c['at'] = max(at - 0.3, c['at'] - (c['dur'] - room), c['earliest'] - 0.6)
        at = c['at'] + c['dur'] + GAP

    # 拼成一条等长音轨
    buf = array('h', bytes(int(FILM_LEN * SR) * 2))
    for c in plan:
        data = read_wav(c['wav'])
        off = int(c['at'] * SR)
        if off >= len(buf):
            print(f"  ! 超出片长：{c['sub']}")
            continue
        end = min(off + len(data), len(buf))
        for k in range(end - off):
            v = buf[off + k] + data[k]
            buf[off + k] = 32767 if v > 32767 else (-32768 if v < -32768 else v)

    with wave.open(WAV_OUT, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(buf.tobytes())

    print(f'· 写出 {WAV_OUT}（{FILM_LEN}s）')
    print('· 时间表：')
    for c in plan:
        print(f"  {c['at']:6.2f}–{c['at'] + c['dur']:6.2f}  {c['who']}  {c['sub']}")


if __name__ == '__main__':
    asyncio.run(main())
