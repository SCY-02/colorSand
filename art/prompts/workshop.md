# 工坊美术提示词与来源

## 工坊改版

`art/source/backgrounds/atelier-v2.png` 用于首页和关卡的工坊背景。提示词：Portrait 9:20 background plate for an original premium mobile sand painting game, physically rendered cozy miniature Japanese craft atelier in warm honey oak and sage green. Straight down view of a broad very pale cream linen work mat occupying central 83 percent width and 90 percent height, tiny bamboo brush, window shadows and sage leaves at the edges. Golden hour daylight upper left, no text, no UI, no frames, no board, no artwork, no jars.

`art/source/decorations/cover-v2.png` 用于首页封面。提示词：Landscape 4:3 illustration, straight-down flat sand painting. A sleeping ginger-and-cream kitten curled up on a sage green meadow with tiny daisies, small honey sun, muted dusty blue sky, hand-poured colorful fine sand grains with clean readable silhouettes, softly raised textured relief, soft natural upper-left light. No text, no frame, no surrounding props, no logos.

两张原图由内置 image_gen 生成。`tools/redesign_art.py` 负责裁切和压缩，并按同一左上光源制作胡桃木边框、浅木和深绿按钮、透明玻璃瓶及四枚道具图标。关卡和画册缩略图由对应的运行时区域数据导出。

工具：当前 ChatGPT 内置 image_gen；未调用付费 API。

## 概念图

文件：`art/concepts/workshop-v1.png`，用途：整体风格参考，不进入运行包。

Prompt: Create a polished portrait actual gameplay concept for premium casual mobile game Miniature Sand Art, cozy handcrafted warm wooden workshop, soft stylized 3D fine colored sand grains, rounded edges, natural upper-left lighting and soft ambient occlusion. Top compact level information; upper half precisely 7 by 7 rounded sand cakes in coral red, honey yellow, sage green, sky blue, lavender and peach inside wooden frame; middle exactly six transparent glass sand storage jars; lower half framed sand artwork of a cute sitting kitten; bottom wooden tool buttons. Board above painting. Quiet warm ivory and oak palette. No emoji, gibberish, plastic or neon.

## 基础材质样本

文件：`art/references/material-samples-v1.png`，参考：上述概念图。

Prompt: Production sprite sample sheet, transparent background, 3 columns by 2 rows, generous gutters, no text. Top row: coral red, honey yellow, sky blue sand cakes. Bottom row: square oak board frame, empty transparent glass storage jar with wooden cork, rounded horizontal oak button. Orthographic UI view, identical soft upper-left light, handmade rounded edges, fine colored sand texture, premium cozy miniature sand art. No lettering, emoji or scenery.

验收：样本的红黄蓝颗粒与木色协调，但砂块外形略有差异，且生成结果背景未满足可直接导入的透明要求。因此样本保留作参考；六色运行砂块共用原有精确透明轮廓，再叠加从红色样本内部提取的同一颗粒明度纹理。木框与按钮由确定性木纹程序生成，避免把背景或白边带入游戏。

## 后续独立资源提示词

统一前缀：Miniature Sand Art, Cozy Handcrafted Diorama, Soft Stylized 3D, Premium Casual Mobile Game, Warm Wooden Workshop, Soft Ambient Occlusion, Fine Colored Sand Texture. Orthographic UI camera, upper-left soft daylight, warm oak and ivory palette, transparent background, isolated object, no text, no emoji, no neon, no plastic.

- 储砂瓶 256×384：single empty clear glass sand jar, cork lid, straight-on front, subtle edge highlights, transparent interior, no sand, no backdrop or cast shadow outside silhouette。
- 道具图标 256×256：single handcrafted wooden [undo arrow / hint lamp / pigment dropper / shuffle arrows], bold readable silhouette at 40px, restrained detail。
- 特殊砂块 256×256：same rounded-square neutral sand cake silhouette as runtime blocks, engraved [horizontal groove / vertical groove / five-point star], grayscale tintable relief。
- 特效 256×256：sparse fine neutral sand specks, soft tiny grains, no glow, transparent canvas, suitable for runtime tinting。

作品使用运行时同一分区自动导出，不分别生图。构图参考小猫概念，当前关卡递进保持原设计（小猫位于第十关）。
