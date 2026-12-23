# 音频素材来源与授权

下表的 MP3 于 2026-12-21 由项目成员提供，来源网站和授权类型尚未记录。**公开发布前需逐个确认来源与授权，并补上链接和署名要求。**

| 文件 | 用途 | 来源 | 授权 | 原始文件名 |
| --- | --- | --- | --- | --- |
| `music-intro` | 开局开场音乐 | 待补充 | 待确认 | `开场音乐.mp3` |
| `music-stage01-loop` | 第一关背景音乐 | 待补充 | 待确认 | `第一关背景音乐.mp3` |
| `shot-spread` | S 散射枪开火 | 待补充 | 待确认 | `子弹-S 子弹.mp3` |
| `shot-machine` | M 机枪单发 | 待补充 | 待确认 | `子弹-M 子弹.mp3` |
| `shot-machine-burst` | M 机枪连射 | 待补充 | 待确认 | `连续打枪-M 子弹.mp3` |
| `shot-laser` | L 激光枪开火 | 待补充 | 待确认 | `子弹-L 枪.mp3` |
| `pickup-weapon` | 拾取武器 | 待补充 | 待确认 | `获得子弹.mp3` |
| `pickup-heal` | 医疗包回血 | 待补充 | 待确认 | `加一条命.mp3` |
| `hit-boss` | 子弹打中堡垒 | 待补充 | 待确认 | `命中 boss 声效.mp3` |
| `flame` | 堡垒炮口开火 | 待补充 | 待确认 | `喷火.mp3` |
| `boss-down` | 堡垒被摧毁 | 待补充 | 待确认 | `boss 被杀死音效.mp3` |
| `stage-clear` | 首领消失后的通关声 | 待补充 | 待确认 | `过关音效.mp3` |
| `player-death` | 突击失败 | 待补充 | 待确认 | `人物死亡音效.mp3` |
| `pause` | 暂停与继续 | 待补充 | 待确认 | `暂停.mp3` |

## 处理方式

原始文件均为 48 kHz 立体声 320 kbps，开头约有 1.2 至 1.9 秒静音。入库前用 ffmpeg 裁掉首尾静音，转为 44.1 kHz：短音效转单声道 96 kbps，开场、过关和堡垒爆炸保留立体声 128 kbps，背景音乐为立体声 160 kbps。

```sh
TRIM="silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.005,areverse,silenceremove=start_periods=1:start_threshold=-55dB:start_silence=0.05,areverse"
ffmpeg -i 原始文件.mp3 -af "$TRIM" -ac 1 -ar 44100 -b:a 96k assets/audio/新文件名.mp3
```

背景音乐等循环音的文件名以 `-loop` 结尾。裁掉静音后，在开头补上结尾的最后 0.25 秒，在结尾补上开头的前 0.25 秒，播放时只循环中间部分，用来掩盖 MP3 编码延迟造成的接缝：

```sh
ffmpeg -i 原始文件.mp3 -af "$TRIM" -ar 44100 trimmed.wav
D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 trimmed.wav)
ffmpeg -i trimmed.wav -filter_complex "[0]asplit=3[a][b][c];[a]atrim=start=$(echo "$D - 0.25" | bc),asetpts=PTS-STARTPTS[head];[c]atrim=end=0.25,asetpts=PTS-STARTPTS[tail];[head][b][tail]concat=n=3:v=0:a=1" -b:a 160k assets/audio/名称-loop.mp3
```
