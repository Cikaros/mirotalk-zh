# 动态摄像头背景

这些无缝循环视频登记在 `CAMERA_BG_VIDEO_PRESETS`（[`public/js/roomBackground.js`](../../js/roomBackground.js)）中，每个视频都有一张同名 `.jpg` 封面图作为缩略图。它们仅作为**摄像头背景**提供：房间背景仍然是静态图片。

所有片段均来自 [Mixkit](https://mixkit.co)，遵循 [Mixkit Stock Video Free License](https://mixkit.co/license/#videoFree)（允许商用与个人使用、修改与分发，无需署名）。请仅使用其页面标注为该免费许可的片段：Mixkit Restricted License 下的片段仅限个人使用。

| 文件                      | 来源                                                                                      |
| ------------------------- | ----------------------------------------------------------------------------------------- |
| `cozy-fireplace.mp4`      | [壁炉中燃烧的木柴](https://mixkit.co/free-stock-video/x-1242/)                            |
| `christmas-fireplace.mp4` | [圣诞节点燃的壁炉](https://mixkit.co/free-stock-video/x-2707/)                            |
| `christmas-tree.mp4`      | [圣诞树近景](https://mixkit.co/free-stock-video/x-44579/)                                 |
| `modern-living-room.mp4`  | [带灰色沙发的简约客厅](https://mixkit.co/free-stock-video/x-3110/)                        |
| `rainy-city-window.mp4`   | [雨天窗景](https://mixkit.co/free-stock-video/x-2846/)                                    |
| `beach-paradise.mp4`      | [白沙滩背景](https://mixkit.co/free-stock-video/x-1564/)                                  |
| `tropical-island.mp4`     | [热带岛屿风光](https://mixkit.co/free-stock-video/x-4692/)                                |
| `tropical-sunset.mp4`     | [海滩上明亮的橙色日落](https://mixkit.co/free-stock-video/x-2168/)                        |
| `swiss-alps.mp4`          | [瑞士阿尔卑斯雪山延时](https://mixkit.co/free-stock-video/x-4283/)                        |
| `mountain-clouds.mp4`     | [云雾覆盖群山](https://mixkit.co/free-stock-video/x-4695/)                                |
| `winter-moon.mp4`         | [雪林中天空的月亮](https://mixkit.co/free-stock-video/x-3350/)                            |
| `countryside-meadow.mp4`  | [乡间草地](https://mixkit.co/free-stock-video/x-4075/)                                    |
| `aquarium.mp4`            | [水族箱中的热带淡水鱼与水草](https://mixkit.co/free-stock-video/x-4021/)                  |
| `space-stars.mp4`         | [太空星空背景](https://mixkit.co/free-stock-video/x-1610/)                                |
| `milky-way.mp4`           | [夜空中的银河](https://mixkit.co/free-stock-video/x-4148/)                                |
| `starry-lake.mp4`         | [平静湖面上的星空](https://mixkit.co/free-stock-video/x-1704/)                            |
| `northern-lights.mp4`     | [北极光延时](https://mixkit.co/free-stock-video/x-4033/)                                  |

## 编码参数

1280×720（合成器最多把背景缩放到 1280 px），H.264 High，`yuv420p`，无音轨，`+faststart`，源帧率上限 30 fps，CRF 26 且码率上限 2 Mbit/s，并做轻度 `hqdn3d` 降噪。

- 固定机位片段：把结尾与开头做 1.5 秒交叉淡化来实现循环。
- 有镜头运动的片段：正向播放后倒放（乒乓循环），使接缝处没有跳变。

封面图取第 1 秒画面，320×180 JPEG。

## 缓存

服务器对本目录的视频与封面图发送 `Cache-Control: public, max-age=2592000, immutable`（见 [`app/src/server.js`](../../../app/src/server.js) 中的 `isCameraBackgroundAsset`）：浏览器首次下载后会复用 30 天，不再请求服务器。切勿就地替换文件：改动过的片段或封面图请改用新文件名（例如 `cozy-fireplace-v2.mp4`），并同步更新 `CAMERA_BG_VIDEO_PRESETS`。
