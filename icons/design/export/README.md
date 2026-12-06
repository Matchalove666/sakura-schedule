# 潮汐课表 · 图标

一朵卷起的浪,压在一条海面上,右上两点水花。

## 色值

| 用途 | HEX | 说明 |
|---|---|---|
| 背景 | `#2E8C93` | 取自 `tokens.css` 涨潮主题的 `--accent-2`,与界面同源 |
| 浪 / 水花 | `#F4F1E9` | 晨雾主题的纸色 `--bg` |
| 对比度 | 3.52 : 1 | 低于 3:1 图标会开始糊在底上,不要再用更浅的底 |

## 文件

- `android/mipmap-{m,h,xh,xxh,xxxh}dpi/ic_launcher.png` — 48 / 72 / 96 / 144 / 192
- `android/mipmap-{...}/ic_launcher_round.png` — 圆形版
- `android/ic_launcher_foreground.png` — 自适应前景,432×432(108dp @ xxxhdpi)
- `android/values/ic_launcher_background.xml` — 自适应背景色
- `android/mipmap-anydpi-v26/ic_launcher.xml` — 自适应图标声明(含 round)
- `pwa/icon-192.png`、`icon-512.png`、`icon-maskable-512.png`、`icon.svg`
- `src/square.svg` 圆角方 · `src/round.svg` 圆 · `src/base.svg` 直角 · `src/maskable.svg` 内容缩 78%
- `preview.html` — 尺寸阶梯、遮罩、浅/深底、桌面预览

## 用法约定

- **留白**:浪顶到画布上沿不小于 `96 / 512`(约 19%),这是光学中心的位置,别为了"填满"把浪往上顶。
- **最小尺寸**:24 px。再小就去掉两点水花,只留浪和海面。
- **允许的底**:纯色即可。纸 `#F4F1E9`、涨潮 `#E2ECE9`、夜航 `#141C21`、暖砂 `#B4763E` 都试过。
- **不要**:加描边、加投影、旋转、镜像、改浪的相位、把水花点挪到浪的左侧(重心会倒)。

## 几何

- 画布 512,圆角 112
- 浪:描边 52,`stroke-linecap: round`,从 `(156,338)` 升到 `(276,166)`,在 `(326,246)` 收尾
- 海面:实心路径,顶边在 412 起伏,底部出血到画布边
- 水花:`(368,112) r18`、`(402,148) r11`

改色只需要改 `src/*.svg` 里两个 `fill` 值,然后按上面的尺寸重渲染。
