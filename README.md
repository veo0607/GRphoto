# GR3 HDF 手机照片转换器

这是一个离线网页工具，用来把手机照片转换成接近 Ricoh GR III HDF 的照片风格。

## 使用

1. 用浏览器打开 `index.html`。
2. 拖入或导入一张手机照片。
3. 选择 `HDF Classic`、`HDF Negative` 或 `Night Bloom`。
4. 微调泛光、反差、色彩、柔化和颗粒。
5. 点击 `下载 JPG`。

## 文件

- `index.html`：工具界面。
- `styles.css`：页面样式。
- `app.js`：Canvas 调色算法。
- `GR3_HDF_RECIPE.md`：可手动复用的调色参数。
- `gr3-hdf-presets.json`：机器可读预设参数。

## 说明

HDF 的核心是高光扩散，不只是降低清晰度。工具会先提取亮部，生成模糊光晕层，再叠加胶片曲线、GR 倾向色彩、暗角和细颗粒。
