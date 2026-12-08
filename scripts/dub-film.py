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
再由 make-film-web.mjs 混进 media/film.mp4（视频流直接 copy，不重编码）。
排布表另存为 drama/voice/schedule.json，供 check-dub.py 做波形级复核。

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
TRIM_HEAD = 0.04      # 裁首静音后保留的起音余量
TRIM_TAIL = 0.15      # 裁尾静音后保留的收音余量
SIL_DB = 30.0         # 比峰值低这么多就算静音

VOICE = {
    '小满': dict(voice='zh-CN-YunxiNeural', rate='+3%', pitch='+3Hz'),
    '阿策': dict(voice='zh-CN-YunjianNeural', rate='-2%', pitch='-2Hz'),
    '旁白': dict(voice='zh-CN-XiaoxiaoNeural', rate='-7%', pitch='+0Hz'),
}

# 母版 S 数组：每段的 dur 与 caps
# 每条 caps =（相对秒、说话人、字幕原文、朗读稿、字幕显示时长）
# 字幕是烧在画面里的，显示时长决定声音必须在这个窗口内说完——
# 这是硬约束，不是"大概对齐"。
SEGMENTS = [
    dict(start=8,  dur=12, caps=[
        (0.0, '旁白', '两片都能透光。叠在一起，什么都没了。',
         '两片都能透光。叠在一起，什么都没了。', 7.0),
        (7.2, '小满', '它坏了？', '它坏了？', 4.0),
    ]),
    dict(start=20, dur=9, caps=[
        (0.0, '阿策', '没坏。它只是在按规矩办事。', '没坏。它只是在按规矩办事。', 6.0),
        (6.4, '小满', '那这算什么规矩。', '那这算什么规矩。', 2.4),
    ]),
    dict(start=29, dur=10, caps=[
        (0.0, '旁白', '他把第三片插到了中间。', '他把第三片插到了中间。', 4.2),
        (4.6, '小满', '多一片，反而亮了？', '多一片，反而亮了？', 4.6),
    ]),
    dict(start=39, dur=10, caps=[
        (1.0, '阿策', '不是加法。每一片只放行 cos²θ——插在 45°，只剩八分之一。',
         '不是加法。每一片只放行 cos 平方 theta，插在四十五度，只剩八分之一。', 8.0),
    ]),
    dict(start=49, dur=10, caps=[
        (0.0, '小满', '那转到正呢？', '那转到正呢？', 3.0),
        (3.4, '阿策', '转到 90°，又黑了。光只记得最后一次问它的方向。',
         '转到九十度，又黑了。光只记得最后一次问它的方向。', 6.0),
    ]),
    dict(start=59, dur=10, caps=[
        (0.0, '旁白', '换一片波片，光的样子就不一样了。', '换一片波片，光的样子就不一样了。', 4.8),
        (5.0, '阿策', '1/4 波片，快轴和慢轴差 90°。', '四分之一波片，快轴和慢轴差九十度。', 4.6),
    ]),
    dict(start=69, dur=14, caps=[
        (0.0, '小满', '转一整圈都不变，这不是坏了？', '转一整圈都不变，这不是坏了？', 5.4),
        (5.8, '阿策', '圆偏振没有“方向”可挡。', '圆偏振没有方向可挡。', 7.0),
    ]),
    dict(start=83, dur=10, caps=[
        (0.0, '阿策', '第一版只写了马吕斯定律，做到这一关就卡死了。',
         '第一版只写了马吕斯定律，做到这一关就卡死了。', 7.0),
        (7.2, '旁白', '于是他们把一条公式，换成了 Jones 向量。',
         # 这句原文念完要 4.5 秒，字幕只亮 2.6 秒，压到 1.35 倍也还差 0.7 秒。
         # 字幕照旧显示全句，声音略去"于是""一条"——意思不受影响，尾巴不再拖出字幕。
         '他们把公式，换成了琼斯向量。', 2.6),
    ]),
    dict(start=93, dur=12, caps=[
        (0.0, '阿策', '复数二维向量，2×2 矩阵。强度就是两个分量的平方和。',
         '复数二维向量，二乘二矩阵。强度就是两个分量的平方和。', 8.0),
        (8.4, '小满', '所以转的那一下，是它在算？', '所以转的那一下，是它在算？', 3.4),
    ]),
    dict(start=105, dur=14, caps=[
        (0.0, '阿策', '每一帧都在算。', '每一帧都在算。', 3.0),
        (3.2, '旁白', '取景器里那块反光，按 cos²θ 真的在消失。',
         '取景器里那块反光，按 cos 平方 theta 真的在消失。', 6.0),
        (9.4, '小满', '这是它在算，不是我眼睛花？', '这是它在算，不是我眼睛花？', 4.0),
    ]),
    dict(start=119, dur=16, caps=[
        (0.0, '阿策', '压掉反光，屏幕也暗一半——这张没有完美解，好的角度在中间。',
         '压掉反光，屏幕也暗一半。这张没有完美解，好的角度在中间。', 8.6),
        (8.8, '小满', '六天？', '六天？', 2.2),
        (11.0, '阿策', '六天，一百一十次提交，二十九个玩法。',
         '六天，一百一十次提交，二十九个玩法。', 4.8),
    ]),
    dict(start=135, dur=15, caps=[
        (0.0, '小满', '我以为做游戏就是写代码。', '我以为做游戏就是写代码。', 4.4),
        (4.6, '阿策', '是把“为什么好玩”算清楚。', '是把为什么好玩算清楚。', 6.0),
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


def trim_take(src, dst, head=TRIM_HEAD, tail=TRIM_TAIL):
    """裁掉 TTS 自带的句首/句尾静音，返回裁后时长。

    edge-tts 每句平均带 0.20s 首静音、0.9s 尾静音（实测 25 句）。
    不裁的话有两个后果：①字幕已经亮了，声音还慢半拍才起；
    ②尾静音被当成"说话长度"，把排布空间白白吃掉，逼着句子加速。
    阈值取峰值 -30dB——比它轻的不是人声，是房间底噪。
    """
    import numpy as np
    with wave.open(src, 'rb') as w:
        sr = w.getframerate()
        x = np.frombuffer(w.readframes(w.getnframes()), dtype='<i2')
    hop = int(0.01 * sr)
    c = len(x) // hop
    if c < 3:
        return len(x) / sr
    fr = x[:c * hop].reshape(c, hop).astype(np.float32) / 32768.0
    db = 20.0 * np.log10(np.maximum(np.sqrt((fr * fr).mean(axis=1)), 1e-9))
    loud = db > (db.max() - SIL_DB)
    on = int(np.argmax(loud))                       # 第一帧有声
    off = len(db) - int(np.argmax(loud[::-1]))      # 最后一帧有声的下一帧
    a = max(0, int((on * 0.01 - head) * sr))
    b = min(len(x), int(((off - 1) * 0.01 + tail) * sr))
    if b - a < hop * 3:
        a, b = 0, len(x)
    seg = x[a:b]
    with wave.open(dst, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(seg.tobytes())
    return len(seg) / sr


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
    # 每次重算而不是用缓存：改了余量立刻生效，不用 --force 全重合成。
    # trim_take 是幂等的，同样的输入总得到同样的输出。
    trim = os.path.join(CACHE_DIR, key + '-t.wav')
    cue['raw'] = probe_seconds(wav)
    cue['dur'] = trim_take(wav, trim)
    cue['wav'] = trim
    cue['trim'] = trim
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
        for ci, (rel, who, sub, tts, capdur) in enumerate(seg['caps']):
            cap_at = seg['start'] + rel + OFFSET
            plan.append(dict(seg=si, ci=ci, who=who, sub=sub, tts=tts,
                             earliest=cap_at, cap_end=cap_at + capdur, seg_end=seg_end))

    print(f'· {len(plan)} 句，开始合成')
    sem = asyncio.Semaphore(4)

    async def run(i, cue):
        async with sem:
            await synth_one(i, cue, force)
            return i

    await asyncio.gather(*(run(i, c) for i, c in enumerate(plan)))
    plan.sort(key=lambda c: c['earliest'])

    # 排布的唯一硬约束是字幕：声音必须在字幕消失前说完。
    # 不早于字幕出现（声音不该抢在字前面），也不压住上一句；
    # 说不完就轻微加速（最多 1.35 倍，再快就听得出赶了）。
    at = 0.0
    for c in plan:
        c['tempo'] = 1.0
        c['at'] = max(c['earliest'], at)
        room = min(c['cap_end'], c['seg_end'] - TAIL) - c['at']
        if c['dur'] > room > 0.4:
            tempo = min(1.35, c['dur'] / room)
            if tempo > 1.01:
                dst = c['wav'].replace('.wav', f'-x{tempo:.2f}.wav')
                if force or not os.path.exists(dst):
                    c['dur'] = stretch(c['wav'], dst, tempo)
                else:
                    c['dur'] = probe_seconds(dst)
                c['wav'] = dst
                c['tempo'] = tempo
            if c['dur'] > room:
                # 压到极限还是超：把起点往前顶，但不压上一句、也不早于字幕太多
                c['at'] = max(at - 0.4, c['earliest'] - 0.5, c['at'] - (c['dur'] - room))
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

    # 清掉派生文件的孤儿：改稿/改余量后，旧的 -t / -x 版本会留下来，
    # 只按建立关系删，不碰原始合成缓存（那个重合成很慢）。
    keep = {os.path.abspath(c['trim']) for c in plan} | \
           {os.path.abspath(c['wav']) for c in plan}
    dropped = 0
    for name in os.listdir(CACHE_DIR):
        if not name.endswith('.wav'):
            continue
        if '-t.wav' not in name and '-x' not in name:
            continue                      # 原始合成缓存，留着
        p = os.path.abspath(os.path.join(CACHE_DIR, name))
        if p not in keep:
            os.remove(p)
            dropped += 1
    if dropped:
        print(f'· 清掉 {dropped} 个不再引用的派生文件')

    # 排布表落盘：给 check-dub.py 做波形级核对，也方便以后回看
    import json
    sched = [dict(i=i, who=c['who'], sub=c['sub'], at=round(c['at'], 3),
                  dur=round(c['dur'], 3), earliest=round(c['earliest'], 3),
                  cap_end=round(c['cap_end'], 3), seg_end=round(c['seg_end'], 3),
                  tempo=round(c['tempo'], 3), wav=os.path.relpath(c['wav'], ROOT))
             for i, c in enumerate(plan)]
    with open(os.path.join(OUT_DIR, 'schedule.json'), 'w', encoding='utf-8') as f:
        json.dump(dict(offset=OFFSET, sr=SR, len=FILM_LEN, cues=sched), f,
                  ensure_ascii=False, indent=1)

    # 逐句核对：声音是不是落在字幕亮着的那段里
    print('· 对表（声音 vs 字幕窗口）：')
    problems = 0
    for c in plan:
        start, end = c['at'], c['at'] + c['dur']
        lead = start - c['earliest']          # 正数：声音比字幕晚起
        over = end - c['cap_end']             # 正数：声音比字幕晚收
        flags = []
        if lead > 0.45:
            flags.append(f'晚起{lead:+.2f}')
        if over > 0.05:
            flags.append(f'拖尾{over:+.2f}')
        if end > c['seg_end']:
            flags.append('越过段尾')
        if start < c['earliest'] - 0.05:
            flags.append(f'抢字{-lead:+.2f}')
        if flags:
            problems += 1
        pace = f"  ×{c['tempo']:.2f}" if c['tempo'] > 1.05 else ''
        print(f"  {start:6.2f}–{end:6.2f}  字幕 {c['earliest']:6.2f}–{c['cap_end']:6.2f}"
              f"  {c['who']}  {c['sub'][:20]}{pace}  {' '.join(flags) or 'ok'}")
    print(f'· {problems} 处需要留意' if problems else '· 全部落在字幕窗口内')


if __name__ == '__main__':
    asyncio.run(main())
