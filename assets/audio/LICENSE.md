# 音频素材来源与授权

下表的 MP3 于 2026-12-21 和 2026-12-25 由项目成员提供，除 `click` 外都来自[爱给网](https://www.aigei.com/)，来源信息由该成员提供。爱给网的授权按单个素材标注，常见的有 CC0、CC BY（须署名）、CC BY-NC（禁止商用）和站内授权（个人或商用范围以素材页为准），目前未记录各素材的页面链接和授权类型。本项目仅供个人使用，不商用。**如果以后公开发布或分享，需先逐个在素材页面确认授权，并补上链接和署名要求。**

| 文件 | 用途 | 来源 | 授权 | 原始文件名 |
| --- | --- | --- | --- | --- |
| `music-intro` | 开局开场音乐 | 爱给网 | 待确认 | `开场音乐.mp3` |
| `music-stage01-loop` | 第一关背景音乐 | 爱给网 | 待确认 | `第一关背景音乐.mp3` |
| `shot-spread` | S 散射枪开火 | 爱给网 | 待确认 | `子弹-S 子弹.mp3` |
| `shot-machine` | M 机枪单发 | 爱给网 | 待确认 | `子弹-M 子弹.mp3` |
| `shot-machine-burst` | M 机枪连射 | 爱给网 | 待确认 | `连续打枪-M 子弹.mp3` |
| `shot-laser` | L 激光枪开火 | 爱给网 | 待确认 | `子弹-L 枪.mp3` |
| `pickup-weapon` | 拾取武器 | 爱给网 | 待确认 | `获得子弹.mp3` |
| `pickup-heal` | 医疗包回血 | 爱给网 | 待确认 | `加一条命.mp3` |
| `hit-boss` | 子弹打中首领、炮台和尖刺墙 | 爱给网 | 待确认 | `命中 boss 声效.mp3` |
| `flame` | 炮台和首领炮口开火 | 爱给网 | 待确认 | `喷火.mp3` |
| `boss-down` | 首领被击破 | 爱给网 | 待确认 | `boss 被杀死音效.mp3` |
| `stage-clear` | 首领消失后的通关声 | 爱给网 | 待确认 | `过关音效.mp3` |
| `player-death` | 玩家损失一条命 | 爱给网 | 待确认 | `人物死亡音效.mp3` |
| `pause` | 暂停与继续 | 爱给网 | 待确认 | `暂停.mp3` |
| `music-stage02-loop` | 第二关背景音乐 | 爱给网 | 待确认 | `关卡背景音乐-2.mp3` |
| `music-stage03-loop` | 第三关背景音乐 | 爱给网 | 待确认 | `关卡背景音乐-3.mp3` |
| `music-stage04-loop` | 第四关背景音乐 | 爱给网 | 待确认 | `关卡背景音乐-4.mp3` |
| `music-stage05-loop` | 第五关背景音乐 | 爱给网 | 待确认 | `关卡背景音乐-5.mp3` |
| `music-stage06-loop` | 第六关背景音乐 | 爱给网 | 待确认 | `关卡背景音乐-6.mp3` |
| `music-stage07-loop` | 第七关背景音乐 | 爱给网 | 待确认 | `关卡背景音乐-7.mp3` |
| `shot-rifle` | 初始步枪开火 | 爱给网 | 待确认 | `子弹-步枪.mp3` |
| `explosion` | 爆炸 | 爱给网 | 待确认 | `爆炸.mp3` |
| `land` | 跳跃落地 | 爱给网 | 待确认 | `脚步、跳跃落下声音.mp3` |
| `select` | 切换单双人、选关 | 爱给网 | 待确认 | `选关-切换单双人.mp3` |
| `click` | 其余所有界面按钮的点击声 | 有声喵（取自 game-gun-zombie 的全屏按钮声） | 待确认 | `点击开始进入.mp3` |
| `blaze` | 第二关喷火兵和炉渣、第六关火焰机关 | 爱给网 | 待确认 | `喷火焰.mp3` |
| `beam` | 第七关神经束放电 | 爱给网 | 待确认 | `激光.mp3` |
| `whoosh` | 第四关扔车、第五关迫击炮弹下落 | 爱给网 | 待确认 | `手榴弹-划过.mp3` |
| `type-1` 至 `type-6` | 剧情台词逐字打出 | 爱给网 | 待确认 | `打字机输出音效.mp3` |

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

第二至七关的配乐原文件结尾不在循环点上，有的还重复了开头，要先截成一整圈再补首尾。截取时从首个音起算，在接缝处用后续原声交叉淡化 12 毫秒：

| 文件 | 原文件起点（秒） | 一圈（秒） | 结尾情况 |
| --- | --- | --- | --- |
| `music-stage02-loop` | 2.610 | 44.632 | 多出不满一小节，已去掉 |
| `music-stage03-loop` | 1.681 | 46.232 | 重复开头约 5.9 秒，已去掉 |
| `music-stage04-loop` | 2.876 | 41.444 | 没有重复，只去静音 |
| `music-stage05-loop` | 1.957 | 35.563 | 没有重复，只去静音 |
| `music-stage06-loop` | 2.450 | 38.240 | 重复开头约 4.4 秒，已去掉 |
| `music-stage07-loop` | 3.900 | 52.080 | 重复开头约 1 秒，已去掉 |

`whoosh` 截到 1 秒，`beam` 截到 0.45 秒，末尾淡出，与画面上的时长一致。

`type-1` 至 `type-6` 是从原文件第 2.265、2.595、3.055、4.260、5.815、6.085 秒处各截出的一次敲键，长 0.17 秒，末尾淡出。游戏每出一个字随机播一个，声音才能跟着字走，打完即停。
